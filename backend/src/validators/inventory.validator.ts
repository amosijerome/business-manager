import { z } from 'zod';

// Stock movement type enum
export const stockMovementTypeSchema = z.enum(['in', 'out', 'adjustment', 'transfer', 'return', 'damage']);

// Create stock transfer schema
export const createStockTransferSchema = z.object({
  body: z.object({
    businessId: z.number().int().positive('Business ID is required'),
    productId: z.number().int().positive('Product ID is required'),
    fromBranchId: z.number().int().positive('From branch ID is required'),
    toBranchId: z.number().int().positive('To branch ID is required'),
    quantity: z.number().int().positive('Quantity must be positive'),
    notes: z.string()
      .max(1000, 'Notes must not exceed 1000 characters')
      .optional()
      .nullable(),
  }).refine(data => data.fromBranchId !== data.toBranchId, {
    message: 'Cannot transfer to the same branch',
    path: ['toBranchId'],
  }),
});

// Create stock adjustment schema
export const createStockAdjustmentSchema = z.object({
  body: z.object({
    businessId: z.number().int().positive('Business ID is required'),
    branchId: z.number().int().positive('Branch ID is required'),
    productId: z.number().int().positive('Product ID is required'),
    adjustmentType: z.enum(['ADD', 'SUBTRACT', 'SET'], {
      errorMap: () => ({ message: 'Adjustment type must be ADD, SUBTRACT, or SET' }),
    }),
    quantity: z.number().int('Quantity must be an integer').min(0, 'Quantity cannot be negative'),
    reason: z.string()
      .min(3, 'Reason must be at least 3 characters')
      .max(500, 'Reason must not exceed 500 characters'),
    notes: z.string()
      .max(1000, 'Notes must not exceed 1000 characters')
      .optional()
      .nullable(),
  }).refine(data => data.adjustmentType === 'SET' || data.quantity > 0, {
    message: 'Quantity must be greater than zero for additions and removals',
    path: ['quantity'],
  }),
});

// Get inventory query schema
export const getInventorySchema = z.object({
  query: z.object({
    page: z.string().regex(/^\d+$/).transform(Number).optional(),
    limit: z.string().regex(/^\d+$/).transform(Number).optional(),
    search: z.string().optional(),
    businessId: z.string().regex(/^\d+$/).transform(Number).optional(),
    branchId: z.string().regex(/^\d+$/).transform(Number).optional(),
    productId: z.string().regex(/^\d+$/).transform(Number).optional(),
    lowStock: z.string().regex(/^(true|false)$/).transform(val => val === 'true').optional(),
    outOfStock: z.string().regex(/^(true|false)$/).transform(val => val === 'true').optional(),
  }),
});

// Get stock movements query schema
export const getStockMovementsSchema = z.object({
  query: z.object({
    page: z.string().regex(/^\d+$/).transform(Number).optional(),
    limit: z.string().regex(/^\d+$/).transform(Number).optional(),
    businessId: z.string().regex(/^\d+$/).transform(Number).optional(),
    branchId: z.string().regex(/^\d+$/).transform(Number).optional(),
    productId: z.string().regex(/^\d+$/).transform(Number).optional(),
    movementType: stockMovementTypeSchema.optional(),
    startDate: z.string().optional(),
    endDate: z.string().optional(),
  }),
});

// Get inventory by ID schema
export const getInventoryByIdSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'ID must be a number').transform(Number),
  }),
});

// Get inventory by branch and product schema
export const getInventoryByBranchProductSchema = z.object({
  params: z.object({
    branchId: z.string().regex(/^\d+$/, 'Branch ID must be a number').transform(Number),
    productId: z.string().regex(/^\d+$/, 'Product ID must be a number').transform(Number),
  }),
});

// Bulk stock adjustment schema
export const bulkStockAdjustmentSchema = z.object({
  body: z.object({
    businessId: z.number().int().positive('Business ID is required'),
    branchId: z.number().int().positive('Branch ID is required'),
    adjustments: z.array(z.object({
      productId: z.number().int().positive('Product ID is required'),
      adjustmentType: z.enum(['ADD', 'SUBTRACT', 'SET']),
      quantity: z.number().int('Quantity must be an integer'),
      reason: z.string().min(3, 'Reason must be at least 3 characters'),
    })).min(1, 'At least one adjustment is required').max(100, 'Maximum 100 adjustments allowed'),
    notes: z.string()
      .max(1000, 'Notes must not exceed 1000 characters')
      .optional()
      .nullable(),
  }),
});

// Stock take schema (physical inventory count)
export const stockTakeSchema = z.object({
  body: z.object({
    businessId: z.number().int().positive('Business ID is required'),
    branchId: z.number().int().positive('Branch ID is required'),
    items: z.array(z.object({
      productId: z.number().int().positive('Product ID is required'),
      countedQuantity: z.number().int().min(0, 'Counted quantity must be non-negative'),
    })).min(1, 'At least one item is required').max(100, 'A stock take cannot contain more than 100 products')
      .superRefine((items, context) => {
        const productIds = new Set<number>();
        items.forEach((item, index) => {
          if (productIds.has(item.productId)) {
            context.addIssue({
              code: z.ZodIssueCode.custom,
              message: 'A product can only be counted once per stock take',
              path: [index, 'productId'],
            });
          }
          productIds.add(item.productId);
        });
      }),
    notes: z.string()
      .max(1000, 'Notes must not exceed 1000 characters')
      .optional()
      .nullable(),
  }),
});

// Validator functions
export const validateCreateStockTransfer = (req: any, _res: any, next: any) => {
  try {
    createStockTransferSchema.parse({ body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateCreateStockAdjustment = (req: any, _res: any, next: any) => {
  try {
    createStockAdjustmentSchema.parse({ body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateGetInventory = (req: any, _res: any, next: any) => {
  try {
    getInventorySchema.parse({ query: req.query });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateGetStockMovements = (req: any, _res: any, next: any) => {
  try {
    getStockMovementsSchema.parse({ query: req.query });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateGetInventoryById = (req: any, _res: any, next: any) => {
  try {
    getInventoryByIdSchema.parse({ params: req.params });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateGetInventoryByBranchProduct = (req: any, _res: any, next: any) => {
  try {
    getInventoryByBranchProductSchema.parse({ params: req.params });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateBulkStockAdjustment = (req: any, _res: any, next: any) => {
  try {
    bulkStockAdjustmentSchema.parse({ body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};

export const validateStockTake = (req: any, _res: any, next: any) => {
  try {
    stockTakeSchema.parse({ body: req.body });
    next();
  } catch (error) {
    next(error);
  }
};
