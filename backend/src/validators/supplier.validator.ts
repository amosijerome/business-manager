import { z } from 'zod';

// Supplier status enum
export const supplierStatusSchema = z.enum([
  'ACTIVE',
  'INACTIVE',
  'SUSPENDED',
  'active',
  'inactive',
  'suspended',
]);

// Create supplier schema
export const createSupplierSchema = z.object({
  body: z.object({
    businessId: z.number().int().positive('Business ID is required').optional(),
    branchId: z.number().int().positive('Branch ID is required').optional(),
    supplierCode: z.string()
      .min(2, 'Supplier code must be at least 2 characters')
      .max(50, 'Supplier code must not exceed 50 characters')
      .regex(/^[A-Z0-9-]+$/, 'Supplier code must be uppercase alphanumeric with hyphens'),
    name: z.string()
      .min(2, 'Name must be at least 2 characters')
      .max(200, 'Name must not exceed 200 characters'),
    contactPerson: z.string()
      .max(200, 'Contact person name must not exceed 200 characters')
      .optional()
      .nullable(),
    email: z.string()
      .email('Invalid email address')
      .max(100, 'Email must not exceed 100 characters')
      .optional()
      .nullable(),
    phone: z.string()
      .min(6, 'Phone number must be at least 6 characters')
      .max(20, 'Phone number must not exceed 20 characters'),
    alternatePhone: z.string()
      .min(6, 'Alternate phone must be at least 6 characters')
      .max(20, 'Alternate phone must not exceed 20 characters')
      .optional()
      .nullable(),
    address: z.string()
      .max(500, 'Address must not exceed 500 characters')
      .optional()
      .nullable(),
    city: z.string()
      .max(100, 'City must not exceed 100 characters')
      .optional()
      .nullable(),
    state: z.string()
      .max(100, 'State must not exceed 100 characters')
      .optional()
      .nullable(),
    country: z.string()
      .max(100, 'Country must not exceed 100 characters')
      .optional()
      .nullable(),
    postalCode: z.string()
      .max(20, 'Postal code must not exceed 20 characters')
      .optional()
      .nullable(),
    taxNumber: z.string()
      .max(50, 'Tax number must not exceed 50 characters')
      .optional()
      .nullable(),
    website: z.string()
      .url('Invalid website URL')
      .max(200, 'Website must not exceed 200 characters')
      .optional()
      .nullable(),
    paymentTerms: z.string()
      .max(200, 'Payment terms must not exceed 200 characters')
      .optional()
      .nullable(),
    notes: z.string()
      .max(1000, 'Notes must not exceed 1000 characters')
      .optional()
      .nullable(),
    status: supplierStatusSchema.default('ACTIVE'),
  }),
});

// Update supplier schema
export const updateSupplierSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'ID must be a number').transform(Number),
  }),
  body: z.object({
    supplierCode: z.string()
      .min(2, 'Supplier code must be at least 2 characters')
      .max(50, 'Supplier code must not exceed 50 characters')
      .regex(/^[A-Z0-9-]+$/, 'Supplier code must be uppercase alphanumeric with hyphens')
      .optional(),
    name: z.string()
      .min(2, 'Name must be at least 2 characters')
      .max(200, 'Name must not exceed 200 characters')
      .optional(),
    contactPerson: z.string()
      .max(200, 'Contact person name must not exceed 200 characters')
      .optional()
      .nullable(),
    email: z.string()
      .email('Invalid email address')
      .max(100, 'Email must not exceed 100 characters')
      .optional()
      .nullable(),
    phone: z.string()
      .min(6, 'Phone number must be at least 6 characters')
      .max(20, 'Phone number must not exceed 20 characters')
      .optional(),
    alternatePhone: z.string()
      .min(6, 'Alternate phone must be at least 6 characters')
      .max(20, 'Alternate phone must not exceed 20 characters')
      .optional()
      .nullable(),
    address: z.string()
      .max(500, 'Address must not exceed 500 characters')
      .optional()
      .nullable(),
    city: z.string()
      .max(100, 'City must not exceed 100 characters')
      .optional()
      .nullable(),
    state: z.string()
      .max(100, 'State must not exceed 100 characters')
      .optional()
      .nullable(),
    country: z.string()
      .max(100, 'Country must not exceed 100 characters')
      .optional()
      .nullable(),
    postalCode: z.string()
      .max(20, 'Postal code must not exceed 20 characters')
      .optional()
      .nullable(),
    taxNumber: z.string()
      .max(50, 'Tax number must not exceed 50 characters')
      .optional()
      .nullable(),
    website: z.string()
      .url('Invalid website URL')
      .max(200, 'Website must not exceed 200 characters')
      .optional()
      .nullable(),
    paymentTerms: z.string()
      .max(200, 'Payment terms must not exceed 200 characters')
      .optional()
      .nullable(),
    notes: z.string()
      .max(1000, 'Notes must not exceed 1000 characters')
      .optional()
      .nullable(),
    status: supplierStatusSchema.optional(),
  }),
});

// Get supplier by ID schema
export const getSupplierSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'ID must be a number').transform(Number),
  }),
});

// Delete supplier schema
export const deleteSupplierSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'ID must be a number').transform(Number),
  }),
});

// Get suppliers query schema
export const getSuppliersSchema = z.object({
  query: z.object({
    page: z.string().regex(/^\d+$/).transform(Number).optional(),
    limit: z.string().regex(/^\d+$/).transform(Number).optional(),
    search: z.string().optional(),
    businessId: z.string().regex(/^\d+$/).transform(Number).optional(),
    branchId: z.string().regex(/^\d+$/).transform(Number).optional(),
    status: supplierStatusSchema.optional(),
  }),
});

// Validator functions
export const validateCreateSupplier = (req: any, _res: any, next: any) => {
  try {
    createSupplierSchema.parse({ body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateUpdateSupplier = (req: any, _res: any, next: any) => {
  try {
    updateSupplierSchema.parse({ params: req.params, body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateGetSupplier = (req: any, _res: any, next: any) => {
  try {
    getSupplierSchema.parse({ params: req.params });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateDeleteSupplier = (req: any, _res: any, next: any) => {
  try {
    deleteSupplierSchema.parse({ params: req.params });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateGetSuppliers = (req: any, _res: any, next: any) => {
  try {
    getSuppliersSchema.parse({ query: req.query });
    next();
  } catch (error) {
    next(error);
  }
};
