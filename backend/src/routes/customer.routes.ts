import { Router } from 'express';
import customerController from '../controllers/customer.controller';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/auth';
import {
  validateCreateCustomer,
  validateUpdateCustomer,
  validateGetCustomer,
  validateDeleteCustomer,
  validateGetCustomers,
} from '../validators/customer.validator';

const router = Router();

/**
 * @route   GET /api/customers
 * @desc    Get all customers with pagination and filtering
 * @access  Private (customers.view)
 */
router.get(
  '/',
  authenticate,
  authorize('customers.view'),
  validateGetCustomers,
  customerController.getAllCustomers
);

/**
 * @route   GET /api/customers/:id
 * @desc    Get customer by ID
 * @access  Private (customers.view)
 */
router.get(
  '/:id',
  authenticate,
  authorize('customers.view'),
  validateGetCustomer,
  customerController.getCustomerById
);

/**
 * @route   POST /api/customers
 * @desc    Create new customer
 * @access  Private (customers.create)
 */
router.post(
  '/',
  authenticate,
  authorize('customers.create'),
  validateCreateCustomer,
  customerController.createCustomer
);

/**
 * @route   PUT /api/customers/:id
 * @desc    Update customer
 * @access  Private (customers.update)
 */
router.put(
  '/:id',
  authenticate,
  authorize('customers.update'),
  validateUpdateCustomer,
  customerController.updateCustomer
);

/**
 * @route   DELETE /api/customers/:id
 * @desc    Delete customer
 * @access  Private (customers.delete)
 */
router.delete(
  '/:id',
  authenticate,
  authorize('customers.delete'),
  validateDeleteCustomer,
  customerController.deleteCustomer
);

/**
 * @route   GET /api/customers/:id/balance
 * @desc    Get customer balance
 * @access  Private (customers.view)
 */
router.get(
  '/:id/balance',
  authenticate,
  authorize('customers.view'),
  validateGetCustomer,
  customerController.getCustomerBalance
);

export default router;
