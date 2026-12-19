import { Response, NextFunction } from 'express';
import expenseService from '../services/expense.service';
import { successResponse } from '../utils/response';
import { AuthRequest } from '../types';

// ============ EXPENSE CATEGORIES ============

export const getAllExpenseCategories = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const categories = await expenseService.getAllExpenseCategories(
      req.query.businessId ? Number(req.query.businessId) : undefined,
      req.query.status as string
    );
    successResponse(res, categories, 'Expense categories retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const getExpenseCategoryById = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const category = await expenseService.getExpenseCategoryById(Number(req.params.id));
    successResponse(res, category, 'Expense category retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const createExpenseCategory = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const category = await expenseService.createExpenseCategory(req.body);
    successResponse(res, category, 'Expense category created successfully', undefined, 201);
  } catch (error) {
    return next(error);
  }
};

export const updateExpenseCategory = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const category = await expenseService.updateExpenseCategory(Number(req.params.id), req.body);
    successResponse(res, category, 'Expense category updated successfully');
  } catch (error) {
    return next(error);
  }
};

export const deleteExpenseCategory = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await expenseService.deleteExpenseCategory(Number(req.params.id));
    successResponse(res, result, 'Expense category deleted successfully');
  } catch (error) {
    return next(error);
  }
};

// ============ EXPENSES ============

export const getAllExpenses = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await expenseService.getAllExpenses({
      page: req.query.page ? Number(req.query.page) : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
      businessId: req.query.businessId ? Number(req.query.businessId) : undefined,
      branchId: req.query.branchId ? Number(req.query.branchId) : undefined,
      categoryId: req.query.categoryId ? Number(req.query.categoryId) : undefined,
      approvalStatus: req.query.approvalStatus as string,
      startDate: req.query.startDate as string,
      endDate: req.query.endDate as string,
    });
    successResponse(res, result.data, 'Expenses retrieved successfully', result.pagination);
  } catch (error) {
    return next(error);
  }
};

export const getExpenseById = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const expense = await expenseService.getExpenseById(Number(req.params.id));
    successResponse(res, expense, 'Expense retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const createExpense = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const expense = await expenseService.createExpense(req.body, req.user!.id);
    successResponse(res, expense, 'Expense created successfully', undefined, 201);
  } catch (error) {
    return next(error);
  }
};

export const updateExpense = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const expense = await expenseService.updateExpense(Number(req.params.id), req.body);
    successResponse(res, expense, 'Expense updated successfully');
  } catch (error) {
    return next(error);
  }
};

export const approveExpense = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const expense = await expenseService.approveExpense(
      Number(req.params.id),
      req.user!.id,
      req.body.notes
    );
    successResponse(res, expense, 'Expense approved successfully');
  } catch (error) {
    return next(error);
  }
};

export const rejectExpense = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const expense = await expenseService.rejectExpense(
      Number(req.params.id),
      req.user!.id,
      req.body.reason
    );
    successResponse(res, expense, 'Expense rejected successfully');
  } catch (error) {
    return next(error);
  }
};

export const deleteExpense = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await expenseService.deleteExpense(Number(req.params.id));
    successResponse(res, result, 'Expense deleted successfully');
  } catch (error) {
    return next(error);
  }
};

export const getExpenseStats = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const stats = await expenseService.getExpenseStats(
      Number(req.query.businessId),
      req.query.branchId ? Number(req.query.branchId) : undefined,
      req.query.startDate as string,
      req.query.endDate as string
    );
    successResponse(res, stats, 'Expense statistics retrieved successfully');
  } catch (error) {
    return next(error);
  }
};
