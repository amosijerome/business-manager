import { PrismaClient } from '@prisma/client';
import { logger } from '../utils/logger';
import { getPaginationParams } from '../utils/pagination';
import { recordAuditLog } from './audit.service';

const prisma = new PrismaClient();

export class InventoryService {
  /**
   * Get all inventory with pagination and filtering
   */
  async getAllInventory(options: {
    page?: number;
    limit?: number;
    search?: string;
    businessId: number;
    branchId?: number;
    productId?: number;
    lowStock?: boolean;
    outOfStock?: boolean;
  }) {
    const { skip, take, page } = getPaginationParams(options.page, options.limit);

    if (options.branchId) {
      const branch = await prisma.branch.findFirst({
        where: { id: options.branchId, businessId: options.businessId },
        select: { id: true, name: true, code: true },
      });
      if (!branch) {
        throw new Error('Branch not found or does not belong to this business');
      }

      const productWhere: any = { businessId: options.businessId };
      if (options.productId) productWhere.id = options.productId;
      if (options.search) {
        productWhere.OR = [
          { sku: { contains: options.search } },
          { name: { contains: options.search } },
          { barcode: { contains: options.search } },
        ];
      }
      const [products, total] = await Promise.all([
        prisma.product.findMany({
          where: productWhere,
          skip,
          take,
          include: {
            inventory: {
              where: { branchId: options.branchId },
              select: { id: true, quantity: true, lastUpdated: true },
            },
          },
          orderBy: { name: 'asc' },
        }),
        prisma.product.count({ where: productWhere }),
      ]);

      const data = products.map((product) => {
          const stock = product.inventory[0];
          const quantity = stock?.quantity ?? 0;
          return {
            id: stock?.id ?? null,
            businessId: options.businessId,
            branchId: branch.id,
            productId: product.id,
            quantity,
            lastUpdated: stock?.lastUpdated ?? product.updatedAt,
            business: null,
            branch,
            product: {
              id: product.id,
              sku: product.sku,
              name: product.name,
              barcode: product.barcode,
              unit: product.unit,
              costPrice: product.costPrice,
              sellingPrice: product.sellingPrice,
              reorderLevel: product.reorderLevel,
              image: product.image,
              status: product.status,
            },
            isLowStock: product.reorderLevel !== null && quantity <= product.reorderLevel,
            isOutOfStock: quantity === 0,
            stockValue: Number(product.costPrice) * quantity,
          };
        });

      return {
        data,
        pagination: {
          page,
          limit: take,
          total,
          totalPages: Math.ceil(total / take),
        },
      };
    }

    // Build where clause
    const where: any = { businessId: options.businessId };

    if (options.branchId) {
      where.branchId = options.branchId;
    }

    if (options.productId) {
      where.productId = options.productId;
    }

    if (options.outOfStock) {
      where.quantity = 0;
    } else if (options.lowStock) {
      // Will filter in post-query
    }

    if (options.search) {
      where.product = {
        OR: [
          { sku: { contains: options.search } },
          { name: { contains: options.search } },
          { barcode: { contains: options.search } },
        ],
      };
    }

    // Get inventory with pagination
    const [inventory, total] = await Promise.all([
      prisma.inventory.findMany({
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
          product: {
            select: {
              id: true,
              sku: true,
              name: true,
              barcode: true,
              unit: true,
              costPrice: true,
              sellingPrice: true,
              reorderLevel: true,
              image: true,
              status: true,
            },
          },
        },
        orderBy: {
          lastUpdated: 'desc',
        },
      }),
      prisma.inventory.count({ where }),
    ]);

    // Filter low stock if requested and add flags
    let filteredInventory = inventory.map(item => ({
      ...item,
      isLowStock: item.product.reorderLevel !== null && item.quantity <= item.product.reorderLevel,
      isOutOfStock: item.quantity === 0,
      stockValue: Number(item.product.costPrice) * item.quantity,
    }));

    if (options.lowStock && !options.outOfStock) {
      filteredInventory = filteredInventory.filter(item => item.isLowStock);
    }

