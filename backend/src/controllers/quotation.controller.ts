import { Response, NextFunction } from 'express';
import quotationService from '../services/quotation.service';
import { successResponse } from '../utils/response';
import { AuthRequest } from '../types';

export const getAllQuotations = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await quotationService.getAllQuotations({
      page: req.query.page ? Number(req.query.page) : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
      search: req.query.search as string,
      businessId: req.user?.businessId,
      branchId: req.query.branchId ? Number(req.query.branchId) : undefined,
      customerId: req.query.customerId ? Number(req.query.customerId) : undefined,
      status: req.query.status as string,
      startDate: req.query.startDate as string,
      endDate: req.query.endDate as string,
    });

    successResponse(res, result.data, 'Quotations retrieved successfully', result.pagination);
  } catch (error) {
    return next(error);
  }
};

export const getQuotationById = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const quotation = await quotationService.getQuotationById(Number(req.params.id));
    successResponse(res, quotation, 'Quotation retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const createQuotation = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const quotation = await quotationService.createQuotation(req.body, req.user!.id);
    successResponse(res, quotation, 'Quotation created successfully', undefined, 201);
  } catch (error) {
    return next(error);
  }
};

export const updateQuotation = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const quotation = await quotationService.updateQuotation(Number(req.params.id), req.body);
    successResponse(res, quotation, 'Quotation updated successfully');
  } catch (error) {
    return next(error);
  }
};

export const sendQuotation = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const quotation = await quotationService.sendQuotation(Number(req.params.id));
    successResponse(res, quotation, 'Quotation sent successfully');
  } catch (error) {
    return next(error);
  }
};

export const acceptQuotation = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const quotation = await quotationService.acceptQuotation(Number(req.params.id));
    successResponse(res, quotation, 'Quotation accepted successfully');
  } catch (error) {
    return next(error);
  }
};

export const rejectQuotation = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await quotationService.rejectQuotation(Number(req.params.id), req.body.reason || 'Not specified');
    successResponse(res, result, 'Quotation rejected successfully');
  } catch (error) {
    return next(error);
  }
};

export const convertQuotationToOrder = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const order = await quotationService.convertToOrder(Number(req.params.id), req.body.expectedDate || null, req.user!.id);
    successResponse(res, order, 'Quotation converted to order successfully');
  } catch (error) {
    return next(error);
  }
};
