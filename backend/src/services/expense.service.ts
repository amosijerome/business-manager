import { PrismaClient, Prisma } from '@prisma/client';
import { logger } from '../utils/logger';
import { getPaginationParams } from '../utils/pagination';

const prisma = new PrismaClient();

export class ExpenseService {
  /**
   * Generate unique expense number
   */
  private async generateExpenseNumber(_businessId: number, branchId: number): Promise<string> {
    const date = new Date();
    const year = date.getFullYear().toString().slice(-2);
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    
    const branch = await prisma.branch.findUnique({
      where: { id: branchId },
      select: { code: true },
    });

    const branchCode = branch?.code || 'BR';
    const startOfDay = new Date(date.setHours(0, 0, 0, 0));
    const count = await prisma.expense.count({
      where: { branchId, createdAt: { gte: startOfDay } },
    });

    return `EXP-${branchCode}-${year}${month}-${(count + 1).toString().padStart(4, '0')}`;
  }

  // ============ EXPENSE CATEGORIES ============

  /**
   * Get all expense categories
   */
  async getAllExpenseCategories(businessId?: number, status?: string) {
    const where: any = {};
    if (businessId) where.businessId = businessId;
    if (status) where.status = status;

    const categories = await prisma.expenseCategory.findMany({
      where,
      include: {
        business: { select: { id: true, name: true } },
        _count: { select: { expenses: true } },
      },
      orderBy: { name: 'asc' },
    });

    return categories;
  }

  /**
   * Get expense category by ID
   */
  async getExpenseCategoryById(id: number) {
    const category = await prisma.expenseCategory.findUnique({
      where: { id },
      include: {
        business: { select: { id: true, name: true } },
        _count: { select: { expenses: true } },
      },
    });

    if (!category) {
      throw new Error('Expense category not found');
    }

    return category;
  }

  /**
   * Create expense category
   */
  async createExpenseCategory(data: {
    businessId: number;
    name: string;
    description?: string | null;
  }) {
    // Check for duplicate name
    const existing = await prisma.expenseCategory.findFirst({
      where: { businessId: data.businessId, name: data.name },
    });

    if (existing) {
      throw new Error('Expense category with this name already exists');
    }

    const category = await prisma.expenseCategory.create({
      data: {
        businessId: data.businessId,
        name: data.name,
        description: data.description,
        status: 'active',
      },
      include: {
        business: { select: { id: true, name: true } },
      },
    });

    logger.info(`Expense category created: ${category.name} (ID: ${category.id})`);
    return category;
  }

  /**
   * Update expense category
   */
  async updateExpenseCategory(
    id: number,
    data: Partial<{
      name: string;
      description: string | null;
      status: string;
    }>
  ) {
    const existing = await prisma.expenseCategory.findUnique({ where: { id } });
    if (!existing) throw new Error('Expense category not found');

    // Check for duplicate name if changing
    if (data.name && data.name !== existing.name) {
      const duplicate = await prisma.expenseCategory.findFirst({
        where: {
          businessId: existing.businessId,
          name: data.name,
          id: { not: id },
        },
      });

      if (duplicate) {
        throw new Error('Expense category with this name already exists');
      }
    }

    const category = await prisma.expenseCategory.update({
      where: { id },
      data: data as any,
      include: {
        business: { select: { id: true, name: true } },
        _count: { select: { expenses: true } },
      },
    });

    logger.info(`Expense category updated: ${category.name} (ID: ${category.id})`);
    return category;
  }

  /**
   * Delete expense category
   */
  async deleteExpenseCategory(id: number) {
    const category = await prisma.expenseCategory.findUnique({
      where: { id },
      include: { _count: { select: { expenses: true } } },
    });

    if (!category) throw new Error('Expense category not found');

    if (category._count.expenses > 0) {
      throw new Error('Cannot delete category with existing expenses');
    }

    await prisma.expenseCategory.delete({ where: { id } });

    logger.info(`Expense category deleted: ${category.name} (ID: ${category.id})`);
    return { message: 'Expense category deleted successfully' };
  }

  // ============ EXPENSES ============

