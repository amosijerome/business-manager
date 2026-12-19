import { z } from 'zod';

// Customer category enum
export const customerCategorySchema = z.enum([
  'INDIVIDUAL',
  'BUSINESS',
  'GOVERNMENT',
  'OTHER',
  'individual',
  'business',
  'government',
  'other',
]);

// Customer status enum
export const customerStatusSchema = z.enum([
  'ACTIVE',
  'INACTIVE',
  'SUSPENDED',
  'active',
  'inactive',
  'suspended',
]);

// Create customer schema
export const createCustomerSchema = z.object({
  body: z.object({
    businessId: z.number().int().positive('Business ID is required').optional(),
    branchId: z.number().int().positive('Branch ID is required').optional(),
    customerCode: z.string()
      .min(2, 'Customer code must be at least 2 characters')
      .max(50, 'Customer code must not exceed 50 characters')
      .regex(/^[A-Z0-9-]+$/, 'Customer code must be uppercase alphanumeric with hyphens'),
    fullName: z.string()
      .min(2, 'Full name must be at least 2 characters')
      .max(200, 'Full name must not exceed 200 characters'),
    companyName: z.string()
      .max(200, 'Company name must not exceed 200 characters')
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
    password: z.string()
      .min(8, 'Customer portal password must be at least 8 characters')
      .max(128, 'Customer portal password must not exceed 128 characters')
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
    category: customerCategorySchema.default('INDIVIDUAL'),
    creditLimit: z.number()
      .min(0, 'Credit limit must be non-negative')
      .default(0),
    notes: z.string()
      .max(1000, 'Notes must not exceed 1000 characters')
      .optional()
      .nullable(),
    status: customerStatusSchema.default('ACTIVE'),
  }),
});

// Update customer schema
export const updateCustomerSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'ID must be a number').transform(Number),
  }),
  body: z.object({
    customerCode: z.string()
      .min(2, 'Customer code must be at least 2 characters')
      .max(50, 'Customer code must not exceed 50 characters')
      .regex(/^[A-Z0-9-]+$/, 'Customer code must be uppercase alphanumeric with hyphens')
      .optional(),
    fullName: z.string()
      .min(2, 'Full name must be at least 2 characters')
      .max(200, 'Full name must not exceed 200 characters')
      .optional(),
    companyName: z.string()
      .max(200, 'Company name must not exceed 200 characters')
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
    category: customerCategorySchema.optional(),
    creditLimit: z.number()
      .min(0, 'Credit limit must be non-negative')
      .optional(),
    notes: z.string()
      .max(1000, 'Notes must not exceed 1000 characters')
      .optional()
      .nullable(),
    status: customerStatusSchema.optional(),
  }),
});

// Get customer by ID schema
export const getCustomerSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'ID must be a number').transform(Number),
  }),
});

// Delete customer schema
export const deleteCustomerSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'ID must be a number').transform(Number),
  }),
});

// Get customers query schema
export const getCustomersSchema = z.object({
  query: z.object({
    page: z.string().regex(/^\d+$/).transform(Number).optional(),
    limit: z.string().regex(/^\d+$/).transform(Number).optional(),
    search: z.string().optional(),
    businessId: z.string().regex(/^\d+$/).transform(Number).optional(),
    branchId: z.string().regex(/^\d+$/).transform(Number).optional(),
    category: customerCategorySchema.optional(),
    status: customerStatusSchema.optional(),
  }),
});

// Validator functions
export const validateCreateCustomer = (req: any, _res: any, next: any) => {
  try {
    createCustomerSchema.parse({ body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateUpdateCustomer = (req: any, _res: any, next: any) => {
  try {
    updateCustomerSchema.parse({ params: req.params, body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateGetCustomer = (req: any, _res: any, next: any) => {
  try {
    getCustomerSchema.parse({ params: req.params });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateDeleteCustomer = (req: any, _res: any, next: any) => {
  try {
    deleteCustomerSchema.parse({ params: req.params });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateGetCustomers = (req: any, _res: any, next: any) => {
  try {
    getCustomersSchema.parse({ query: req.query });
    next();
  } catch (error) {
    next(error);
  }
};
