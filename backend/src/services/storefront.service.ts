import { randomUUID } from 'node:crypto'
import { Prisma, PrismaClient } from '@prisma/client'
import { hashPassword } from '../utils/password'
import { authService } from './auth.service'
import { assertBusinessCanCreateTransaction } from './settings.service'

const prisma = new PrismaClient()

export class StorefrontService {
  async registerCustomer(input: {
    businessId: number
    fullName: string
    email: string
    password: string
    phone?: string
    address?: string
  }) {
    const email = input.email.trim().toLowerCase()
    const existing = await prisma.user.findUnique({ where: { email } })
    if (existing) throw new Error('An account with this email already exists')

    const business = await prisma.business.findFirst({
      where: { id: input.businessId, status: 'active' },
      include: { branches: { where: { status: 'active' }, orderBy: { id: 'asc' }, take: 1 } },
    })
    if (!business || business.branches.length === 0) {
      throw new Error('The business needs an active branch before customer registration is available')
    }

    const passwordHash = await hashPassword(input.password)
    const usernameBase = email.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '').slice(0, 40) || 'customer'
    const role = await prisma.role.upsert({
      where: { name: 'customer' },
      create: { name: 'customer', description: 'Customer portal access', isSystem: true },
      update: {},
    })
    if (await prisma.rolePermission.count({ where: { roleId: role.id } }) > 0) {
      throw new Error('The customer role has internal permissions configured. Contact the system administrator.')
    }
    const customerCode = `WEB-${randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()}`
    const username = `${usernameBase}_${randomUUID().slice(0, 6)}`

