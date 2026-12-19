import { z } from 'zod'

/**
 * Validation schemas for Purchase Order management
 */

// Purchase Order Item schema
export const purchaseOrderItemSchema = z.object({
  productId: z.number().int().positive('Product ID must be positive'),
  quantity: z.number().int().positive('Quantity must be positive'),
  unitPrice: z.number().positive('Unit price must be positive'),
})

// Create Purchase Order schema
export const createPurchaseOrderSchema = z.object({
  body: z.object({
    supplierId: z.number().int().positive('Supplier ID is required'),
    orderDate: z.string().datetime().or(z.string().date()).optional(),
    expectedDate: z.string().datetime().or(z.string().date()).optional(),
    notes: z.string().optional(),
    items: z
      .array(purchaseOrderItemSchema)
      .min(1, 'At least one item is required')
      .refine((items) => {
        const seen = new Set<number>();
        return items.every((item) => {
          if (seen.has(item.productId)) return false;
          seen.add(item.productId);
          return true;
        });
      }, 'Purchase order cannot include the same product more than once'),
  }),
})

// Update Purchase Order schema
export const updatePurchaseOrderSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'Invalid purchase order ID'),
  }),
  body: z.object({
    supplierId: z.number().int().positive().optional(),
    orderDate: z.string().datetime().or(z.string().date()).optional(),
    expectedDate: z.string().datetime().or(z.string().date()).optional(),
    notes: z.string().optional(),
    status: z
      .enum(['draft', 'sent', 'partial', 'received', 'cancelled'])
      .optional(),
    items: z.array(purchaseOrderItemSchema).min(1).optional(),
  }),
})

// Receive Purchase Order Items schema
export const receivePurchaseOrderSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'Invalid purchase order ID'),
  }),
  body: z.object({
    items: z
      .array(
        z.object({
          itemId: z.number().int().positive('Item ID is required'),
          receivedQty: z.number().int().positive('Received quantity must be positive'),
        })
      )
      .min(1, 'At least one item is required'),
    receiveDate: z.string().datetime().or(z.string().date()).optional(),
  }),
})

// Send Purchase Order schema
export const sendPurchaseOrderSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'Invalid purchase order ID'),
  }),
})

// Get Purchase Order schema
export const getPurchaseOrderSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'Invalid purchase order ID'),
  }),
})

// List Purchase Orders schema
export const listPurchaseOrdersSchema = z.object({
  query: z.object({
    page: z.string().regex(/^\d+$/).optional().default('1'),
    limit: z.string().regex(/^\d+$/).optional().default('10'),
    supplierId: z.string().regex(/^\d+$/).optional(),
    status: z.enum(['draft', 'sent', 'partial', 'received', 'cancelled']).optional(),
    search: z.string().optional(),
  }),
})

// Requisition item schema
export const purchaseRequisitionItemSchema = z.object({
  productId: z.number().int().positive('Product ID must be positive'),
  quantity: z.number().int().positive('Quantity must be positive'),
  notes: z.string().optional(),
})

// Create purchase requisition schema
export const createPurchaseRequisitionSchema = z.object({
  body: z.object({
    requestedBy: z.number().int().positive().optional(),
    requiredDate: z.string().datetime().or(z.string().date()).optional(),
    notes: z.string().optional(),
    items: z
      .array(purchaseRequisitionItemSchema)
      .min(1, 'At least one requisition item is required')
      .refine((items) => {
        const seen = new Set<number>();
        return items.every((item) => {
          if (seen.has(item.productId)) return false;
          seen.add(item.productId);
          return true;
        });
      }, 'Requisition cannot include the same product more than once'),
  }),
})

// List purchase requisitions schema
export const listPurchaseRequisitionsSchema = z.object({
  query: z.object({
    page: z.string().regex(/^\d+$/).optional().default('1'),
    limit: z.string().regex(/^\d+$/).optional().default('10'),
    status: z.enum(['pending', 'approved', 'rejected', 'converted']).optional(),
    search: z.string().optional(),
  }),
})

// Get purchase requisition schema
export const getPurchaseRequisitionSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'Invalid purchase requisition ID'),
  }),
})

// Approve purchase requisition schema
export const approvePurchaseRequisitionSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'Invalid purchase requisition ID'),
  }),
  body: z.object({
    notes: z.string().optional(),
  }),
})

// Reject purchase requisition schema
export const rejectPurchaseRequisitionSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'Invalid purchase requisition ID'),
  }),
  body: z.object({
    reason: z.string().min(1, 'Approval rejection reason is required'),
  }),
})

// Supplier quote item schema
export const supplierQuoteItemSchema = z.object({
  productId: z.number().int().positive('Product ID must be positive'),
  quantity: z.number().int().positive('Quantity must be positive'),
  unitPrice: z.number().positive('Unit price must be positive'),
  notes: z.string().optional(),
})

// Create supplier quote schema
export const createSupplierQuoteSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'Invalid purchase requisition ID'),
  }),
  body: z.object({
    supplierId: z.number().int().positive('Supplier ID is required'),
    quoteDate: z.string().datetime().or(z.string().date()).optional(),
    validUntil: z.string().datetime().or(z.string().date()).optional(),
    notes: z.string().optional(),
    items: z.array(supplierQuoteItemSchema).min(1, 'At least one quote item is required'),
  }),
})

// Compare supplier quotes schema
export const compareSupplierQuotesSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'Invalid purchase requisition ID'),
  }),
})

// Approve Purchase Order schema
export const approvePurchaseOrderSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'Invalid purchase order ID'),
  }),
  body: z.object({
    notes: z.string().optional(),
  }),
})

// Reject Purchase Order schema
export const rejectPurchaseOrderSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'Invalid purchase order ID'),
  }),
  body: z.object({
    reason: z.string().min(1, 'Approval rejection reason is required'),
  }),
})

// Delete Purchase Order schema
export const deletePurchaseOrderSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'Invalid purchase order ID'),
  }),
})

// Cancel Purchase Order schema
export const cancelPurchaseOrderSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'Invalid purchase order ID'),
  }),
})
