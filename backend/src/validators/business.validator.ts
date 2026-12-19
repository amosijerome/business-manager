import { z } from 'zod'

/**
 * Create business validation schema
 */
export const createBusinessSchema = z.object({
  body: z.object({
    name: z
      .string()
      .min(2, 'Business name must be at least 2 characters')
      .max(200, 'Business name must not exceed 200 characters'),
    registrationNumber: z.string().max(100).optional(),
    taxNumber: z.string().max(100).optional(),
    email: z.string().email('Invalid email address').optional(),
    phone: z.string().max(20).optional(),
    address: z.string().optional(),
    city: z.string().max(100).optional(),
    country: z.string().max(100).optional(),
    currency: z.string().max(10).default('USD').optional(),
    timezone: z.string().max(50).default('UTC').optional(),
    financialYearStart: z.string().datetime().optional(),
  }),
})

/**
 * Update business validation schema
 */
export const updateBusinessSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'Invalid business ID'),
  }),
  body: z.object({
    name: z
      .string()
      .min(2, 'Business name must be at least 2 characters')
      .max(200, 'Business name must not exceed 200 characters')
      .optional(),
    registrationNumber: z.string().max(100).optional(),
    taxNumber: z.string().max(100).optional(),
    email: z.string().email('Invalid email address').optional(),
    phone: z.string().max(20).optional(),
    address: z.string().optional(),
    city: z.string().max(100).optional(),
    country: z.string().max(100).optional(),
    currency: z.string().max(10).optional(),
    timezone: z.string().max(50).optional(),
    financialYearStart: z.string().datetime().optional(),
    status: z.enum(['active', 'inactive', 'suspended']).optional(),
  }),
})

/**
 * Create branch validation schema
 */
export const createBranchSchema = z.object({
  body: z.object({
    businessId: z.number().int().positive('Business ID is required'),
    name: z
      .string()
      .min(2, 'Branch name must be at least 2 characters')
      .max(200, 'Branch name must not exceed 200 characters'),
    code: z
      .string()
      .min(2, 'Branch code must be at least 2 characters')
      .max(50, 'Branch code must not exceed 50 characters')
      .regex(/^[A-Z0-9-]+$/, 'Branch code must be uppercase alphanumeric with hyphens'),
    location: z.string().optional(),
    phone: z.string().max(20).optional(),
    email: z.string().email('Invalid email address').optional(),
    managerId: z.number().int().positive().optional(),
  }),
})

/**
 * Update branch validation schema
 */
export const updateBranchSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'Invalid branch ID'),
  }),
  body: z.object({
    name: z
      .string()
      .min(2, 'Branch name must be at least 2 characters')
      .max(200, 'Branch name must not exceed 200 characters')
      .optional(),
    code: z
      .string()
      .min(2, 'Branch code must be at least 2 characters')
      .max(50, 'Branch code must not exceed 50 characters')
      .regex(/^[A-Z0-9-]+$/, 'Branch code must be uppercase alphanumeric with hyphens')
      .optional(),
    location: z.string().optional(),
    phone: z.string().max(20).optional(),
    email: z.string().email('Invalid email address').optional(),
    managerId: z.number().int().positive().optional().nullable(),
    status: z.enum(['active', 'inactive']).optional(),
  }),
})

/**
 * Get branches by business validation schema
 */
export const getBranchesByBusinessSchema = z.object({
  params: z.object({
    businessId: z.string().regex(/^\d+$/, 'Invalid business ID'),
  }),
})