  /**
   * Get all expenses with pagination and filtering
   */
  async getAllExpenses(options: {
    page?: number;
    limit?: number;
    businessId?: number;
    branchId?: number;
    categoryId?: number;
    approvalStatus?: string;
    startDate?: string;
    endDate?: string;
  }) {
    const { skip, take, page } = getPaginationParams(options.page, options.limit);

    const where: any = {};
    if (options.businessId) where.businessId = options.businessId;
    if (options.branchId) where.branchId = options.branchId;
    if (options.categoryId) where.categoryId = options.categoryId;
    if (options.approvalStatus) where.approvalStatus = options.approvalStatus;

    if (options.startDate || options.endDate) {
      where.expenseDate = {};
      if (options.startDate) where.expenseDate.gte = new Date(options.startDate);
      if (options.endDate) where.expenseDate.lte = new Date(options.endDate);
    }

    const [expenses, total] = await Promise.all([
      prisma.expense.findMany({
        where,
        skip,
        take,
        include: {
          business: { select: { id: true, name: true } },
          branch: { select: { id: true, name: true, code: true } },
          category: { select: { id: true, name: true } },
          user: { select: { id: true, email: true } },
          approver: { select: { id: true, email: true } },
        },
        orderBy: { expenseDate: 'desc' },
      }),
      prisma.expense.count({ where }),
    ]);

    return {
      data: expenses,
      pagination: { page, limit: take, total, totalPages: Math.ceil(total / take) },
    };
  }

