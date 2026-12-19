import { PrismaClient, Prisma } from '@prisma/client';
import { logger } from '../utils/logger';
import { getPaginationParams } from '../utils/pagination';

const prisma = new PrismaClient();

export class InvoiceService {
  /**
   * Generate unique invoice number
   */
  private async generateInvoiceNumber(_businessId: number, branchId: number): Promise<string> {
    const date = new Date();
    const year = date.getFullYear().toString().slice(-2);
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    
    const branch = await prisma.branch.findUnique({
      where: { id: branchId },
      select: { code: true },
    });

    const branchCode = branch?.code || 'BR';
    const startOfDay = new Date(date.setHours(0, 0, 0, 0));
    const count = await prisma.invoice.count({
      where: { branchId, createdAt: { gte: startOfDay } },
    });

    return `INV-${branchCode}-${year}${month}-${(count + 1).toString().padStart(4, '0')}`;
  }

  /**
   * Get all invoices with pagination and filtering
   */
  async getAllInvoices(options: {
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
        { invoiceNumber: { contains: options.search } },
        { customer: { fullName: { contains: options.search } } },
        { customer: { companyName: { contains: options.search } } },
      ];
    }

    if (options.startDate || options.endDate) {
      where.invoiceDate = {};
      if (options.startDate) where.invoiceDate.gte = new Date(options.startDate);
      if (options.endDate) where.invoiceDate.lte = new Date(options.endDate);
    }

