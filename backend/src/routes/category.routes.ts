import { Router } from 'express';
import categoryController from '../controllers/category.controller';
import { authenticate, authorize } from '../middleware/auth';
import {
  validateCreateCategory,
  validateUpdateCategory,
  validateGetCategory,
  validateDeleteCategory,
  validateGetCategories,
} from '../validators/category.validator';

const router = Router();

/**
 * @route   GET /api/categories
 * @desc    Get all categories with pagination and filtering
 * @access  Private (products.view)
 */
router.get(
  '/',
  authenticate,
  authorize('products.view'),
  validateGetCategories,
  categoryController.getAllCategories
);

/**
 * @route   GET /api/categories/tree
 * @desc    Get category hierarchy tree
 * @access  Private (products.view)
 */
router.get(
  '/tree',
  authenticate,
  authorize('products.view'),
  categoryController.getCategoryTree
);

/**
 * @route   GET /api/categories/:id
 * @desc    Get category by ID
 * @access  Private (products.view)
 */
router.get(
  '/:id',
  authenticate,
  authorize('products.view'),
  validateGetCategory,
  categoryController.getCategoryById
);

/**
 * @route   POST /api/categories
 * @desc    Create new category
 * @access  Private (products.create)
 */
router.post(
  '/',
  authenticate,
  authorize('products.create'),
  validateCreateCategory,
  categoryController.createCategory
);

/**
 * @route   PUT /api/categories/:id
 * @desc    Update category
 * @access  Private (products.update)
 */
router.put(
  '/:id',
  authenticate,
  authorize('products.update'),
  validateUpdateCategory,
  categoryController.updateCategory
);

/**
 * @route   DELETE /api/categories/:id
 * @desc    Delete category
 * @access  Private (products.delete)
 */
router.delete(
  '/:id',
  authenticate,
  authorize('products.delete'),
  validateDeleteCategory,
  categoryController.deleteCategory
);

export default router;
