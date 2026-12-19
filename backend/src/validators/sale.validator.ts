import { z } from 'zod';

// Sale status enum
export const saleStatusSchema = z.enum(['completed', 'cancelled', 'returned']);

// Payment status enum
export const paymentStatusSchema = z.enum(['paid', 'partial', 'unpaid']);

// Payment method enum
export const paymentMethodSchema = z.enum(['cash', 'card', 'bank_transfer', 'mobile_money', 'cheque', 'credit']);

// Sale item schema
export const saleItemSchema = z.object({
  productId: z.number().int().positive('Product ID is required'),
  quantity: z.number().int().positive('Quantity must be positive'),
  unitPrice: z.number().min(0, 'Unit price must be non-negative'),
  totalPrice: z.number().min(0, 'Total price must be non-negative'),
});

// Create sale schema
export const createSaleSchema = z.object({
  body: z.object({
    businessId: z.number().int().positive().optional(),
    branchId: z.number().int().positive().optional(),
    customerId: z.number()
      .int()
      .positive('Customer ID must be positive')
      .optional()
      .nullable(),
    saleDate: z.string()
      .datetime('Invalid datetime format')
      .optional()
      .transform(val => val || new Date().toISOString()),
    items: z.array(saleItemSchema)
      .min(1, 'At least one item is required')
      .max(100, 'Maximum 100 items allowed per sale'),
    discountPercent: z.number()
      .min(0, 'Discount percent must be non-negative')
      .max(100, 'Discount percent cannot exceed 100')
      .default(0),
    discountAmount: z.number()
      .min(0, 'Discount amount must be non-negative')
      .default(0),
    taxAmount: z.number()
      .min(0, 'Tax amount must be non-negative')
      .default(0),
    paidAmount: z.number()
      .min(0, 'Paid amount must be non-negative')
      .default(0),
    paymentMethod: paymentMethodSchema.optional().nullable(),
    notes: z.string()
      .max(1000, 'Notes must not exceed 1000 characters')
      .optional()
      .nullable(),
  }),
});

// Update sale schema
export const updateSaleSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'ID must be a number').transform(Number),
  }),
  body: z.object({
    customerId: z.number()
      .int()
      .positive('Customer ID must be positive')
      .optional()
      .nullable(),
    discountPercent: z.number()
      .min(0, 'Discount percent must be non-negative')
      .max(100, 'Discount percent cannot exceed 100')
      .optional(),
    discountAmount: z.number()
      .min(0, 'Discount amount must be non-negative')
      .optional(),
    taxAmount: z.number()
      .min(0, 'Tax amount must be non-negative')
      .optional(),
    paymentMethod: paymentMethodSchema.optional().nullable(),
    notes: z.string()
      .max(1000, 'Notes must not exceed 1000 characters')
      .optional()
      .nullable(),
    status: saleStatusSchema.optional(),
  }),
});

// Add payment schema
export const addPaymentSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'ID must be a number').transform(Number),
  }),
  body: z.object({
    amount: z.number().positive('Amount must be positive'),
    paymentMethod: paymentMethodSchema,
    notes: z.string()
      .max(500, 'Notes must not exceed 500 characters')
      .optional()
      .nullable(),
  }),
});

// Get sale by ID schema
export const getSaleSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'ID must be a number').transform(Number),
  }),
});

// Cancel sale schema
export const cancelSaleSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'ID must be a number').transform(Number),
  }),
  body: z.object({
    reason: z.string()
      .min(5, 'Cancellation reason must be at least 5 characters')
      .max(500, 'Reason must not exceed 500 characters'),
  }),
});

// Return sale schema
export const returnSaleSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'ID must be a number').transform(Number),
  }),
  body: z.object({
    items: z.array(z.object({
      saleItemId: z.number().int().positive('Sale item ID is required'),
      returnQuantity: z.number().int().positive('Return quantity must be positive'),
      reason: z.string().min(5, 'Return reason must be at least 5 characters'),
    })).min(1, 'At least one item must be returned'),
    refundAmount: z.number().min(0, 'Refund amount must be non-negative').optional(),
    notes: z.string()
      .max(1000, 'Notes must not exceed 1000 characters')
      .optional()
      .nullable(),
  }),
});

// Get sales query schema
export const getSalesSchema = z.object({
  query: z.object({
    page: z.string().regex(/^\d+$/).transform(Number).optional(),
    limit: z.string().regex(/^\d+$/).transform(Number).optional(),
    search: z.string().optional(),
    businessId: z.string().regex(/^\d+$/).transform(Number).optional(),
    branchId: z.string().regex(/^\d+$/).transform(Number).optional(),
    customerId: z.string().regex(/^\d+$/).transform(Number).optional(),
    status: saleStatusSchema.optional(),
    paymentStatus: paymentStatusSchema.optional(),
    startDate: z.string().optional(),
    endDate: z.string().optional(),
  }),
});

// Sales report schema
export const salesReportSchema = z.object({
  query: z.object({
    businessId: z.string().regex(/^\d+$/).transform(Number),
    branchId: z.string().regex(/^\d+$/).transform(Number).optional(),
    startDate: z.string(),
    endDate: z.string(),
    groupBy: z.enum(['day', 'week', 'month']).optional().default('day'),
  }),
});

// Validator functions
export const validateCreateSale = (req: any, _res: any, next: any) => {
  try {
    createSaleSchema.parse({ body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateUpdateSale = (req: any, _res: any, next: any) => {
  try {
    updateSaleSchema.parse({ params: req.params, body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateAddPayment = (req: any, _res: any, next: any) => {
  try {
    addPaymentSchema.parse({ params: req.params, body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateGetSale = (req: any, _res: any, next: any) => {
  try {
    getSaleSchema.parse({ params: req.params });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateCancelSale = (req: any, _res: any, next: any) => {
  try {
    cancelSaleSchema.parse({ params: req.params, body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateReturnSale = (req: any, _res: any, next: any) => {
  try {
    returnSaleSchema.parse({ params: req.params, body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateGetSales = (req: any, _res: any, next: any) => {
  try {
    getSalesSchema.parse({ query: req.query });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateSalesReport = (req: any, _res: any, next: any) => {
  try {
    salesReportSchema.parse({ query: req.query });
    next();
  } catch (error) {
    next(error);
  }
};
