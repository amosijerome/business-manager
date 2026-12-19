import { Request, Response, NextFunction } from 'express'
import { businessService } from '@/services'
import { sendSuccess, sendCreated, sendError, sendNotFound } from '@/utils/response'
import { parsePaginationParams } from '@/utils/pagination'
import { logger } from '@/utils/logger'
import { AuthRequest } from '@/types'

const getErrorMessage = (error: unknown): string => {
  if (error instanceof Error) return error.message
  return 'An unexpected error occurred'
}

/**
 * Business Management Controller
 */
export class BusinessController {
  // ===========================
  // BUSINESS MANAGEMENT
  // ===========================

  /**
   * Get all businesses
   * GET /api/businesses
   */
  async getAllBusinesses(req: Request, res: Response, next: NextFunction) {
    void next
    try {
      const paginationParams = parsePaginationParams(req.query)
      const result = await businessService.getAllBusinesses(paginationParams)

      return sendSuccess(res, result, 'Businesses retrieved successfully')
    } catch (error: unknown) {
      logger.error('Get all businesses error:', error)
      return sendError(res, getErrorMessage(error), 500)
    }
  }

  /**
   * Get business by ID
   * GET /api/businesses/:id
   */
  async getBusinessById(req: Request, res: Response, next: NextFunction) {
    void next
    try {
      const businessId = parseInt(req.params.id)
      const business = await businessService.getBusinessById(businessId)

      return sendSuccess(res, business, 'Business retrieved successfully')
    } catch (error: unknown) {
      logger.error('Get business by ID error:', error)
      if (error instanceof Error && error.message === 'Business not found') {
        return sendNotFound(res, error.message)
      }
      return sendError(res, getErrorMessage(error), 500)
    }
  }

  /**
   * Create business
   * POST /api/businesses
   */
  async createBusiness(req: Request, res: Response, next: NextFunction) {
    void next
    try {
      const business = await businessService.createBusiness(req.body)

      return sendCreated(res, business, 'Business created successfully')
    } catch (error: unknown) {
      logger.error('Create business error:', error)
      return sendError(res, getErrorMessage(error), 400)
    }
  }

  /**
   * Update business
   * PUT /api/businesses/:id
   */
  async updateBusiness(req: Request, res: Response, next: NextFunction) {
    void next
    try {
      const businessId = parseInt(req.params.id)
      const business = await businessService.updateBusiness(businessId, req.body)

      return sendSuccess(res, business, 'Business updated successfully')
    } catch (error: unknown) {
      logger.error('Update business error:', error)
      if (error instanceof Error && error.message === 'Business not found') {
        return sendNotFound(res, error.message)
      }
      return sendError(res, getErrorMessage(error), 400)
    }
  }

  /**
   * Delete business
   * DELETE /api/businesses/:id
   */
  async deleteBusiness(req: Request, res: Response, next: NextFunction) {
    void next
    try {
      const businessId = parseInt(req.params.id)
      await businessService.deleteBusiness(businessId)

      return sendSuccess(res, null, 'Business deleted successfully')
    } catch (error: unknown) {
      logger.error('Delete business error:', error)
      if (error instanceof Error && error.message === 'Business not found') {
        return sendNotFound(res, error.message)
      }
      return sendError(res, getErrorMessage(error), 400)
    }
  }

  // ===========================
  // BRANCH MANAGEMENT
  // ===========================

  /**
   * Get all branches
   * GET /api/branches
   */
  async getAllBranches(req: Request, res: Response, next: NextFunction) {
    void next
    try {
      const paginationParams = parsePaginationParams(req.query)
      const result = await businessService.getAllBranches(paginationParams)

      return sendSuccess(res, result, 'Branches retrieved successfully')
    } catch (error: unknown) {
      logger.error('Get all branches error:', error)
      return sendError(res, getErrorMessage(error), 500)
    }
  }

  /**
   * Get branches by business ID
   * GET /api/businesses/:businessId/branches
   */
  async getBranchesByBusiness(req: Request, res: Response, next: NextFunction) {
    void next
    try {
      const businessId = parseInt(req.params.businessId)
      const user = (req as AuthRequest).user
      if (!user) return sendError(res, 'User not authenticated', 401)
      if (user.businessId !== businessId) return sendError(res, 'Business access denied', 403)
      const branches = await businessService.getBranchesByBusiness(businessId)
      const accessibleBranches = user.branchId
        ? branches.filter(branch => branch.id === user.branchId)
        : branches

      return sendSuccess(res, accessibleBranches, 'Branches retrieved successfully')
    } catch (error: unknown) {
      logger.error('Get branches by business error:', error)
      if (error instanceof Error && error.message === 'Business not found') {
        return sendNotFound(res, error.message)
      }
      return sendError(res, getErrorMessage(error), 500)
    }
  }

  /**
   * Get branch by ID
   * GET /api/branches/:id
   */
  async getBranchById(req: Request, res: Response, next: NextFunction) {
    void next
    try {
      const branchId = parseInt(req.params.id)
      const branch = await businessService.getBranchById(branchId)

      return sendSuccess(res, branch, 'Branch retrieved successfully')
    } catch (error: unknown) {
      logger.error('Get branch by ID error:', error)
      if (error instanceof Error && error.message === 'Branch not found') {
        return sendNotFound(res, error.message)
      }
      return sendError(res, getErrorMessage(error), 500)
    }
  }

  /**
   * Create branch
   * POST /api/branches
   */
  async createBranch(req: Request, res: Response, next: NextFunction) {
    void next
    try {
      const branch = await businessService.createBranch(req.body)

      return sendCreated(res, branch, 'Branch created successfully')
    } catch (error: unknown) {
      logger.error('Create branch error:', error)
      return sendError(res, getErrorMessage(error), 400)
    }
  }

  /**
   * Update branch
   * PUT /api/branches/:id
   */
  async updateBranch(req: Request, res: Response, next: NextFunction) {
    void next
    try {
      const branchId = parseInt(req.params.id)
      const branch = await businessService.updateBranch(branchId, req.body)

      return sendSuccess(res, branch, 'Branch updated successfully')
    } catch (error: unknown) {
      logger.error('Update branch error:', error)
      if (error instanceof Error && error.message === 'Branch not found') {
        return sendNotFound(res, error.message)
      }
      return sendError(res, getErrorMessage(error), 400)
    }
  }

  /**
   * Delete branch
   * DELETE /api/branches/:id
   */
  async deleteBranch(req: Request, res: Response, next: NextFunction) {
    void next
    try {
      const branchId = parseInt(req.params.id)
      await businessService.deleteBranch(branchId)

      return sendSuccess(res, null, 'Branch deleted successfully')
    } catch (error: unknown) {
      logger.error('Delete branch error:', error)
      if (error instanceof Error && error.message === 'Branch not found') {
        return sendNotFound(res, error.message)
      }
      return sendError(res, getErrorMessage(error), 400)
    }
  }
}

export const businessController = new BusinessController()
