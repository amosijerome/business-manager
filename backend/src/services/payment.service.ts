import { PrismaClient, Prisma } from '@prisma/client';
import { logger } from '../utils/logger';
import { getPaginationParams } from '../utils/pagination';

const prisma = new PrismaClient();

export class PaymentService {
  /**
   * Generate unique payment number
   */
  private async generatePaymentNumber(_businessId: number, branchId: number): Promise<string> {
    const date = new Date();
    const year = date.getFullYear().toString().slice(-2);
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    
    const branch = await prisma.branch.findUnique({
      where: { id: branchId },
      select: { code: true },
    });

    const branchCode = branch?.code || 'BR';
    const startOfDay = new Date(date.setHours(0, 0, 0, 0));
    const count = await prisma.payment.count({
      where: { branchId, createdAt: { gte: startOfDay } },
    });

    return `PAY-${branchCode}-${year}${month}-${(count + 1).toString().padStart(4, '0')}`;
  }

  /**
   * Get all payments with pagination and filtering
   */
  async getAllPayments(options: {
    page?: number;
    limit?: number;
    businessId?: number;
    branchId?: number;
    invoiceId?: number;
    customerId?: number;
    paymentMethod?: string;
    status?: string;
    startDate?: string;
    endDate?: string;
  }) {
    const { skip, take, page } = getPaginationParams(options.page, options.limit);

    const where: any = {};
    if (options.businessId) where.businessId = options.businessId;
    if (options.branchId) where.branchId = options.branchId;
    if (options.invoiceId) where.invoiceId = options.invoiceId;
    if (options.customerId) where.customerId = options.customerId;
    if (options.paymentMethod) where.paymentMethod = options.paymentMethod;
    if (options.status) where.status = options.status;

    if (options.startDate || options.endDate) {
      where.paymentDate = {};
      if (options.startDate) where.paymentDate.gte = new Date(options.startDate);
      if (options.endDate) where.paymentDate.lte = new Date(options.endDate);
    }

    const [payments, total] = await Promise.all([
      prisma.payment.findMany({
        where,
        skip,
        take,
        include: {
          business: { select: { id: true, name: true } },
          branch: { select: { id: true, name: true, code: true } },
          invoice: { select: { id: true, invoiceNumber: true, totalAmount: true } },
          customer: { select: { id: true, customerCode: true, fullName: true, companyName: true } },
          user: { select: { id: true, email: true } },
        },
        orderBy: { paymentDate: 'desc' },
      }),
      prisma.payment.count({ where }),
    ]);

    return {
      data: payments,
      pagination: { page, limit: take, total, totalPages: Math.ceil(total / take) },
    };
  }

