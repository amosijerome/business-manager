import { Router } from 'express';
import inventoryController from '../controllers/inventory.controller';
import { authenticate, authorize } from '../middleware/auth';
import {
  validateGetInventory,
  validateGetInventoryByBranchProduct,
  validateCreateStockTransfer,
  validateCreateStockAdjustment,
  validateGetStockMovements,
  validateBulkStockAdjustment,
  validateStockTake,
} from '../validators/inventory.validator';
import { recordStockMovement, getLowStock } from '../controllers/inventory.movements.controller';

const router = Router();

/**
 * @route   GET /api/inventory
 * @desc    Get all inventory with pagination and filtering
 * @access  Private (inventory.view)
 */
router.get(
  '/',
  authenticate,
  authorize('inventory.view'),
  validateGetInventory,
  inventoryController.getAllInventory
);

/**
 * @route   GET /api/inventory/value
 * @desc    Get inventory value
 * @access  Private (inventory.view)
 */
router.get(
  '/value',
  authenticate,
  authorize('inventory.view'),
  inventoryController.getInventoryValue
);

/**
 * @route   GET /api/inventory/movements
 * @desc    Get stock movements history
 * @access  Private (inventory.view)
 */
router.get(
  '/movements',
  authenticate,
  authorize('inventory.view'),
  validateGetStockMovements,
  inventoryController.getStockMovements
);

/**
 * @route   POST /api/inventory/movements
 * @desc    Record a new stock movement
 * @access  Private (inventory.adjust)
 */
router.post(
  '/movements',
  authenticate,
  authorize('inventory.adjust'),
  recordStockMovement
);

/**
 * @route   GET /api/inventory/low-stock
 * @desc    Get products below reorder level
 * @access  Private (inventory.view)
 */
router.get(
  '/low-stock',
  authenticate,
  authorize('inventory.view'),
  getLowStock
);

/**
 * @route   GET /api/inventory/branch/:branchId/product/:productId
 * @desc    Get inventory by branch and product
 * @access  Private (inventory.view)
 */
router.get(
  '/branch/:branchId/product/:productId',
  authenticate,
  authorize('inventory.view'),
  validateGetInventoryByBranchProduct,
  inventoryController.getInventoryByBranchProduct
);

/**
 * @route   POST /api/inventory/transfer
 * @desc    Create stock transfer between branches
 * @access  Private (inventory.transfer)
 */
router.post(
  '/transfer',
  authenticate,
  authorize('inventory.transfer'),
  validateCreateStockTransfer,
  inventoryController.createStockTransfer
);

/**
 * @route   POST /api/inventory/adjust
 * @desc    Create stock adjustment
 * @access  Private (inventory.adjust)
 */
router.post(
  '/adjust',
  authenticate,
  authorize('inventory.adjust'),
  validateCreateStockAdjustment,
  inventoryController.createStockAdjustment
);

/**
 * @route   POST /api/inventory/bulk-adjust
 * @desc    Bulk stock adjustment
 * @access  Private (inventory.adjust)
 */
router.post(
  '/bulk-adjust',
  authenticate,
  authorize('inventory.adjust'),
  validateBulkStockAdjustment,
  inventoryController.bulkStockAdjustment
);

/**
 * @route   POST /api/inventory/stock-take
 * @desc    Perform physical stock take
 * @access  Private (inventory.adjust)
 */
router.post(
  '/stock-take',
  authenticate,
  authorize('inventory.adjust'),
  validateStockTake,
  inventoryController.performStockTake
);

export default router;
