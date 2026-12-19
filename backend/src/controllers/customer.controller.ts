import { Response, NextFunction } from 'express';
import customerService from '../services/customer.service';
import { successResponse } from '../utils/response';
import { AuthRequest } from '../types';

export class CustomerController {
  /**
   * Get all customers
   */
  async getAllCustomers(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { page, limit, search, category, status } = req.query;

      const result = await customerService.getAllCustomers({
        page: page ? Number(page) : undefined,
        limit: limit ? Number(limit) : undefined,
        search: search as string,
        businessId: req.user!.businessId,
        category: category as string,
        status: status as string,
      });

      return successResponse(res, result, 'Customers retrieved successfully');
    } catch (error) {
      return next(error);
    }
  }

  /**
   * Get customer by ID
   */
  async getCustomerById(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const customer = await customerService.getCustomerById(Number(id), req.user!.businessId);

      return successResponse(res, customer, 'Customer retrieved successfully');
    } catch (error) {
      return next(error);
    }
  }

  /**
   * Create new customer
   */
  async createCustomer(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const payload = {
        ...req.body,
        businessId: req.user!.businessId,
        branchId: req.user?.branchId ?? req.body.branchId,
      };

      const customer = await customerService.createCustomer(payload);

      return successResponse(res, customer, 'Customer created successfully', undefined, 201);
    } catch (error) {
      return next(error);
    }
  }

  /**
   * Update customer
   */
  async updateCustomer(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const customer = await customerService.updateCustomer(Number(id), req.user!.businessId, req.body);

      return successResponse(res, customer, 'Customer updated successfully');
    } catch (error) {
      return next(error);
    }
  }

  /**
   * Delete customer
   */
  async deleteCustomer(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const result = await customerService.deleteCustomer(Number(id), req.user!.businessId);

      return successResponse(res, result, 'Customer deleted successfully');
    } catch (error) {
      return next(error);
    }
  }

  /**
   * Get customer balance
   */
  async getCustomerBalance(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const balance = await customerService.getCustomerBalance(Number(id), req.user!.businessId);

      return successResponse(res, balance, 'Customer balance retrieved successfully');
    } catch (error) {
      return next(error);
    }
  }
}

export default new CustomerController();