    return {
      data: filteredInventory,
      pagination: {
        page,
        limit: take,
        total: options.lowStock && !options.outOfStock ? filteredInventory.length : total,
        totalPages: Math.ceil((options.lowStock && !options.outOfStock ? filteredInventory.length : total) / take),
      },
    };
  }

  /**
   * Get inventory by branch and product
   */
  async getInventoryByBranchProduct(businessId: number, branchId: number, productId: number) {
    const inventory = await prisma.inventory.findFirst({
      where: { businessId, branchId, productId },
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
        product: {
          select: {
            id: true,
            sku: true,
            name: true,
            barcode: true,
            unit: true,
            costPrice: true,
            sellingPrice: true,
            reorderLevel: true,
            image: true,
            status: true,
          },
        },
      },
    });

    if (!inventory) {
      throw new Error('Inventory record not found');
    }

    return {
      ...inventory,
      isLowStock: inventory.product.reorderLevel !== null && inventory.quantity <= inventory.product.reorderLevel,
      isOutOfStock: inventory.quantity === 0,
      stockValue: Number(inventory.product.costPrice) * inventory.quantity,
    };
  }

  /**
   * Create stock transfer between branches
   */
  async createStockTransfer(
    data: {
      businessId: number;
      productId: number;
      fromBranchId: number;
      toBranchId: number;
      quantity: number;
      notes?: string | null;
    },
    userId: number
  ) {
    // Verify branches belong to business
    const [fromBranch, toBranch] = await Promise.all([
      prisma.branch.findFirst({
        where: { id: data.fromBranchId, businessId: data.businessId },
      }),
      prisma.branch.findFirst({
        where: { id: data.toBranchId, businessId: data.businessId },
      }),
    ]);

    if (!fromBranch) {
      throw new Error('Source branch not found or does not belong to this business');
    }

    if (!toBranch) {
      throw new Error('Destination branch not found or does not belong to this business');
    }

    // Verify product exists
    const product = await prisma.product.findFirst({
      where: { id: data.productId, businessId: data.businessId },
    });

    if (!product || product.businessId !== data.businessId) {
      throw new Error('Product not found or does not belong to this business');
    }

    // Get source inventory
    const sourceInventory = await prisma.inventory.findUnique({
      where: {
        branchId_productId: {
          branchId: data.fromBranchId,
          productId: data.productId,
        },
      },
    });

    if (!sourceInventory) {
      throw new Error('Product not available in source branch');
    }

    if (sourceInventory.quantity < data.quantity) {
      throw new Error(`Insufficient stock. Available: ${sourceInventory.quantity}, Requested: ${data.quantity}`);
    }

    // Perform transfer in transaction
    const result = await prisma.$transaction(async (tx) => {
      // Reduce from source
      const updatedSource = await tx.inventory.update({
        where: {
          branchId_productId: {
            branchId: data.fromBranchId,
            productId: data.productId,
          },
        },
        data: {
          quantity: { decrement: data.quantity },
        },
      });

      // Create source stock movement (OUT)
      await tx.stockMovement.create({
        data: {
          businessId: data.businessId,
          branchId: data.fromBranchId,
          productId: data.productId,
          movementType: 'transfer',
          quantity: -data.quantity,
          previousStock: sourceInventory.quantity,
          newStock: updatedSource.quantity,
          referenceType: 'TRANSFER_OUT',
          notes: data.notes || `Transfer to branch ${toBranch.name}`,
          createdBy: userId,
        },
      });

      // Get or create destination inventory
      const destInventory = await tx.inventory.upsert({
        where: {
          branchId_productId: {
            branchId: data.toBranchId,
            productId: data.productId,
          },
        },
        create: {
          businessId: data.businessId,
          branchId: data.toBranchId,
          productId: data.productId,
          quantity: data.quantity,
        },
        update: {
          quantity: { increment: data.quantity },
        },
      });

      // Create destination stock movement (IN)
      await tx.stockMovement.create({
        data: {
          businessId: data.businessId,
          branchId: data.toBranchId,
          productId: data.productId,
          movementType: 'transfer',
          quantity: data.quantity,
          previousStock: destInventory.quantity - data.quantity,
          newStock: destInventory.quantity,
          referenceType: 'TRANSFER_IN',
          notes: data.notes || `Transfer from branch ${fromBranch.name}`,
          createdBy: userId,
        },
      });

      return {
        source: updatedSource,
        destination: destInventory,
      };
    });

    logger.info(
      `Stock transfer: Product ${product.sku}, ${data.quantity} units from branch ${data.fromBranchId} to ${data.toBranchId}`
    );

    return {
      message: 'Stock transferred successfully',
      transfer: {
        product: {
          id: product.id,
          sku: product.sku,
          name: product.name,
        },
        fromBranch: {
          id: fromBranch.id,
          name: fromBranch.name,
          newQuantity: result.source.quantity,
        },
        toBranch: {
          id: toBranch.id,
          name: toBranch.name,
          newQuantity: result.destination.quantity,
        },
        quantity: data.quantity,
      },
    };
  }

  /**
   * Create stock adjustment
   */
  async createStockAdjustment(
    data: {
      businessId: number;
      branchId: number;
      productId: number;
      adjustmentType: 'ADD' | 'SUBTRACT' | 'SET';
      quantity: number;
      reason: string;
      notes?: string | null;
    },
    userId: number
  ) {
    if (!Number.isInteger(data.quantity) || data.quantity < 0 ||
      (data.adjustmentType !== 'SET' && data.quantity === 0)) {
      throw new Error('Adjustment quantity must be a non-negative whole number and additions or removals must be greater than zero');
    }

    // Verify branch belongs to business
    const branch = await prisma.branch.findFirst({
      where: { id: data.branchId, businessId: data.businessId },
    });

    if (!branch) {
      throw new Error('Branch not found or does not belong to this business');
    }

    // Verify product exists
    const product = await prisma.product.findFirst({
      where: { id: data.productId, businessId: data.businessId },
    });

    if (!product) {
      throw new Error('Product not found');
    }

    let previousQuantity = 0;
    let newQuantity = 0;
    let movementQuantity = 0;
    const result = await prisma.$transaction(async (tx) => {
      const inventory = await tx.inventory.upsert({
        where: { branchId_productId: { branchId: data.branchId, productId: data.productId } },
        create: {
          businessId: data.businessId,
          branchId: data.branchId,
          productId: data.productId,
          quantity: 0,
        },
        update: {},
      });

      previousQuantity = inventory.quantity;
      switch (data.adjustmentType) {
        case 'ADD':
          newQuantity = previousQuantity + data.quantity;
          movementQuantity = data.quantity;
          break;
        case 'SUBTRACT':
          if (previousQuantity < data.quantity) {
            throw new Error(`Insufficient stock. Available: ${previousQuantity}, Requested: ${data.quantity}`);
          }
          newQuantity = previousQuantity - data.quantity;
          movementQuantity = -data.quantity;
          break;
        case 'SET':
          if (data.quantity < 0) {
            throw new Error('Stock quantity cannot be negative');
          }
          newQuantity = data.quantity;
          movementQuantity = data.quantity - previousQuantity;
          break;
        default:
          throw new Error('Invalid adjustment type');
      }

      const stockBefore = await tx.inventory.aggregate({
        where: { businessId: data.businessId, productId: data.productId },
        _sum: { quantity: true },
      });
      const updateResult = await tx.inventory.updateMany({
        where: { id: inventory.id, quantity: previousQuantity },
        data: {
          quantity: newQuantity,
        },
      });
      if (updateResult.count !== 1) {
        throw new Error('Stock changed while this adjustment was being processed. Refresh and try again.');
      }

      const totalStock = await tx.inventory.aggregate({
        where: { businessId: data.businessId, productId: data.productId },
        _sum: { quantity: true },
      });

      await tx.product.update({
        where: { id: data.productId },
        data: { currentStock: totalStock._sum.quantity ?? 0 },
      });

      await recordAuditLog(tx, {
        userId,
        businessId: data.businessId,
        module: 'inventory',
        action: 'adjust_stock',
        resourceType: 'product',
        resourceId: data.productId,
        oldValues: {
          branchId: data.branchId,
          branchStock: previousQuantity,
          totalStock: stockBefore._sum.quantity ?? 0,
        },
        newValues: {
          branchId: data.branchId,
          branchStock: newQuantity,
          totalStock: totalStock._sum.quantity ?? 0,
          adjustmentType: data.adjustmentType,
          quantity: data.quantity,
          reason: data.reason,
        },
      });

      await tx.stockMovement.create({
        data: {
          businessId: data.businessId,
          branchId: data.branchId,
          productId: data.productId,
          movementType: 'adjustment',
          quantity: movementQuantity,
          previousStock: previousQuantity,
          newStock: newQuantity,
          referenceType: 'ADJUSTMENT',
          notes: `${data.reason}${data.notes ? ` - ${data.notes}` : ''}`,
          createdBy: userId,
        },
      });

      return tx.inventory.findUniqueOrThrow({ where: { id: inventory.id } });
    });

    logger.info(
      `Stock adjustment: Product ${product.sku}, ${data.adjustmentType} ${Math.abs(movementQuantity)} units at branch ${data.branchId}`
    );

    return {
      ...result,
      previousQuantity,
      isLowStock: product.reorderLevel !== null && newQuantity <= product.reorderLevel,
      isOutOfStock: newQuantity === 0,
      product: {
        id: product.id,
        sku: product.sku,
        name: product.name,
      },
      branch: {
        id: branch.id,
        name: branch.name,
      },
    };
  }

  /**
   * Get stock movements with filtering
   */
  async getStockMovements(options: {
    page?: number;
    limit?: number;
    businessId: number;
    branchId?: number;
    productId?: number;
    movementType?: string;
    startDate?: string;
    endDate?: string;
  }) {
    const { skip, take, page } = getPaginationParams(options.page, options.limit);

    // Build where clause
    const where: any = { businessId: options.businessId };

    if (options.branchId) {
      where.branchId = options.branchId;
    }

    if (options.productId) {
      where.productId = options.productId;
    }

    if (options.movementType) {
      where.movementType = options.movementType;
    }

    if (options.startDate || options.endDate) {
      where.createdAt = {};
      if (options.startDate) {
        where.createdAt.gte = new Date(options.startDate);
      }
      if (options.endDate) {
        where.createdAt.lte = new Date(options.endDate);
      }
    }

    const [movements, total] = await Promise.all([
      prisma.stockMovement.findMany({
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
          product: {
            select: {
              id: true,
              sku: true,
              name: true,
              unit: true,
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
        orderBy: {
          createdAt: 'desc',
        },
      }),
      prisma.stockMovement.count({ where }),
    ]);

    return {
      data: movements,
      pagination: {
        page,
        limit: take,
        total,
        totalPages: Math.ceil(total / take),
      },
    };
  }

  /**
   * Perform bulk stock adjustments
   */
  async bulkStockAdjustment(
    data: {
      businessId: number;
      branchId: number;
      adjustments: Array<{
        productId: number;
        adjustmentType: 'ADD' | 'SUBTRACT' | 'SET';
        quantity: number;
        reason: string;
      }>;
      notes?: string | null;
    },
    userId: number
  ) {
    const results = [];
    const errors = [];

    for (const adjustment of data.adjustments) {
      try {
        const result = await this.createStockAdjustment(
          {
            businessId: data.businessId,
            branchId: data.branchId,
            productId: adjustment.productId,
            adjustmentType: adjustment.adjustmentType,
            quantity: adjustment.quantity,
            reason: adjustment.reason,
            notes: data.notes,
          },
          userId
        );
        results.push({ success: true, productId: adjustment.productId, data: result });
      } catch (error: any) {
        errors.push({ success: false, productId: adjustment.productId, error: error.message });
      }
    }

    return {
      message: `Bulk adjustment completed: ${results.length} successful, ${errors.length} failed`,
      results,
      errors,
    };
  }

  /**
   * Perform stock take (physical inventory count)
   */
  async performStockTake(
    data: {
      businessId: number;
      branchId: number;
      items: Array<{
        productId: number;
        countedQuantity: number;
      }>;
      notes?: string | null;
    },
    userId: number
  ) {
    if (data.items.length === 0 || data.items.length > 100) {
      throw new Error('A stock take must contain between 1 and 100 products');
    }

    const productIds = data.items.map(item => item.productId);
    if (new Set(productIds).size !== productIds.length) {
      throw new Error('A product can only be counted once per stock take');
    }

    const branch = await prisma.branch.findFirst({
      where: { id: data.branchId, businessId: data.businessId },
      select: { id: true, name: true },
    });
    if (!branch) {
      throw new Error('Branch not found or does not belong to this business');
    }

    const products = await prisma.product.findMany({
      where: { id: { in: productIds }, businessId: data.businessId },
      select: { id: true, sku: true, name: true },
    });
    if (products.length !== productIds.length) {
      throw new Error('One or more products do not belong to this business');
    }
    const productsById = new Map(products.map(product => [product.id, product]));

    const details = await prisma.$transaction(async tx => {
      const results = [];
      for (const item of data.items) {
        const product = productsById.get(item.productId);
        if (!product) {
          throw new Error('Product not found');
        }

        const inventory = await tx.inventory.findFirst({
          where: {
            businessId: data.businessId,
            branchId: data.branchId,
            productId: item.productId,
          },
          select: { id: true, quantity: true },
        });
        const systemQuantity = inventory?.quantity ?? 0;
        const difference = item.countedQuantity - systemQuantity;

        if (difference !== 0) {
          const totalBefore = await tx.inventory.aggregate({
            where: { businessId: data.businessId, productId: item.productId },
            _sum: { quantity: true },
          });
          if (inventory) {
            const updated = await tx.inventory.updateMany({
              where: { id: inventory.id, quantity: systemQuantity },
              data: { quantity: item.countedQuantity },
            });
            if (updated.count !== 1) {
              throw new Error(`Stock changed for ${product.name} while the count was being processed. Refresh and retry.`);
            }
          } else {
            await tx.inventory.create({
              data: {
                businessId: data.businessId,
                branchId: data.branchId,
                productId: item.productId,
                quantity: item.countedQuantity,
              },
            });
          }

          const totalAfter = await tx.inventory.aggregate({
            where: { businessId: data.businessId, productId: item.productId },
            _sum: { quantity: true },
          });
          const totalStock = totalAfter._sum.quantity ?? 0;
          await tx.product.update({
            where: { id: item.productId },
            data: { currentStock: totalStock },
          });
          await tx.stockMovement.create({
            data: {
              businessId: data.businessId,
              branchId: data.branchId,
              productId: item.productId,
              movementType: 'adjustment',
              quantity: difference,
              previousStock: systemQuantity,
              newStock: item.countedQuantity,
              referenceType: 'STOCK_TAKE',
              notes: `Physical stock count${data.notes ? ` - ${data.notes}` : ''}`,
              createdBy: userId,
            },
          });
          await recordAuditLog(tx, {
            userId,
            businessId: data.businessId,
            module: 'inventory',
            action: 'stock_take',
            resourceType: 'product',
            resourceId: item.productId,
            oldValues: {
              branchId: data.branchId,
              branchStock: systemQuantity,
              totalStock: totalBefore._sum.quantity ?? 0,
            },
            newValues: {
              branchId: data.branchId,
              branchStock: item.countedQuantity,
              totalStock,
              countedQuantity: item.countedQuantity,
              difference,
              notes: data.notes ?? null,
            },
          });
        }

        results.push({
          productId: item.productId,
          product,
          systemQuantity,
          countedQuantity: item.countedQuantity,
          difference,
          adjusted: difference !== 0,
        });
      }
      return results;
    });

    const discrepancyCount = details.filter(item => item.adjusted).length;
    logger.info(`Stock take completed at branch ${branch.name} (${branch.id}): ${discrepancyCount} discrepancies across ${data.items.length} products`);

    return {
      message: 'Stock take completed',
      branch,
      totalItems: details.length,
      discrepancies: discrepancyCount,
      details,
    };
  }

  /**
   * Get inventory value by branch
   */
  async getInventoryValue(businessId: number, branchId?: number) {
    const where: any = { businessId };
    if (branchId) {
      where.branchId = branchId;
    }

    const inventory = await prisma.inventory.findMany({
      where,
      include: {
        product: {
          select: {
            costPrice: true,
            sellingPrice: true,
          },
        },
      },
    });

    const totalCostValue = inventory.reduce(
      (sum, item) => sum + Number(item.product.costPrice) * item.quantity,
      0
    );

    const totalSellingValue = inventory.reduce(
      (sum, item) => sum + Number(item.product.sellingPrice) * item.quantity,
      0
    );

    const totalItems = inventory.reduce((sum, item) => sum + item.quantity, 0);

    return {
      totalCostValue,
      totalSellingValue,
      potentialProfit: totalSellingValue - totalCostValue,
      totalItems,
      totalProducts: inventory.length,
    };
  }
}

export default new InventoryService();
