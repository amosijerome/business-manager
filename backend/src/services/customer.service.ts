import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { logger } from '../utils/logger';
import { getPaginationParams } from '../utils/pagination';
import { hashPassword } from '../utils/password';

const prisma = new PrismaClient();

export class CustomerService {
  /**
   * Get all customers with pagination and filtering
   */
  async getAllCustomers(options: {
    page?: number;
    limit?: number;
    search?: string;
    businessId?: number;
    category?: string;
    status?: string;
  }) {
    const { skip, take, page } = getPaginationParams(options.page, options.limit);

    // Build where clause
    const where: any = {};

    if (options.businessId) {
      where.businessId = options.businessId;
    }

    if (options.category) {
      where.category = options.category;
    }

    if (options.status) {
      where.status = options.status;
    }

    if (options.search) {
      where.OR = [
        { customerCode: { contains: options.search } },
        { fullName: { contains: options.search } },
        { companyName: { contains: options.search } },
        { email: { contains: options.search } },
        { phone: { contains: options.search } },
      ];
    }

    // Get customers with pagination
    const [customers, total] = await Promise.all([
      prisma.customer.findMany({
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
      prisma.customer.count({ where }),
    ]);

    return {
      data: customers,
      pagination: {
        page,
        limit: take,
        total,
        totalPages: Math.ceil(total / take),
      },
    };
  }

  /**
   * Get customer by ID
   */
  async getCustomerById(id: number, businessId?: number) {
    const customer = await prisma.customer.findFirst({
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
            sales: true,
            invoices: true,
            payments: true,
          },
        },
      },
    });

    if (!customer) {
      throw new Error('Customer not found');
    }

