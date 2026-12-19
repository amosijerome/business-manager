import { PrismaClient, Prisma } from '@prisma/client';
import { logger } from '../utils/logger';
import { getPaginationParams } from '../utils/pagination';

const prisma = new PrismaClient();

export class OrderService {
  /**
   * Generate unique order number
   */
  private async generateOrderNumber(_businessId: number, branchId: number): Promise<string> {
    const date = new Date();
    const year = date.getFullYear().toString().slice(-2);
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    
    const branch = await prisma.branch.findUnique({
      where: { id: branchId },
      select: { code: true },
    });

    const branchCode = branch?.code || 'BR';
    
    const startOfDay = new Date(date.setHours(0, 0, 0, 0));
    const count = await prisma.order.count({
      where: {
        branchId,
        createdAt: { gte: startOfDay },
      },
    });

    return `ORD-${branchCode}-${year}${month}-${(count + 1).toString().padStart(4, '0')}`;
  }

  /**
   * Get all orders with pagination and filtering
   */
  async getAllOrders(options: {
    page?: number;
    limit?: number;
    search?: string;
    businessId?: number;
    branchId?: number;
    customerId?: number;
    orderStatus?: string;
    paymentStatus?: string;
    startDate?: string;
    endDate?: string;
  }) {
    const { skip, take, page } = getPaginationParams(options.page, options.limit);

    const where: any = {};

    if (options.businessId) where.businessId = options.businessId;
    if (options.branchId) where.branchId = options.branchId;
    if (options.customerId) where.customerId = options.customerId;
    if (options.orderStatus) where.orderStatus = options.orderStatus;
    if (options.paymentStatus) where.paymentStatus = options.paymentStatus;

    if (options.search) {
      where.OR = [
        { orderNumber: { contains: options.search } },
        { customer: { fullName: { contains: options.search } } },
        { customer: { companyName: { contains: options.search } } },
      ];
    }

    if (options.startDate || options.endDate) {
      where.orderDate = {};
      if (options.startDate) where.orderDate.gte = new Date(options.startDate);
      if (options.endDate) where.orderDate.lte = new Date(options.endDate);
    }

    const [orders, total] = await Promise.all([
      prisma.order.findMany({
        where,
        skip,
        take,
        include: {
          business: { select: { id: true, name: true } },
          branch: { select: { id: true, name: true, code: true } },
          customer: { select: { id: true, customerCode: true, fullName: true, companyName: true } },
          user: { select: { id: true, fullName: true } },
          _count: { select: { items: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.order.count({ where }),
    ]);

    return {
      data: orders,
      pagination: {
        page,
        limit: take,
        total,
        totalPages: Math.ceil(total / take),
      },
    };
  }

  /**
   * Get order by ID
   */
  async getOrderById(id: number) {
    const order = await prisma.order.findUnique({
      where: { id },
      include: {
        business: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true, code: true } },
        customer: {
          select: {
            id: true,
            customerCode: true,
            fullName: true,
            companyName: true,
            email: true,
            phone: true,
          },
        },
        user: { select: { id: true, fullName: true, email: true } },
        items: {
          include: {
            product: { select: { id: true, sku: true, name: true, unit: true } },
          },
        },
      },
    });

    if (!order) {
      throw new Error('Order not found');
    }

    return order;
  }

  /**
   * Create new order
   */
  async createOrder(
    data: {
      businessId: number;
      branchId: number;
      customerId: number;
      orderDate: string;
      expectedDate?: string | null;
      items: Array<{
        productId: number;
        quantity: number;
        unitPrice: number;
        totalPrice: number;
      }>;
      discountPercent: number;
      discountAmount: number;
      taxAmount: number;
      notes?: string | null;
    },
    userId: number
  ) {
    // Verify branch and customer
    const [branch, customer] = await Promise.all([
      prisma.branch.findFirst({
        where: { id: data.branchId, businessId: data.businessId },
      }),
      prisma.customer.findFirst({
        where: { id: data.customerId, businessId: data.businessId },
      }),
    ]);

    if (!branch) {
      throw new Error('Branch not found or does not belong to this business');
    }

    if (!customer) {
      throw new Error('Customer not found or does not belong to this business');
    }

    // Calculate totals
    const subtotal = data.items.reduce((sum, item) => sum + item.totalPrice, 0);
    const totalAmount = subtotal - data.discountAmount + data.taxAmount;

    // Generate order number
    const orderNumber = await this.generateOrderNumber(data.businessId, data.branchId);

    // Create order in transaction
    const order = await prisma.$transaction(async (tx) => {
      const newOrder = await tx.order.create({
        data: {
          businessId: data.businessId,
          branchId: data.branchId,
          orderNumber,
          customerId: data.customerId,
          orderDate: new Date(data.orderDate),
          expectedDate: data.expectedDate ? new Date(data.expectedDate) : null,
          subtotal: new Prisma.Decimal(subtotal),
          discountPercent: new Prisma.Decimal(data.discountPercent),
          discountAmount: new Prisma.Decimal(data.discountAmount),
          taxAmount: new Prisma.Decimal(data.taxAmount),
          totalAmount: new Prisma.Decimal(totalAmount),
          orderStatus: 'draft',
          paymentStatus: 'unpaid',
          notes: data.notes,
          createdBy: userId,
        },
        include: {
          business: { select: { id: true, name: true } },
          branch: { select: { id: true, name: true, code: true } },
          customer: { select: { id: true, customerCode: true, fullName: true } },
        },
      });

      // Create order items
      for (const item of data.items) {
        await tx.orderItem.create({
          data: {
            businessId: data.businessId,
            orderId: newOrder.id,
            productId: item.productId,
            quantity: item.quantity,
            unitPrice: new Prisma.Decimal(item.unitPrice),
            totalPrice: new Prisma.Decimal(item.totalPrice),
          },
        });
      }

      return newOrder;
    });

    logger.info(`Order created: ${order.orderNumber} (ID: ${order.id}) - Total: ${totalAmount}`);

    return order;
  }

  /**
   * Update order
   */
  async updateOrder(
    id: number,
    data: Partial<{
      expectedDate: string | null;
      discountPercent: number;
      discountAmount: number;
      taxAmount: number;
      orderStatus: string;
      notes: string | null;
    }>
  ) {
    const existingOrder = await prisma.order.findUnique({
      where: { id },
      include: { items: true },
    });

    if (!existingOrder) {
      throw new Error('Order not found');
    }

    if (existingOrder.orderStatus === 'cancelled') {
      throw new Error('Cannot update cancelled order');
    }

    if (existingOrder.orderStatus === 'completed') {
      throw new Error('Cannot update completed order');
    }

    // Recalculate if discount or tax changed
    const updateData: any = { ...data };

    if (data.discountAmount !== undefined || data.taxAmount !== undefined) {
      const subtotal = Number(existingOrder.subtotal);
      const discountAmount = data.discountAmount !== undefined ? data.discountAmount : Number(existingOrder.discountAmount);
      const taxAmount = data.taxAmount !== undefined ? data.taxAmount : Number(existingOrder.taxAmount);
      
      const totalAmount = subtotal - discountAmount + taxAmount;
      updateData.totalAmount = new Prisma.Decimal(totalAmount);
    }

    if (data.expectedDate !== undefined) {
      updateData.expectedDate = data.expectedDate ? new Date(data.expectedDate) : null;
    }

    const order = await prisma.order.update({
      where: { id },
      data: updateData,
      include: {
        business: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true, code: true } },
        customer: { select: { id: true, customerCode: true, fullName: true } },
        items: {
          include: {
            product: { select: { id: true, sku: true, name: true } },
          },
        },
      },
    });

    logger.info(`Order updated: ${order.orderNumber} (ID: ${order.id})`);

    return order;
  }

  /**
   * Confirm order
   */
  async confirmOrder(id: number) {
    const order = await prisma.order.findUnique({
      where: { id },
    });

    if (!order) {
      throw new Error('Order not found');
    }

    if (order.orderStatus !== 'draft' && order.orderStatus !== 'pending') {
      throw new Error('Only draft or pending orders can be confirmed');
    }

    const updatedOrder = await prisma.order.update({
      where: { id },
      data: { orderStatus: 'confirmed' },
    });

    logger.info(`Order confirmed: ${order.orderNumber} (ID: ${order.id})`);

    return updatedOrder;
  }

  /**
   * Complete order
   */
  async completeOrder(id: number) {
    const order = await prisma.order.findUnique({
      where: { id },
    });

    if (!order) {
      throw new Error('Order not found');
    }

    if (order.orderStatus !== 'processing') {
      throw new Error('Only processing orders can be completed');
    }

    const updatedOrder = await prisma.order.update({
      where: { id },
      data: { orderStatus: 'completed' },
    });

    logger.info(`Order completed: ${order.orderNumber} (ID: ${order.id})`);

    return updatedOrder;
  }

  /**
   * Cancel order
   */
  async cancelOrder(id: number, reason: string) {
    const order = await prisma.order.findUnique({
      where: { id },
    });

    if (!order) {
      throw new Error('Order not found');
    }

    if (order.orderStatus === 'cancelled') {
      throw new Error('Order is already cancelled');
    }

    if (order.orderStatus === 'completed') {
      throw new Error('Cannot cancel completed order');
    }

    await prisma.order.update({
      where: { id },
      data: {
        orderStatus: 'cancelled',
        notes: order.notes ? `${order.notes}\n\nCancellation reason: ${reason}` : `Cancellation reason: ${reason}`,
      },
    });

    logger.info(`Order cancelled: ${order.orderNumber} (ID: ${order.id}) - Reason: ${reason}`);

    return { message: 'Order cancelled successfully' };
  }
}

export default new OrderService();
