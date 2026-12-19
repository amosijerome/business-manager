import { Response, NextFunction } from 'express';
import saleService from '../services/sale.service';
import { successResponse } from '../utils/response';
import { AuthRequest } from '../types';

export class SaleController {
  async getSaleCatalog(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const requestedBranch = req.query.branchId ? Number(req.query.branchId) : undefined;
      const branchId = req.user!.branchId || requestedBranch;
      if (requestedBranch !== undefined && !Number.isInteger(requestedBranch)) {
        return res.status(400).json({ success: false, message: 'Branch ID must be a number' });
      }

      const catalog = await saleService.getSaleCatalog(req.user!.businessId, branchId);
      return successResponse(res, catalog, 'Sale catalog retrieved successfully');
    } catch (error) {
      return next(error);
    }
  }

  /**
   * Get all sales
   */
  async getAllSales(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { 
        page, limit, search, branchId, customerId, 
        status, paymentStatus, startDate, endDate 
      } = req.query;

      const result = await saleService.getAllSales({
        page: page ? Number(page) : undefined,
        limit: limit ? Number(limit) : undefined,
        search: search as string,
        businessId: req.user!.businessId,
        branchId: req.user!.branchId || (branchId ? Number(branchId) : undefined),
        customerId: customerId ? Number(customerId) : undefined,
        status: status as string,
        paymentStatus: paymentStatus as string,
        startDate: startDate as string,
        endDate: endDate as string,
      });

      return successResponse(res, result.data, 'Sales retrieved successfully', result.pagination);
    } catch (error) {
      return next(error);
    }
  }

  /**
   * Get sale by ID
   */
  async getSaleById(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const sale = await saleService.getSaleById(Number(id), req.user!.businessId, req.user!.branchId);

      return successResponse(res, sale, 'Sale retrieved successfully');
    } catch (error) {
      return next(error);
    }
  }

  /**
   * Create new sale (POS)
   */
  async createSale(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const branchId = req.user!.branchId || req.body.branchId;
      if (!branchId) {
        return res.status(400).json({
          success: false,
          message: 'Select a branch before creating a sale',
        });
      }

      const sale = await saleService.createSale({
        ...req.body,
        businessId: req.user!.businessId,
        branchId,
      }, req.user!.id);

      return successResponse(res, sale, 'Sale created successfully', undefined, 201);
    } catch (error) {
      return next(error);
    }
  }

  /**
   * Update sale
   */
  async updateSale(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const sale = await saleService.updateSale(Number(id), req.body, req.user!.businessId, req.user!.branchId);

      return successResponse(res, sale, 'Sale updated successfully');
    } catch (error) {
      return next(error);
    }
  }

  /**
   * Add payment to sale
   */
  async addPayment(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const sale = await saleService.addPayment(Number(id), req.body, req.user!.id, req.user!.businessId, req.user!.branchId);

      return successResponse(res, sale, 'Payment added successfully');
    } catch (error) {
      return next(error);
    }
  }

  /**
   * Cancel sale
   */
  async cancelSale(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const { reason } = req.body;
      
      const result = await saleService.cancelSale(Number(id), reason, req.user!.id, req.user!.businessId, req.user!.branchId);

      return successResponse(res, result, 'Sale cancelled successfully');
    } catch (error) {
      return next(error);
    }
  }

  /**
   * Get sales report
   */
  async getSalesReport(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { branchId, startDate, endDate, groupBy } = req.query;

      if (!startDate || !endDate) {
        return res.status(400).json({
          success: false,
          message: 'Start date and end date are required',
        });
      }

      const result = await saleService.getSalesReport({
        businessId: req.user!.businessId,
        branchId: req.user!.branchId || (branchId ? Number(branchId) : undefined),
        startDate: startDate as string,
        endDate: endDate as string,
        groupBy: (groupBy as 'day' | 'week' | 'month') || 'day',
      });

      return successResponse(res, result, 'Sales report retrieved successfully');
    } catch (error) {
      return next(error);
    }
  }
}

export default new SaleController();
