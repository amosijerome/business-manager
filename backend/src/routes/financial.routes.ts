import { Router } from 'express';
import * as financialController from '../controllers/financial.controller';
import * as financialValidator from '../validators/financial.validator';
import { authenticate, authorize } from '../middleware/auth';

const router = Router();

// All routes require authentication
router.use(authenticate);

// ============ CHART OF ACCOUNTS ============

/**
 * @route   GET /api/financial/accounts
 * @desc    Get all accounts (chart of accounts)
 * @access  Private (financial.view)
 */
router.get(
  '/accounts',
  authorize('financial.view'),
  financialController.getAllAccounts
);

/**
 * @route   GET /api/financial/accounts/:id
 * @desc    Get account by ID with details
 * @access  Private (financial.view)
 */
router.get(
  '/accounts/:id',
  authorize('financial.view'),
  financialValidator.validateGetAccount,
  financialController.getAccountById
);

/**
 * @route   POST /api/financial/accounts
 * @desc    Create new account
 * @access  Private (financial.manage)
 */
router.post(
  '/accounts',
  authorize('financial.manage'),
  financialValidator.validateCreateAccount,
  financialController.createAccount
);

/**
 * @route   PUT /api/financial/accounts/:id
 * @desc    Update account
 * @access  Private (financial.manage)
 */
router.put(
  '/accounts/:id',
  authorize('financial.manage'),
  financialValidator.validateUpdateAccount,
  financialController.updateAccount
);

/**
 * @route   DELETE /api/financial/accounts/:id
 * @desc    Delete account
 * @access  Private (financial.manage)
 */
router.delete(
  '/accounts/:id',
  authorize('financial.manage'),
  financialValidator.validateGetAccount,
  financialController.deleteAccount
);

// ============ JOURNAL ENTRIES ============

/**
 * @route   GET /api/financial/journal-entries
 * @desc    Get all journal entries
 * @access  Private (financial.view)
 */
router.get(
  '/journal-entries',
  authorize('financial.view'),
  financialController.getJournalEntries
);

/**
 * @route   POST /api/financial/journal-entries
 * @desc    Create new journal entry
 * @access  Private (financial.manage)
 */
router.post(
  '/journal-entries',
  authorize('financial.manage'),
  financialValidator.validateCreateJournalEntry,
  financialController.createJournalEntry
);

/**
 * @route   POST /api/financial/journal-entries/:journalNumber/post
 * @desc    Post journal entry (update account balances)
 * @access  Private (financial.approve)
 */
router.post(
  '/journal-entries/:journalNumber/post',
  authorize('financial.approve'),
  financialValidator.validatePostJournalEntry,
  financialController.postJournalEntry
);

/**
 * @route   POST /api/financial/journal-entries/:journalNumber/void
 * @desc    Void journal entry (reverse balances)
 * @access  Private (financial.approve)
 */
router.post(
  '/journal-entries/:journalNumber/void',
  authorize('financial.approve'),
  financialValidator.validatePostJournalEntry,
  financialController.voidJournalEntry
);

// ============ REPORTS ============

/**
 * @route   GET /api/financial/reports/trial-balance
 * @desc    Get trial balance report
 * @access  Private (financial.view)
 */
router.get(
  '/reports/trial-balance',
  authorize('financial.view'),
  financialController.getTrialBalance
);

/**
 * @route   GET /api/financial/reports/account-ledger/:id
 * @desc    Get account ledger (transaction history)
 * @access  Private (financial.view)
 */
router.get(
  '/reports/account-ledger/:id',
  authorize('financial.view'),
  financialController.getAccountLedger
);

export default router;
