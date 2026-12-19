import { Request, Response, NextFunction } from 'express'
import { AuthRequest } from '@/types'
import inventoryService from '../services/inventory.service'
import { successResponse } from '../utils/response'

const getUser = (req: Request) => (req as AuthRequest).user

export class InventoryController {
  /**
   * Get all inventory
   */
  async getAllInventory(req: Request, res: Response, next: NextFunction) {
    try {
      const user = getUser(req);
      if (!user) return res.status(401).json({ success: false, message: 'User not authenticated' });
      const { page, limit, search, branchId, productId, lowStock, outOfStock } = req.query;

      const result = await inventoryService.getAllInventory({
        page: page ? Number(page) : undefined,
        limit: limit ? Number(limit) : undefined,
        search: search as string,
        businessId: user.businessId,
        branchId: user.branchId ?? (branchId ? Number(branchId) : undefined),
        productId: productId ? Number(productId) : undefined,
        lowStock: lowStock === 'true',
        outOfStock: outOfStock === 'true',
      });

      return res.json(successResponse(result, 'Inventory retrieved successfully'));
    } catch (error) {
      return next(error);
    }
  }

  /**
   * Get inventory by branch and product
   */
  async getInventoryByBranchProduct(req: Request, res: Response, next: NextFunction) {
    try {
      const user = getUser(req);
      if (!user) return res.status(401).json({ success: false, message: 'User not authenticated' });
      const { branchId, productId } = req.params;
      if (user.branchId && user.branchId !== Number(branchId)) {
        return res.status(403).json({ success: false, message: 'Branch access denied' });
      }
      const inventory = await inventoryService.getInventoryByBranchProduct(
        user.businessId,
        Number(branchId),
        Number(productId)
      );

      return res.json(successResponse(inventory, 'Inventory retrieved successfully'));
    } catch (error) {
      return next(error);
    }
  }

  /**
   * Create stock transfer
   */
  async createStockTransfer(req: Request, res: Response, next: NextFunction) {
    try {
      const user = getUser(req);
      if (!user) {
        return res.status(401).json({
          success: false,
          message: 'User not authenticated',
        });
      }

      const result = await inventoryService.createStockTransfer(
        { ...req.body, businessId: user.businessId },
        user.id
      );

      return res.status(201).json(successResponse(result, 'Stock transferred successfully'));
    } catch (error) {
      return next(error);
    }
  }

  /**
   * Create stock adjustment
   */
  async createStockAdjustment(req: Request, res: Response, next: NextFunction) {
    try {
      const user = getUser(req);
      if (!user) {
        return res.status(401).json({
          success: false,
          message: 'User not authenticated',
        });
      }

      const result = await inventoryService.createStockAdjustment(
        {
          ...req.body,
          businessId: user.businessId,
          branchId: user.branchId ?? req.body.branchId,
        },
        user.id
      );

      return res.status(201).json(successResponse(result, 'Stock adjusted successfully'));
    } catch (error) {
      return next(error);
    }
  }

  /**
   * Get stock movements
   */
  async getStockMovements(req: Request, res: Response, next: NextFunction) {
    try {
      const user = getUser(req);
      if (!user) return res.status(401).json({ success: false, message: 'User not authenticated' });
      const { page, limit, branchId, productId, movementType, startDate, endDate } = req.query;

      const result = await inventoryService.getStockMovements({
        page: page ? Number(page) : undefined,
        limit: limit ? Number(limit) : undefined,
        businessId: user.businessId,
        branchId: user.branchId ?? (branchId ? Number(branchId) : undefined),
        productId: productId ? Number(productId) : undefined,
        movementType: movementType as string,
        startDate: startDate as string,
        endDate: endDate as string,
      });

      return res.json(successResponse(result, 'Stock movements retrieved successfully'));
    } catch (error) {
      return next(error);
    }
  }

  /**
   * Bulk stock adjustment
   */
  async bulkStockAdjustment(req: Request, res: Response, next: NextFunction) {
    try {
      const user = getUser(req);
      if (!user) {
        return res.status(401).json({
          success: false,
          message: 'User not authenticated',
        });
      }

      const result = await inventoryService.bulkStockAdjustment(
        {
          ...req.body,
          businessId: user.businessId,
          branchId: user.branchId ?? req.body.branchId,
        },
        user.id
      );

      return res.status(201).json(successResponse(result, 'Bulk adjustment completed'));
    } catch (error) {
      return next(error);
    }
  }

  /**
   * Perform stock take
   */
  async performStockTake(req: Request, res: Response, next: NextFunction) {
    try {
      const user = getUser(req);
      if (!user) {
        return res.status(401).json({
          success: false,
          message: 'User not authenticated',
        });
      }

      const result = await inventoryService.performStockTake(
        {
          ...req.body,
          businessId: user.businessId,
          branchId: user.branchId ?? req.body.branchId,
        },
        user.id
      );

      return res.status(201).json(successResponse(result, 'Stock take completed'));
    } catch (error) {
      return next(error);
    }
  }

  /**
   * Get inventory value
   */
  async getInventoryValue(req: Request, res: Response, next: NextFunction) {
    try {
      const user = getUser(req);
      if (!user) return res.status(401).json({ success: false, message: 'User not authenticated' });
      const { branchId } = req.query;

      const result = await inventoryService.getInventoryValue(
        user.businessId,
        user.branchId ?? (branchId ? Number(branchId) : undefined)
      );

      return res.json(successResponse(result, 'Inventory value retrieved successfully'));
    } catch (error) {
      return next(error);
    }
  }
}

export default new InventoryController();
