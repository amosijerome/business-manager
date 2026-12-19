import prisma from '../config/database'
import { Prisma } from '@prisma/client'
import { getBooleanSetting } from './settings.service'

/**
 * Purchase Order Service
 * Handles business logic for purchasing and procurement
 */

interface PurchaseOrderItem {
  productId: number
  quantity: number
  unitPrice: number
}

interface CreatePurchaseOrderData {
  supplierId: number
  orderDate?: string | Date
  expectedDate?: string | Date
  notes?: string
  items: PurchaseOrderItem[]
}

interface UpdatePurchaseOrderData {
  supplierId?: number
  orderDate?: string | Date
  expectedDate?: string | Date
  notes?: string
  status?: 'draft' | 'sent' | 'partial' | 'received' | 'cancelled'
  items?: PurchaseOrderItem[]
}

interface ReceiveItem {
  itemId: number
  receivedQty: number
}

interface PurchaseRequisitionItemInput {
  productId: number
  quantity: number
  notes?: string | null
}

interface CreatePurchaseRequisitionData {
  requestedBy?: number
  requiredDate?: string | Date
  notes?: string
  items: PurchaseRequisitionItemInput[]
}

interface SupplierQuoteItemInput {
  productId: number
  quantity: number
  unitPrice: number
  notes?: string | null
}

interface CreateSupplierQuoteData {
  quoteDate?: string | Date
  validUntil?: string | Date
  notes?: string
  items: SupplierQuoteItemInput[]
}

/**
 * Generate unique purchase order number
 * Format: PO-{BRANCH}-{YYMM}-{0001}
 */
async function generatePONumber(branchId: number): Promise<string> {
  const now = new Date()
  const year = now.getFullYear().toString().slice(-2)
  const month = (now.getMonth() + 1).toString().padStart(2, '0')
  const prefix = `PO-BR${branchId}-${year}${month}`

  const lastPO = await prisma.purchaseOrder.findFirst({
    where: {
      poNumber: {
        startsWith: prefix,
      },
    },
    orderBy: {
      id: 'desc',
    },
  })

  let sequence = 1
  if (lastPO) {
    const lastSequence = lastPO.poNumber.split('-').pop()
    sequence = parseInt(lastSequence || '0') + 1
  }

  return `${prefix}-${sequence.toString().padStart(4, '0')}`
}

async function generateRequisitionNumber(branchId: number): Promise<string> {
  const now = new Date()
  const year = now.getFullYear().toString().slice(-2)
  const month = (now.getMonth() + 1).toString().padStart(2, '0')
  const prefix = `PR-BR${branchId}-${year}${month}`

  const lastRequisition = await prisma.purchaseRequisition.findFirst({
    where: {
      requisitionNumber: {
        startsWith: prefix,
      },
    },
    orderBy: {
      id: 'desc',
    },
  })

  let sequence = 1
  if (lastRequisition) {
    const lastSequence = lastRequisition.requisitionNumber.split('-').pop()
    sequence = parseInt(lastSequence || '0') + 1
  }

  return `${prefix}-${sequence.toString().padStart(4, '0')}`
}

/**
 * Create a new purchase order
 */
export async function createPurchaseOrder(
  businessId: number,
  branchId: number,
  userId: number,
  data: CreatePurchaseOrderData
) {
  const { supplierId, orderDate, expectedDate, notes, items } = data
  const approvalRequired = await getBooleanSetting(businessId, 'purchase.approval_required', false)

  if (!items || items.length === 0) {
    throw new Error('At least one item is required')
  }

  const seenProductIds = new Set<number>()
  for (const item of items) {
    if (!item.productId || item.productId <= 0) {
      throw new Error('Each purchase order item must include a valid product ID')
    }
    if (item.quantity <= 0 || item.unitPrice <= 0) {
      throw new Error('Purchase order item quantity and unit price must be positive')
    }
    if (seenProductIds.has(item.productId)) {
      throw new Error('Purchase order cannot include the same product more than once')
    }
    seenProductIds.add(item.productId)
  }

  // Verify supplier exists and belongs to business
  const supplier = await prisma.supplier.findFirst({
    where: {
      id: supplierId,
      businessId,
    },
  })

  if (!supplier) {
    throw new Error('Supplier not found')
  }

  // Verify all products exist and belong to business
  const productIds = items.map((item) => item.productId)
  const products = await prisma.product.findMany({
    where: {
      id: { in: productIds },
      businessId,
    },
  })

  if (products.length !== productIds.length) {
    throw new Error('One or more products not found')
  }

  // Calculate total amount
  const totalAmount = items.reduce(
    (sum, item) => sum + item.quantity * item.unitPrice,
    0
  )

  // Generate PO number
  const poNumber = await generatePONumber(branchId)

  // Create purchase order with items
  const purchaseOrder = await prisma.purchaseOrder.create({
    data: {
      businessId,
      branchId,
      poNumber,
      supplierId,
      orderDate: orderDate ? new Date(orderDate) : new Date(),
      expectedDate: expectedDate ? new Date(expectedDate) : null,
      totalAmount,
      status: 'draft',
      approvalStatus: approvalRequired ? 'pending' : 'approved',
      notes,
      createdBy: userId,
      items: {
        create: items.map((item) => ({
          businessId,
          productId: item.productId,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          totalPrice: item.quantity * item.unitPrice,
        })),
      },
    },
    include: {
      supplier: true,
      items: {
        include: {
          product: true,
        },
      },
      user: {
        select: {
          id: true,
          fullName: true,
          email: true,
        },
      },
    },
  })

  return purchaseOrder
}

