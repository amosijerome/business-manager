import { Response, NextFunction } from 'express';
import invoiceService from '../services/invoice.service';
import { successResponse } from '../utils/response';
import { AuthRequest } from '../types';

export const getAllInvoices = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await invoiceService.getAllInvoices({
      page: req.query.page ? Number(req.query.page) : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
      search: req.query.search as string,
      businessId: req.query.businessId ? Number(req.query.businessId) : undefined,
      branchId: req.query.branchId ? Number(req.query.branchId) : undefined,
      customerId: req.query.customerId ? Number(req.query.customerId) : undefined,
      status: req.query.status as string,
      startDate: req.query.startDate as string,
      endDate: req.query.endDate as string,
    });
    successResponse(res, result.data, 'Invoices retrieved successfully', result.pagination);
  } catch (error) {
    return next(error);
  }
};

export const getInvoiceById = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const invoice = await invoiceService.getInvoiceById(Number(req.params.id));
    successResponse(res, invoice, 'Invoice retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const createInvoice = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const invoice = await invoiceService.createInvoice(req.body, req.user!.id);
    successResponse(res, invoice, 'Invoice created successfully', undefined, 201);
  } catch (error) {
    return next(error);
  }
};

export const updateInvoice = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const invoice = await invoiceService.updateInvoice(Number(req.params.id), req.body);
    successResponse(res, invoice, 'Invoice updated successfully');
  } catch (error) {
    return next(error);
  }
};

export const sendInvoice = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const invoice = await invoiceService.sendInvoice(Number(req.params.id));
    successResponse(res, invoice, 'Invoice sent successfully');
  } catch (error) {
    return next(error);
  }
};

export const cancelInvoice = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await invoiceService.cancelInvoice(Number(req.params.id), req.body.reason);
    successResponse(res, result, 'Invoice cancelled successfully');
  } catch (error) {
    return next(error);
  }
};

export const getOverdueInvoices = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const invoices = await invoiceService.getOverdueInvoices(
      Number(req.query.businessId),
      req.query.branchId ? Number(req.query.branchId) : undefined
    );
    successResponse(res, invoices, 'Overdue invoices retrieved successfully');
  } catch (error) {
    return next(error);
  }
};
