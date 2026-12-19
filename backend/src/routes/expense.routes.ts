import { Router } from 'express';
import * as expenseController from '../controllers/expense.controller';
import * as expenseValidator from '../validators/expense.validator';
import { authenticate, authorize } from '../middleware/auth';

const router = Router();

// All routes require authentication
router.use(authenticate);

// ============ EXPENSE CATEGORIES ============

/**
 * @route   GET /api/expenses/categories
 * @desc    Get all expense categories
 * @access  Private (expenses.view)
 */
router.get(
  '/categories',
  authorize('expenses.view'),
  expenseValidator.validateGetExpenseCategories,
  expenseController.getAllExpenseCategories
);

/**
 * @route   GET /api/expenses/categories/:id
 * @desc    Get expense category by ID
 * @access  Private (expenses.view)
 */
router.get(
  '/categories/:id',
  authorize('expenses.view'),
  expenseValidator.validateGetExpenseCategory,
  expenseController.getExpenseCategoryById
);

/**
 * @route   POST /api/expenses/categories
 * @desc    Create new expense category
 * @access  Private (expenses.manage)
 */
router.post(
  '/categories',
  authorize('expenses.manage'),
  expenseValidator.validateCreateExpenseCategory,
  expenseController.createExpenseCategory
);

/**
 * @route   PUT /api/expenses/categories/:id
 * @desc    Update expense category
 * @access  Private (expenses.manage)
 */
router.put(
  '/categories/:id',
  authorize('expenses.manage'),
  expenseValidator.validateUpdateExpenseCategory,
  expenseController.updateExpenseCategory
);

/**
 * @route   DELETE /api/expenses/categories/:id
 * @desc    Delete expense category
 * @access  Private (expenses.manage)
 */
router.delete(
  '/categories/:id',
  authorize('expenses.manage'),
  expenseValidator.validateGetExpenseCategory,
  expenseController.deleteExpenseCategory
);

// ============ EXPENSES ============

/**
 * @route   GET /api/expenses/stats
 * @desc    Get expense statistics
 * @access  Private (expenses.view)
 */
router.get(
  '/stats',
  authorize('expenses.view'),
  expenseController.getExpenseStats
);

/**
 * @route   GET /api/expenses
 * @desc    Get all expenses with pagination and filtering
 * @access  Private (expenses.view)
 */
router.get(
  '/',
  authorize('expenses.view'),
  expenseValidator.validateGetExpenses,
  expenseController.getAllExpenses
);

/**
 * @route   GET /api/expenses/:id
 * @desc    Get expense by ID
 * @access  Private (expenses.view)
 */
router.get(
  '/:id',
  authorize('expenses.view'),
  expenseValidator.validateGetExpense,
  expenseController.getExpenseById
);

/**
 * @route   POST /api/expenses
 * @desc    Create new expense
 * @access  Private (expenses.create)
 */
router.post(
  '/',
  authorize('expenses.create'),
  expenseValidator.validateCreateExpense,
  expenseController.createExpense
);

/**
 * @route   PUT /api/expenses/:id
 * @desc    Update expense
 * @access  Private (expenses.update)
 */
router.put(
  '/:id',
  authorize('expenses.update'),
  expenseValidator.validateUpdateExpense,
  expenseController.updateExpense
);

/**
 * @route   POST /api/expenses/:id/approve
 * @desc    Approve expense
 * @access  Private (expenses.approve)
 */
router.post(
  '/:id/approve',
  authorize('expenses.approve'),
  expenseValidator.validateApproveExpense,
  expenseController.approveExpense
);

/**
 * @route   POST /api/expenses/:id/reject
 * @desc    Reject expense
 * @access  Private (expenses.approve)
 */
router.post(
  '/:id/reject',
  authorize('expenses.approve'),
  expenseValidator.validateRejectExpense,
  expenseController.rejectExpense
);

/**
 * @route   DELETE /api/expenses/:id
 * @desc    Delete expense
 * @access  Private (expenses.delete)
 */
router.delete(
  '/:id',
  authorize('expenses.delete'),
  expenseValidator.validateGetExpense,
  expenseController.deleteExpense
);

export default router;
