import { Router } from 'express'
import { businessController } from '@/controllers'
import { authenticate, authorize } from '@/middleware/auth'
import { validate } from '@/middleware/validate'
import {
  createBusinessSchema,
  updateBusinessSchema,
  createBranchSchema,
  updateBranchSchema,
  getBranchesByBusinessSchema,
  idParamSchema,
} from '@/validators'

const router = Router()

// All business/branch routes require authentication
router.use(authenticate)

// ===========================
// BUSINESS ROUTES
// ===========================

/**
 * @route   GET /api/businesses
 * @desc    Get all businesses with pagination
 * @access  Private (requires business.view permission)
 */
router.get(
  '/businesses',
  authorize('business.view'),
  businessController.getAllBusinesses.bind(businessController)
)

/**
 * @route   GET /api/businesses/:id
 * @desc    Get business by ID
 * @access  Private (requires business.view permission)
 */
router.get(
  '/businesses/:id',
  authorize('business.view'),
  validate(idParamSchema),
  businessController.getBusinessById.bind(businessController)
)

/**
 * @route   POST /api/businesses
 * @desc    Create a new business
 * @access  Private (requires business.create permission - typically super_admin only)
 */
router.post(
  '/businesses',
  authorize('business.create'),
  validate(createBusinessSchema),
  businessController.createBusiness.bind(businessController)
)

/**
 * @route   PUT /api/businesses/:id
 * @desc    Update business
 * @access  Private (requires business.update permission)
 */
router.put(
  '/businesses/:id',
  authorize('business.update'),
  validate(updateBusinessSchema),
  businessController.updateBusiness.bind(businessController)
)

/**
 * @route   DELETE /api/businesses/:id
 * @desc    Delete business
 * @access  Private (requires business.delete permission - typically super_admin only)
 */
router.delete(
  '/businesses/:id',
  authorize('business.delete'),
  validate(idParamSchema),
  businessController.deleteBusiness.bind(businessController)
)

/**
 * @route   GET /api/businesses/:businessId/branches
 * @desc    Get all branches for a business
 * @access  Private (requires branches.view or inventory.view permission)
 */
router.get(
  '/businesses/:businessId/branches',
  authorize('branches.view', 'inventory.view'),
  validate(getBranchesByBusinessSchema),
  businessController.getBranchesByBusiness.bind(businessController)
)

// ===========================
// BRANCH ROUTES
// ===========================

/**
 * @route   GET /api/branches
 * @desc    Get all branches with pagination
 * @access  Private (requires branches.view permission)
 */
router.get(
  '/branches',
  authorize('branches.view'),
  businessController.getAllBranches.bind(businessController)
)

/**
 * @route   GET /api/branches/:id
 * @desc    Get branch by ID
 * @access  Private (requires branches.view permission)
 */
router.get(
  '/branches/:id',
  authorize('branches.view'),
  validate(idParamSchema),
  businessController.getBranchById.bind(businessController)
)

/**
 * @route   POST /api/branches
 * @desc    Create a new branch
 * @access  Private (requires branches.create permission)
 */
router.post(
  '/branches',
  authorize('branches.create'),
  validate(createBranchSchema),
  businessController.createBranch.bind(businessController)
)

/**
 * @route   PUT /api/branches/:id
 * @desc    Update branch
 * @access  Private (requires branches.update permission)
 */
router.put(
  '/branches/:id',
  authorize('branches.update'),
  validate(updateBranchSchema),
  businessController.updateBranch.bind(businessController)
)

/**
 * @route   DELETE /api/branches/:id
 * @desc    Delete branch
 * @access  Private (requires branches.delete permission)
 */
router.delete(
  '/branches/:id',
  authorize('branches.delete'),
  validate(idParamSchema),
  businessController.deleteBranch.bind(businessController)
)

export default router