/**
 * Get purchase order by ID
 */
export async function createPurchaseRequisition(
  businessId: number,
  branchId: number,
  userId: number,
  data: CreatePurchaseRequisitionData
) {
  const { requestedBy = userId, requiredDate, notes, items } = data

  if (!items || items.length === 0) {
    throw new Error('At least one requisition item is required')
  }

  const seenProductIds = new Set<number>()
  for (const item of items) {
    if (!item.productId || item.productId <= 0) {
      throw new Error('Each requisition item must include a valid product ID')
    }
    if (item.quantity <= 0) {
      throw new Error('Requisition item quantity must be positive')
    }
    if (seenProductIds.has(item.productId)) {
      throw new Error('Requisition cannot include the same product more than once')
    }
    seenProductIds.add(item.productId)
  }

  const requestor = await prisma.user.findFirst({
    where: { id: requestedBy, businessId },
  })

  if (!requestor) {
    throw new Error('Requested by user not found')
  }

  const productIds = items.map((item) => item.productId)
  const products = await prisma.product.findMany({
    where: {
      id: { in: productIds },
      businessId,
    },
  })

  if (products.length !== productIds.length) {
    throw new Error('One or more products not found')
  }

  const requisitionNumber = await generateRequisitionNumber(branchId)

  const requisition = await prisma.purchaseRequisition.create({
    data: {
      businessId,
      branchId,
      requisitionNumber,
      requestedBy: requestedBy,
      requiredDate: requiredDate ? new Date(requiredDate) : null,
      status: 'pending',
      notes,
      items: {
        create: items.map((item) => ({
          businessId,
          productId: item.productId,
          quantity: item.quantity,
          notes: item.notes ?? null,
        })),
      },
    },
    include: {
      user: {
        select: { id: true, fullName: true, email: true },
      },
      items: {
        include: {
          product: true,
        },
      },
    },
  })

  return requisition
}

