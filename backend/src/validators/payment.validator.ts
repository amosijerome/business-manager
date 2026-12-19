import { z } from 'zod';

// Payment method enum (re-using from sale.validator to avoid duplicate export)
const paymentMethodSchema = z.enum(['cash', 'card', 'bank_transfer', 'mobile_money', 'cheque', 'credit']);

const paymentDateSchema = z.string().refine((value) => {
  if (z.string().datetime().safeParse(value).success) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsedDate = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsedDate.getTime()) && parsedDate.toISOString().slice(0, 10) === value;
}, 'Payment date must be a valid date or ISO datetime');

// Payment status enum
export const paymentProcessStatusSchema = z.enum(['pending', 'successful', 'failed', 'cancelled']);

// Create payment schema
export const createPaymentSchema = z.object({
  body: z.object({
    businessId: z.number().int().positive('Business ID is required'),
    branchId: z.number().int().positive('Branch ID is required'),
    invoiceId: z.number().int().positive().optional().nullable(),
    customerId: z.number().int().positive().optional().nullable(),
    paymentDate: paymentDateSchema.optional().transform(val => val || new Date().toISOString()),
    amount: z.number().positive('Amount must be positive'),
    paymentMethod: paymentMethodSchema,
    reference: z.string().max(100).optional().nullable(),
    notes: z.string().max(1000).optional().nullable(),
  }).refine((data) => Boolean(data.invoiceId || data.customerId), {
    message: 'A payment must be linked to a customer or invoice',
    path: ['customerId'],
  }),
});

// Update payment schema
export const updatePaymentSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/).transform(Number),
  }),
  body: z.object({
    status: paymentProcessStatusSchema.optional(),
    notes: z.string().max(1000).optional().nullable(),
  }),
});

// Get payment schema
export const getPaymentSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/).transform(Number),
  }),
});

// Get payments query schema
export const getPaymentsSchema = z.object({
  query: z.object({
    page: z.string().regex(/^\d+$/).transform(Number).optional(),
    limit: z.string().regex(/^\d+$/).transform(Number).optional(),
    businessId: z.string().regex(/^\d+$/).transform(Number).optional(),
    branchId: z.string().regex(/^\d+$/).transform(Number).optional(),
    invoiceId: z.string().regex(/^\d+$/).transform(Number).optional(),
    customerId: z.string().regex(/^\d+$/).transform(Number).optional(),
    paymentMethod: paymentMethodSchema.optional(),
    status: paymentProcessStatusSchema.optional(),
    startDate: z.string().optional(),
    endDate: z.string().optional(),
  }),
});

// Validator functions
export const validateCreatePayment = (req: any, _res: any, next: any) => {
  try {
    createPaymentSchema.parse({ body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateUpdatePayment = (req: any, _res: any, next: any) => {
  try {
    updatePaymentSchema.parse({ params: req.params, body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateGetPayment = (req: any, _res: any, next: any) => {
  try {
    getPaymentSchema.parse({ params: req.params });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateGetPayments = (req: any, _res: any, next: any) => {
  try {
    getPaymentsSchema.parse({ query: req.query });
    next();
  } catch (error) {
    next(error);
  }
};