    const [invoices, total] = await Promise.all([
      prisma.invoice.findMany({
        where,
        skip,
        take,
        include: {
          business: { select: { id: true, name: true } },
          branch: { select: { id: true, name: true, code: true } },
          customer: { select: { id: true, customerCode: true, fullName: true, companyName: true } },
          user: { select: { id: true, email: true } },
          _count: { select: { items: true, payments: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.invoice.count({ where }),
    ]);

    // Check for overdue invoices
    const now = new Date();
    const enrichedInvoices = invoices.map(inv => ({
      ...inv,
      isOverdue: new Date(inv.dueDate) < now && inv.status !== 'paid' && inv.status !== 'cancelled',
    }));

    return {
      data: enrichedInvoices,
      pagination: { page, limit: take, total, totalPages: Math.ceil(total / take) },
    };
  }

  /**
   * Get invoice by ID
   */
  async getInvoiceById(id: number) {
    const invoice = await prisma.invoice.findUnique({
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
        order: { select: { id: true, orderNumber: true } },
        sale: { select: { id: true, saleNumber: true } },
        user: { select: { id: true, email: true } },
        items: {
          include: {
            product: { select: { id: true, sku: true, name: true, unit: true } },
          },
        },
        payments: {
          select: {
            id: true,
            paymentNumber: true,
            paymentDate: true,
            amount: true,
            paymentMethod: true,
            status: true,
          },
          orderBy: { paymentDate: 'desc' },
        },
      },
    });

    if (!invoice) {
      throw new Error('Invoice not found');
    }

    const now = new Date();
    return {
      ...invoice,
      isOverdue: new Date(invoice.dueDate) < now && invoice.status !== 'paid' && invoice.status !== 'cancelled',
    };
  }

  /**
   * Create new invoice
   */
  async createInvoice(
    data: {
      businessId: number;
      branchId: number;
      customerId: number;
      orderId?: number | null;
      saleId?: number | null;
      invoiceDate: string;
      dueDate: string;
      items: Array<{
        productId?: number | null;
        description: string;
        quantity: number;
        unitPrice: number;
        totalPrice: number;
      }>;
      discountAmount: number;
      taxAmount: number;
      notes?: string | null;
    },
    userId: number
  ) {
    // Verify branch and customer
    const [branch, customer] = await Promise.all([
      prisma.branch.findFirst({ where: { id: data.branchId, businessId: data.businessId } }),
      prisma.customer.findFirst({ where: { id: data.customerId, businessId: data.businessId } }),
    ]);

    if (!branch) throw new Error('Branch not found or does not belong to this business');
    if (!customer) throw new Error('Customer not found or does not belong to this business');

    // Calculate totals
    const subtotal = data.items.reduce((sum, item) => sum + item.totalPrice, 0);
    const totalAmount = subtotal - data.discountAmount + data.taxAmount;

    // Generate invoice number
    const invoiceNumber = await this.generateInvoiceNumber(data.businessId, data.branchId);

    // Create invoice in transaction
    const invoice = await prisma.$transaction(async (tx) => {
      const newInvoice = await tx.invoice.create({
        data: {
          businessId: data.businessId,
          branchId: data.branchId,
          invoiceNumber,
          customerId: data.customerId,
          orderId: data.orderId,
          saleId: data.saleId,
          invoiceDate: new Date(data.invoiceDate),
          dueDate: new Date(data.dueDate),
          subtotal: new Prisma.Decimal(subtotal),
          discountAmount: new Prisma.Decimal(data.discountAmount),
          taxAmount: new Prisma.Decimal(data.taxAmount),
          totalAmount: new Prisma.Decimal(totalAmount),
          paidAmount: new Prisma.Decimal(0),
          balance: new Prisma.Decimal(totalAmount),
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

      // Create invoice items
      for (const item of data.items) {
        await tx.invoiceItem.create({
          data: {
            businessId: data.businessId,
            invoiceId: newInvoice.id,
            productId: item.productId,
            description: item.description,
            quantity: item.quantity,
            unitPrice: new Prisma.Decimal(item.unitPrice),
            totalPrice: new Prisma.Decimal(item.totalPrice),
          },
        });
      }

      return newInvoice;
    });

    logger.info(`Invoice created: ${invoice.invoiceNumber} (ID: ${invoice.id}) - Total: ${totalAmount}`);
    return invoice;
  }

  /**
   * Update invoice
   */
  async updateInvoice(
    id: number,
    data: Partial<{
      dueDate: string;
      discountAmount: number;
      taxAmount: number;
      status: string;
      notes: string | null;
    }>
  ) {
    const existing = await prisma.invoice.findUnique({ where: { id }, include: { items: true } });
    if (!existing) throw new Error('Invoice not found');
    if (existing.status === 'paid') throw new Error('Cannot update paid invoice');
    if (existing.status === 'cancelled') throw new Error('Cannot update cancelled invoice');

    const updateData: any = { ...data };

    if (data.discountAmount !== undefined || data.taxAmount !== undefined) {
      const subtotal = Number(existing.subtotal);
      const discountAmount = data.discountAmount !== undefined ? data.discountAmount : Number(existing.discountAmount);
      const taxAmount = data.taxAmount !== undefined ? data.taxAmount : Number(existing.taxAmount);
      const totalAmount = subtotal - discountAmount + taxAmount;
      const balance = totalAmount - Number(existing.paidAmount);

      updateData.totalAmount = new Prisma.Decimal(totalAmount);
      updateData.balance = new Prisma.Decimal(balance);
    }

    if (data.dueDate) updateData.dueDate = new Date(data.dueDate);

    const invoice = await prisma.invoice.update({
      where: { id },
      data: updateData,
      include: {
        business: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true } },
        customer: { select: { id: true, customerCode: true, fullName: true } },
        items: { include: { product: { select: { id: true, sku: true, name: true } } } },
      },
    });

    logger.info(`Invoice updated: ${invoice.invoiceNumber} (ID: ${invoice.id})`);
    return invoice;
  }

  /**
   * Send invoice
   */
  async sendInvoice(id: number) {
    const invoice = await prisma.invoice.findUnique({ where: { id } });
    if (!invoice) throw new Error('Invoice not found');
    if (invoice.status !== 'draft') throw new Error('Only draft invoices can be sent');

    const updated = await prisma.invoice.update({
      where: { id },
      data: { status: 'sent' },
    });

    logger.info(`Invoice sent: ${invoice.invoiceNumber} (ID: ${invoice.id})`);
    return updated;
  }

  /**
   * Cancel invoice
   */
  async cancelInvoice(id: number, reason: string) {
    const invoice = await prisma.invoice.findUnique({ where: { id } });
    if (!invoice) throw new Error('Invoice not found');
    if (invoice.status === 'paid') throw new Error('Cannot cancel paid invoice');
    if (invoice.status === 'cancelled') throw new Error('Invoice already cancelled');
    if (Number(invoice.paidAmount) > 0) throw new Error('Cannot cancel invoice with payments');

    await prisma.invoice.update({
      where: { id },
      data: {
        status: 'cancelled',
        notes: invoice.notes ? `${invoice.notes}\n\nCancelled: ${reason}` : `Cancelled: ${reason}`,
      },
    });

    logger.info(`Invoice cancelled: ${invoice.invoiceNumber} - ${reason}`);
    return { message: 'Invoice cancelled successfully' };
  }

  /**
   * Get overdue invoices
   */
  async getOverdueInvoices(businessId: number, branchId?: number) {
    const where: any = {
      businessId,
      status: { in: ['sent', 'partial'] },
      dueDate: { lt: new Date() },
    };

    if (branchId) where.branchId = branchId;

    const invoices = await prisma.invoice.findMany({
      where,
      include: {
        customer: { select: { id: true, customerCode: true, fullName: true, email: true } },
      },
      orderBy: { dueDate: 'asc' },
    });

    return invoices.map(inv => ({
      ...inv,
      daysOverdue: Math.floor((Date.now() - new Date(inv.dueDate).getTime()) / (1000 * 60 * 60 * 24)),
    }));
  }
}

export default new InvoiceService();
