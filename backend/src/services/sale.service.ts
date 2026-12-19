import { PrismaClient, Prisma } from '@prisma/client';
import { logger } from '../utils/logger';
import { getPaginationParams } from '../utils/pagination';
import { assertBusinessCanCreateTransaction } from './settings.service';

const prisma = new PrismaClient();

export class SaleService {
  async getSaleCatalog(businessId: number, branchId?: number) {
    const [business, branches, inventory] = await Promise.all([
      prisma.business.findUnique({
        where: { id: businessId },
        select: { currency: true },
      }),
      prisma.branch.findMany({
        where: { businessId, status: 'active' },
        select: { id: true, name: true, code: true },
        orderBy: { name: 'asc' },
      }),
      branchId
        ? prisma.inventory.findMany({
            where: {
              businessId,
              branchId,
              product: { businessId, status: 'active' },
            },
            include: {
              product: {
                select: {
                  id: true,
                  productCode: true,
                  name: true,
                  sellingPrice: true,
                  unit: true,
                },
              },
            },
            orderBy: { product: { name: 'asc' } },
          })
        : Promise.resolve([]),
    ]);

    if (branchId && !branches.some((branch) => branch.id === branchId)) {
      throw new Error('Branch not found or does not belong to this business');
    }

    return {
      currency: business?.currency ?? 'USD',
      branches,
      products: inventory.map(({ product, quantity }) => ({
        ...product,
        sellingPrice: Number(product.sellingPrice),
        quantity,
      })),
    };
  }

  /**
   * Generate unique sale number
   */
  private async generateSaleNumber(_businessId: number, branchId: number): Promise<string> {
    const date = new Date();
    const year = date.getFullYear().toString().slice(-2);
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    
    // Get branch code
    const branch = await prisma.branch.findUnique({
      where: { id: branchId },
      select: { code: true },
    });

    const branchCode = branch?.code || 'BR';
    
    // Get count of sales today for this branch
    const startOfDay = new Date(date.setHours(0, 0, 0, 0));
    const count = await prisma.sale.count({
      where: {
        branchId,
        createdAt: { gte: startOfDay },
      },
    });

    return `SAL-${branchCode}-${year}${month}-${(count + 1).toString().padStart(4, '0')}`;
  }

  /**
   * Get all sales with pagination and filtering
   */
  async getAllSales(options: {
    page?: number;
    limit?: number;
    search?: string;
    businessId?: number;
    branchId?: number;
    customerId?: number;
    status?: string;
    paymentStatus?: string;
    startDate?: string;
    endDate?: string;
  }) {
    const { skip, take, page } = getPaginationParams(options.page, options.limit);

    // Build where clause
    const where: any = {};

    if (options.businessId) {
      where.businessId = options.businessId;
    }

    if (options.branchId) {
      where.branchId = options.branchId;
    }

    if (options.customerId) {
      where.customerId = options.customerId;
    }

    if (options.status) {
      where.status = options.status;
    }

    if (options.paymentStatus) {
      where.paymentStatus = options.paymentStatus;
    }

    if (options.search) {
      where.OR = [
        { saleNumber: { contains: options.search } },
        { customer: { fullName: { contains: options.search } } },
        { customer: { companyName: { contains: options.search } } },
      ];
    }

    if (options.startDate || options.endDate) {
      where.saleDate = {};
      if (options.startDate) {
        where.saleDate.gte = new Date(options.startDate);
      }
      if (options.endDate) {
        where.saleDate.lte = new Date(options.endDate);
      }
    }

    // Get sales with pagination
    const [sales, total] = await Promise.all([
      prisma.sale.findMany({
        where,
        skip,
        take,
        include: {
          business: {
            select: {
              id: true,
              name: true,
            },
          },
          branch: {
            select: {
              id: true,
              name: true,
              code: true,
            },
          },
          customer: {
            select: {
              id: true,
              customerCode: true,
              fullName: true,
              companyName: true,
            },
          },
          user: {
            select: {
              id: true,
              fullName: true,
            },
          },
          _count: {
            select: {
              items: true,
            },
          },
        },
        orderBy: {
          createdAt: 'desc',
        },
      }),
      prisma.sale.count({ where }),
    ]);

    return {
      data: sales,
      pagination: {
        page,
        limit: take,
        total,
        totalPages: Math.ceil(total / take),
      },
    };
  }

