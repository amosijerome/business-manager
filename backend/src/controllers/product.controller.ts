import { NextFunction, Request, Response } from 'express';
import { AuthRequest } from '../types';
import productService from '../services/product.service';
import type { AuditActor } from '../services/audit.service';
import { createProductSchema, updateProductSchema } from '../validators/product.validator';
import { successResponse } from '../utils/response';

const getUser = (req: Request) => (req as AuthRequest).user;
const getAuditActor = (req: Request, userId: number): AuditActor => ({
  userId,
  ipAddress: req.ip,
  userAgent: req.get('user-agent'),
});

export class ProductController {
  async getAllProducts(req: Request, res: Response, next: NextFunction) {
    try {
      const user = getUser(req);
      if (!user) return res.status(401).json({ success: false, message: 'User not authenticated' });
      const { page, limit, search, categoryId, status, lowStock } = req.query;
      const result = await productService.getAllProducts({
        page: page ? Number(page) : undefined,
        limit: limit ? Number(limit) : undefined,
        search: search as string,
        businessId: user.businessId,
        categoryId: categoryId ? Number(categoryId) : undefined,
        status: status as string,
        lowStock: lowStock === 'true',
      });
      return res.json(successResponse(result, 'Products retrieved successfully'));
    } catch (error) {
      return next(error);
    }
  }

  async getProductById(req: Request, res: Response, next: NextFunction) {
    try {
      const user = getUser(req);
      if (!user) return res.status(401).json({ success: false, message: 'User not authenticated' });
      const product = await productService.getProductById(Number(req.params.id), user.businessId);
      return res.json(successResponse(product, 'Product retrieved successfully'));
    } catch (error) {
      return next(error);
    }
  }

  async createProduct(req: Request, res: Response, next: NextFunction) {
    try {
      const user = getUser(req);
      if (!user) return res.status(401).json({ success: false, message: 'User not authenticated' });
      const { body } = createProductSchema.parse({ body: req.body });
      if (body.currentStock && body.currentStock > 0 && !user.permissions.includes('inventory.update')) {
        return res.status(403).json({ success: false, message: 'Inventory update permission is required to record opening stock' });
      }
      const product = await productService.createProduct(
        { ...body, businessId: user.businessId },
        getAuditActor(req, user.id),
      );
      return res.status(201).json(successResponse(product, 'Product created successfully'));
    } catch (error) {
      return next(error);
    }
  }

  async updateProduct(req: Request, res: Response, next: NextFunction) {
    try {
      const user = getUser(req);
      if (!user) return res.status(401).json({ success: false, message: 'User not authenticated' });
      const { body } = updateProductSchema.parse({ params: req.params, body: req.body });
      const product = await productService.updateProduct(
        Number(req.params.id),
        user.businessId,
        body,
        getAuditActor(req, user.id),
      );
      return res.json(successResponse(product, 'Product updated successfully'));
    } catch (error) {
      return next(error);
    }
  }

  async deleteProduct(req: Request, res: Response, next: NextFunction) {
    try {
      const user = getUser(req);
      if (!user) return res.status(401).json({ success: false, message: 'User not authenticated' });
      const result = await productService.deleteProduct(
        Number(req.params.id),
        user.businessId,
        getAuditActor(req, user.id),
      );
      return res.json(successResponse(result, 'Product deleted successfully'));
    } catch (error) {
      return next(error);
    }
  }

  async updateStock(req: Request, res: Response, next: NextFunction) {
    try {
      const user = getUser(req);
      if (!user) return res.status(401).json({ success: false, message: 'User not authenticated' });
      const product = await productService.updateStock(
        Number(req.params.id),
        user.businessId,
        getAuditActor(req, user.id),
        req.body
      );
      return res.json(successResponse(product, 'Product stock updated successfully'));
    } catch (error) {
      return next(error);
    }
  }

  async uploadImage(req: Request, res: Response, next: NextFunction) {
    try {
      const user = getUser(req);
      if (!user) return res.status(401).json({ success: false, message: 'User not authenticated' });
      if (!req.file) {
        return res.status(400).json({ success: false, message: 'Select an image to upload' });
      }
      const product = await productService.saveProductImage(
        Number(req.params.id),
        user.businessId,
        getAuditActor(req, user.id),
        req.file.buffer
      );
      return res.json(successResponse(product, 'Product image uploaded successfully'));
    } catch (error) {
      return next(error);
    }
  }

  async removeImage(req: Request, res: Response, next: NextFunction) {
    try {
      const user = getUser(req);
      if (!user) return res.status(401).json({ success: false, message: 'User not authenticated' });
      const product = await productService.removeProductImage(
        Number(req.params.id),
        user.businessId,
        getAuditActor(req, user.id),
      );
      return res.json(successResponse(product, 'Product image removed successfully'));
    } catch (error) {
      return next(error);
    }
  }

  async getLowStockProducts(req: Request, res: Response, next: NextFunction) {
    try {
      const user = getUser(req);
      if (!user) return res.status(401).json({ success: false, message: 'User not authenticated' });
      const products = await productService.getLowStockProducts(user.businessId);
      return res.json(successResponse(products, 'Low stock products retrieved successfully'));
    } catch (error) {
      return next(error);
    }
  }
}

export default new ProductController();
