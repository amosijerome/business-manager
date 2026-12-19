import { Response, NextFunction } from 'express';
import reportsService from '../services/reports.service';
import { successResponse } from '../utils/response';
import { AuthRequest } from '../types';

// ============ DASHBOARD ============

export const getDashboardMetrics = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const metrics = await reportsService.getDashboardMetrics(
      req.user!.businessId,
      req.user!.branchId
    );
    successResponse(res, metrics, 'Dashboard metrics retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const getRetailRiskAssessment = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const riskAssessment = await reportsService.getRetailRiskAssessment(
      req.user!.businessId,
      req.user!.branchId ?? undefined,
      Number(req.query.days ?? 30)
    );
    successResponse(res, riskAssessment, 'Retail risk assessment retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

// ============ SALES REPORTS ============

export const getSalesReport = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const report = await reportsService.getSalesReport(
      Number(req.query.businessId),
      req.query.startDate as string,
      req.query.endDate as string,
      req.query.branchId ? Number(req.query.branchId) : undefined
    );
    successResponse(res, report, 'Sales report retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const getTopSellingProducts = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const products = await reportsService.getTopSellingProducts(
      Number(req.query.businessId),
      req.query.startDate as string,
      req.query.endDate as string,
      req.query.limit ? Number(req.query.limit) : 10
    );
    successResponse(res, products, 'Top selling products retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

// ============ FINANCIAL REPORTS ============

export const getFinancialSummary = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const summary = await reportsService.getFinancialSummary(
      Number(req.query.businessId),
      req.query.startDate as string,
      req.query.endDate as string
    );
    successResponse(res, summary, 'Financial summary retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const getIncomeStatement = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const statement = await reportsService.getIncomeStatement(
      Number(req.query.businessId),
      req.query.startDate as string,
      req.query.endDate as string
    );
    successResponse(res, statement, 'Income statement retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const getBalanceSheet = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const balanceSheet = await reportsService.getBalanceSheet(
      Number(req.query.businessId),
      req.query.asOfDate as string
    );
    successResponse(res, balanceSheet, 'Balance sheet retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

// ============ INVENTORY REPORTS ============

export const getInventoryReport = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const report = await reportsService.getInventoryReport(
      Number(req.query.businessId),
      req.query.branchId ? Number(req.query.branchId) : undefined
    );
    successResponse(res, report, 'Inventory report retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const getStockMovementReport = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const report = await reportsService.getStockMovementReport(
      Number(req.query.businessId),
      req.query.startDate as string,
      req.query.endDate as string,
      req.query.branchId ? Number(req.query.branchId) : undefined
    );
    successResponse(res, report, 'Stock movement report retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

// ============ HR REPORTS ============

export const getAttendanceReport = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const report = await reportsService.getAttendanceReport(
      req.query.startDate as string,
      req.query.endDate as string,
      req.query.employeeId ? Number(req.query.employeeId) : undefined,
      req.query.departmentId ? Number(req.query.departmentId) : undefined
    );
    successResponse(res, report, 'Attendance report retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const getLeaveReport = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const report = await reportsService.getLeaveReport(
      req.query.startDate as string,
      req.query.endDate as string,
      req.query.status as string
    );
    successResponse(res, report, 'Leave report retrieved successfully');
  } catch (error) {
    return next(error);
  }
};
