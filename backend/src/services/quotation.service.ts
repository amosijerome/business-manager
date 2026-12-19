import { PrismaClient, Prisma } from '@prisma/client';
import { logger } from '../utils/logger';
import { getPaginationParams } from '../utils/pagination';

const prisma = new PrismaClient();

export class QuotationService {
  /**
   * Generate unique quotation number
   */
  private async generateQuoteNumber(_businessId: number, branchId: number): Promise<string> {
    const date = new Date();
    const year = date.getFullYear().toString().slice(-2);
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    
    const branch = await prisma.branch.findUnique({
      where: { id: branchId },
      select: { code: true },
    });

    const branchCode = branch?.code || 'BR';
    
    const startOfDay = new Date(date.setHours(0, 0, 0, 0));
    const count = await prisma.quotation.count({
      where: {
        branchId,
        createdAt: { gte: startOfDay },
      },
    });

    return `QUO-${branchCode}-${year}${month}-${(count + 1).toString().padStart(4, '0')}`;
  }

  /**
   * Get all quotations with pagination and filtering
   */
  async getAllQuotations(options: {
    page?: number;
    limit?: number;
    search?: string;
    businessId?: number;
    branchId?: number;
    customerId?: number;
    status?: string;
    startDate?: string;
    endDate?: string;
  }) {
    const { skip, take, page } = getPaginationParams(options.page, options.limit);

    const where: any = {};

    if (options.businessId) where.businessId = options.businessId;
    if (options.branchId) where.branchId = options.branchId;
    if (options.customerId) where.customerId = options.customerId;
    if (options.status) where.status = options.status;

    if (options.search) {
      where.OR = [
        { quoteNumber: { contains: options.search } },
        { customer: { fullName: { contains: options.search } } },
        { customer: { companyName: { contains: options.search } } },
      ];
    }

    if (options.startDate || options.endDate) {
      where.quoteDate = {};
      if (options.startDate) where.quoteDate.gte = new Date(options.startDate);
      if (options.endDate) where.quoteDate.lte = new Date(options.endDate);
    }

    const [quotations, total] = await Promise.all([
      prisma.quotation.findMany({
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
      prisma.quotation.count({ where }),
    ]);

    return {
      data: quotations,
      pagination: {
        page,
        limit: take,
        total,
        totalPages: Math.ceil(total / take),
      },
    };
  }

  /**
   * Get quotation by ID
   */
  async getQuotationById(id: number) {
    const quotation = await prisma.quotation.findUnique({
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

    if (!quotation) {
      throw new Error('Quotation not found');
    }

    // Check if expired
    const now = new Date();
    const validUntil = new Date(quotation.validUntil);
    const isExpired = now > validUntil && quotation.status !== 'converted' && quotation.status !== 'accepted';

    return {
      ...quotation,
      isExpired,
    };
  }

  /**
   * Create new quotation
   */
  async createQuotation(
    data: {
      businessId: number;
      branchId: number;
      customerId: number;
      quoteDate: string;
      validUntil: string;
      items: Array<{
        productId: number;
        description?: string | null;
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

    // Generate quote number
    const quoteNumber = await this.generateQuoteNumber(data.businessId, data.branchId);

    // Create quotation in transaction
    const quotation = await prisma.$transaction(async (tx) => {
      const newQuotation = await tx.quotation.create({
        data: {
          businessId: data.businessId,
          branchId: data.branchId,
          quoteNumber,
          customerId: data.customerId,
          quoteDate: new Date(data.quoteDate),
          validUntil: new Date(data.validUntil),
          subtotal: new Prisma.Decimal(subtotal),
          discountPercent: new Prisma.Decimal(data.discountPercent),
          discountAmount: new Prisma.Decimal(data.discountAmount),
          taxAmount: new Prisma.Decimal(data.taxAmount),
          totalAmount: new Prisma.Decimal(totalAmount),
          status: 'draft',
          notes: data.notes,
          createdBy: userId,
        },
        include: {
          business: { select: { id: true, name: true } },
          branch: { select: { id: true, name: true, code: true } },
          customer: { select: { id: true, customerCode: true, fullName: true } },
        },
      });

      // Create quotation items
      for (const item of data.items) {
        await tx.quotationItem.create({
          data: {
            businessId: data.businessId,
            quotationId: newQuotation.id,
            productId: item.productId,
            description: item.description,
            quantity: item.quantity,
            unitPrice: new Prisma.Decimal(item.unitPrice),
            totalPrice: new Prisma.Decimal(item.totalPrice),
          },
        });
      }

      return newQuotation;
    });

    logger.info(`Quotation created: ${quotation.quoteNumber} (ID: ${quotation.id}) - Total: ${totalAmount}`);

    return quotation;
  }

  /**
   * Update quotation
   */
  async updateQuotation(
    id: number,
    data: Partial<{
      validUntil: string;
      discountPercent: number;
      discountAmount: number;
      taxAmount: number;
      status: string;
      notes: string | null;
    }>
  ) {
    const existingQuotation = await prisma.quotation.findUnique({
      where: { id },
      include: { items: true },
    });

    if (!existingQuotation) {
      throw new Error('Quotation not found');
    }

    if (existingQuotation.status === 'converted') {
      throw new Error('Cannot update converted quotation');
    }

    // Recalculate if discount or tax changed
    const updateData: any = { ...data };

    if (data.discountAmount !== undefined || data.taxAmount !== undefined) {
      const subtotal = Number(existingQuotation.subtotal);
      const discountAmount = data.discountAmount !== undefined ? data.discountAmount : Number(existingQuotation.discountAmount);
      const taxAmount = data.taxAmount !== undefined ? data.taxAmount : Number(existingQuotation.taxAmount);
      
      const totalAmount = subtotal - discountAmount + taxAmount;
      updateData.totalAmount = new Prisma.Decimal(totalAmount);
    }

    if (data.validUntil !== undefined) {
      updateData.validUntil = new Date(data.validUntil);
    }

    const quotation = await prisma.quotation.update({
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

    logger.info(`Quotation updated: ${quotation.quoteNumber} (ID: ${quotation.id})`);

    return quotation;
  }

  /**
   * Send quotation
   */
  async sendQuotation(id: number) {
    const quotation = await prisma.quotation.findUnique({
      where: { id },
    });

    if (!quotation) {
      throw new Error('Quotation not found');
    }

    if (quotation.status !== 'draft') {
      throw new Error('Only draft quotations can be sent');
    }

    const updatedQuotation = await prisma.quotation.update({
      where: { id },
      data: { status: 'sent' },
    });

    logger.info(`Quotation sent: ${quotation.quoteNumber} (ID: ${quotation.id})`);

    return updatedQuotation;
  }

  /**
   * Accept quotation
   */
  async acceptQuotation(id: number) {
    const quotation = await prisma.quotation.findUnique({
      where: { id },
    });

    if (!quotation) {
      throw new Error('Quotation not found');
    }

    if (quotation.status !== 'sent') {
      throw new Error('Only sent quotations can be accepted');
    }

    // Check if expired
    if (new Date() > new Date(quotation.validUntil)) {
      throw new Error('Quotation has expired');
    }

    const updatedQuotation = await prisma.quotation.update({
      where: { id },
      data: { status: 'accepted' },
    });

    logger.info(`Quotation accepted: ${quotation.quoteNumber} (ID: ${quotation.id})`);

    return updatedQuotation;
  }

  /**
   * Reject quotation
   */
  async rejectQuotation(id: number, reason: string) {
    const quotation = await prisma.quotation.findUnique({
      where: { id },
    });

    if (!quotation) {
      throw new Error('Quotation not found');
    }

    if (quotation.status !== 'sent') {
      throw new Error('Only sent quotations can be rejected');
    }

    await prisma.quotation.update({
      where: { id },
      data: {
        status: 'rejected',
        notes: quotation.notes ? `${quotation.notes}\n\nRejection reason: ${reason}` : `Rejection reason: ${reason}`,
      },
    });

    logger.info(`Quotation rejected: ${quotation.quoteNumber} (ID: ${quotation.id}) - Reason: ${reason}`);

    return { message: 'Quotation rejected' };
  }

  /**
   * Convert quotation to order
   */
  async convertToOrder(id: number, expectedDate: string | null, userId: number) {
    const quotation = await prisma.quotation.findUnique({
      where: { id },
      include: { items: true },
    });

    if (!quotation) {
      throw new Error('Quotation not found');
    }

    if (quotation.status === 'converted') {
      throw new Error('Quotation already converted to order');
    }

    if (quotation.status !== 'accepted' && quotation.status !== 'sent') {
      throw new Error('Only accepted or sent quotations can be converted to orders');
    }

    // Generate order number
    const date = new Date();
    const year = date.getFullYear().toString().slice(-2);
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    
    const branch = await prisma.branch.findUnique({
      where: { id: quotation.branchId },
      select: { code: true },
    });

    const branchCode = branch?.code || 'BR';
    
    const startOfDay = new Date(date.setHours(0, 0, 0, 0));
    const orderCount = await prisma.order.count({
      where: {
        branchId: quotation.branchId,
        createdAt: { gte: startOfDay },
      },
    });

    const orderNumber = `ORD-${branchCode}-${year}${month}-${(orderCount + 1).toString().padStart(4, '0')}`;

    // Create order from quotation
    const order = await prisma.$transaction(async (tx) => {
      const newOrder = await tx.order.create({
        data: {
          businessId: quotation.businessId,
          branchId: quotation.branchId,
          orderNumber,
          customerId: quotation.customerId,
          orderDate: new Date(),
          expectedDate: expectedDate ? new Date(expectedDate) : null,
          subtotal: quotation.subtotal,
          discountPercent: quotation.discountPercent,
          discountAmount: quotation.discountAmount,
          taxAmount: quotation.taxAmount,
          totalAmount: quotation.totalAmount,
          orderStatus: 'confirmed',
          paymentStatus: 'unpaid',
          notes: `Converted from quotation ${quotation.quoteNumber}`,
          createdBy: userId,
        },
      });

      // Create order items from quotation items
      for (const item of quotation.items) {
        await tx.orderItem.create({
          data: {
            businessId: quotation.businessId,
            orderId: newOrder.id,
            productId: item.productId,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            totalPrice: item.totalPrice,
          },
        });
      }

      // Update quotation status
      await tx.quotation.update({
        where: { id },
        data: { status: 'converted' },
      });

      return newOrder;
    });

    logger.info(`Quotation ${quotation.quoteNumber} converted to order ${order.orderNumber}`);

    return order;
  }
}

export default new QuotationService();
