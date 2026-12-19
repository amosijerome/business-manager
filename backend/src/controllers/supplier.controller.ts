import { Response, NextFunction } from 'express';
import supplierService from '../services/supplier.service';
import { successResponse } from '../utils/response';
import { AuthRequest } from '../types';

export class SupplierController {
  /**
   * Get all suppliers
   */
  async getAllSuppliers(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { page, limit, search, status } = req.query;

      const result = await supplierService.getAllSuppliers({
        page: page ? Number(page) : undefined,
        limit: limit ? Number(limit) : undefined,
        search: search as string,
        businessId: req.user!.businessId,
        status: status as string,
      });

      return res.json(successResponse(result, 'Suppliers retrieved successfully'));
    } catch (error) {
      return next(error);
    }
  }

  /**
   * Get supplier by ID
   */
  async getSupplierById(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const supplier = await supplierService.getSupplierById(Number(id), req.user!.businessId);

      return res.json(successResponse(supplier, 'Supplier retrieved successfully'));
    } catch (error) {
      return next(error);
    }
  }

  /**
   * Create new supplier
   */
  async createSupplier(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const supplier = await supplierService.createSupplier({
        ...req.body,
        businessId: req.user!.businessId,
        branchId: req.user?.branchId ?? req.body.branchId,
      });

      return res.status(201).json(successResponse(supplier, 'Supplier created successfully'));
    } catch (error) {
      return next(error);
    }
  }

  /**
   * Update supplier
   */
  async updateSupplier(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const supplier = await supplierService.updateSupplier(Number(id), req.user!.businessId, req.body);

      return res.json(successResponse(supplier, 'Supplier updated successfully'));
    } catch (error) {
      return next(error);
    }
  }

  /**
   * Delete supplier
   */
  async deleteSupplier(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const result = await supplierService.deleteSupplier(Number(id), req.user!.businessId);

      return res.json(successResponse(result, 'Supplier deleted successfully'));
    } catch (error) {
      return next(error);
    }
  }

  /**
   * Get supplier balance
   */
  async getSupplierBalance(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const balance = await supplierService.getSupplierBalance(Number(id), req.user!.businessId);

      return res.json(successResponse(balance, 'Supplier balance retrieved successfully'));
    } catch (error) {
      return next(error);
    }
  }
}

export default new SupplierController();
