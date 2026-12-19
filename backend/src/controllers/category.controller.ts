import { Request, Response, NextFunction } from 'express';
import categoryService from '../services/category.service';
import { successResponse } from '../utils/response';

export class CategoryController {
  /**
   * Get all categories
   */
  async getAllCategories(req: Request, res: Response, next: NextFunction) {
    try {
      const { page, limit, search, businessId, parentId, status } = req.query;

      const result = await categoryService.getAllCategories({
        page: page ? Number(page) : undefined,
        limit: limit ? Number(limit) : undefined,
        search: search as string,
        businessId: businessId ? Number(businessId) : undefined,
        parentId: parentId ? Number(parentId) : undefined,
        status: status as string,
      });

      return res.json(successResponse(result, 'Categories retrieved successfully'));
    } catch (error) {
      return next(error);
    }
  }

  /**
   * Get category by ID
   */
  async getCategoryById(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const category = await categoryService.getCategoryById(Number(id));

      return res.json(successResponse(category, 'Category retrieved successfully'));
    } catch (error) {
      return next(error);
    }
  }

  /**
   * Get category tree
   */
  async getCategoryTree(req: Request, res: Response, next: NextFunction) {
    try {
      const { businessId } = req.query;

      if (!businessId) {
        return res.status(400).json({
          success: false,
          message: 'Business ID is required',
        });
      }

      const tree = await categoryService.getCategoryTree(Number(businessId));

      return res.json(successResponse(tree, 'Category tree retrieved successfully'));
    } catch (error) {
      return next(error);
    }
  }

  /**
   * Create new category
   */
  async createCategory(req: Request, res: Response, next: NextFunction) {
    try {
      const category = await categoryService.createCategory(req.body);

      return res.status(201).json(successResponse(category, 'Category created successfully'));
    } catch (error) {
      return next(error);
    }
  }

  /**
   * Update category
   */
  async updateCategory(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const category = await categoryService.updateCategory(Number(id), req.body);

      return res.json(successResponse(category, 'Category updated successfully'));
    } catch (error) {
      return next(error);
    }
  }

  /**
   * Delete category
   */
  async deleteCategory(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const result = await categoryService.deleteCategory(Number(id));

      return res.json(successResponse(result, 'Category deleted successfully'));
    } catch (error) {
      return next(error);
    }
  }
}

export default new CategoryController();
