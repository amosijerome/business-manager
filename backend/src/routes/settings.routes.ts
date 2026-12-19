import { Router } from 'express'
import * as settingsController from '../controllers/settings.controller'
import { authenticate, hasRole, requirePermission } from '../middleware/auth'
import { validate } from '../middleware/validate'
import {
  getAllSettingsSchema,
  getSettingSchema,
  updateSettingSchema,
  bulkUpdateSettingsSchema,
  resetSettingsSchema,
  exportSettingsSchema,
  importSettingsSchema,
} from '../validators/settings.validator'

const router = Router()

/**
 * All routes require authentication
 */
router.use(authenticate)

router.post(
  '/subscription/payments',
  hasRole('super_admin', 'business_owner', 'business_manager'),
  settingsController.submitSubscriptionPayment
)

router.get('/subscription/status', settingsController.getSubscriptionStatus)

router.get(
  '/subscription/payments/pending',
  hasRole('super_admin'),
  settingsController.getPendingSubscriptionPayments
)

router.post(
  '/subscription/businesses/:businessId/payments/verify',
  hasRole('super_admin'),
  settingsController.verifySubscriptionPayment
)

/**
 * @route   GET /api/settings/categories
 * @desc    Get available setting categories
 * @access  Private - Requires 'settings_view' permission
 * @note    Must be before other routes to avoid conflict
 */
router.get(
  '/categories',
  requirePermission('settings', 'view'),
  settingsController.getCategories
)

/**
 * @route   GET /api/settings/schema
 * @desc    Get setting schema (all available keys with descriptions)
 * @access  Private - Requires 'settings_view' permission
 * @note    Must be before other routes to avoid conflict
 */
router.get(
  '/schema',
  requirePermission('settings', 'view'),
  settingsController.getSchema
)

/**
 * @route   GET /api/settings/export
 * @desc    Export settings as JSON
 * @access  Private - Requires 'settings_export' permission
 * @note    Must be before /:key route to avoid conflict
 */
router.get(
  '/export',
  requirePermission('settings', 'export'),
  validate(exportSettingsSchema),
  settingsController.exportSettings
)

/**
 * @route   POST /api/settings/import
 * @desc    Import settings from JSON
 * @access  Private - Requires 'settings_import' permission
 */
router.post(
  '/import',
  requirePermission('settings', 'import'),
  validate(importSettingsSchema),
  settingsController.importSettings
)

/**
 * @route   POST /api/settings/bulk
 * @desc    Bulk update settings
 * @access  Private - Requires 'settings_update' permission
 */
router.post(
  '/bulk',
  requirePermission('settings', 'update'),
  validate(bulkUpdateSettingsSchema),
  settingsController.bulkUpdateSettings
)

/**
 * @route   POST /api/settings/reset
 * @desc    Reset settings to defaults
 * @access  Private - Requires 'settings_reset' permission
 */
router.post(
  '/reset',
  requirePermission('settings', 'reset'),
  validate(resetSettingsSchema),
  settingsController.resetSettings
)

/**
 * @route   GET /api/settings
 * @desc    Get all settings (grouped by category)
 * @access  Private - Requires 'settings_view' permission
 */
router.get(
  '/',
  requirePermission('settings', 'view'),
  validate(getAllSettingsSchema),
  settingsController.getAllSettings
)

/**
 * @route   GET /api/settings/:key
 * @desc    Get setting by key
 * @access  Private - Requires 'settings_view' permission
 */
router.get(
  '/:key',
  requirePermission('settings', 'view'),
  validate(getSettingSchema),
  settingsController.getSetting
)

/**
 * @route   PUT /api/settings/:key
 * @desc    Update setting
 * @access  Private - Requires 'settings_update' permission
 */
router.put(
  '/:key',
  requirePermission('settings', 'update'),
  validate(updateSettingSchema),
  settingsController.updateSetting
)

export default router