    await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          businessId: business.id,
          branchId: business.branches[0].id,
          username,
          email,
          passwordHash,
          fullName: input.fullName.trim(),
          phone: input.phone?.trim() || null,
          status: 'active',
        },
      })
      await tx.customer.create({
        data: {
          userId: user.id,
          businessId: business.id,
          customerCode,
          fullName: input.fullName.trim(),
          email,
          phone: input.phone?.trim() || null,
          address: input.address?.trim() || null,
          status: 'active',
        },
      })
      await tx.userRole.create({ data: { userId: user.id, roleId: role.id } })
    })

    return authService.login({ email, password: input.password })
  }

  async getStores() {
    return prisma.business.findMany({
      where: {
        status: 'active',
        branches: { some: { status: 'active' } },
      },
      select: {
        id: true,
        name: true,
        logo: true,
        city: true,
        branches: { where: { status: 'active' }, select: { id: true }, take: 1 },
      },
      orderBy: { name: 'asc' },
    }).then((businesses) => businesses.map(({ branches, ...business }) => ({
      ...business,
      branchId: branches[0]?.id,
    })))
  }

  async registerBusinessOwner(input: {
    businessName: string
    fullName: string
    email: string
    password: string
    phone?: string
    city?: string
  }) {
    const email = input.email.trim().toLowerCase()
    if (await prisma.user.findUnique({ where: { email } })) {
      throw new Error('An account with this email already exists')
    }

    const permissions = await prisma.permission.findMany()
    const restrictedPermissions = new Set([
      'business.create',
      'business.view',
      'business.update',
      'business.delete',
      'branches.view',
      'branches.create',
      'branches.update',
      'branches.delete',
      'roles.create',
      'roles.update',
      'roles.delete',
      'roles.view',
      'users.view',
      'users.update',
    ])
    const ownerPermissions = permissions.filter(
      (permission) => !restrictedPermissions.has(`${permission.module}.${permission.action}`),
    )
    const passwordHash = await hashPassword(input.password)
    const usernameBase = email.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '').slice(0, 40) || 'owner'
    const uniqueSuffix = randomUUID().replace(/-/g, '').slice(0, 8)

    const user = await prisma.$transaction(async (tx) => {
      const business = await tx.business.create({
        data: {
          name: input.businessName.trim(),
          email,
          phone: input.phone?.trim() || null,
          city: input.city?.trim() || null,
          country: 'Tanzania',
          currency: 'TZS',
          timezone: 'Africa/Dar_es_Salaam',
          status: 'active',
        },
      })
      const branch = await tx.branch.create({
        data: {
          businessId: business.id,
          name: 'Main Branch',
          code: `BR-${uniqueSuffix.toUpperCase()}`,
          location: input.city?.trim() || null,
          phone: input.phone?.trim() || null,
          status: 'active',
        },
      })
      const account = await tx.user.create({
        data: {
          businessId: business.id,
          branchId: branch.id,
          username: `${usernameBase}_${uniqueSuffix}`,
          email,
          passwordHash,
          fullName: input.fullName.trim(),
          phone: input.phone?.trim() || null,
          status: 'active',
        },
      })
      const ownerRole = await tx.role.create({
        data: {
          name: `business_owner_${business.id}`,
          description: `Owner of ${business.name}`,
          isSystem: false,
        },
      })
      await tx.userRole.create({ data: { userId: account.id, roleId: ownerRole.id } })
      if (ownerPermissions.length) {
        await tx.rolePermission.createMany({
          data: ownerPermissions.map((permission) => ({ roleId: ownerRole.id, permissionId: permission.id })),
          skipDuplicates: true,
        })
      }
      return account
    })

    return authService.login({ email: user.email, password: input.password })
  }

  async getCatalog(businessId: number, branchId: number) {
    const products = await prisma.product.findMany({
      where: {
        businessId,
        status: 'active',
        inventory: { some: { branchId, quantity: { gt: 0 } } },
      },
      select: {
        id: true,
        name: true,
        productCode: true,
        sku: true,
        description: true,
        sellingPrice: true,
        taxRate: true,
        unit: true,
        image: true,
        category: { select: { id: true, name: true } },
        inventory: { where: { branchId }, select: { quantity: true }, take: 1 },
      },
      orderBy: { name: 'asc' },
    })
    return products.map(({ inventory, ...product }) => ({
      ...product,
      currentStock: inventory[0]?.quantity ?? 0,
    }))
  }

  async createCustomerOrder(
    userId: number,
    businessId: number,
    input: { items: Array<{ productId: number; quantity: number }>; shippingAddress: string; notes?: string },
  ) {
    const customer = await prisma.customer.findFirst({ where: { userId, businessId, status: 'active' } })
    if (!customer) throw new Error('Customer profile not found')
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { branchId: true } })
    const branch = user?.branchId
      ? await prisma.branch.findFirst({ where: { id: user.branchId, businessId, status: 'active' } })
      : await prisma.branch.findFirst({ where: { businessId, status: 'active' }, orderBy: { id: 'asc' } })
    if (!branch) throw new Error('No active branch is available to fulfill this order')

    const requestedIds = input.items.map((item) => item.productId)
    if (new Set(requestedIds).size !== requestedIds.length) throw new Error('Each product must appear only once in an order')
    const products = await prisma.product.findMany({
      where: { id: { in: requestedIds }, businessId, status: 'active' },
      select: {
        id: true,
        name: true,
        sellingPrice: true,
        taxRate: true,
        inventory: { where: { branchId: branch.id }, select: { quantity: true }, take: 1 },
      },
    })
    if (products.length !== requestedIds.length) throw new Error('One or more selected products are unavailable')

    const lines = input.items.map((item) => {
      const product = products.find((candidate) => candidate.id === item.productId)!
      if (!Number.isInteger(item.quantity) || item.quantity < 1) throw new Error('Order quantities must be positive whole numbers')
      const availableStock = product.inventory[0]?.quantity ?? 0
      if (item.quantity > availableStock) throw new Error(`${product.name} does not have enough branch stock`)
      const unitPrice = Number(product.sellingPrice)
      const totalPrice = unitPrice * item.quantity
      return { product, quantity: item.quantity, unitPrice, totalPrice, tax: totalPrice * Number(product.taxRate) / 100 }
    })
    const subtotal = lines.reduce((sum, line) => sum + line.totalPrice, 0)
    const taxAmount = lines.reduce((sum, line) => sum + line.tax, 0)
    const totalAmount = subtotal + taxAmount
    const orderNumber = `WEB-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${randomUUID().slice(0, 8).toUpperCase()}`

    return prisma.$transaction(async (tx) => {
      await assertBusinessCanCreateTransaction(tx, businessId)
      return tx.order.create({
      data: {
        businessId,
        branchId: branch.id,
        orderNumber,
        customerId: customer.id,
        orderDate: new Date(),
        subtotal: new Prisma.Decimal(subtotal),
        discountPercent: new Prisma.Decimal(0),
        discountAmount: new Prisma.Decimal(0),
        taxAmount: new Prisma.Decimal(taxAmount),
        totalAmount: new Prisma.Decimal(totalAmount),
        paymentStatus: 'unpaid',
        orderStatus: 'pending',
        shippingAddress: input.shippingAddress.trim(),
        notes: input.notes?.trim() || null,
        createdBy: userId,
        items: {
          create: lines.map((line) => ({
            productId: line.product.id,
            quantity: line.quantity,
            unitPrice: new Prisma.Decimal(line.unitPrice),
            totalPrice: new Prisma.Decimal(line.totalPrice),
          })),
        },
      },
      include: { items: { include: { product: { select: { id: true, name: true, image: true, unit: true } } } } },
      })
    })
  }

  async getCustomerOrders(userId: number, businessId: number) {
    const customer = await prisma.customer.findFirst({ where: { userId, businessId } })
    if (!customer) throw new Error('Customer profile not found')
    return prisma.order.findMany({
      where: { customerId: customer.id, businessId },
      include: {
        items: { include: { product: { select: { id: true, name: true, image: true, unit: true } } } },
        payments: { orderBy: { createdAt: 'desc' }, select: { id: true, amount: true, reference: true, status: true, paymentDate: true } },
        business: { select: { name: true, phone: true, email: true, address: true } },
      },
      orderBy: { createdAt: 'desc' },
    })
  }

  async getSellerOrders(businessId: number) {
    return prisma.order.findMany({
      where: { businessId, orderNumber: { startsWith: 'WEB-' } },
      include: {
        customer: { select: { id: true, fullName: true, email: true, phone: true } },
        items: { include: { product: { select: { id: true, name: true, image: true, unit: true } } } },
        payments: { orderBy: { createdAt: 'desc' } },
      },
      orderBy: { createdAt: 'desc' },
    })
  }

  async requestPayment(sellerUserId: number, businessId: number, orderId: number, paymentInstructions: string) {
    return prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id: orderId, businessId, orderNumber: { startsWith: 'WEB-' } },
        include: { items: true },
      })
      if (!order) throw new Error('Customer order not found')
      if (order.orderStatus !== 'pending') throw new Error('Only pending orders can be approved for payment')

      for (const item of order.items) {
        const inventory = await tx.inventory.findUnique({
          where: { branchId_productId: { branchId: order.branchId, productId: item.productId } },
        })
        if (!inventory || inventory.quantity < item.quantity) {
          throw new Error(`Insufficient branch stock for product ${item.productId}`)
        }
        const inventoryUpdate = await tx.inventory.updateMany({
          where: {
            branchId: order.branchId,
            productId: item.productId,
            quantity: { gte: item.quantity },
          },
          data: { quantity: { decrement: item.quantity } },
        })
        const productUpdate = await tx.product.updateMany({
          where: { id: item.productId, businessId, currentStock: { gte: item.quantity } },
          data: { currentStock: { decrement: item.quantity } },
        })
        if (inventoryUpdate.count !== 1 || productUpdate.count !== 1) {
          throw new Error(`Stock changed while approving product ${item.productId}; refresh and retry`)
        }
        await tx.stockMovement.create({
          data: {
            businessId,
            branchId: order.branchId,
            productId: item.productId,
            movementType: 'out',
            quantity: -item.quantity,
            previousStock: inventory.quantity,
            newStock: inventory.quantity - item.quantity,
            referenceType: 'WEB_ORDER_RESERVATION',
            referenceId: order.id,
            notes: `Stock reserved for customer order ${order.orderNumber}`,
            createdBy: sellerUserId,
          },
        })
      }

      return tx.order.update({
        where: { id: orderId },
        data: {
          orderStatus: 'confirmed',
          paymentRequestedAt: new Date(),
          paymentInstructions: paymentInstructions.trim(),
          stockReserved: true,
        },
      })
    })
  }

  async submitPayment(userId: number, businessId: number, orderId: number, reference: string) {
    const customer = await prisma.customer.findFirst({ where: { userId, businessId } })
    if (!customer) throw new Error('Customer profile not found')
    const order = await prisma.order.findFirst({ where: { id: orderId, businessId, customerId: customer.id } })
    if (!order || !order.paymentRequestedAt || order.orderStatus !== 'confirmed') {
      throw new Error('Payment is not yet enabled for this order')
    }
    if (order.paymentStatus === 'paid') throw new Error('This order is already paid')
    const normalizedReference = reference.trim().toUpperCase()
    if (await prisma.payment.findFirst({ where: { businessId, reference: normalizedReference } })) {
      throw new Error('This payment reference has already been submitted')
    }
    return prisma.payment.create({
      data: {
        businessId,
        branchId: order.branchId,
        paymentNumber: `WEB-PAY-${randomUUID().slice(0, 12).toUpperCase()}`,
        orderId,
        customerId: customer.id,
        paymentDate: new Date(),
        amount: order.totalAmount,
        paymentMethod: 'mobile_money',
        reference: normalizedReference,
        status: 'pending',
        notes: 'Customer-submitted MPESA reference awaiting seller verification',
        createdBy: userId,
      },
    })
  }

  async verifyPayment(businessId: number, orderId: number, paymentId: number, approved: boolean) {
    return prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({ where: { id: orderId, businessId } })
      if (!order || order.orderStatus !== 'confirmed' || !order.stockReserved) {
        throw new Error('The order is no longer awaiting payment')
      }
      const payment = await tx.payment.findFirst({ where: { id: paymentId, orderId, businessId, status: 'pending' } })
      if (!payment) throw new Error('Pending payment submission not found')
      const updatedPayment = await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: approved ? 'successful' : 'failed',
          notes: approved ? 'MPESA payment verified by seller' : 'MPESA payment could not be verified',
        },
      })
      if (approved) {
        await tx.order.update({ where: { id: orderId }, data: { paymentStatus: 'paid', orderStatus: 'processing' } })
      }
      return updatedPayment
    })
  }

  async markShipped(businessId: number, orderId: number) {
    const order = await prisma.order.findFirst({ where: { id: orderId, businessId, orderNumber: { startsWith: 'WEB-' } } })
    if (!order) throw new Error('Customer order not found')
    if (order.paymentStatus !== 'paid') throw new Error('A customer order must be paid before delivery')
    if (order.orderStatus !== 'processing') throw new Error('Only processing orders can be marked shipped')
    return prisma.order.update({
      where: { id: orderId },
      data: { orderStatus: 'shipped', shippedAt: new Date() },
    })
  }

  async markDelivered(businessId: number, orderId: number) {
    const order = await prisma.order.findFirst({ where: { id: orderId, businessId, orderNumber: { startsWith: 'WEB-' } } })
    if (!order) throw new Error('Customer order not found')
    if (order.paymentStatus !== 'paid') throw new Error('A customer order must be paid before delivery')
    if (order.orderStatus !== 'shipped') throw new Error('Only shipped orders can be marked delivered')
    return prisma.order.update({
      where: { id: orderId },
      data: { orderStatus: 'completed', deliveredAt: new Date(), stockReserved: false },
    })
  }

  async cancelSellerOrder(sellerUserId: number, businessId: number, orderId: number) {
    return prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id: orderId, businessId, orderNumber: { startsWith: 'WEB-' } },
        include: { items: true },
      })
      if (!order) throw new Error('Customer order not found')
      if (!['pending', 'confirmed'].includes(order.orderStatus)) {
        throw new Error('Only pending or confirmed orders can be cancelled')
      }
      if (await tx.payment.findFirst({ where: { orderId, status: 'pending' } })) {
        throw new Error('Reject the pending payment reference before cancelling this order')
      }

      if (order.stockReserved) {
        for (const item of order.items) {
          const inventory = await tx.inventory.findUnique({
            where: { branchId_productId: { branchId: order.branchId, productId: item.productId } },
          })
          if (!inventory) throw new Error(`Inventory record not found for product ${item.productId}`)
          await tx.inventory.update({
            where: { branchId_productId: { branchId: order.branchId, productId: item.productId } },
            data: { quantity: { increment: item.quantity } },
          })
          await tx.product.update({
            where: { id: item.productId },
            data: { currentStock: { increment: item.quantity } },
          })
          await tx.stockMovement.create({
            data: {
              businessId,
              branchId: order.branchId,
              productId: item.productId,
              movementType: 'in',
              quantity: item.quantity,
              previousStock: inventory.quantity,
              newStock: inventory.quantity + item.quantity,
              referenceType: 'WEB_ORDER_CANCELLATION',
              referenceId: order.id,
              notes: `Reserved stock released for cancelled order ${order.orderNumber}`,
              createdBy: sellerUserId,
            },
          })
        }
      }

      return tx.order.update({
        where: { id: orderId },
        data: { orderStatus: 'cancelled', stockReserved: false },
      })
    })
  }
}

export const storefrontService = new StorefrontService()
