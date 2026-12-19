import { Router } from 'express';
import * as paymentController from '../controllers/payment.controller';
import * as paymentValidator from '../validators/payment.validator';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/auth';
import { validate } from '../middleware/validate';

const router = Router();

// All routes require authentication
router.use(authenticate);

/**
 * @route   GET /api/payments
 * @desc    Get all payments with pagination and filtering
 * @access  Private (payments.view)
 */
router.get(
  '/',
  authorize('payments.view'),
  validate(paymentValidator.getPaymentsSchema),
  paymentController.getAllPayments
);

/**
 * @route   GET /api/payments/stats
 * @desc    Get payment statistics
 * @access  Private (payments.view)
 */
router.get(
  '/stats',
  authorize('payments.view'),
  paymentController.getPaymentStats
);

/**
 * @route   GET /api/payments/invoice/:invoiceId
 * @desc    Get all payments for an invoice
 * @access  Private (payments.view)
 */
router.get(
  '/invoice/:invoiceId',
  authorize('payments.view'),
  paymentController.getPaymentsByInvoice
);

/**
 * @route   GET /api/payments/customer/:customerId
 * @desc    Get all payments for a customer
 * @access  Private (payments.view)
 */
router.get(
  '/customer/:customerId',
  authorize('payments.view'),
  paymentController.getPaymentsByCustomer
);

/**
 * @route   GET /api/payments/:id
 * @desc    Get payment by ID
 * @access  Private (payments.view)
 */
router.get(
  '/:id',
  authorize('payments.view'),
  validate(paymentValidator.getPaymentSchema),
  paymentController.getPaymentById
);

/**
 * @route   POST /api/payments
 * @desc    Create new payment (and apply to invoice if provided)
 * @access  Private (payments.create)
 */
router.post(
  '/',
  authorize('payments.create'),
  validate(paymentValidator.createPaymentSchema),
  paymentController.createPayment
);

/**
 * @route   PUT /api/payments/:id
 * @desc    Update payment status
 * @access  Private (payments.update)
 */
router.put(
  '/:id',
  authorize('payments.update'),
  validate(paymentValidator.updatePaymentSchema),
  paymentController.updatePayment
);

export default router;