export async function listPurchaseRequisitions(
  businessId: number,
  branchId: number | undefined,
  page: number,
  limit: number,
  filters: {
    status?: string
    search?: string
  }
) {
  const skip = (page - 1) * limit

  const where: Prisma.PurchaseRequisitionWhereInput = {
    businessId,
    ...(branchId && { branchId }),
    ...(filters.status && { status: filters.status as any }),
    ...(filters.search && {
      OR: [
        { requisitionNumber: { contains: filters.search } },
        { notes: { contains: filters.search } },
        { user: { fullName: { contains: filters.search } } },
      ],
    }),
  }

  const [requisitions, total] = await Promise.all([
    prisma.purchaseRequisition.findMany({
      where,
      include: {
        user: { select: { id: true, fullName: true, email: true } },
        items: { include: { product: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.purchaseRequisition.count({ where }),
  ])

  return {
    data: requisitions,
    pagination: {
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    },
  }
}

export async function getPurchaseRequisitionById(id: number, businessId: number) {
  const requisition = await prisma.purchaseRequisition.findFirst({
    where: {
      id,
      businessId,
    },
    include: {
      user: { select: { id: true, fullName: true, email: true } },
      approver: { select: { id: true, fullName: true, email: true } },
      items: {
        include: {
          product: true,
        },
      },
    },
  })

  if (!requisition) {
    throw new Error('Purchase requisition not found')
  }

  return requisition
}

export async function approvePurchaseRequisition(
  id: number,
  businessId: number,
  userId: number,
  notes?: string | null
) {
  const requisition = await prisma.purchaseRequisition.findFirst({
    where: { id, businessId },
  })

  if (!requisition) {
    throw new Error('Purchase requisition not found')
  }

  if (requisition.status !== 'pending') {
    throw new Error('Only pending purchase requisitions can be approved')
  }

  const updated = await prisma.purchaseRequisition.update({
    where: { id },
    data: {
      status: 'approved',
      approvedBy: userId,
      approvedAt: new Date(),
      notes: notes ? (requisition.notes ? `${requisition.notes}\n\nApproval: ${notes}` : `Approval: ${notes}`) : requisition.notes,
    },
    include: {
      user: { select: { id: true, fullName: true, email: true } },
      approver: { select: { id: true, fullName: true, email: true } },
      items: { include: { product: true } },
    },
  })

  return updated
}

export async function rejectPurchaseRequisition(
  id: number,
  businessId: number,
  userId: number,
  reason: string
) {
  const requisition = await prisma.purchaseRequisition.findFirst({
    where: { id, businessId },
  })

  if (!requisition) {
    throw new Error('Purchase requisition not found')
  }

  if (requisition.status !== 'pending') {
    throw new Error('Only pending purchase requisitions can be rejected')
  }

  const updated = await prisma.purchaseRequisition.update({
    where: { id },
    data: {
      status: 'rejected',
      approvedBy: userId,
      approvedAt: new Date(),
      notes: requisition.notes ? `${requisition.notes}\n\nRejection: ${reason}` : `Rejection: ${reason}`,
    },
    include: {
      user: { select: { id: true, fullName: true, email: true } },
      approver: { select: { id: true, fullName: true, email: true } },
      items: { include: { product: true } },
    },
  })

  return updated
}

export async function createSupplierQuote(
  businessId: number,
  branchId: number,
  requisitionId: number,
  supplierId: number,
  data: CreateSupplierQuoteData
) {
  const requisition = await prisma.purchaseRequisition.findFirst({
    where: { id: requisitionId, businessId },
    include: {
      items: true,
    },
  })

  if (!requisition) {
    throw new Error('Purchase requisition not found')
  }

  const supplier = await prisma.supplier.findFirst({
    where: {
      id: supplierId,
      businessId,
    },
  })

  if (!supplier) {
    throw new Error('Supplier not found')
  }

  const items = data.items ?? []
  if (items.length === 0) {
    throw new Error('At least one quote item is required')
  }

  const productIds = items.map((item) => item.productId)
  const products = await prisma.product.findMany({
    where: {
      id: { in: productIds },
      businessId,
    },
  })

  if (products.length !== productIds.length) {
    throw new Error('One or more products in the quote were not found')
  }

  const requisitionProductIds = requisition.items.map((item) => item.productId)
  const invalidProductIds = items.filter((item) => !requisitionProductIds.includes(item.productId))
  if (invalidProductIds.length > 0) {
    throw new Error('Quote items must match the requisition products')
  }

  const subtotal = items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)
  const quoteNumber = `SQ-${branchId}-${new Date().getFullYear().toString().slice(-2)}${(new Date().getMonth() + 1).toString().padStart(2, '0')}-${Date.now().toString().slice(-4)}`

  const supplierQuote = await prisma.supplierQuote.create({
    data: {
      businessId,
      branchId,
      requisitionId,
      supplierId,
      quoteNumber,
      quoteDate: data.quoteDate ? new Date(data.quoteDate) : new Date(),
      validUntil: data.validUntil ? new Date(data.validUntil) : null,
      subtotal: subtotal,
      totalAmount: subtotal,
      status: 'submitted',
      notes: data.notes,
      createdBy: requisition.requestedBy,
      items: {
        create: items.map((item) => ({
          businessId,
          productId: item.productId,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          totalPrice: item.quantity * item.unitPrice,
          notes: item.notes ?? null,
        })),
      },
    },
    include: {
      supplier: { select: { id: true, name: true, email: true } },
      items: { include: { product: { select: { id: true, name: true, sku: true } } } },
    },
  })

  return supplierQuote
}

export async function compareSupplierQuotes(requisitionId: number, businessId: number) {
  const requisition = await prisma.purchaseRequisition.findFirst({
    where: { id: requisitionId, businessId },
    include: {
      items: true,
    },
  })

  if (!requisition) {
    throw new Error('Purchase requisition not found')
  }

  const quotes = await prisma.supplierQuote.findMany({
    where: {
      businessId,
      requisitionId,
    },
    include: {
      supplier: { select: { id: true, name: true, email: true } },
      items: {
        include: {
          product: { select: { id: true, name: true, sku: true } },
        },
      },
    },
  })

  const sortedQuotes = [...quotes].sort(
    (left, right) => Number(left.totalAmount) - Number(right.totalAmount)
  )

  if (sortedQuotes.length === 0) {
    return {
      requisitionId,
      rankings: [],
      bestQuote: null,
    }
  }

  const rankings = sortedQuotes.map((quote: (typeof sortedQuotes)[number], index: number) => ({
    rank: index + 1,
    ...quote,
  }))

  return {
    requisitionId,
    rankings,
    bestQuote: rankings[0],
  }
}

export async function getPurchaseOrderById(id: number, businessId: number) {
  const purchaseOrder = await prisma.purchaseOrder.findFirst({
    where: {
      id,
      businessId,
    },
    include: {
      supplier: true,
      branch: true,
      items: {
        include: {
          product: true,
        },
      },
      user: {
        select: {
          id: true,
          fullName: true,
          email: true,
        },
      },
    },
  })

  if (!purchaseOrder) {
    throw new Error('Purchase order not found')
  }

  return purchaseOrder
}

/**
 * List purchase orders with pagination and filters
 */
export async function listPurchaseOrders(
  businessId: number,
  branchId: number | undefined,
  page: number,
  limit: number,
  filters: {
    supplierId?: number
    status?: string
    search?: string
  }
) {
  const skip = (page - 1) * limit

  const where: Prisma.PurchaseOrderWhereInput = {
    businessId,
    ...(branchId && { branchId }),
    ...(filters.supplierId && { supplierId: filters.supplierId }),
    ...(filters.status && { status: filters.status as any }),
    ...(filters.search && {
      OR: [
        { poNumber: { contains: filters.search } },
        { notes: { contains: filters.search } },
        {
          supplier: {
            name: { contains: filters.search },
          },
        },
      ],
    }),
  }

  const [purchaseOrders, total] = await Promise.all([
    prisma.purchaseOrder.findMany({
      where,
      include: {
        supplier: true,
        branch: true,
        items: {
          include: {
            product: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
      skip,
      take: limit,
    }),
    prisma.purchaseOrder.count({ where }),
  ])

  return {
    data: purchaseOrders,
    pagination: {
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    },
  }
}

/**
 * Update purchase order
 */
export async function updatePurchaseOrder(
  id: number,
  businessId: number,
  data: UpdatePurchaseOrderData
) {
  // Verify purchase order exists
  const existingPO = await prisma.purchaseOrder.findFirst({
    where: {
      id,
      businessId,
    },
    include: {
      items: true,
    },
  })

  if (!existingPO) {
    throw new Error('Purchase order not found')
  }

  // Only draft purchase orders can be edited
  if (existingPO.status !== 'draft' && data.items) {
    throw new Error('Cannot modify items of non-draft purchase order')
  }

  const updateData: any = {}

  if (data.supplierId !== undefined) {
    // Verify supplier exists
    const supplier = await prisma.supplier.findFirst({
      where: {
        id: data.supplierId,
        businessId,
      },
    })
    if (!supplier) {
      throw new Error('Supplier not found')
    }
    updateData.supplierId = data.supplierId
  }

  if (data.orderDate !== undefined) {
    updateData.orderDate = new Date(data.orderDate)
  }

  if (data.expectedDate !== undefined) {
    updateData.expectedDate = new Date(data.expectedDate)
  }

  if (data.notes !== undefined) {
    updateData.notes = data.notes
  }

  if (data.status !== undefined) {
    updateData.status = data.status
  }

  // If items are being updated
  if (data.items && data.items.length > 0) {
    // Verify all products exist
    const productIds = data.items.map((item) => item.productId)
    const products = await prisma.product.findMany({
      where: {
        id: { in: productIds },
        businessId,
      },
    })

    if (products.length !== productIds.length) {
      throw new Error('One or more products not found')
    }

    // Calculate new total
    const totalAmount = data.items.reduce(
      (sum, item) => sum + item.quantity * item.unitPrice,
      0
    )
    updateData.totalAmount = totalAmount

    // Delete existing items and create new ones
    await prisma.purchaseOrderItem.deleteMany({
      where: { purchaseOrderId: id },
    })

    updateData.items = {
      create: data.items.map((item) => ({
        businessId,
        productId: item.productId,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        totalPrice: item.quantity * item.unitPrice,
      })),
    }
  }

  const updatedPO = await prisma.purchaseOrder.update({
    where: { id },
    data: updateData,
    include: {
      supplier: true,
      branch: true,
      items: {
        include: {
          product: true,
        },
      },
      user: {
        select: {
          id: true,
          fullName: true,
          email: true,
        },
      },
    },
  })

  return updatedPO
}

/**
 * Send purchase order to supplier (change status to sent)
 */
export async function sendPurchaseOrder(id: number, businessId: number) {
  const purchaseOrder = await prisma.purchaseOrder.findFirst({
    where: {
      id,
      businessId,
    },
  })

  if (!purchaseOrder) {
    throw new Error('Purchase order not found')
  }

  if (purchaseOrder.status !== 'draft') {
    throw new Error('Only draft purchase orders can be sent')
  }

  const approvalRequired = await getBooleanSetting(businessId, 'purchase.approval_required', false)
  if (approvalRequired && purchaseOrder.approvalStatus !== 'approved') {
    throw new Error('Purchase order requires approval before it can be sent')
  }

  const updatedPO = await prisma.purchaseOrder.update({
    where: { id },
    data: {
      status: 'sent',
      approvalStatus: purchaseOrder.approvalStatus === 'approved' ? 'approved' : 'pending',
    },
    include: {
      supplier: true,
      items: {
        include: {
          product: true,
        },
      },
    },
  })

  return updatedPO
}

export async function approvePurchaseOrder(
  id: number,
  businessId: number,
  userId: number,
  notes?: string | null
) {
  const purchaseOrder = await prisma.purchaseOrder.findFirst({
    where: {
      id,
      businessId,
    },
  })

  if (!purchaseOrder) {
    throw new Error('Purchase order not found')
  }

  if (purchaseOrder.approvalStatus !== 'pending') {
    throw new Error('Only pending purchase orders can be approved')
  }

  const updatedPO = await prisma.purchaseOrder.update({
    where: { id },
    data: {
      approvalStatus: 'approved',
      approvedBy: userId,
      approvedAt: new Date(),
      notes: notes ? (purchaseOrder.notes ? `${purchaseOrder.notes}\n\nApproval: ${notes}` : `Approval: ${notes}`) : purchaseOrder.notes,
    },
    include: {
      supplier: true,
      items: {
        include: {
          product: true,
        },
      },
      approver: {
        select: { id: true, email: true, fullName: true },
      },
    },
  })

  return updatedPO
}

export async function rejectPurchaseOrder(
  id: number,
  businessId: number,
  userId: number,
  reason: string
) {
  const purchaseOrder = await prisma.purchaseOrder.findFirst({
    where: {
      id,
      businessId,
    },
  })

  if (!purchaseOrder) {
    throw new Error('Purchase order not found')
  }

  if (purchaseOrder.approvalStatus !== 'pending') {
    throw new Error('Only pending purchase orders can be rejected')
  }

  const updatedPO = await prisma.purchaseOrder.update({
    where: { id },
    data: {
      approvalStatus: 'rejected',
      approvedBy: userId,
      approvedAt: new Date(),
      notes: purchaseOrder.notes ? `${purchaseOrder.notes}\n\nRejection: ${reason}` : `Rejection: ${reason}`,
    },
    include: {
      supplier: true,
      items: {
        include: {
          product: true,
        },
      },
      approver: {
        select: { id: true, email: true, fullName: true },
      },
    },
  })

  return updatedPO
}

/**
 * Receive purchase order items and update inventory
 */
export async function receivePurchaseOrder(
  id: number,
  businessId: number,
  _branchId: number,
  userId: number,
  receiveData: {
    items: ReceiveItem[]
    receiveDate?: string | Date
  }
) {
  const purchaseOrder = await prisma.purchaseOrder.findFirst({
    where: {
      id,
      businessId,
    },
    include: {
      items: {
        include: {
          product: true,
        },
      },
    },
  })

  if (!purchaseOrder) {
    throw new Error('Purchase order not found')
  }

  if (purchaseOrder.status !== 'sent' && purchaseOrder.status !== 'partial') {
    throw new Error('Only sent or partially received purchase orders can be received')
  }

  // Validate all items belong to this PO
  const poItemIds = purchaseOrder.items.map((item) => item.id)
  const receiveItemIds = receiveData.items.map((item) => item.itemId)
  const invalidItems = receiveItemIds.filter((id) => !poItemIds.includes(id))

  if (invalidItems.length > 0) {
    throw new Error('Invalid purchase order items')
  }

  // Process receiving in a transaction
  const result = await prisma.$transaction(async (tx) => {
    // Update received quantities and inventory
    for (const receiveItem of receiveData.items) {
      const poItem = purchaseOrder.items.find((item) => item.id === receiveItem.itemId)
      if (!poItem) continue

      // Validate received quantity
      const totalReceived = poItem.receivedQty + receiveItem.receivedQty
      if (totalReceived > poItem.quantity) {
        throw new Error(
          `Cannot receive more than ordered quantity for product ${poItem.product.name}`
        )
      }

      // Update purchase order item
      await tx.purchaseOrderItem.update({
        where: { id: receiveItem.itemId },
        data: {
          receivedQty: totalReceived,
        },
      })

      // Update inventory - find or create inventory record
      const existingInventory = await tx.inventory.findFirst({
        where: {
          branchId: purchaseOrder.branchId,
          productId: poItem.productId,
        },
      })

      if (existingInventory) {
        await tx.inventory.update({
          where: { id: existingInventory.id },
          data: {
            quantity: {
              increment: receiveItem.receivedQty,
            },
          },
        })
      } else {
        await tx.inventory.create({
          data: {
            businessId: purchaseOrder.businessId,
            branchId: purchaseOrder.branchId,
            productId: poItem.productId,
            quantity: receiveItem.receivedQty,
          },
        })
      }

      const totalStock = await tx.inventory.aggregate({
        where: { businessId: purchaseOrder.businessId, productId: poItem.productId },
        _sum: { quantity: true },
      })
      await tx.product.updateMany({
        where: { id: poItem.productId, businessId: purchaseOrder.businessId },
        data: { currentStock: totalStock._sum.quantity ?? 0 },
      })

      // Create stock movement record
      await tx.stockMovement.create({
        data: {
          businessId: purchaseOrder.businessId,
          branchId: purchaseOrder.branchId,
          productId: poItem.productId,
          movementType: 'in',
          quantity: receiveItem.receivedQty,
          previousStock: existingInventory?.quantity ?? 0,
          newStock: (existingInventory?.quantity ?? 0) + receiveItem.receivedQty,
          referenceType: 'PURCHASE_ORDER',
          referenceId: purchaseOrder.id,
          notes: `Purchase order ${purchaseOrder.poNumber} received`,
          createdBy: userId,
        },
      })
    }

    // Check if all items are fully received
    const updatedItems = await tx.purchaseOrderItem.findMany({
      where: { purchaseOrderId: id },
    })

    const allReceived = updatedItems.every((item) => item.receivedQty >= item.quantity)
    const anyReceived = updatedItems.some((item) => item.receivedQty > 0)

    const newStatus = allReceived ? 'received' : anyReceived ? 'partial' : 'sent'

    // Update purchase order status
    const updatedPO = await tx.purchaseOrder.update({
      where: { id },
      data: {
        status: newStatus,
      },
      include: {
        supplier: true,
        items: {
          include: {
            product: true,
          },
        },
      },
    })

    return updatedPO
  })

  return result
}

/**
 * Cancel purchase order
 */
export async function cancelPurchaseOrder(id: number, businessId: number) {
  const purchaseOrder = await prisma.purchaseOrder.findFirst({
    where: {
      id,
      businessId,
    },
  })

  if (!purchaseOrder) {
    throw new Error('Purchase order not found')
  }

  if (purchaseOrder.status === 'received') {
    throw new Error('Cannot cancel fully received purchase order')
  }

  if (purchaseOrder.status === 'cancelled') {
    throw new Error('Purchase order is already cancelled')
  }

  const updatedPO = await prisma.purchaseOrder.update({
    where: { id },
    data: {
      status: 'cancelled',
    },
    include: {
      supplier: true,
      items: {
        include: {
          product: true,
        },
      },
    },
  })

  return updatedPO
}

/**
 * Delete purchase order (only draft orders)
 */
export async function deletePurchaseOrder(id: number, businessId: number) {
  const purchaseOrder = await prisma.purchaseOrder.findFirst({
    where: {
      id,
      businessId,
    },
  })

  if (!purchaseOrder) {
    throw new Error('Purchase order not found')
  }

  if (purchaseOrder.status !== 'draft') {
    throw new Error('Only draft purchase orders can be deleted')
  }

  await prisma.purchaseOrder.delete({
    where: { id },
  })

  return { message: 'Purchase order deleted successfully' }
}
