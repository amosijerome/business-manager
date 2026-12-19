import { z } from 'zod';

// Invoice status enum
export const invoiceStatusSchema = z.enum(['draft', 'sent', 'partial', 'paid', 'overdue', 'cancelled']);

// Invoice item schema
export const invoiceItemSchema = z.object({
  productId: z.number().int().positive().optional().nullable(),
  description: z.string().min(1, 'Description is required').max(500),
  quantity: z.number().int().positive('Quantity must be positive'),
  unitPrice: z.number().min(0, 'Unit price must be non-negative'),
  totalPrice: z.number().min(0, 'Total price must be non-negative'),
});

// Create invoice schema
export const createInvoiceSchema = z.object({
  body: z.object({
    businessId: z.number().int().positive('Business ID is required'),
    branchId: z.number().int().positive('Branch ID is required'),
    customerId: z.number().int().positive('Customer ID is required'),
    orderId: z.number().int().positive().optional().nullable(),
    saleId: z.number().int().positive().optional().nullable(),
    invoiceDate: z.string().optional().transform(val => val || new Date().toISOString().split('T')[0]),
    dueDate: z.string(),
    items: z.array(invoiceItemSchema).min(1, 'At least one item is required').max(100),
    discountAmount: z.number().min(0).default(0),
    taxAmount: z.number().min(0).default(0),
    notes: z.string().max(1000).optional().nullable(),
  }),
});

// Update invoice schema
export const updateInvoiceSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/).transform(Number),
  }),
  body: z.object({
    dueDate: z.string().optional(),
    discountAmount: z.number().min(0).optional(),
    taxAmount: z.number().min(0).optional(),
    status: invoiceStatusSchema.optional(),
    notes: z.string().max(1000).optional().nullable(),
  }),
});

// Get invoice schema
export const getInvoiceSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/).transform(Number),
  }),
});

// Send invoice schema
export const sendInvoiceSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/).transform(Number),
  }),
});

// Cancel invoice schema
export const cancelInvoiceSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/).transform(Number),
  }),
  body: z.object({
    reason: z.string().min(5).max(500),
  }),
});

// Get invoices query schema
export const getInvoicesSchema = z.object({
  query: z.object({
    page: z.string().regex(/^\d+$/).transform(Number).optional(),
    limit: z.string().regex(/^\d+$/).transform(Number).optional(),
    search: z.string().optional(),
    businessId: z.string().regex(/^\d+$/).transform(Number).optional(),
    branchId: z.string().regex(/^\d+$/).transform(Number).optional(),
    customerId: z.string().regex(/^\d+$/).transform(Number).optional(),
    status: invoiceStatusSchema.optional(),
    startDate: z.string().optional(),
    endDate: z.string().optional(),
  }),
});

// Validator functions
export const validateCreateInvoice = (req: any, _res: any, next: any) => {
  try {
    createInvoiceSchema.parse({ body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateUpdateInvoice = (req: any, _res: any, next: any) => {
  try {
    updateInvoiceSchema.parse({ params: req.params, body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateGetInvoice = (req: any, _res: any, next: any) => {
  try {
    getInvoiceSchema.parse({ params: req.params });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateSendInvoice = (req: any, _res: any, next: any) => {
  try {
    sendInvoiceSchema.parse({ params: req.params });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateCancelInvoice = (req: any, _res: any, next: any) => {
  try {
    cancelInvoiceSchema.parse({ params: req.params, body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateGetInvoices = (req: any, _res: any, next: any) => {
  try {
    getInvoicesSchema.parse({ query: req.query });
    next();
  } catch (error) {
    next(error);
  }
};