  /**
   * Get expense by ID
   */
  async getExpenseById(id: number) {
    const expense = await prisma.expense.findUnique({
      where: { id },
      include: {
        business: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true, code: true } },
        category: { select: { id: true, name: true, description: true } },
        user: { select: { id: true, email: true } },
        approver: { select: { id: true, email: true } },
      },
    });

    if (!expense) {
      throw new Error('Expense not found');
    }

    return expense;
  }

  /**
   * Create new expense
   */
  async createExpense(
    data: {
      businessId: number;
      branchId: number;
      categoryId: number;
      description: string;
      amount: number;
      expenseDate: string;
      paymentMethod?: string | null;
      receipt?: string | null;
      notes?: string | null;
    },
    userId: number
  ) {
    // Verify branch and category
    const [branch, category] = await Promise.all([
      prisma.branch.findFirst({ where: { id: data.branchId, businessId: data.businessId } }),
      prisma.expenseCategory.findFirst({ where: { id: data.categoryId, businessId: data.businessId } }),
    ]);

    if (!branch) throw new Error('Branch not found or does not belong to this business');
    if (!category) throw new Error('Expense category not found or does not belong to this business');
    if (category.status !== 'active') throw new Error('Cannot create expense in inactive category');

    // Generate expense number
    const expenseNumber = await this.generateExpenseNumber(data.businessId, data.branchId);

    const expense = await prisma.expense.create({
      data: {
        businessId: data.businessId,
        branchId: data.branchId,
        expenseNumber,
        categoryId: data.categoryId,
        description: data.description,
        amount: new Prisma.Decimal(data.amount),
        expenseDate: new Date(data.expenseDate),
        paymentMethod: data.paymentMethod,
        receipt: data.receipt,
        approvalStatus: 'pending',
        notes: data.notes,
        createdBy: userId,
      },
      include: {
        business: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true, code: true } },
        category: { select: { id: true, name: true } },
        user: { select: { id: true, email: true } },
      },
    });

    logger.info(`Expense created: ${expense.expenseNumber} (ID: ${expense.id}) - Amount: ${data.amount}`);
    return expense;
  }

  /**
   * Update expense
   */
  async updateExpense(
    id: number,
    data: Partial<{
      categoryId: number;
      description: string;
      amount: number;
      expenseDate: string;
      paymentMethod: string | null;
      receipt: string | null;
      notes: string | null;
    }>
  ) {
    const existing = await prisma.expense.findUnique({ where: { id } });
    if (!existing) throw new Error('Expense not found');
    if (existing.approvalStatus === 'approved') throw new Error('Cannot update approved expense');
    if (existing.approvalStatus === 'rejected') throw new Error('Cannot update rejected expense');

    // Verify category if changing
    if (data.categoryId) {
      const category = await prisma.expenseCategory.findFirst({
        where: { id: data.categoryId, businessId: existing.businessId },
      });
      if (!category) throw new Error('Expense category not found or does not belong to this business');
      if (category.status !== 'active') throw new Error('Cannot update to inactive category');
    }

    const updateData: any = { ...data };
    if (data.amount !== undefined) updateData.amount = new Prisma.Decimal(data.amount);
    if (data.expenseDate) updateData.expenseDate = new Date(data.expenseDate);

    const expense = await prisma.expense.update({
      where: { id },
      data: updateData,
      include: {
        business: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true } },
        category: { select: { id: true, name: true } },
        user: { select: { id: true, email: true } },
      },
    });

    logger.info(`Expense updated: ${expense.expenseNumber} (ID: ${expense.id})`);
    return expense;
  }

  /**
   * Approve expense
   */
  async approveExpense(id: number, userId: number, notes?: string | null) {
    const expense = await prisma.expense.findUnique({ where: { id } });
    if (!expense) throw new Error('Expense not found');
    if (expense.approvalStatus !== 'pending') throw new Error('Only pending expenses can be approved');

    const updated = await prisma.expense.update({
      where: { id },
      data: {
        approvalStatus: 'approved',
        approvedBy: userId,
        approvedAt: new Date(),
        notes: notes ? (expense.notes ? `${expense.notes}\n\nApproval: ${notes}` : `Approval: ${notes}`) : expense.notes,
      },
      include: {
        business: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true } },
        category: { select: { id: true, name: true } },
        user: { select: { id: true, email: true } },
        approver: { select: { id: true, email: true } },
      },
    });

    logger.info(`Expense approved: ${expense.expenseNumber} - Approver: ${userId}`);
    return updated;
  }

  /**
   * Reject expense
   */
  async rejectExpense(id: number, userId: number, reason: string) {
    const expense = await prisma.expense.findUnique({ where: { id } });
    if (!expense) throw new Error('Expense not found');
    if (expense.approvalStatus !== 'pending') throw new Error('Only pending expenses can be rejected');

    const updated = await prisma.expense.update({
      where: { id },
      data: {
        approvalStatus: 'rejected',
        approvedBy: userId,
        approvedAt: new Date(),
        notes: expense.notes ? `${expense.notes}\n\nRejection: ${reason}` : `Rejection: ${reason}`,
      },
      include: {
        business: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true } },
        category: { select: { id: true, name: true } },
        user: { select: { id: true, email: true } },
        approver: { select: { id: true, email: true } },
      },
    });

    logger.info(`Expense rejected: ${expense.expenseNumber} - Approver: ${userId} - Reason: ${reason}`);
    return updated;
  }

  /**
   * Delete expense
   */
  async deleteExpense(id: number) {
    const expense = await prisma.expense.findUnique({ where: { id } });
    if (!expense) throw new Error('Expense not found');
    if (expense.approvalStatus === 'approved') throw new Error('Cannot delete approved expense');

    await prisma.expense.delete({ where: { id } });

    logger.info(`Expense deleted: ${expense.expenseNumber} (ID: ${expense.id})`);
    return { message: 'Expense deleted successfully' };
  }

  /**
   * Get expense statistics
   */
  async getExpenseStats(businessId: number, branchId?: number, startDate?: string, endDate?: string) {
    const where: any = { businessId, approvalStatus: 'approved' };
    if (branchId) where.branchId = branchId;
    
    if (startDate || endDate) {
      where.expenseDate = {};
      if (startDate) where.expenseDate.gte = new Date(startDate);
      if (endDate) where.expenseDate.lte = new Date(endDate);
    }

    const [totalExpenses, categoryBreakdown, statusBreakdown] = await Promise.all([
      prisma.expense.aggregate({
        where,
        _sum: { amount: true },
        _count: true,
      }),
      prisma.expense.groupBy({
        by: ['categoryId'],
        where,
        _sum: { amount: true },
        _count: true,
      }),
      prisma.expense.groupBy({
        by: ['approvalStatus'],
        where: { businessId, ...(branchId ? { branchId } : {}) },
        _sum: { amount: true },
        _count: true,
      }),
    ]);

    // Enrich category breakdown with category names
    const categoryIds = categoryBreakdown.map(c => c.categoryId);
    const categories = await prisma.expenseCategory.findMany({
      where: { id: { in: categoryIds } },
      select: { id: true, name: true },
    });

    const categoryMap = new Map(categories.map(c => [c.id, c.name]));

    return {
      total: {
        amount: totalExpenses._sum.amount || 0,
        count: totalExpenses._count,
      },
      byCategory: categoryBreakdown.map(c => ({
        categoryId: c.categoryId,
        categoryName: categoryMap.get(c.categoryId) || 'Unknown',
        amount: c._sum.amount || 0,
        count: c._count,
      })),
      byStatus: statusBreakdown.map(s => ({
        status: s.approvalStatus,
        amount: s._sum.amount || 0,
        count: s._count,
      })),
    };
  }
}

export default new ExpenseService();
