import { z } from 'zod';

// Order status enum
export const orderStatusSchema = z.enum(['draft', 'pending', 'confirmed', 'processing', 'shipped', 'completed', 'cancelled', 'returned']);

// Payment status enum  
export const paymentStatusSchema = z.enum(['paid', 'partial', 'unpaid']);

// Order item schema
export const orderItemSchema = z.object({
  productId: z.number().int().positive('Product ID is required'),
  quantity: z.number().int().positive('Quantity must be positive'),
  unitPrice: z.number().min(0, 'Unit price must be non-negative'),
  totalPrice: z.number().min(0, 'Total price must be non-negative'),
});

// Create order schema
export const createOrderSchema = z.object({
  body: z.object({
    businessId: z.number().int().positive('Business ID is required'),
    branchId: z.number().int().positive('Branch ID is required'),
    customerId: z.number().int().positive('Customer ID is required'),
    orderDate: z.string()
      .datetime('Invalid datetime format')
      .optional()
      .transform(val => val || new Date().toISOString()),
    expectedDate: z.string()
      .optional()
      .nullable(),
    items: z.array(orderItemSchema)
      .min(1, 'At least one item is required')
      .max(100, 'Maximum 100 items allowed per order'),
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
    notes: z.string()
      .max(1000, 'Notes must not exceed 1000 characters')
      .optional()
      .nullable(),
  }),
});

// Update order schema
export const updateOrderSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'ID must be a number').transform(Number),
  }),
  body: z.object({
    expectedDate: z.string().optional().nullable(),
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
    orderStatus: orderStatusSchema.optional(),
    notes: z.string()
      .max(1000, 'Notes must not exceed 1000 characters')
      .optional()
      .nullable(),
  }),
});

// Get order by ID schema
export const getOrderSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'ID must be a number').transform(Number),
  }),
});

// Cancel order schema
export const cancelOrderSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'ID must be a number').transform(Number),
  }),
  body: z.object({
    reason: z.string()
      .min(5, 'Cancellation reason must be at least 5 characters')
      .max(500, 'Reason must not exceed 500 characters'),
  }),
});

// Confirm order schema
export const confirmOrderSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'ID must be a number').transform(Number),
  }),
});

// Complete order schema
export const completeOrderSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'ID must be a number').transform(Number),
  }),
});

// Get orders query schema
export const getOrdersSchema = z.object({
  query: z.object({
    page: z.string().regex(/^\d+$/).transform(Number).optional(),
    limit: z.string().regex(/^\d+$/).transform(Number).optional(),
    search: z.string().optional(),
    businessId: z.string().regex(/^\d+$/).transform(Number).optional(),
    branchId: z.string().regex(/^\d+$/).transform(Number).optional(),
    customerId: z.string().regex(/^\d+$/).transform(Number).optional(),
    orderStatus: orderStatusSchema.optional(),
    paymentStatus: paymentStatusSchema.optional(),
    startDate: z.string().optional(),
    endDate: z.string().optional(),
  }),
});

// Validator functions
export const validateCreateOrder = (req: any, _res: any, next: any) => {
  try {
    createOrderSchema.parse({ body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateUpdateOrder = (req: any, _res: any, next: any) => {
  try {
    updateOrderSchema.parse({ params: req.params, body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateGetOrder = (req: any, _res: any, next: any) => {
  try {
    getOrderSchema.parse({ params: req.params });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateCancelOrder = (req: any, _res: any, next: any) => {
  try {
    cancelOrderSchema.parse({ params: req.params, body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateConfirmOrder = (req: any, _res: any, next: any) => {
  try {
    confirmOrderSchema.parse({ params: req.params });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateCompleteOrder = (req: any, _res: any, next: any) => {
  try {
    completeOrderSchema.parse({ params: req.params });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateGetOrders = (req: any, _res: any, next: any) => {
  try {
    getOrdersSchema.parse({ query: req.query });
    next();
  } catch (error) {
    next(error);
  }
};
