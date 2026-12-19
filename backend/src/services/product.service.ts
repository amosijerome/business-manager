import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { config } from '../config';
import { recordAuditLog, type AuditActor } from './audit.service';
import { logger } from '../utils/logger';
import { getPaginationParams } from '../utils/pagination';

const prisma = new PrismaClient();

const productAuditValues = (product: {
  productCode: string;
  name: string;
  sku: string | null;
  categoryId: number | null;
  costPrice: unknown;
  sellingPrice: unknown;
  taxRate: unknown;
  reorderLevel: number;
  currentStock: number;
  status: string;
  image: string | null;
}) => ({
  productCode: product.productCode,
  name: product.name,
  sku: product.sku,
  categoryId: product.categoryId,
  costPrice: Number(product.costPrice),
  sellingPrice: Number(product.sellingPrice),
  taxRate: Number(product.taxRate),
  reorderLevel: product.reorderLevel,
  currentStock: product.currentStock,
  status: product.status,
  image: product.image,
});

export class ProductService {
  /**
   * Get all products with pagination and filtering
   */
  async getAllProducts(options: {
    page?: number;
    limit?: number;
    search?: string;
    businessId: number;
    categoryId?: number;
    status?: string;
    lowStock?: boolean;
  }) {
    const { skip, take, page } = getPaginationParams(options.page, options.limit);

    // Build where clause
    const where: any = { businessId: options.businessId };

    if (options.categoryId) {
      where.categoryId = options.categoryId;
    }

    if (options.status) {
      where.status = options.status;
    }

    if (options.search) {
      where.OR = [
        { sku: { contains: options.search } },
        { productCode: { contains: options.search } },
        { name: { contains: options.search } },
        { barcode: { contains: options.search } },
        { description: { contains: options.search } },
      ];
    }

    // Low stock filter
    if (options.lowStock) {
      where.AND = [
        {
          OR: [
            {
              AND: [
                { reorderLevel: { gt: 0 } },
                { currentStock: { lte: prisma.product.fields.reorderLevel } },
              ],
            },
          ],
        },
      ];
    }

    // Get products with pagination
    const [products, total] = await Promise.all([
      prisma.product.findMany({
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
          category: {
            select: {
              id: true,
              name: true,
            },
          },
          supplier: {
            select: {
              id: true,
              supplierCode: true,
              name: true,
            },
          },
        },
        orderBy: {
          createdAt: 'desc',
        },
      }),
      prisma.product.count({ where }),
    ]);

    // Add low stock flag to each product
    const productsWithFlags = products.map(product => ({
      ...product,
      isLowStock: product.reorderLevel > 0 && product.currentStock <= product.reorderLevel,
      isOutOfStock: product.currentStock === 0,
    }));

