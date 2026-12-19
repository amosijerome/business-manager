import { Router } from 'express';
import saleController from '../controllers/sale.controller';
import { authenticate, authorize } from '../middleware/auth';
import {
  validateCreateSale,
  validateUpdateSale,
  validateAddPayment,
  validateGetSale,
  validateCancelSale,
  validateGetSales,
  validateSalesReport,
} from '../validators/sale.validator';

const router = Router();

router.get(
  '/catalog',
  authenticate,
  authorize('sales.view'),
  saleController.getSaleCatalog
);

/**
 * @route   GET /api/sales
 * @desc    Get all sales with pagination and filtering
 * @access  Private (sales.view)
 */
router.get(
  '/',
  authenticate,
  authorize('sales.view'),
  validateGetSales,
  saleController.getAllSales
);

/**
 * @route   GET /api/sales/report
 * @desc    Get sales report
 * @access  Private (sales.view)
 */
router.get(
  '/report',
  authenticate,
  authorize('sales.view'),
  validateSalesReport,
  saleController.getSalesReport
);

/**
 * @route   GET /api/sales/:id
 * @desc    Get sale by ID
 * @access  Private (sales.view)
 */
router.get(
  '/:id',
  authenticate,
  authorize('sales.view'),
  validateGetSale,
  saleController.getSaleById
);

/**
 * @route   POST /api/sales
 * @desc    Create new sale (POS)
 * @access  Private (sales.create)
 */
router.post(
  '/',
  authenticate,
  authorize('sales.create'),
  validateCreateSale,
  saleController.createSale
);

/**
 * @route   PUT /api/sales/:id
 * @desc    Update sale
 * @access  Private (sales.update)
 */
router.put(
  '/:id',
  authenticate,
  authorize('sales.update'),
  validateUpdateSale,
  saleController.updateSale
);

/**
 * @route   POST /api/sales/:id/payment
 * @desc    Add payment to sale
 * @access  Private (sales.update)
 */
router.post(
  '/:id/payment',
  authenticate,
  authorize('sales.update'),
  validateAddPayment,
  saleController.addPayment
);

/**
 * @route   POST /api/sales/:id/cancel
 * @desc    Cancel sale
 * @access  Private (sales.delete)
 */
router.post(
  '/:id/cancel',
  authenticate,
  authorize('sales.delete'),
  validateCancelSale,
  saleController.cancelSale
);

export default router;
