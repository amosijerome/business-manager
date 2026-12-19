import { Router } from 'express';
import productController from '../controllers/product.controller';
import { authenticate, authorize } from '../middleware/auth';
import multer from 'multer';
import { config } from '../config';
import {
  validateCreateProduct,
  validateUpdateProduct,
  validateGetProduct,
  validateDeleteProduct,
  validateGetProducts,
  validateUpdateStock,
} from '../validators/product.validator';

const router = Router();
const uploadProductImage = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.upload.maxFileSize, files: 1 },
}).single('image');

/**
 * @route   GET /api/products
 * @desc    Get all products with pagination and filtering
 * @access  Private (products.view)
 */
router.get(
  '/',
  authenticate,
  authorize('products.view'),
  validateGetProducts,
  productController.getAllProducts
);

/**
 * @route   GET /api/products/low-stock
 * @desc    Get low stock products
 * @access  Private (products.view)
 */
router.get(
  '/low-stock',
  authenticate,
  authorize('products.view'),
  productController.getLowStockProducts
);

/**
 * @route   GET /api/products/:id
 * @desc    Get product by ID
 * @access  Private (products.view)
 */
router.get(
  '/:id',
  authenticate,
  authorize('products.view'),
  validateGetProduct,
  productController.getProductById
);

/**
 * @route   POST /api/products
 * @desc    Create new product
 * @access  Private (products.create)
 */
router.post(
  '/',
  authenticate,
  authorize('products.create'),
  validateCreateProduct,
  productController.createProduct
);

/**
 * @route   PUT /api/products/:id
 * @desc    Update product
 * @access  Private (products.update)
 */
router.put(
  '/:id',
  authenticate,
  authorize('products.update'),
  validateUpdateProduct,
  productController.updateProduct
);

router.post(
  '/:id/image',
  authenticate,
  authorize('products.update'),
  validateGetProduct,
  uploadProductImage,
  productController.uploadImage
);

router.delete(
  '/:id/image',
  authenticate,
  authorize('products.update'),
  validateGetProduct,
  productController.removeImage
);

/**
 * @route   DELETE /api/products/:id
 * @desc    Delete product
 * @access  Private (products.delete)
 */
router.delete(
  '/:id',
  authenticate,
  authorize('products.delete'),
  validateDeleteProduct,
  productController.deleteProduct
);

/**
 * @route   POST /api/products/:id/stock
 * @desc    Update product stock
 * @access  Private (inventory.update)
 */
router.post(
  '/:id/stock',
  authenticate,
  authorize('inventory.update'),
  validateUpdateStock,
  productController.updateStock
);

export default router;
