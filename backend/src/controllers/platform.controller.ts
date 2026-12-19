import { NextFunction, Response } from 'express'
import { PlatformAuthRequest } from '@/types'
import { platformService } from '@/services/platform.service'
import { logger } from '@/utils/logger'

const run = (
  action: (req: PlatformAuthRequest) => Promise<unknown>,
  statusCode = 200
) => async (req: PlatformAuthRequest, res: Response, next: NextFunction) => {
  try {
    const data = await action(req)
    return res.status(statusCode).json({ success: true, data })
  } catch (error) {
    logger.error('Platform administration request failed:', error)
    return next(error)
  }
}

const adminId = (req: PlatformAuthRequest) => {
  if (!req.platformAdmin) throw new Error('Platform administrator authentication required')
  return req.platformAdmin.id
}

const ipAddress = (req: PlatformAuthRequest) => req.ip

export const platformController = {
  login: async (req: PlatformAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { email, password } = req.body as { email: string; password: string }
      const data = await platformService.login(email, password, ipAddress(req))
      return res.json({ success: true, data })
    } catch (error) {
      if (error instanceof Error && error.message === 'Invalid email or password') {
        return res.status(401).json({ success: false, message: error.message })
      }
      logger.error('Platform administrator sign-in failed:', error)
      return next(error)
    }
  },
  me: run((req) => platformService.getAdmin(adminId(req))),
  overview: run(() => platformService.getOverview()),
  businesses: run(() => platformService.listBusinesses()),
  createBusiness: run((req) => platformService.createBusiness(adminId(req), req.body, ipAddress(req)), 201),
  updateBusiness: run((req) => platformService.updateBusiness(
    adminId(req),
    Number(req.params.id),
    req.body,
    ipAddress(req)
  )),
  businessModules: run((req) => platformService.listBusinessModules(Number(req.params.id))),
  updateBusinessModules: run((req) => platformService.updateBusinessModules(
    adminId(req),
    Number(req.params.id),
    req.body.modules,
    ipAddress(req)
  )),
  modules: run(() => platformService.listModules()),
  updateModule: run((req) => platformService.updateModule(
    adminId(req),
    req.params.key,
    req.body.enabled,
    ipAddress(req)
  )),
  plans: run(() => platformService.listPlans()),
  createPlan: run((req) => platformService.createPlan(adminId(req), req.body, ipAddress(req)), 201),
  updatePlan: run((req) => platformService.updatePlan(
    adminId(req),
    Number(req.params.id),
    req.body,
    ipAddress(req)
  )),
  subscriptions: run(() => platformService.listSubscriptions()),
  createSubscription: run((req) => platformService.createSubscription(adminId(req), req.body, ipAddress(req)), 201),
  updateSubscription: run((req) => platformService.updateSubscription(
    adminId(req),
    Number(req.params.id),
    req.body,
    ipAddress(req)
  )),
  permissions: run(() => platformService.listPlatformPermissions()),
  admins: run(() => platformService.listAdmins()),
  createAdmin: run((req) => platformService.createAdmin(adminId(req), req.body, ipAddress(req)), 201),
  updateAdminStatus: run((req) => platformService.updateAdminStatus(
    adminId(req),
    Number(req.params.id),
    req.body.status,
    ipAddress(req)
  )),
  updateAdminPermissions: run((req) => platformService.updateAdminPermissions(
    adminId(req),
    Number(req.params.id),
    req.body.permissions,
    ipAddress(req)
  )),
  settings: run(() => platformService.listSettings()),
  updateSetting: run((req) => platformService.updateSetting(
    adminId(req),
    req.params.key,
    req.body.value,
    req.body.description,
    ipAddress(req)
  )),
  integrations: run(() => platformService.listIntegrations()),
  saveIntegration: run((req) => platformService.saveIntegration(adminId(req), req.body, ipAddress(req)), 201),
  incidents: run(() => platformService.listIncidents()),
  createIncident: run((req) => platformService.createIncident(adminId(req), req.body, ipAddress(req)), 201),
  updateIncident: run((req) => platformService.updateIncident(
    adminId(req),
    Number(req.params.id),
    req.body,
    ipAddress(req)
  )),
  auditLogs: run((req) => {
    const page = Math.max(1, Number(req.query.page) || 1)
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 100))
    return platformService.listAuditLogs((page - 1) * limit, limit)
  }),
}
