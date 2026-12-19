import { Router } from 'express'
import { authLimiter } from '@/middleware/rateLimiter'
import { authenticatePlatformAdmin, authorizePlatform } from '@/middleware/platformAuth'
import { validate } from '@/middleware/validate'
import { platformController } from '@/controllers/platform.controller'
import {
  platformAdminCreateSchema,
  platformAdminPermissionSchema,
  platformAdminStatusSchema,
  platformBusinessSchema,
  platformBusinessModulesSchema,
  platformBusinessUpdateSchema,
  platformIdParamSchema,
  platformIncidentSchema,
  platformIncidentUpdateSchema,
  platformIntegrationSchema,
  platformLoginSchema,
  platformModuleSchema,
  platformPlanSchema,
  platformPlanUpdateSchema,
  platformSettingSchema,
  platformSubscriptionSchema,
  platformSubscriptionUpdateSchema,
} from '@/validators/platform.validator'

const router = Router()

router.post('/auth/login', authLimiter, validate(platformLoginSchema), platformController.login)
router.use(authenticatePlatformAdmin)
router.get('/auth/me', platformController.me)

router.get('/overview', authorizePlatform('dashboard.view', 'usage.view', 'performance.view'), platformController.overview)

router.get('/businesses', authorizePlatform('businesses.manage'), platformController.businesses)
router.post('/businesses', authorizePlatform('businesses.manage'), validate(platformBusinessSchema), platformController.createBusiness)
router.patch('/businesses/:id', authorizePlatform('businesses.manage'), validate(platformBusinessUpdateSchema), platformController.updateBusiness)
router.get('/businesses/:id/modules', authorizePlatform('businesses.manage'), validate(platformIdParamSchema), platformController.businessModules)
router.put('/businesses/:id/modules', authorizePlatform('businesses.manage'), validate(platformBusinessModulesSchema), platformController.updateBusinessModules)

router.get('/modules', authorizePlatform('modules.manage', 'plans.manage'), platformController.modules)
router.patch('/modules/:key', authorizePlatform('modules.manage'), validate(platformModuleSchema), platformController.updateModule)

router.get('/plans', authorizePlatform('plans.manage'), platformController.plans)
router.post('/plans', authorizePlatform('plans.manage'), validate(platformPlanSchema), platformController.createPlan)
router.patch('/plans/:id', authorizePlatform('plans.manage'), validate(platformPlanUpdateSchema), platformController.updatePlan)

router.get('/subscriptions', authorizePlatform('subscriptions.manage'), platformController.subscriptions)
router.post('/subscriptions', authorizePlatform('subscriptions.manage'), validate(platformSubscriptionSchema), platformController.createSubscription)
router.patch('/subscriptions/:id', authorizePlatform('subscriptions.manage'), validate(platformSubscriptionUpdateSchema), platformController.updateSubscription)

router.get('/permissions', authorizePlatform('permissions.manage', 'platform_admins.manage'), platformController.permissions)
router.get('/admins', authorizePlatform('permissions.manage', 'platform_admins.manage'), platformController.admins)
router.post('/admins', authorizePlatform('platform_admins.manage'), validate(platformAdminCreateSchema), platformController.createAdmin)
router.patch('/admins/:id', authorizePlatform('platform_admins.manage'), validate(platformAdminStatusSchema), platformController.updateAdminStatus)
router.put('/admins/:id/permissions', authorizePlatform('permissions.manage', 'platform_admins.manage'), validate(platformAdminPermissionSchema), platformController.updateAdminPermissions)

router.get('/settings', authorizePlatform('settings.manage'), platformController.settings)
router.put('/settings/:key', authorizePlatform('settings.manage'), validate(platformSettingSchema), platformController.updateSetting)

router.get('/integrations', authorizePlatform('integrations.manage'), platformController.integrations)
router.put('/integrations', authorizePlatform('integrations.manage'), validate(platformIntegrationSchema), platformController.saveIntegration)

router.get('/security/incidents', authorizePlatform('security.manage'), platformController.incidents)
router.post('/security/incidents', authorizePlatform('security.manage'), validate(platformIncidentSchema), platformController.createIncident)
router.patch('/security/incidents/:id', authorizePlatform('security.manage'), validate(platformIncidentUpdateSchema), platformController.updateIncident)

router.get('/audit-logs', authorizePlatform('audit.view'), platformController.auditLogs)

export default router
