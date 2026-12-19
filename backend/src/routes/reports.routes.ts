import { Router } from 'express';
import * as reportsController from '../controllers/reports.controller';
import { authenticate, authorize } from '../middleware/auth';
import { validate } from '../middleware/validate';
import * as assistantController from '../controllers/assistant.controller';
import { assistantQuestionSchema, assistantScheduleSchema } from '../validators/assistant.validator';
import { riskAssessmentQuerySchema } from '../validators/reports.validator';

const router = Router();

// All routes require authentication
router.use(authenticate);

// ============ DASHBOARD ============

/**
 * @route   GET /api/reports/dashboard
 * @desc    Get dashboard overview metrics
 * @access  Private (reports.view)
 */
router.get('/dashboard', authorize('reports.view'), reportsController.getDashboardMetrics);
router.get(
  '/risk-assessment',
  authorize('reports.view'),
  validate(riskAssessmentQuerySchema),
  reportsController.getRetailRiskAssessment
);

router.get('/assistant/insights', authorize('reports.view'), assistantController.getInsights);
router.post('/assistant/ask', authorize('reports.view'), validate(assistantQuestionSchema), assistantController.answerQuestion);
router.get('/assistant/schedule', authorize('reports.view'), assistantController.getSchedule);
router.put('/assistant/schedule', authorize('reports.view'), validate(assistantScheduleSchema), assistantController.updateSchedule);
router.post('/assistant/email', authorize('reports.view'), assistantController.emailReport);

// ============ SALES REPORTS ============

/**
 * @route   GET /api/reports/sales
 * @desc    Get sales report with date range
 * @access  Private (reports.view)
 */
router.get('/sales', authorize('reports.view'), reportsController.getSalesReport);

/**
 * @route   GET /api/reports/sales/top-products
 * @desc    Get top selling products
 * @access  Private (reports.view)
 */
router.get('/sales/top-products', authorize('reports.view'), reportsController.getTopSellingProducts);

// ============ FINANCIAL REPORTS ============

/**
 * @route   GET /api/reports/financial/summary
 * @desc    Get financial summary (revenue, expenses, profit)
 * @access  Private (reports.view)
 */
router.get('/financial/summary', authorize('reports.view'), reportsController.getFinancialSummary);

/**
 * @route   GET /api/reports/financial/income-statement
 * @desc    Get income statement (P&L)
 * @access  Private (reports.view)
 */
router.get('/financial/income-statement', authorize('reports.view'), reportsController.getIncomeStatement);

/**
 * @route   GET /api/reports/financial/balance-sheet
 * @desc    Get balance sheet
 * @access  Private (reports.view)
 */
router.get('/financial/balance-sheet', authorize('reports.view'), reportsController.getBalanceSheet);

// ============ INVENTORY REPORTS ============

/**
 * @route   GET /api/reports/inventory
 * @desc    Get inventory report with valuation
 * @access  Private (reports.view)
 */
router.get('/inventory', authorize('reports.view'), reportsController.getInventoryReport);

/**
 * @route   GET /api/reports/inventory/movements
 * @desc    Get stock movement report
 * @access  Private (reports.view)
 */
router.get('/inventory/movements', authorize('reports.view'), reportsController.getStockMovementReport);

// ============ HR REPORTS ============

/**
 * @route   GET /api/reports/hr/attendance
 * @desc    Get attendance report
 * @access  Private (reports.view)
 */
router.get('/hr/attendance', authorize('reports.view'), reportsController.getAttendanceReport);

/**
 * @route   GET /api/reports/hr/leave
 * @desc    Get leave report
 * @access  Private (reports.view)
 */
router.get('/hr/leave', authorize('reports.view'), reportsController.getLeaveReport);

export default router;
