import { Router } from 'express'
import * as purchaseController from '../controllers/purchase.controller'
import { authenticate, requirePermission } from '../middleware/auth'
import { validate } from '../middleware/validate'
import {
  createPurchaseOrderSchema,
  updatePurchaseOrderSchema,
  receivePurchaseOrderSchema,
  sendPurchaseOrderSchema,
  getPurchaseOrderSchema,
  listPurchaseOrdersSchema,
  deletePurchaseOrderSchema,
  cancelPurchaseOrderSchema,
  approvePurchaseOrderSchema,
  rejectPurchaseOrderSchema,
  createPurchaseRequisitionSchema,
  listPurchaseRequisitionsSchema,
  getPurchaseRequisitionSchema,
  approvePurchaseRequisitionSchema,
  rejectPurchaseRequisitionSchema,
  createSupplierQuoteSchema,
  compareSupplierQuotesSchema,
} from '../validators/purchase.validator'

const router = Router()

/**
 * All routes require authentication
 */
router.use(authenticate)

/**
 * @route   POST /api/purchases
 * @desc    Create a new purchase order
 * @access  Private - Requires 'purchase_create' permission
 */
router.post(
  '/',
  requirePermission('purchase', 'create'),
  validate(createPurchaseOrderSchema),
  purchaseController.createPurchaseOrder
)

/**
 * @route   POST /api/purchases/requisitions
 * @desc    Create a purchase requisition
 * @access  Private - Requires 'purchase_create' permission
 */
router.post(
  '/requisitions',
  requirePermission('purchase', 'create'),
  validate(createPurchaseRequisitionSchema),
  purchaseController.createPurchaseRequisition
)

/**
 * @route   GET /api/purchases/requisitions
 * @desc    List purchase requisitions
 * @access  Private - Requires 'purchase_read' permission
 */
router.get(
  '/requisitions',
  requirePermission('purchase', 'read'),
  validate(listPurchaseRequisitionsSchema),
  purchaseController.listPurchaseRequisitions
)

/**
 * @route   GET /api/purchases/requisitions/:id
 * @desc    Get purchase requisition by ID
 * @access  Private - Requires 'purchase_read' permission
 */
router.get(
  '/requisitions/:id',
  requirePermission('purchase', 'read'),
  validate(getPurchaseRequisitionSchema),
  purchaseController.getPurchaseRequisition
)

/**
 * @route   POST /api/purchases/requisitions/:id/approve
 * @desc    Approve a purchase requisition
 * @access  Private - Requires 'purchase_approve' permission
 */
router.post(
  '/requisitions/:id/approve',
  requirePermission('purchase', 'approve'),
  validate(approvePurchaseRequisitionSchema),
  purchaseController.approvePurchaseRequisition
)

/**
 * @route   POST /api/purchases/requisitions/:id/reject
 * @desc    Reject a purchase requisition
 * @access  Private - Requires 'purchase_approve' permission
 */
router.post(
  '/requisitions/:id/reject',
  requirePermission('purchase', 'approve'),
  validate(rejectPurchaseRequisitionSchema),
  purchaseController.rejectPurchaseRequisition
)

/**
 * @route   POST /api/purchases/requisitions/:id/quotes
 * @desc    Submit a supplier quote for a requisition
 * @access  Private - Requires 'purchase_create' permission
 */
router.post(
  '/requisitions/:id/quotes',
  requirePermission('purchase', 'create'),
  validate(createSupplierQuoteSchema),
  purchaseController.createSupplierQuote
)

/**
 * @route   GET /api/purchases/requisitions/:id/quotes/compare
 * @desc    Compare supplier quote totals for a requisition
 * @access  Private - Requires 'purchase_read' permission
 */
router.get(
  '/requisitions/:id/quotes/compare',
  requirePermission('purchase', 'read'),
  validate(compareSupplierQuotesSchema),
  purchaseController.compareSupplierQuotes
)

/**
 * @route   GET /api/purchases
 * @desc    List all purchase orders with pagination
 * @access  Private - Requires 'purchase_read' permission
 */
router.get(
  '/',
  requirePermission('purchase', 'read'),
  validate(listPurchaseOrdersSchema),
  purchaseController.listPurchaseOrders
)

/**
 * @route   GET /api/purchases/:id
 * @desc    Get purchase order by ID
 * @access  Private - Requires 'purchase_read' permission
 */
router.get(
  '/:id',
  requirePermission('purchase', 'read'),
  validate(getPurchaseOrderSchema),
  purchaseController.getPurchaseOrder
)

/**
 * @route   PUT /api/purchases/:id
 * @desc    Update purchase order
 * @access  Private - Requires 'purchase_update' permission
 */
router.put(
  '/:id',
  requirePermission('purchase', 'update'),
  validate(updatePurchaseOrderSchema),
  purchaseController.updatePurchaseOrder
)

/**
 * @route   POST /api/purchases/:id/send
 * @desc    Send purchase order to supplier
 * @access  Private - Requires 'purchase_send' permission
 */
router.post(
  '/:id/send',
  requirePermission('purchase', 'send'),
  validate(sendPurchaseOrderSchema),
  purchaseController.sendPurchaseOrder
)

/**
 * @route   POST /api/purchases/:id/receive
 * @desc    Receive purchase order items (update inventory)
 * @access  Private - Requires 'purchase_receive' permission
 */
router.post(
  '/:id/receive',
  requirePermission('purchase', 'receive'),
  validate(receivePurchaseOrderSchema),
  purchaseController.receivePurchaseOrder
)

/**
 * @route   POST /api/purchases/:id/approve
 * @desc    Approve purchase order before sending
 * @access  Private - Requires 'purchase_approve' permission
 */
router.post(
  '/:id/approve',
  requirePermission('purchase', 'approve'),
  validate(approvePurchaseOrderSchema),
  purchaseController.approvePurchaseOrder
)

/**
 * @route   POST /api/purchases/:id/reject
 * @desc    Reject purchase order before sending
 * @access  Private - Requires 'purchase_approve' permission
 */
router.post(
  '/:id/reject',
  requirePermission('purchase', 'approve'),
  validate(rejectPurchaseOrderSchema),
  purchaseController.rejectPurchaseOrder
)

/**
 * @route   POST /api/purchases/:id/cancel
 * @desc    Cancel purchase order
 * @access  Private - Requires 'purchase_cancel' permission
 */
router.post(
  '/:id/cancel',
  requirePermission('purchase', 'cancel'),
  validate(cancelPurchaseOrderSchema),
  purchaseController.cancelPurchaseOrder
)

/**
 * @route   DELETE /api/purchases/:id
 * @desc    Delete purchase order (only draft)
 * @access  Private - Requires 'purchase_delete' permission
 */
router.delete(
  '/:id',
  requirePermission('purchase', 'delete'),
  validate(deletePurchaseOrderSchema),
  purchaseController.deletePurchaseOrder
)

export default router
