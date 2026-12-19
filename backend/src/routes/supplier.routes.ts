import { Router } from 'express';
import supplierController from '../controllers/supplier.controller';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/auth';
import {
  validateCreateSupplier,
  validateUpdateSupplier,
  validateGetSupplier,
  validateDeleteSupplier,
  validateGetSuppliers,
} from '../validators/supplier.validator';

const router = Router();

/**
 * @route   GET /api/suppliers
 * @desc    Get all suppliers with pagination and filtering
 * @access  Private (suppliers.view)
 */
router.get(
  '/',
  authenticate,
  authorize('suppliers.view'),
  validateGetSuppliers,
  supplierController.getAllSuppliers
);

/**
 * @route   GET /api/suppliers/:id
 * @desc    Get supplier by ID
 * @access  Private (suppliers.view)
 */
router.get(
  '/:id',
  authenticate,
  authorize('suppliers.view'),
  validateGetSupplier,
  supplierController.getSupplierById
);

/**
 * @route   POST /api/suppliers
 * @desc    Create new supplier
 * @access  Private (suppliers.create)
 */
router.post(
  '/',
  authenticate,
  authorize('suppliers.create'),
  validateCreateSupplier,
  supplierController.createSupplier
);

/**
 * @route   PUT /api/suppliers/:id
 * @desc    Update supplier
 * @access  Private (suppliers.update)
 */
router.put(
  '/:id',
  authenticate,
  authorize('suppliers.update'),
  validateUpdateSupplier,
  supplierController.updateSupplier
);

/**
 * @route   DELETE /api/suppliers/:id
 * @desc    Delete supplier
 * @access  Private (suppliers.delete)
 */
router.delete(
  '/:id',
  authenticate,
  authorize('suppliers.delete'),
  validateDeleteSupplier,
  supplierController.deleteSupplier
);

/**
 * @route   GET /api/suppliers/:id/balance
 * @desc    Get supplier balance
 * @access  Private (suppliers.view)
 */
router.get(
  '/:id/balance',
  authenticate,
  authorize('suppliers.view'),
  validateGetSupplier,
  supplierController.getSupplierBalance
);

export default router;