    return customer;
  }

  /**
   * Create new customer
   */
  async createCustomer(data: {
    businessId: number;
    customerCode: string;
    fullName: string;
    companyName?: string | null;
    email?: string | null;
    phone?: string | null;
    address?: string | null;
    city?: string | null;
    category?: string | null;
    creditLimit?: number;
    status?: 'active' | 'inactive';
    branchId?: number | null;
    password?: string | null;
  }) {
    // Verify business exists
    const business = await prisma.business.findUnique({
      where: { id: data.businessId },
      include: { branches: { where: { status: 'active' }, orderBy: { id: 'asc' }, take: 1 } },
    });

    if (!business) {
      throw new Error('Business not found');
    }

    const branchId = data.branchId ?? business.branches[0]?.id ?? null;
    if (!branchId) {
      throw new Error('The business needs an active branch before creating a customer account');
    }

    // Check if customer code already exists in this business
    const existingCustomer = await prisma.customer.findFirst({
      where: {
        businessId: data.businessId,
        customerCode: data.customerCode,
      },
    });

    if (existingCustomer) {
      throw new Error('Customer code already exists in this business');
    }

    // Check if email already exists in this business (if provided)
    if (data.email) {
      const normalizedEmail = data.email.trim().toLowerCase();
      const existingEmail = await prisma.customer.findFirst({
        where: {
          businessId: data.businessId,
          email: normalizedEmail,
        },
      });

      if (existingEmail) {
        throw new Error('Email already exists in this business');
      }
    }

    // Create customer
    let customer = await prisma.customer.create({
      data: {
        businessId: data.businessId,
        customerCode: data.customerCode,
        fullName: data.fullName,
        companyName: data.companyName ?? null,
        email: data.email?.trim().toLowerCase() ?? null,
        phone: data.phone ?? null,
        address: data.address ?? null,
        city: data.city ?? null,
        category: data.category ?? null,
        creditLimit: data.creditLimit ?? 0,
        balance: 0,
        status: data.status ?? 'active',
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

    let portalPassword: string | undefined;
    if (data.email) {
      const email = data.email.trim().toLowerCase();
      const role = await prisma.role.upsert({
        where: { name: 'customer' },
        create: { name: 'customer', description: 'Customer portal access', isSystem: true },
        update: {},
      });

      let user = await prisma.user.findUnique({ where: { email } });
      const passwordValue = data.password?.trim() || randomUUID().replace(/-/g, '').slice(0, 16);

      if (!user) {
        const usernameBase = email.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '').slice(0, 40) || 'customer';
        const username = `${usernameBase}_${randomUUID().slice(0, 6)}`;
        const passwordHash = await hashPassword(passwordValue);

        user = await prisma.user.create({
          data: {
            businessId: data.businessId,
            branchId,
            username,
            email,
            passwordHash,
            fullName: data.fullName,
            phone: data.phone ?? null,
            status: 'active',
          },
        });
        portalPassword = passwordValue;
      } else if (user.businessId !== data.businessId) {
        throw new Error('A user with this email already exists for a different business');
      }

      await prisma.userRole.upsert({
        where: {
          userId_roleId: {
            userId: user.id,
            roleId: role.id,
          },
        },
        update: {},
        create: { userId: user.id, roleId: role.id },
      });

      if (!customer.userId) {
        customer = await prisma.customer.update({
          where: { id: customer.id },
          data: { userId: user.id },
          include: {
            business: {
              select: { id: true, name: true },
            },
          },
        });
      }

      if (data.password) {
        portalPassword = undefined;
      }
    }

    logger.info(`Customer created: ${customer.customerCode} (ID: ${customer.id})`);

    return {
      ...customer,
      ...(portalPassword ? { portalPassword } : {}),
      ...(customer.userId ? { userId: customer.userId } : {}),
      portalAccountCreated: Boolean(portalPassword || customer.userId),
    };
  }

  /**
   * Update customer
   */
  async updateCustomer(
    id: number,
    businessId: number,
    data: Partial<{
      customerCode: string;
      fullName: string;
      companyName: string | null;
      email: string | null;
      phone: string | null;
      address: string | null;
      city: string | null;
      category: string | null;
      creditLimit: number;
      status: 'active' | 'inactive';
    }>
  ) {
    // Check if customer exists in the authenticated business
    const existingCustomer = await prisma.customer.findFirst({
      where: { id, businessId },
    });

    if (!existingCustomer) {
      throw new Error('Customer not found');
    }

    // If customer code is being updated, check uniqueness
    if (data.customerCode && data.customerCode !== existingCustomer.customerCode) {
      const codeExists = await prisma.customer.findFirst({
        where: {
          businessId: existingCustomer.businessId,
          customerCode: data.customerCode,
          id: { not: id },
        },
      });

      if (codeExists) {
        throw new Error('Customer code already exists in this business');
      }
    }

    // If email is being updated, check uniqueness
    if (data.email && data.email !== existingCustomer.email) {
      const emailExists = await prisma.customer.findFirst({
        where: {
          businessId: existingCustomer.businessId,
          email: data.email,
          id: { not: id },
        },
      });

      if (emailExists) {
        throw new Error('Email already exists in this business');
      }
    }

    // Update customer
    const customer = await prisma.customer.update({
      where: { id },
      data,
      include: {
        business: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    logger.info(`Customer updated: ${customer.customerCode} (ID: ${customer.id})`);

    return customer;
  }

  /**
   * Delete customer
   */
  async deleteCustomer(id: number, businessId: number) {
    // Check if customer exists within the authenticated business
    const customer = await prisma.customer.findFirst({
      where: { id, businessId },
      include: {
        _count: {
          select: {
            sales: true,
            invoices: true,
            payments: true,
          },
        },
      },
    });

    if (!customer) {
      throw new Error('Customer not found');
    }

    // Check if customer has any related records
    const hasSales = customer._count.sales > 0;
    const hasInvoices = customer._count.invoices > 0;
    const hasPayments = customer._count.payments > 0;

    if (hasSales || hasInvoices || hasPayments) {
      throw new Error(
        'Cannot delete customer with existing sales, invoices, or payments. Set status to INACTIVE instead.'
      );
    }

    // Delete customer
    await prisma.customer.delete({
      where: { id },
    });

    logger.info(`Customer deleted: ID ${id}`);

    return { message: 'Customer deleted successfully' };
  }

  /**
   * Get customer balance
   */
  async getCustomerBalance(id: number, businessId: number) {
    const customer = await prisma.customer.findFirst({
      where: { id, businessId },
      select: {
        id: true,
        customerCode: true,
        fullName: true,
        balance: true,
        creditLimit: true,
      },
    });

    if (!customer) {
      throw new Error('Customer not found');
    }

    return {
      ...customer,
      availableCredit: Number(customer.creditLimit) - Number(customer.balance),
    };
  }
}

export default new CustomerService();
