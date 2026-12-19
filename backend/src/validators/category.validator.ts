import { z } from 'zod';

// Category status enum
export const categoryStatusSchema = z.enum(['ACTIVE', 'INACTIVE']);

// Create category schema
export const createCategorySchema = z.object({
  body: z.object({
    businessId: z.number().int().positive('Business ID is required'),
    name: z.string()
      .min(2, 'Category name must be at least 2 characters')
      .max(100, 'Category name must not exceed 100 characters'),
    code: z.string()
      .min(2, 'Category code must be at least 2 characters')
      .max(50, 'Category code must not exceed 50 characters')
      .regex(/^[A-Z0-9-]+$/, 'Category code must be uppercase alphanumeric with hyphens'),
    description: z.string()
      .max(500, 'Description must not exceed 500 characters')
      .optional()
      .nullable(),
    parentId: z.number()
      .int()
      .positive('Parent ID must be a positive integer')
      .optional()
      .nullable(),
    imageUrl: z.string()
      .url('Invalid image URL')
      .max(500, 'Image URL must not exceed 500 characters')
      .optional()
      .nullable(),
    sortOrder: z.number()
      .int()
      .min(0, 'Sort order must be non-negative')
      .default(0),
    status: categoryStatusSchema.default('ACTIVE'),
  }),
});

// Update category schema
export const updateCategorySchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'ID must be a number').transform(Number),
  }),
  body: z.object({
    name: z.string()
      .min(2, 'Category name must be at least 2 characters')
      .max(100, 'Category name must not exceed 100 characters')
      .optional(),
    code: z.string()
      .min(2, 'Category code must be at least 2 characters')
      .max(50, 'Category code must not exceed 50 characters')
      .regex(/^[A-Z0-9-]+$/, 'Category code must be uppercase alphanumeric with hyphens')
      .optional(),
    description: z.string()
      .max(500, 'Description must not exceed 500 characters')
      .optional()
      .nullable(),
    parentId: z.number()
      .int()
      .positive('Parent ID must be a positive integer')
      .optional()
      .nullable(),
    imageUrl: z.string()
      .url('Invalid image URL')
      .max(500, 'Image URL must not exceed 500 characters')
      .optional()
      .nullable(),
    sortOrder: z.number()
      .int()
      .min(0, 'Sort order must be non-negative')
      .optional(),
    status: categoryStatusSchema.optional(),
  }),
});

// Get category by ID schema
export const getCategorySchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'ID must be a number').transform(Number),
  }),
});

// Delete category schema
export const deleteCategorySchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'ID must be a number').transform(Number),
  }),
});

// Get categories query schema
export const getCategoriesSchema = z.object({
  query: z.object({
    page: z.string().regex(/^\d+$/).transform(Number).optional(),
    limit: z.string().regex(/^\d+$/).transform(Number).optional(),
    search: z.string().optional(),
    businessId: z.string().regex(/^\d+$/).transform(Number).optional(),
    parentId: z.string().regex(/^\d+$/).transform(Number).optional(),
    status: categoryStatusSchema.optional(),
  }),
});

// Validator functions
export const validateCreateCategory = (req: any, _res: any, next: any) => {
  try {
    createCategorySchema.parse({ body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateUpdateCategory = (req: any, _res: any, next: any) => {
  try {
    updateCategorySchema.parse({ params: req.params, body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateGetCategory = (req: any, _res: any, next: any) => {
  try {
    getCategorySchema.parse({ params: req.params });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateDeleteCategory = (req: any, _res: any, next: any) => {
  try {
    deleteCategorySchema.parse({ params: req.params });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateGetCategories = (req: any, _res: any, next: any) => {
  try {
    getCategoriesSchema.parse({ query: req.query });
    next();
  } catch (error) {
    next(error);
  }
};
