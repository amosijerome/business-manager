import { Response, NextFunction } from 'express';
import financialService from '../services/financial.service';
import { successResponse } from '../utils/response';
import { AuthRequest } from '../types';

// ============ CHART OF ACCOUNTS ============

export const getAllAccounts = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const accounts = await financialService.getAllAccounts(
      Number(req.query.businessId),
      req.query.accountType as string
    );
    successResponse(res, accounts, 'Accounts retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const getAccountById = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const account = await financialService.getAccountById(Number(req.params.id));
    successResponse(res, account, 'Account retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const createAccount = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const account = await financialService.createAccount(req.body);
    successResponse(res, account, 'Account created successfully', undefined, 201);
  } catch (error) {
    return next(error);
  }
};

export const updateAccount = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const account = await financialService.updateAccount(Number(req.params.id), req.body);
    successResponse(res, account, 'Account updated successfully');
  } catch (error) {
    return next(error);
  }
};

export const deleteAccount = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await financialService.deleteAccount(Number(req.params.id));
    successResponse(res, result, 'Account deleted successfully');
  } catch (error) {
    return next(error);
  }
};

// ============ JOURNAL ENTRIES ============

export const getJournalEntries = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const entries = await financialService.getJournalEntries(
      Number(req.query.businessId),
      req.query.status as string,
      req.query.startDate as string,
      req.query.endDate as string
    );
    successResponse(res, entries, 'Journal entries retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const createJournalEntry = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await financialService.createJournalEntry(req.body, req.user!.id);
    successResponse(res, result, 'Journal entry created successfully', undefined, 201);
  } catch (error) {
    return next(error);
  }
};

export const postJournalEntry = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await financialService.postJournalEntry(req.params.journalNumber);
    successResponse(res, result, 'Journal entry posted successfully');
  } catch (error) {
    return next(error);
  }
};

export const voidJournalEntry = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await financialService.voidJournalEntry(req.params.journalNumber);
    successResponse(res, result, 'Journal entry voided successfully');
  } catch (error) {
    return next(error);
  }
};

// ============ REPORTS ============

export const getTrialBalance = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const report = await financialService.getTrialBalance(
      Number(req.query.businessId),
      req.query.asOfDate as string
    );
    successResponse(res, report, 'Trial balance retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const getAccountLedger = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const ledger = await financialService.getAccountLedger(
      Number(req.params.id),
      req.query.startDate as string,
      req.query.endDate as string
    );
    successResponse(res, ledger, 'Account ledger retrieved successfully');
  } catch (error) {
    return next(error);
  }
};