  /**
   * Get payment by ID
   */
  async getPaymentById(id: number) {
    const payment = await prisma.payment.findUnique({
      where: { id },
      include: {
        business: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true, code: true } },
        invoice: {
          select: {
            id: true,
            invoiceNumber: true,
            totalAmount: true,
            paidAmount: true,
            balance: true,
            status: true,
          },
        },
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
        user: { select: { id: true, email: true } },
      },
    });

    if (!payment) {
      throw new Error('Payment not found');
    }

    return payment;
  }

  /**
   * Create new payment
   */
  async createPayment(
    data: {
      businessId: number;
      branchId: number;
      invoiceId?: number | null;
      customerId?: number | null;
      paymentDate: string;
      amount: number;
      paymentMethod: string;
      reference?: string | null;
      notes?: string | null;
    },
    userId: number
  ) {
    // Verify branch
    const branch = await prisma.branch.findFirst({
      where: { id: data.branchId, businessId: data.businessId },
    });
    if (!branch) throw new Error('Branch not found or does not belong to this business');

    // If invoice provided, verify and check balance
    let invoice = null;
    if (data.invoiceId) {
      invoice = await prisma.invoice.findFirst({
        where: { id: data.invoiceId, businessId: data.businessId },
      });
      if (!invoice) throw new Error('Invoice not found or does not belong to this business');
      if (invoice.status === 'cancelled') throw new Error('Cannot apply payment to cancelled invoice');
      if (Number(invoice.balance) <= 0) throw new Error('Invoice is already fully paid');
      if (data.amount > Number(invoice.balance)) {
        throw new Error(`Payment amount exceeds invoice balance of ${invoice.balance}`);
      }
    }

    // If customer provided, verify
    let customer = null;
    if (data.customerId) {
      customer = await prisma.customer.findFirst({
        where: { id: data.customerId, businessId: data.businessId },
      });
      if (!customer) throw new Error('Customer not found or does not belong to this business');
    }

    // Use invoice customer if not provided
    const finalCustomerId = data.customerId || invoice?.customerId || null;

    // Generate payment number
    const paymentNumber = await this.generatePaymentNumber(data.businessId, data.branchId);

    // Create payment and update invoice in transaction
    const payment = await prisma.$transaction(async (tx) => {
      const newPayment = await tx.payment.create({
        data: {
          businessId: data.businessId,
          branchId: data.branchId,
          paymentNumber,
          invoiceId: data.invoiceId,
          customerId: finalCustomerId,
          paymentDate: new Date(data.paymentDate),
          amount: new Prisma.Decimal(data.amount),
          paymentMethod: data.paymentMethod as any,
          reference: data.reference,
          status: 'successful',
          notes: data.notes,
          createdBy: userId,
        },
        include: {
          business: { select: { id: true, name: true } },
          branch: { select: { id: true, name: true, code: true } },
          invoice: { select: { id: true, invoiceNumber: true } },
          customer: { select: { id: true, customerCode: true, fullName: true } },
        },
      });

      // Update invoice if provided
      if (invoice) {
        const newPaidAmount = Number(invoice.paidAmount) + data.amount;
        const newBalance = Number(invoice.totalAmount) - newPaidAmount;
        
        let newStatus = invoice.status;
        if (newBalance <= 0) {
          newStatus = 'paid';
        } else if (newPaidAmount > 0) {
          newStatus = 'partial';
        }

        await tx.invoice.update({
          where: { id: invoice.id },
          data: {
            paidAmount: new Prisma.Decimal(newPaidAmount),
            balance: new Prisma.Decimal(Math.max(0, newBalance)),
            status: newStatus,
          },
        });

        logger.info(
          `Invoice updated: ${invoice.invoiceNumber} - Paid: ${newPaidAmount}, Balance: ${newBalance}, Status: ${newStatus}`
        );
      }

      // Update customer balance if customer exists
      if (finalCustomerId) {
        await tx.customer.update({
          where: { id: finalCustomerId },
          data: {
            balance: {
              decrement: new Prisma.Decimal(data.amount),
            },
          },
        });
      }

      return newPayment;
    });

    logger.info(
      `Payment created: ${payment.paymentNumber} (ID: ${payment.id}) - Amount: ${data.amount}, Method: ${data.paymentMethod}`
    );
    return payment;
  }

  /**
   * Update payment status
   */
  async updatePayment(
    id: number,
    data: {
      status?: 'pending' | 'successful' | 'failed' | 'cancelled';
      notes?: string | null;
    }
  ) {
    const existing = await prisma.payment.findUnique({ where: { id } });
    if (!existing) throw new Error('Payment not found');
    if (existing.status === 'successful') throw new Error('Cannot update completed payment');

    const updateData: any = {};
    if (data.status) updateData.status = data.status;
    if (data.notes !== undefined) updateData.notes = data.notes;

    const payment = await prisma.payment.update({
      where: { id },
      data: updateData,
      include: {
        business: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true } },
        invoice: { select: { id: true, invoiceNumber: true } },
        customer: { select: { id: true, customerCode: true, fullName: true } },
      },
    });

    logger.info(`Payment updated: ${payment.paymentNumber} (ID: ${payment.id})`);
    return payment;
  }

  /**
   * Get payments by invoice
   */
  async getPaymentsByInvoice(invoiceId: number) {
    const invoice = await prisma.invoice.findUnique({ where: { id: invoiceId } });
    if (!invoice) throw new Error('Invoice not found');

    const payments = await prisma.payment.findMany({
      where: { invoiceId },
      include: {
        user: { select: { id: true, email: true } },
      },
      orderBy: { paymentDate: 'desc' },
    });

    return payments;
  }

  /**
   * Get payments by customer
   */
  async getPaymentsByCustomer(customerId: number) {
    const customer = await prisma.customer.findUnique({ where: { id: customerId } });
    if (!customer) throw new Error('Customer not found');

    const payments = await prisma.payment.findMany({
      where: { customerId },
      include: {
        invoice: { select: { id: true, invoiceNumber: true, totalAmount: true } },
        user: { select: { id: true, email: true } },
      },
      orderBy: { paymentDate: 'desc' },
    });

    return payments;
  }

  /**
   * Get payment statistics
   */
  async getPaymentStats(businessId: number, branchId?: number) {
    const where: any = { businessId, status: 'successful' };
    if (branchId) where.branchId = branchId;

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [totalPayments, todayPayments, methodBreakdown] = await Promise.all([
      prisma.payment.aggregate({
        where,
        _sum: { amount: true },
        _count: true,
      }),
      prisma.payment.aggregate({
        where: { ...where, paymentDate: { gte: today } },
        _sum: { amount: true },
        _count: true,
      }),
      prisma.payment.groupBy({
        by: ['paymentMethod'],
        where,
        _sum: { amount: true },
        _count: true,
      }),
    ]);

    return {
      total: {
        amount: totalPayments._sum.amount || 0,
        count: totalPayments._count,
      },
      today: {
        amount: todayPayments._sum.amount || 0,
        count: todayPayments._count,
      },
      byMethod: methodBreakdown.map(m => ({
        method: m.paymentMethod,
        amount: m._sum.amount || 0,
        count: m._count,
      })),
    };
  }
}

export default new PaymentService();
