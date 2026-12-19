import { z } from 'zod';

const productStatusSchema = z.enum(['active', 'inactive', 'discontinued']);
const nullablePositiveId = z.number().int().positive().nullable().optional();

export const createProductSchema = z.object({
  body: z.object({
    categoryId: nullablePositiveId,
    supplierId: nullablePositiveId,
    productCode: z.string().min(2).max(50),
    name: z.string().min(2).max(200),
    sku: z.string().max(100).nullable().optional(),
    barcode: z.string().max(100).nullable().optional(),
    description: z.string().max(1000).nullable().optional(),
    costPrice: z.number().min(0),
    sellingPrice: z.number().min(0),
    taxRate: z.number().min(0).max(100).optional(),
    reorderLevel: z.number().int().min(0).optional(),
    currentStock: z.number().int().min(0).optional(),
    unit: z.string().max(50).optional(),
    status: productStatusSchema.optional(),
  }),
});

export const updateProductSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/),
  }),
  body: z.object({
    categoryId: nullablePositiveId,
    supplierId: nullablePositiveId,
    productCode: z.string().min(2).max(50).optional(),
    name: z.string().min(2).max(200).optional(),
    sku: z.string().max(100).nullable().optional(),
    barcode: z.string().max(100).nullable().optional(),
    description: z.string().max(1000).nullable().optional(),
    costPrice: z.number().min(0).optional(),
    sellingPrice: z.number().min(0).optional(),
    taxRate: z.number().min(0).max(100).optional(),
    reorderLevel: z.number().int().min(0).optional(),
    unit: z.string().max(50).optional(),
    status: productStatusSchema.optional(),
  }),
});

export const productIdSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/),
  }),
});

export const getProductsSchema = z.object({
  query: z.object({
    page: z.string().regex(/^\d+$/).optional(),
    limit: z.string().regex(/^\d+$/).optional(),
    search: z.string().optional(),
    categoryId: z.string().regex(/^\d+$/).optional(),
    status: productStatusSchema.optional(),
    lowStock: z.enum(['true', 'false']).optional(),
  }),
});

export const updateStockSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/),
  }),
  body: z.object({
    quantity: z.number().int().min(0),
    type: z.enum(['ADD', 'SUBTRACT', 'SET']),
    reason: z.string().min(3).max(200),
  }),
});

export const validateCreateProduct = (req: any, _res: any, next: any) => {
  try {
    createProductSchema.parse({ body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateUpdateProduct = (req: any, _res: any, next: any) => {
  try {
    updateProductSchema.parse({ params: req.params, body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateGetProduct = (req: any, _res: any, next: any) => {
  try {
    productIdSchema.parse({ params: req.params });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateDeleteProduct = validateGetProduct;
export const validateGetProducts = (req: any, _res: any, next: any) => {
  try {
    getProductsSchema.parse({ query: req.query });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateUpdateStock = (req: any, _res: any, next: any) => {
  try {
    updateStockSchema.parse({ params: req.params, body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};