  /**
   * Get sale by ID
   */
  async getSaleById(id: number, businessId: number, branchId?: number) {
    const sale = await prisma.sale.findFirst({
      where: { id, businessId, ...(branchId ? { branchId } : {}) },
      include: {
        business: {
          select: {
            id: true,
            name: true,
          },
        },
        branch: {
          select: {
            id: true,
            name: true,
            code: true,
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
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
        items: {
          include: {
            product: {
              select: {
                id: true,
                sku: true,
                name: true,
                unit: true,
              },
            },
          },
        },
      },
    });

    if (!sale) {
      throw new Error('Sale not found');
    }

    return sale;
  }

  /**
   * Create new sale (POS)
   */
  async createSale(
    data: {
      businessId: number;
      branchId: number;
      customerId?: number | null;
      saleDate: string;
      items: Array<{
        productId: number;
        quantity: number;
        unitPrice: number;
        totalPrice: number;
      }>;
      discountPercent: number;
      discountAmount: number;
      taxAmount: number;
      paidAmount: number;
      paymentMethod?: string | null;
      notes?: string | null;
    },
    userId: number
  ) {
    // Verify business and branch
    const branch = await prisma.branch.findFirst({
      where: { id: data.branchId, businessId: data.businessId, status: 'active' },
    });

    if (!branch) {
      throw new Error('Branch not found or does not belong to this business');
    }

    // Verify customer if provided
    if (data.customerId) {
      const customer = await prisma.customer.findFirst({
        where: { id: data.customerId, businessId: data.businessId },
      });

      if (!customer) {
        throw new Error('Customer not found or does not belong to this business');
      }
    }

    const saleItems: typeof data.items = [];
    for (const item of data.items) {
      const product = await prisma.product.findFirst({
        where: { id: item.productId, businessId: data.businessId, status: 'active' },
      });

      if (!product) {
        throw new Error(`Product with ID ${item.productId} not found`);
      }

      const quantityInSale = saleItems
        .filter((saleItem) => saleItem.productId === item.productId)
        .reduce((sum, saleItem) => sum + saleItem.quantity, item.quantity);
      const inventory = await prisma.inventory.findUnique({
        where: {
          branchId_productId: {
            branchId: data.branchId,
            productId: item.productId,
          },
        },
      });

      if (!inventory || inventory.quantity < quantityInSale) {
        throw new Error(
          `Insufficient stock for product ${product.name}. Available: ${inventory?.quantity || 0}, Requested: ${quantityInSale}`
        );
      }

      const unitPrice = Number(product.sellingPrice);
      saleItems.push({
        productId: item.productId,
        quantity: item.quantity,
        unitPrice,
        totalPrice: unitPrice * item.quantity,
      });
    }

    // Calculate totals
    const subtotal = saleItems.reduce((sum, item) => sum + item.totalPrice, 0);
    const discountPercent = data.discountPercent ?? 0;
    const discountAmount = data.discountAmount ?? 0;
    const taxAmount = data.taxAmount ?? 0;
    const paidAmount = data.paidAmount ?? 0;
    if (discountAmount > subtotal) {
      throw new Error('Discount cannot exceed the subtotal');
    }

    const totalAmount = subtotal - discountAmount + taxAmount;
    if (paidAmount > totalAmount) {
      throw new Error('Amount paid cannot exceed the sale total');
    }
    const balance = totalAmount - paidAmount;
    if (balance > 0 && !data.customerId) {
      throw new Error('Select a customer to record an outstanding balance');
    }

    // Determine payment status
    let paymentStatus: 'paid' | 'partial' | 'unpaid';
    if (paidAmount === 0) {
      paymentStatus = 'unpaid';
    } else if (paidAmount >= totalAmount) {
      paymentStatus = 'paid';
    } else {
      paymentStatus = 'partial';
    }

    // Generate sale number
    const saleNumber = await this.generateSaleNumber(data.businessId, data.branchId);

    // Create sale in transaction
    const sale = await prisma.$transaction(async (tx) => {
      await assertBusinessCanCreateTransaction(tx, data.businessId);

      // Create sale
      const newSale = await tx.sale.create({
        data: {
          businessId: data.businessId,
          branchId: data.branchId,
          saleNumber,
          customerId: data.customerId,
          saleDate: data.saleDate ? new Date(data.saleDate) : new Date(),
          subtotal: new Prisma.Decimal(subtotal),
          discountPercent: new Prisma.Decimal(discountPercent),
          discountAmount: new Prisma.Decimal(discountAmount),
          taxAmount: new Prisma.Decimal(taxAmount),
          totalAmount: new Prisma.Decimal(totalAmount),
          paidAmount: new Prisma.Decimal(paidAmount),
          balance: new Prisma.Decimal(balance),
          paymentStatus,
          paymentMethod: data.paymentMethod,
          notes: data.notes,
          status: 'completed',
          createdBy: userId,
        },
        include: {
          business: { select: { id: true, name: true } },
          branch: { select: { id: true, name: true, code: true } },
          customer: { select: { id: true, customerCode: true, fullName: true } },
        },
      });

      // Create sale items and update inventory
      for (const item of saleItems) {
        // Create sale item
        await tx.saleItem.create({
          data: {
            businessId: data.businessId,
            saleId: newSale.id,
            productId: item.productId,
            quantity: item.quantity,
            unitPrice: new Prisma.Decimal(item.unitPrice),
            totalPrice: new Prisma.Decimal(item.totalPrice),
          },
        });

        // Update inventory for goods
        const updateResult = await tx.inventory.updateMany({
          where: {
            businessId: data.businessId,
            branchId: data.branchId,
            productId: item.productId,
            quantity: { gte: item.quantity },
          },
          data: { quantity: { decrement: item.quantity } },
        });

        if (updateResult.count !== 1) {
          throw new Error(`Insufficient stock for product ${item.productId}`);
        }

        const totalStock = await tx.inventory.aggregate({
          where: { businessId: data.businessId, productId: item.productId },
          _sum: { quantity: true },
        });
        await tx.product.updateMany({
          where: { id: item.productId, businessId: data.businessId },
          data: { currentStock: totalStock._sum.quantity ?? 0 },
        });

        const updatedInventory = await tx.inventory.findUniqueOrThrow({
          where: {
            branchId_productId: {
              branchId: data.branchId,
              productId: item.productId,
            },
          },
          select: { quantity: true },
        });
        const newQuantity = updatedInventory.quantity;

        await tx.stockMovement.create({
          data: {
            businessId: data.businessId,
            branchId: data.branchId,
            productId: item.productId,
            movementType: 'out',
            quantity: -item.quantity,
            previousStock: newQuantity + item.quantity,
            newStock: newQuantity,
            referenceType: 'SALE',
            referenceId: newSale.id,
            notes: `Sale ${saleNumber}`,
            createdBy: userId,
          },
        });
      }

      // Update customer balance if credit sale
      if (data.customerId && balance > 0) {
        await tx.customer.update({
          where: { id: data.customerId },
          data: {
            balance: { increment: balance },
          },
        });
      }

      return newSale;
    });

    logger.info(`Sale created: ${sale.saleNumber} (ID: ${sale.id}) - Total: ${totalAmount}`);

    return sale;
  }

  /**
   * Update sale
   */
  async updateSale(
    id: number,
    data: Partial<{
      customerId: number | null;
      discountPercent: number;
      discountAmount: number;
      taxAmount: number;
      paymentMethod: string | null;
      notes: string | null;
      status: string;
    }>,
    businessId: number,
    branchId?: number
  ) {
    const existingSale = await prisma.sale.findFirst({
      where: { id, businessId, ...(branchId ? { branchId } : {}) },
      include: { items: true },
    });

    if (!existingSale) {
      throw new Error('Sale not found');
    }

    if (existingSale.status === 'cancelled') {
      throw new Error('Cannot update cancelled sale');
    }

    if (existingSale.status === 'returned') {
      throw new Error('Cannot update returned sale');
    }

    // Recalculate if discount or tax changed
    const updateData: any = { ...data };

    if (data.discountAmount !== undefined || data.taxAmount !== undefined) {
      const subtotal = Number(existingSale.subtotal);
      const discountAmount = data.discountAmount !== undefined ? data.discountAmount : Number(existingSale.discountAmount);
      const taxAmount = data.taxAmount !== undefined ? data.taxAmount : Number(existingSale.taxAmount);
      
      const totalAmount = subtotal - discountAmount + taxAmount;
      const balance = totalAmount - Number(existingSale.paidAmount);

      updateData.totalAmount = new Prisma.Decimal(totalAmount);
      updateData.balance = new Prisma.Decimal(balance);

      // Update payment status
      if (balance <= 0) {
        updateData.paymentStatus = 'paid';
      } else if (Number(existingSale.paidAmount) > 0) {
        updateData.paymentStatus = 'partial';
      }
    }

    const sale = await prisma.sale.update({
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

    logger.info(`Sale updated: ${sale.saleNumber} (ID: ${sale.id})`);

    return sale;
  }

  /**
   * Add payment to sale
   */
  async addPayment(
    id: number,
    data: {
      amount: number;
      paymentMethod: string;
      notes?: string | null;
    },
    _userId: number,
    businessId: number,
    branchId?: number
  ) {
    const sale = await prisma.sale.findFirst({
      where: { id, businessId, ...(branchId ? { branchId } : {}) },
    });

    if (!sale) {
      throw new Error('Sale not found');
    }

    if (sale.status === 'cancelled') {
      throw new Error('Cannot add payment to cancelled sale');
    }

    if (data.amount > Number(sale.balance)) {
      throw new Error('Payment amount cannot exceed the outstanding balance');
    }

    const newPaidAmount = Number(sale.paidAmount) + data.amount;
    const newBalance = Number(sale.totalAmount) - newPaidAmount;

    // Determine new payment status
    let paymentStatus: 'paid' | 'partial' | 'unpaid';
    if (newBalance <= 0) {
      paymentStatus = 'paid';
    } else if (newPaidAmount > 0) {
      paymentStatus = 'partial';
    } else {
      paymentStatus = 'unpaid';
    }

    // Update sale
    const updatedSale = await prisma.$transaction(async (tx) => {
      const updated = await tx.sale.update({
        where: { id },
        data: {
          paidAmount: new Prisma.Decimal(newPaidAmount),
          balance: new Prisma.Decimal(Math.max(0, newBalance)),
          paymentStatus,
          paymentMethod: data.paymentMethod,
        },
      });

      // Update customer balance if applicable
      if (sale.customerId) {
        await tx.customer.update({
          where: { id: sale.customerId },
          data: {
            balance: { decrement: Math.min(data.amount, Number(sale.balance)) },
          },
        });
      }

      return updated;
    });

    logger.info(`Payment added to sale ${sale.saleNumber}: ${data.amount} via ${data.paymentMethod}`);

    return updatedSale;
  }

  /**
   * Cancel sale
   */
  async cancelSale(id: number, reason: string, userId: number, businessId: number, branchId?: number) {
    const sale = await prisma.sale.findFirst({
      where: { id, businessId, ...(branchId ? { branchId } : {}) },
      include: { items: true },
    });

    if (!sale) {
      throw new Error('Sale not found');
    }

    if (sale.status === 'cancelled') {
      throw new Error('Sale is already cancelled');
    }

    if (sale.status === 'returned') {
      throw new Error('Cannot cancel returned sale');
    }

    if (Number(sale.paidAmount) > 0) {
      throw new Error('Cannot cancel sale with payments. Process refund instead.');
    }

    // Cancel sale and restore inventory
    await prisma.$transaction(async (tx) => {
      // Update sale status
      await tx.sale.update({
        where: { id },
        data: {
          status: 'cancelled',
          notes: sale.notes ? `${sale.notes}\n\nCancellation reason: ${reason}` : `Cancellation reason: ${reason}`,
        },
      });

      // Restore inventory for each item
      for (const item of sale.items) {
        const product = await tx.product.findUnique({
          where: { id: item.productId },
        });

        if (product) {
          const inventory = await tx.inventory.findUnique({
            where: {
              branchId_productId: {
                branchId: sale.branchId,
                productId: item.productId,
              },
            },
          });

          if (inventory) {
            const newQuantity = inventory.quantity + item.quantity;

            await tx.inventory.update({
              where: {
                branchId_productId: {
                  branchId: sale.branchId,
                  productId: item.productId,
                },
              },
              data: {
                quantity: newQuantity,
              },
            });
            const totalStock = await tx.inventory.aggregate({
              where: { businessId: sale.businessId, productId: item.productId },
              _sum: { quantity: true },
            });
            await tx.product.updateMany({
              where: { id: item.productId, businessId: sale.businessId },
              data: { currentStock: totalStock._sum.quantity ?? 0 },
            });

            // Create stock movement
            await tx.stockMovement.create({
              data: {
                businessId: sale.businessId,
                branchId: sale.branchId,
                productId: item.productId,
                movementType: 'return',
                quantity: item.quantity,
                previousStock: inventory.quantity,
                newStock: newQuantity,
                referenceType: 'SALE_CANCEL',
                referenceId: sale.id,
                notes: `Sale ${sale.saleNumber} cancelled: ${reason}`,
                createdBy: userId,
              },
            });
          }
        }
      }

      // Update customer balance if applicable
      if (sale.customerId && Number(sale.balance) > 0) {
        await tx.customer.update({
          where: { id: sale.customerId },
          data: {
            balance: { decrement: Number(sale.balance) },
          },
        });
      }
    });

    logger.info(`Sale cancelled: ${sale.saleNumber} (ID: ${sale.id}) - Reason: ${reason}`);

    return { message: 'Sale cancelled successfully' };
  }

  /**
   * Get sales report
   */
  async getSalesReport(options: {
    businessId: number;
    branchId?: number;
    startDate: string;
    endDate: string;
    groupBy: 'day' | 'week' | 'month';
  }) {
    const where: any = {
      businessId: options.businessId,
      status: 'completed',
      saleDate: {
        gte: new Date(options.startDate),
        lte: new Date(options.endDate),
      },
    };

    if (options.branchId) {
      where.branchId = options.branchId;
    }

    const sales = await prisma.sale.findMany({
      where,
      select: {
        saleDate: true,
        subtotal: true,
        discountAmount: true,
        taxAmount: true,
        totalAmount: true,
        paidAmount: true,
        paymentStatus: true,
      },
    });

    // Calculate summary
    const totalSales = sales.length;
    const totalRevenue = sales.reduce((sum, sale) => sum + Number(sale.totalAmount), 0);
    const totalDiscount = sales.reduce((sum, sale) => sum + Number(sale.discountAmount), 0);
    const totalTax = sales.reduce((sum, sale) => sum + Number(sale.taxAmount), 0);
    const totalPaid = sales.reduce((sum, sale) => sum + Number(sale.paidAmount), 0);
    const totalOutstanding = totalRevenue - totalPaid;

    const paidSales = sales.filter(s => s.paymentStatus === 'paid').length;
    const partialSales = sales.filter(s => s.paymentStatus === 'partial').length;
    const unpaidSales = sales.filter(s => s.paymentStatus === 'unpaid').length;

    return {
      summary: {
        totalSales,
        totalRevenue,
        totalDiscount,
        totalTax,
        totalPaid,
        totalOutstanding,
        averageSaleValue: totalSales > 0 ? totalRevenue / totalSales : 0,
        paidSales,
        partialSales,
        unpaidSales,
      },
      startDate: options.startDate,
      endDate: options.endDate,
    };
  }
}

export default new SaleService();
