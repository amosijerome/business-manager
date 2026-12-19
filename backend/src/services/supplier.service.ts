import { PrismaClient } from '@prisma/client';
import { logger } from '../utils/logger';
import { getPaginationParams } from '../utils/pagination';

const prisma = new PrismaClient();

export class SupplierService {
  /**
   * Get all suppliers with pagination and filtering
   */
  async getAllSuppliers(options: {
    page?: number;
    limit?: number;
    search?: string;
    businessId?: number;
    status?: string;
  }) {
    const { skip, take, page } = getPaginationParams(options.page, options.limit);

    // Build where clause
    const where: any = {};

    if (options.businessId) {
      where.businessId = options.businessId;
    }

    if (options.status) {
      where.status = options.status;
    }

    if (options.search) {
      where.OR = [
        { supplierCode: { contains: options.search } },
        { name: { contains: options.search } },
        { contactPerson: { contains: options.search } },
        { email: { contains: options.search } },
        { phone: { contains: options.search } },
      ];
    }

    // Get suppliers with pagination
    const [suppliers, total] = await Promise.all([
      prisma.supplier.findMany({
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
        },
        orderBy: {
          createdAt: 'desc',
        },
      }),
      prisma.supplier.count({ where }),
    ]);

    return {
      data: suppliers,
      pagination: {
        page,
        limit: take,
        total,
        totalPages: Math.ceil(total / take),
      },
    };
  }

  /**
   * Get supplier by ID
   */
  async getSupplierById(id: number, businessId?: number) {
    const supplier = await prisma.supplier.findFirst({
      where: {
        id,
        ...(businessId ? { businessId } : {}),
      },
      include: {
        business: {
          select: {
            id: true,
            name: true,
          },
        },
        _count: {
          select: {
            products: true,
            purchaseOrders: true,
          },
        },
      },
    });

    if (!supplier) {
      throw new Error('Supplier not found');
    }

    return supplier;
  }

  /**
   * Create new supplier
   */
  async createSupplier(data: {
    businessId: number;
    supplierCode: string;
    name: string;
    contactPerson?: string | null;
    email?: string | null;
    phone?: string | null;
    address?: string | null;
    city?: string | null;
    country?: string | null;
    status?: string;
  }) {
    // Verify business exists
    const business = await prisma.business.findUnique({
      where: { id: data.businessId },
    });

    if (!business) {
      throw new Error('Business not found');
    }

    // Check if supplier code already exists in this business
    const existingSupplier = await prisma.supplier.findFirst({
      where: {
        businessId: data.businessId,
        supplierCode: data.supplierCode,
      },
    });

    if (existingSupplier) {
      throw new Error('Supplier code already exists in this business');
    }

    // Check if email already exists in this business (if provided)
    if (data.email) {
      const existingEmail = await prisma.supplier.findFirst({
        where: {
          businessId: data.businessId,
          email: data.email,
        },
      });

      if (existingEmail) {
        throw new Error('Email already exists in this business');
      }
    }

    // Create supplier
    const supplier = await prisma.supplier.create({
      data: {
        businessId: data.businessId,
        supplierCode: data.supplierCode,
        name: data.name,
        contactPerson: data.contactPerson ?? null,
        email: data.email ?? null,
        phone: data.phone ?? null,
        address: data.address ?? null,
        city: data.city ?? null,
        country: data.country ?? null,
        status: (data.status as any) ?? 'active',
        balance: 0,
      },
      include: {
        business: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    logger.info(`Supplier created: ${supplier.supplierCode} (ID: ${supplier.id})`);

    return supplier;
  }

  /**
   * Update supplier
   */
  async updateSupplier(
    id: number,
    businessId: number,
    data: Partial<{
      supplierCode: string;
      name: string;
      contactPerson: string | null;
      email: string | null;
      phone: string | null;
      address: string | null;
      city: string | null;
      country: string | null;
      status: string;
    }>
  ) {
    // Check if supplier exists in the authenticated business
    const existingSupplier = await prisma.supplier.findFirst({
      where: { id, businessId },
    });

    if (!existingSupplier) {
      throw new Error('Supplier not found');
    }

    // If supplier code is being updated, check uniqueness
    if (data.supplierCode && data.supplierCode !== existingSupplier.supplierCode) {
      const codeExists = await prisma.supplier.findFirst({
        where: {
          businessId: existingSupplier.businessId,
          supplierCode: data.supplierCode,
          id: { not: id },
        },
      });

      if (codeExists) {
        throw new Error('Supplier code already exists in this business');
      }
    }

    // If email is being updated, check uniqueness
    if (data.email && data.email !== existingSupplier.email) {
      const emailExists = await prisma.supplier.findFirst({
        where: {
          businessId: existingSupplier.businessId,
          email: data.email,
          id: { not: id },
        },
      });

      if (emailExists) {
        throw new Error('Email already exists in this business');
      }
    }

    const safeData = {
      ...(data.supplierCode !== undefined ? { supplierCode: data.supplierCode } : {}),
      ...(data.name !== undefined ? { name: data.name } : {}),
      ...(data.contactPerson !== undefined ? { contactPerson: data.contactPerson ?? null } : {}),
      ...(data.email !== undefined ? { email: data.email ?? null } : {}),
      ...(data.phone !== undefined ? { phone: data.phone ?? null } : {}),
      ...(data.address !== undefined ? { address: data.address ?? null } : {}),
      ...(data.city !== undefined ? { city: data.city ?? null } : {}),
      ...(data.country !== undefined ? { country: data.country ?? null } : {}),
      ...(data.status !== undefined ? { status: data.status as any } : {}),
    };

    // Update supplier
    const supplier = await prisma.supplier.update({
      where: { id },
      data: safeData,
      include: {
        business: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    logger.info(`Supplier updated: ${supplier.supplierCode} (ID: ${supplier.id})`);

    return supplier;
  }

  /**
   * Delete supplier
   */
  async deleteSupplier(id: number, businessId: number) {
    // Check if supplier exists within the authenticated business
    const supplier = await prisma.supplier.findFirst({
      where: { id, businessId },
      include: {
        _count: {
          select: {
            products: true,
            purchaseOrders: true,
          },
        },
      },
    });

    if (!supplier) {
      throw new Error('Supplier not found');
    }

    // Check if supplier has any related records
    const hasProducts = supplier._count.products > 0;
    const hasPurchaseOrders = supplier._count.purchaseOrders > 0;

    if (hasProducts || hasPurchaseOrders) {
      throw new Error(
        'Cannot delete supplier with existing products or purchase orders. Set status to INACTIVE instead.'
      );
    }

    // Delete supplier
    await prisma.supplier.delete({
      where: { id },
    });

    logger.info(`Supplier deleted: ID ${id}`);

    return { message: 'Supplier deleted successfully' };
  }

  /**
   * Get supplier balance
   */
  async getSupplierBalance(id: number, businessId: number) {
    const supplier = await prisma.supplier.findFirst({
      where: { id, businessId },
      select: {
        id: true,
        supplierCode: true,
        name: true,
        balance: true,
      },
    });

    if (!supplier) {
      throw new Error('Supplier not found');
    }

    return supplier;
  }
}

export default new SupplierService();
