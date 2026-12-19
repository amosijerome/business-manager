import { Response, NextFunction } from 'express';
import paymentService from '../services/payment.service';
import { successResponse } from '../utils/response';
import { AuthRequest } from '../types';

export const getAllPayments = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await paymentService.getAllPayments({
      page: req.query.page ? Number(req.query.page) : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
      businessId: req.query.businessId ? Number(req.query.businessId) : undefined,
      branchId: req.query.branchId ? Number(req.query.branchId) : undefined,
      invoiceId: req.query.invoiceId ? Number(req.query.invoiceId) : undefined,
      customerId: req.query.customerId ? Number(req.query.customerId) : undefined,
      paymentMethod: req.query.paymentMethod as string,
      status: req.query.status as string,
      startDate: req.query.startDate as string,
      endDate: req.query.endDate as string,
    });
    successResponse(res, result.data, 'Payments retrieved successfully', result.pagination);
  } catch (error) {
    return next(error);
  }
};

export const getPaymentById = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const payment = await paymentService.getPaymentById(Number(req.params.id));
    successResponse(res, payment, 'Payment retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const createPayment = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const payment = await paymentService.createPayment(req.body, req.user!.id);
    successResponse(res, payment, 'Payment created successfully', undefined, 201);
  } catch (error) {
    return next(error);
  }
};

export const updatePayment = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const payment = await paymentService.updatePayment(Number(req.params.id), req.body);
    successResponse(res, payment, 'Payment updated successfully');
  } catch (error) {
    return next(error);
  }
};

export const getPaymentsByInvoice = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const payments = await paymentService.getPaymentsByInvoice(Number(req.params.invoiceId));
    successResponse(res, payments, 'Invoice payments retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const getPaymentsByCustomer = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const payments = await paymentService.getPaymentsByCustomer(Number(req.params.customerId));
    successResponse(res, payments, 'Customer payments retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const getPaymentStats = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const stats = await paymentService.getPaymentStats(
      Number(req.query.businessId),
      req.query.branchId ? Number(req.query.branchId) : undefined
    );
    successResponse(res, stats, 'Payment statistics retrieved successfully');
  } catch (error) {
    return next(error);
  }
};