    return {
      data: productsWithFlags,
      pagination: {
        page,
        limit: take,
        total,
        totalPages: Math.ceil(total / take),
      },
    };
  }

  /**
   * Get product by ID
   */
  async getProductById(id: number, businessId: number) {
    const product = await prisma.product.findFirst({
      where: { id, businessId },
      include: {
        business: {
          select: {
            id: true,
            name: true,
          },
        },
        category: {
          select: {
            id: true,
            name: true,
          },
        },
        supplier: {
          select: {
            id: true,
            supplierCode: true,
            name: true,
            email: true,
            phone: true,
          },
        },
        _count: {
          select: {
            saleItems: true,
            orderItems: true,
            quotationItems: true,
            invoiceItems: true,
            purchaseOrderItems: true,
            inventory: true,
            stockMovements: true,
          },
        },
      },
    });

    if (!product) {
      throw new Error('Product not found');
    }

    return {
      ...product,
      isLowStock: product.reorderLevel > 0 && product.currentStock <= product.reorderLevel,
      isOutOfStock: product.currentStock === 0,
    };
  }

  /**
   * Create new product
   */
  async createProduct(data: {
    businessId: number;
    categoryId?: number | null;
    supplierId?: number | null;
    productCode: string;
    name: string;
    sku?: string | null;
    barcode?: string | null;
    description?: string | null;
    costPrice: number;
    sellingPrice: number;
    taxRate?: number;
    reorderLevel?: number;
    currentStock?: number;
    unit?: string;
    image?: string | null;
    status?: 'active' | 'inactive' | 'discontinued';
  }, audit: AuditActor) {
    // Verify business exists
    const business = await prisma.business.findUnique({
      where: { id: data.businessId },
    });

    if (!business) {
      throw new Error('Business not found');
    }

    // Verify category exists and belongs to business
    if (data.categoryId !== undefined && data.categoryId !== null) {
      const category = await prisma.category.findFirst({
        where: {
          id: data.categoryId,
          businessId: data.businessId,
        },
      });

      if (!category) {
        throw new Error('Category not found or does not belong to this business');
      }
    }

    // Verify supplier exists and belongs to business (if provided)
    if (data.supplierId) {
      const supplier = await prisma.supplier.findFirst({
        where: {
          id: data.supplierId,
          businessId: data.businessId,
        },
      });

      if (!supplier) {
        throw new Error('Supplier not found or does not belong to this business');
      }
    }

    // Product codes and SKUs are unique at the database level.
    const existingProduct = await prisma.product.findFirst({
      where: {
        OR: [
          { productCode: data.productCode },
          ...(data.sku ? [{ sku: data.sku }] : []),
        ],
      },
    });

    if (existingProduct) {
      throw Object.assign(new Error('Product code or SKU already exists'), { statusCode: 409 });
    }

    // Check if barcode already exists in this business (if provided)
    if (data.barcode) {
      const existingBarcode = await prisma.product.findFirst({
        where: { barcode: data.barcode },
      });

      if (existingBarcode) {
        throw Object.assign(new Error('Barcode already exists'), { statusCode: 409 });
      }
    }

    const initialStock = data.currentStock ?? 0;
    const user = initialStock > 0
      ? await prisma.user.findFirst({
          where: { id: audit.userId, businessId: data.businessId },
          select: { branchId: true },
        })
      : null;
    const branch = initialStock > 0
      ? await prisma.branch.findFirst({
          where: {
            businessId: data.businessId,
            status: 'active',
            ...(user?.branchId ? { id: user.branchId } : {}),
          },
          orderBy: { id: 'asc' },
        })
      : null;

    if (initialStock > 0 && !branch) {
      throw new Error('An active business branch is required to record opening stock');
    }

    const product = await prisma.$transaction(async (tx) => {
      const created = await tx.product.create({
        data: {
          businessId: data.businessId,
          categoryId: data.categoryId ?? null,
          productCode: data.productCode,
          name: data.name,
          sku: data.sku ?? null,
          barcode: data.barcode ?? null,
          description: data.description ?? null,
          costPrice: data.costPrice,
          sellingPrice: data.sellingPrice,
          taxRate: data.taxRate ?? 0,
          reorderLevel: data.reorderLevel ?? 0,
          currentStock: initialStock,
          unit: data.unit ?? 'PCS',
          supplierId: data.supplierId ?? null,
          image: null,
          status: data.status ?? 'active',
        },
      });

      if (branch && initialStock > 0) {
        await tx.inventory.create({
          data: {
            businessId: data.businessId,
            branchId: branch.id,
            productId: created.id,
            quantity: initialStock,
          },
        });
        await tx.stockMovement.create({
          data: {
            businessId: data.businessId,
            branchId: branch.id,
            productId: created.id,
            movementType: 'in',
            quantity: initialStock,
            previousStock: 0,
            newStock: initialStock,
            referenceType: 'opening_stock',
            notes: 'Opening stock recorded when product was created',
            createdBy: audit.userId,
          },
        });
        await recordAuditLog(tx, {
          ...audit,
          businessId: data.businessId,
          module: 'inventory',
          action: 'opening_stock',
          resourceType: 'product',
          resourceId: created.id,
          oldValues: { branchId: branch.id, quantity: 0 },
          newValues: { branchId: branch.id, quantity: initialStock },
        });
      }

      await recordAuditLog(tx, {
        ...audit,
        businessId: data.businessId,
        module: 'products',
        action: 'create',
        resourceType: 'product',
        resourceId: created.id,
        newValues: productAuditValues(created),
      });

      return tx.product.findUniqueOrThrow({
        where: { id: created.id },
        include: {
          business: { select: { id: true, name: true } },
          category: { select: { id: true, name: true } },
          supplier: { select: { id: true, supplierCode: true, name: true } },
        },
      });
    });

    logger.info(`Product created: ${product.sku} (ID: ${product.id})`);

    return product;
  }

  /**
   * Update product
   */
  async updateProduct(id: number, businessId: number, data: Partial<{
    categoryId: number | null;
    supplierId: number | null;
    productCode: string;
    name: string;
    sku: string | null;
    barcode: string | null;
    description: string | null;
    unit: string;
    costPrice: number;
    sellingPrice: number;
    taxRate: number;
    reorderLevel: number;
    image: string | null;
    status: 'active' | 'inactive' | 'discontinued';
  }>, audit: AuditActor) {
    // Check if product exists
    const existingProduct = await prisma.product.findFirst({
      where: { id, businessId },
    });

    if (!existingProduct) {
      throw new Error('Product not found');
    }

    // If category is being updated, verify it exists and belongs to business
    if (data.categoryId !== undefined && data.categoryId !== null) {
      const category = await prisma.category.findFirst({
        where: {
          id: data.categoryId,
          businessId: existingProduct.businessId,
        },
      });

      if (!category) {
        throw new Error('Category not found or does not belong to this business');
      }
    }

    // If supplier is being updated, verify it exists and belongs to business
    if (data.supplierId !== undefined && data.supplierId !== null) {
      const supplier = await prisma.supplier.findFirst({
        where: {
          id: data.supplierId,
          businessId: existingProduct.businessId,
        },
      });

      if (!supplier) {
        throw new Error('Supplier not found or does not belong to this business');
      }
    }

    // If SKU is being updated, check uniqueness
    if (data.sku && data.sku !== existingProduct.sku) {
      const skuExists = await prisma.product.findFirst({
        where: {
          sku: data.sku,
          id: { not: id },
        },
      });

      if (skuExists) {
        throw Object.assign(new Error('SKU already exists'), { statusCode: 409 });
      }
    }

    // If barcode is being updated, check uniqueness
    if (data.barcode && data.barcode !== existingProduct.barcode) {
      const barcodeExists = await prisma.product.findFirst({
        where: {
          barcode: data.barcode,
          id: { not: id },
        },
      });

      if (barcodeExists) {
        throw Object.assign(new Error('Barcode already exists'), { statusCode: 409 });
      }
    }

    // Update product
    const product = await prisma.$transaction(async (tx) => {
      const updated = await tx.product.update({
        where: { id },
        data,
        include: {
          business: { select: { id: true, name: true } },
          category: { select: { id: true, name: true } },
          supplier: { select: { id: true, supplierCode: true, name: true } },
        },
      });
      await recordAuditLog(tx, {
        ...audit,
        businessId,
        module: 'products',
        action: 'update',
        resourceType: 'product',
        resourceId: id,
        oldValues: productAuditValues(existingProduct),
        newValues: productAuditValues(updated),
      });
      return updated;
    });

    logger.info(`Product updated: ${product.sku} (ID: ${product.id})`);

    return product;
  }

  /**
   * Delete product
   */
  async deleteProduct(id: number, businessId: number, audit: AuditActor) {
    // Check if product exists
    const product = await prisma.product.findFirst({
      where: { id, businessId },
      include: {
        _count: {
          select: {
            saleItems: true,
            orderItems: true,
            quotationItems: true,
            invoiceItems: true,
            purchaseOrderItems: true,
            inventory: true,
            stockMovements: true,
          },
        },
      },
    });

    if (!product) {
      throw new Error('Product not found');
    }

    // Check if product has any related records
    const hasSales = product._count.saleItems > 0;
    const hasPurchases = product._count.orderItems > 0 || product._count.purchaseOrderItems > 0;

    if (hasSales || hasPurchases) {
      throw new Error(
        'Cannot delete product with existing sales or purchase records. Set status to discontinued instead.'
      );
    }

    if (product._count.inventory > 0 || product._count.stockMovements > 0) {
      throw Object.assign(
        new Error('Cannot delete a product with inventory history. Set its status to inactive instead.'),
        { statusCode: 409 }
      );
    }

    // Delete product
    await prisma.$transaction(async (tx) => {
      await recordAuditLog(tx, {
        ...audit,
        businessId,
        module: 'products',
        action: 'delete',
        resourceType: 'product',
        resourceId: id,
        oldValues: productAuditValues(product),
      });
      await tx.product.delete({ where: { id } });
    });
    await this.removeStoredImage(product.image);

    logger.info(`Product deleted: ID ${id}`);

    return { message: 'Product deleted successfully' };
  }

  /**
   * Update product stock
   */
  async updateStock(id: number, businessId: number, audit: AuditActor, data: {
    quantity: number;
    type: 'ADD' | 'SUBTRACT' | 'SET';
    reason: string;
  }) {
    // Check if product exists
    const product = await prisma.product.findFirst({
      where: { id, businessId },
    });

    if (!product) {
      throw new Error('Product not found');
    }

    const user = await prisma.user.findFirst({
      where: { id: audit.userId, businessId },
      select: { branchId: true },
    });
    const branch = user?.branchId
      ? await prisma.branch.findFirst({ where: { id: user.branchId, businessId, status: 'active' } })
      : await prisma.branch.findFirst({ where: { businessId, status: 'active' }, orderBy: { id: 'asc' } });

    if (!branch) {
      throw new Error('An active business branch is required to adjust stock');
    }

    const result = await prisma.$transaction(async (tx) => {
      const inventory = await tx.inventory.findUnique({
        where: { branchId_productId: { branchId: branch.id, productId: id } },
      });
      const previousBranchStock = inventory?.quantity ?? 0;
      const newBranchStock = data.type === 'SET'
        ? data.quantity
        : previousBranchStock + (data.type === 'ADD' ? data.quantity : -data.quantity);

      if (newBranchStock < 0) {
        throw new Error('Insufficient stock quantity');
      }

      const delta = newBranchStock - previousBranchStock;

      await tx.inventory.upsert({
        where: { branchId_productId: { branchId: branch.id, productId: id } },
        create: {
          businessId,
          branchId: branch.id,
          productId: id,
          quantity: newBranchStock,
        },
        update: { quantity: newBranchStock },
      });

      const totalStock = await tx.inventory.aggregate({
        where: { businessId, productId: id },
        _sum: { quantity: true },
      });

      await tx.stockMovement.create({
        data: {
          businessId,
          branchId: branch.id,
          productId: id,
          movementType: data.type === 'SET' ? 'adjustment' : data.type === 'ADD' ? 'in' : 'out',
          quantity: Math.abs(delta),
          previousStock: previousBranchStock,
          newStock: newBranchStock,
          referenceType: 'manual_adjustment',
          notes: data.reason,
          createdBy: audit.userId,
        },
      });

      const updatedProduct = await tx.product.update({
        where: { id },
        data: { currentStock: totalStock._sum.quantity ?? 0 },
        include: { category: { select: { id: true, name: true } } },
      });

      await recordAuditLog(tx, {
        ...audit,
        businessId,
        module: 'inventory',
        action: 'adjust_stock',
        resourceType: 'product',
        resourceId: id,
        oldValues: {
          branchId: branch.id,
          branchStock: previousBranchStock,
          totalStock: product.currentStock,
        },
        newValues: {
          branchId: branch.id,
          branchStock: newBranchStock,
          totalStock: updatedProduct.currentStock,
          adjustmentType: data.type,
          quantity: data.quantity,
          reason: data.reason,
        },
      });

      return { updatedProduct, previousBranchStock, newBranchStock };
    });

    logger.info(`Stock updated for product ${product.sku}: ${product.currentStock} → ${result.updatedProduct.currentStock} (${data.type})`);

    return {
      ...result.updatedProduct,
      previousQuantity: result.previousBranchStock,
      isLowStock: result.updatedProduct.reorderLevel > 0 && result.updatedProduct.currentStock <= result.updatedProduct.reorderLevel,
      isOutOfStock: result.updatedProduct.currentStock === 0,
    };
  }

  async saveProductImage(id: number, businessId: number, audit: AuditActor, buffer: Buffer) {
    if (buffer.length === 0 || buffer.length > config.upload.maxFileSize) {
      throw Object.assign(new Error('Image must be no larger than 5 MB'), { statusCode: 400 });
    }

    const extension = this.getImageExtension(buffer);
    if (!extension) {
      throw Object.assign(new Error('Only JPEG, PNG, and WebP images are supported'), { statusCode: 400 });
    }

    const product = await prisma.product.findFirst({ where: { id, businessId } });
    if (!product) {
      throw Object.assign(new Error('Product not found'), { statusCode: 404 });
    }

    const filename = `${randomUUID()}.${extension}`;
    const productImageDirectory = path.resolve(config.upload.uploadDir, 'products');
    const imagePath = path.join(productImageDirectory, filename);
    await mkdir(productImageDirectory, { recursive: true });
    await writeFile(imagePath, buffer, { flag: 'wx' });

    try {
      const updatedProduct = await prisma.$transaction(async (tx) => {
        const updated = await tx.product.update({
          where: { id },
          data: { image: `/uploads/products/${filename}` },
        });
        await recordAuditLog(tx, {
          ...audit,
          businessId,
          module: 'products',
          action: 'upload_image',
          resourceType: 'product',
          resourceId: id,
          oldValues: { image: product.image },
          newValues: { image: updated.image },
        });
        return updated;
      });
      await this.removeStoredImage(product.image);
      return updatedProduct;
    } catch (error) {
      await unlink(imagePath);
      throw error;
    }
  }

  async removeProductImage(id: number, businessId: number, audit: AuditActor) {
    const product = await prisma.product.findFirst({ where: { id, businessId } });
    if (!product) {
      throw Object.assign(new Error('Product not found'), { statusCode: 404 });
    }
    if (!product.image) return product;

    const updatedProduct = await prisma.$transaction(async (tx) => {
      const updated = await tx.product.update({
        where: { id },
        data: { image: null },
      });
      await recordAuditLog(tx, {
        ...audit,
        businessId,
        module: 'products',
        action: 'remove_image',
        resourceType: 'product',
        resourceId: id,
        oldValues: { image: product.image },
        newValues: { image: null },
      });
      return updated;
    });
    await this.removeStoredImage(product.image);
    return updatedProduct;
  }

  private getImageExtension(buffer: Buffer): string | null {
    if (buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'jpg';
    if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
    if (
      buffer.length >= 12 &&
      buffer.toString('ascii', 0, 4) === 'RIFF' &&
      buffer.toString('ascii', 8, 12) === 'WEBP'
    ) return 'webp';
    return null;
  }

  private async removeStoredImage(image: string | null) {
    const filename = image?.startsWith('/uploads/products/')
      ? path.basename(image)
      : null;
    if (!filename) return;

    try {
      await unlink(path.resolve(config.upload.uploadDir, 'products', filename));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        logger.error('Failed to remove product image file', { filename, error });
      }
    }
  }

  /**
   * Get low stock products
   */
  async getLowStockProducts(businessId: number) {
    const products = await prisma.product.findMany({
      where: {
        businessId,
        status: 'active',
        reorderLevel: { gt: 0 },
      },
    });

    // Filter products where stock is at or below threshold
    const lowStockProducts = products.filter(
      product => product.currentStock <= product.reorderLevel
    );

    return lowStockProducts.map(product => ({
      ...product,
      isLowStock: true,
      isOutOfStock: product.currentStock === 0,
      stockDeficit: product.reorderLevel - product.currentStock,
    }));
  }
}

export default new ProductService();
