import { z } from 'zod';

// Quotation status enum
export const quotationStatusSchema = z.enum(['draft', 'sent', 'accepted', 'rejected', 'expired', 'converted']);

// Quotation item schema
export const quotationItemSchema = z.object({
  productId: z.number().int().positive('Product ID is required'),
  description: z.string()
    .max(500, 'Description must not exceed 500 characters')
    .optional()
    .nullable(),
  quantity: z.number().int().positive('Quantity must be positive'),
  unitPrice: z.number().min(0, 'Unit price must be non-negative'),
  totalPrice: z.number().min(0, 'Total price must be non-negative'),
});

// Create quotation schema
export const createQuotationSchema = z.object({
  body: z.object({
    businessId: z.number().int().positive('Business ID is required'),
    branchId: z.number().int().positive('Branch ID is required'),
    customerId: z.number().int().positive('Customer ID is required'),
    quoteDate: z.string()
      .optional()
      .transform(val => val || new Date().toISOString().split('T')[0]),
    validUntil: z.string(),
    items: z.array(quotationItemSchema)
      .min(1, 'At least one item is required')
      .max(100, 'Maximum 100 items allowed per quotation'),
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

// Update quotation schema
export const updateQuotationSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'ID must be a number').transform(Number),
  }),
  body: z.object({
    validUntil: z.string().optional(),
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
    status: quotationStatusSchema.optional(),
    notes: z.string()
      .max(1000, 'Notes must not exceed 1000 characters')
      .optional()
      .nullable(),
  }),
});

// Get quotation by ID schema
export const getQuotationSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'ID must be a number').transform(Number),
  }),
});

// Send quotation schema
export const sendQuotationSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'ID must be a number').transform(Number),
  }),
});

// Accept quotation schema
export const acceptQuotationSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'ID must be a number').transform(Number),
  }),
});

// Reject quotation schema
export const rejectQuotationSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'ID must be a number').transform(Number),
  }),
  body: z.object({
    reason: z.string()
      .min(5, 'Rejection reason must be at least 5 characters')
      .max(500, 'Reason must not exceed 500 characters'),
  }),
});

// Convert to order schema
export const convertToOrderSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'ID must be a number').transform(Number),
  }),
  body: z.object({
    expectedDate: z.string().optional().nullable(),
  }),
});

// Get quotations query schema
export const getQuotationsSchema = z.object({
  query: z.object({
    page: z.string().regex(/^\d+$/).transform(Number).optional(),
    limit: z.string().regex(/^\d+$/).transform(Number).optional(),
    search: z.string().optional(),
    businessId: z.string().regex(/^\d+$/).transform(Number).optional(),
    branchId: z.string().regex(/^\d+$/).transform(Number).optional(),
    customerId: z.string().regex(/^\d+$/).transform(Number).optional(),
    status: quotationStatusSchema.optional(),
    startDate: z.string().optional(),
    endDate: z.string().optional(),
  }),
});

// Validator functions
export const validateCreateQuotation = (req: any, _res: any, next: any) => {
  try {
    createQuotationSchema.parse({ body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateUpdateQuotation = (req: any, _res: any, next: any) => {
  try {
    updateQuotationSchema.parse({ params: req.params, body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateGetQuotation = (req: any, _res: any, next: any) => {
  try {
    getQuotationSchema.parse({ params: req.params });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateSendQuotation = (req: any, _res: any, next: any) => {
  try {
    sendQuotationSchema.parse({ params: req.params });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateAcceptQuotation = (req: any, _res: any, next: any) => {
  try {
    acceptQuotationSchema.parse({ params: req.params });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateRejectQuotation = (req: any, _res: any, next: any) => {
  try {
    rejectQuotationSchema.parse({ params: req.params, body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateConvertToOrder = (req: any, _res: any, next: any) => {
  try {
    convertToOrderSchema.parse({ params: req.params, body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateGetQuotations = (req: any, _res: any, next: any) => {
  try {
    getQuotationsSchema.parse({ query: req.query });
    next();
  } catch (error) {
    next(error);
  }
};
