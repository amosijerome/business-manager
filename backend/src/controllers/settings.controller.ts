import { Response, NextFunction, RequestHandler } from 'express'
import * as settingsService from '../services/settings.service'
import { successResponse } from '../utils/response'
import { AuthRequest } from '../types'
import { z } from 'zod'

/**
 * System Settings Controllers
 */

/**
 * Get all settings (grouped by category)
 * GET /api/settings
 */
export async function getAllSettings(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const businessId = req.user!.businessId
    const category = req.query.category as string | undefined

    const settings = await settingsService.getAllSettings(businessId, category)

    return successResponse(res, settings, 'Settings retrieved successfully')
  } catch (error) {
    return next(error)
  }
}

/**
 * Get setting by key
 * GET /api/settings/:key
 */
export async function getSetting(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const businessId = req.user!.businessId
    const key = req.params.key

    const setting = await settingsService.getSettingByKey(businessId, key)

    return successResponse(res, setting, 'Setting retrieved successfully')
  } catch (error) {
    return next(error)
  }
}

/**
 * Update setting
 * PUT /api/settings/:key
 */
export async function updateSetting(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const businessId = req.user!.businessId
    const userId = req.user!.id
    const key = req.params.key
    const { value } = req.body

    const setting = await settingsService.updateSetting(
      businessId,
      key,
      value,
      userId
    )

    return successResponse(res, setting, 'Setting updated successfully')
  } catch (error) {
    return next(error)
  }
}

/**
 * Bulk update settings
 * POST /api/settings/bulk
 */
export async function bulkUpdateSettings(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const businessId = req.user!.businessId
    const userId = req.user!.id
    const { settings } = req.body

    const result = await settingsService.bulkUpdateSettings(
      businessId,
      settings,
      userId
    )

    return successResponse(
      res,
      result,
      `Updated ${result.updated} setting(s)`
    )
  } catch (error) {
    return next(error)
  }
}

/**
 * Reset settings to defaults
 * POST /api/settings/reset
 */
export async function resetSettings(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const businessId = req.user!.businessId
    const category = req.query.category as string | undefined

    const result = await settingsService.resetSettings(businessId, category)

    return successResponse(res, result, result.message)
  } catch (error) {
    return next(error)
  }
}

/**
 * Export settings
 * GET /api/settings/export
 */
export async function exportSettings(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const businessId = req.user!.businessId
    const category = req.query.category as string | undefined

    const settings = await settingsService.exportSettings(businessId, category)

    return successResponse(res, settings, 'Settings exported successfully')
  } catch (error) {
    return next(error)
  }
}

/**
 * Import settings
 * POST /api/settings/import
 */
export async function importSettings(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const businessId = req.user!.businessId
    const userId = req.user!.id
    const { settings } = req.body

    const result = await settingsService.importSettings(
      businessId,
      settings,
      userId
    )

    return successResponse(
      res,
      result,
      `Imported ${result.updated} setting(s)`
    )
  } catch (error) {
    return next(error)
  }
}

export async function submitSubscriptionPayment(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { reference } = z.object({ reference: z.string().trim().min(4).max(100) }).parse(req.body)
    await settingsService.submitBusinessSubscriptionPayment(req.user!.businessId, reference, req.user!.id)
    return successResponse(res, null, 'MPESA reference submitted for verification')
  } catch (error) {
    return next(error)
  }
}

export async function getSubscriptionStatus(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const status = await settingsService.getBusinessSubscriptionStatus(req.user!.businessId)
    return successResponse(res, status, 'Subscription status retrieved')
  } catch (error) {
    return next(error)
  }
}

export async function getPendingSubscriptionPayments(_req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const payments = await settingsService.getPendingBusinessSubscriptionPayments()
    return successResponse(res, payments, 'Pending subscription payments retrieved')
  } catch (error) {
    return next(error)
  }
}

export async function verifySubscriptionPayment(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const businessId = z.coerce.number().int().positive().parse(req.params.businessId)
    const { reference, approved } = z.object({
      reference: z.string().trim().min(4).max(100),
      approved: z.boolean(),
    }).parse(req.body)
    await settingsService.verifyBusinessSubscriptionPayment(businessId, reference, approved, req.user!.id)
    return successResponse(res, null, approved ? 'Subscription payment approved' : 'Subscription payment rejected')
  } catch (error) {
    return next(error)
  }
}

/**
 * Get available categories
 * GET /api/settings/categories
 */
export const getCategories: RequestHandler = async (_req, res, next) => {
  try {
    const categories = settingsService.getCategories()

    return successResponse(res, categories, 'Categories retrieved successfully')
  } catch (error) {
    return next(error)
  }
}

/**
 * Get setting schema (all available keys)
 * GET /api/settings/schema
 */
export const getSchema: RequestHandler = async (_req, res, next) => {
  try {
    const schema = settingsService.getSettingSchema()

    return successResponse(res, schema, 'Setting schema retrieved successfully')
  } catch (error) {
    return next(error)
  }
}
