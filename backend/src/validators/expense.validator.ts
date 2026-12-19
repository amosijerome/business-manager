import { z } from 'zod';

// Approval status enum
export const approvalStatusSchema = z.enum(['pending', 'approved', 'rejected']);

// Expense category schema
export const createExpenseCategorySchema = z.object({
  body: z.object({
    businessId: z.number().int().positive('Business ID is required'),
    name: z.string().min(1).max(100, 'Name must be 100 characters or less'),
    description: z.string().max(500).optional().nullable(),
  }),
});

export const updateExpenseCategorySchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/).transform(Number),
  }),
  body: z.object({
    name: z.string().min(1).max(100).optional(),
    description: z.string().max(500).optional().nullable(),
    status: z.enum(['active', 'inactive']).optional(),
  }),
});

export const getExpenseCategorySchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/).transform(Number),
  }),
});

export const getExpenseCategoriesSchema = z.object({
  query: z.object({
    businessId: z.string().regex(/^\d+$/).transform(Number).optional(),
    status: z.enum(['active', 'inactive']).optional(),
  }),
});

// Expense schema
export const createExpenseSchema = z.object({
  body: z.object({
    businessId: z.number().int().positive('Business ID is required'),
    branchId: z.number().int().positive('Branch ID is required'),
    categoryId: z.number().int().positive('Category ID is required'),
    description: z.string().min(1, 'Description is required').max(1000),
    amount: z.number().positive('Amount must be positive'),
    expenseDate: z.string().optional().transform(val => val || new Date().toISOString().split('T')[0]),
    paymentMethod: z.string().max(50).optional().nullable(),
    receipt: z.string().max(255).optional().nullable(),
    notes: z.string().max(1000).optional().nullable(),
  }),
});

export const updateExpenseSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/).transform(Number),
  }),
  body: z.object({
    categoryId: z.number().int().positive().optional(),
    description: z.string().min(1).max(1000).optional(),
    amount: z.number().positive().optional(),
    expenseDate: z.string().optional(),
    paymentMethod: z.string().max(50).optional().nullable(),
    receipt: z.string().max(255).optional().nullable(),
    notes: z.string().max(1000).optional().nullable(),
  }),
});

export const getExpenseSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/).transform(Number),
  }),
});

export const approveExpenseSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/).transform(Number),
  }),
  body: z.object({
    notes: z.string().max(500).optional().nullable(),
  }),
});

export const rejectExpenseSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/).transform(Number),
  }),
  body: z.object({
    reason: z.string().min(5, 'Rejection reason is required').max(500),
  }),
});

export const getExpensesSchema = z.object({
  query: z.object({
    page: z.string().regex(/^\d+$/).transform(Number).optional(),
    limit: z.string().regex(/^\d+$/).transform(Number).optional(),
    businessId: z.string().regex(/^\d+$/).transform(Number).optional(),
    branchId: z.string().regex(/^\d+$/).transform(Number).optional(),
    categoryId: z.string().regex(/^\d+$/).transform(Number).optional(),
    approvalStatus: approvalStatusSchema.optional(),
    startDate: z.string().optional(),
    endDate: z.string().optional(),
  }),
});

// Validator functions - Expense Categories
export const validateCreateExpenseCategory = (req: any, _res: any, next: any) => {
  try {
    createExpenseCategorySchema.parse({ body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateUpdateExpenseCategory = (req: any, _res: any, next: any) => {
  try {
    updateExpenseCategorySchema.parse({ params: req.params, body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateGetExpenseCategory = (req: any, _res: any, next: any) => {
  try {
    getExpenseCategorySchema.parse({ params: req.params });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateGetExpenseCategories = (req: any, _res: any, next: any) => {
  try {
    getExpenseCategoriesSchema.parse({ query: req.query });
    next();
  } catch (error) {
    next(error);
  }
};

// Validator functions - Expenses
export const validateCreateExpense = (req: any, _res: any, next: any) => {
  try {
    createExpenseSchema.parse({ body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateUpdateExpense = (req: any, _res: any, next: any) => {
  try {
    updateExpenseSchema.parse({ params: req.params, body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateGetExpense = (req: any, _res: any, next: any) => {
  try {
    getExpenseSchema.parse({ params: req.params });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateApproveExpense = (req: any, _res: any, next: any) => {
  try {
    approveExpenseSchema.parse({ params: req.params, body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateRejectExpense = (req: any, _res: any, next: any) => {
  try {
    rejectExpenseSchema.parse({ params: req.params, body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateGetExpenses = (req: any, _res: any, next: any) => {
  try {
    getExpensesSchema.parse({ query: req.query });
    next();
  } catch (error) {
    next(error);
  }
};
