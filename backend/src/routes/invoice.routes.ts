import { Router } from 'express';
import * as invoiceController from '../controllers/invoice.controller';
import * as invoiceValidator from '../validators/invoice.validator';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/auth';
import { generateInvoicePdf } from '../controllers/invoice.pdf.controller';

const router = Router();

// All routes require authentication
router.use(authenticate);

/**
 * @route   GET /api/invoices
 * @desc    Get all invoices with pagination and filtering
 * @access  Private (invoices.view)
 */
router.get(
  '/',
  authorize('invoices.view'),
  invoiceValidator.validateGetInvoices,
  invoiceController.getAllInvoices
);

/**
 * @route   GET /api/invoices/overdue
 * @desc    Get overdue invoices
 * @access  Private (invoices.view)
 */
router.get(
  '/overdue',
  authorize('invoices.view'),
  invoiceController.getOverdueInvoices
);

/**
 * @route   GET /api/invoices/:id/pdf
 * @desc    Download invoice as PDF
 * @access  Private (invoices.view)
 */
router.get(
  '/:id/pdf',
  authorize('invoices.view'),
  generateInvoicePdf
);

/**
 * @route   GET /api/invoices/:id
 * @desc    Get invoice by ID
 * @access  Private (invoices.view)
 */
router.get(
  '/:id',
  authorize('invoices.view'),
  invoiceValidator.validateGetInvoice,
  invoiceController.getInvoiceById
);

/**
 * @route   POST /api/invoices
 * @desc    Create new invoice
 * @access  Private (invoices.create)
 */
router.post(
  '/',
  authorize('invoices.create'),
  invoiceValidator.validateCreateInvoice,
  invoiceController.createInvoice
);

/**
 * @route   PUT /api/invoices/:id
 * @desc    Update invoice
 * @access  Private (invoices.update)
 */
router.put(
  '/:id',
  authorize('invoices.update'),
  invoiceValidator.validateUpdateInvoice,
  invoiceController.updateInvoice
);

/**
 * @route   POST /api/invoices/:id/send
 * @desc    Send invoice (mark as sent)
 * @access  Private (invoices.update)
 */
router.post(
  '/:id/send',
  authorize('invoices.update'),
  invoiceValidator.validateSendInvoice,
  invoiceController.sendInvoice
);

/**
 * @route   POST /api/invoices/:id/cancel
 * @desc    Cancel invoice
 * @access  Private (invoices.delete)
 */
router.post(
  '/:id/cancel',
  authorize('invoices.delete'),
  invoiceValidator.validateCancelInvoice,
  invoiceController.cancelInvoice
);

export default router;
