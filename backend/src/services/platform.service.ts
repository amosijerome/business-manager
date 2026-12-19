import jwt, { Secret, SignOptions } from 'jsonwebtoken'
import prisma from '@/config/database'
import { config } from '@/config'
import { comparePassword, hashPassword } from '@/utils/password'
import { Prisma } from '@prisma/client'
import { PLATFORM_MODULES, PLATFORM_PERMISSIONS } from './platform.catalog'

const jsonInput = (value: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue

export class PlatformService {
  async login(email: string, password: string, ipAddress?: string) {
    const normalizedEmail = email.trim().toLowerCase()
    const admin = await prisma.platformAdmin.findUnique({ where: { email: normalizedEmail } })
    const valid = admin?.status === 'active' && await comparePassword(password, admin.passwordHash)

    if (!admin || !valid) {
      await prisma.platformSecurityIncident.create({
        data: {
          severity: 'medium',
          category: 'authentication',
          summary: 'Failed platform administrator sign-in',
          details: 'Invalid credentials or inactive platform administrator account.',
          ipAddress,
        },
      })
      throw new Error('Invalid email or password')
    }

    const token = jwt.sign(
      { platformAdminId: admin.id, type: 'platform_admin' },
      config.jwt.secret as Secret,
      { expiresIn: config.jwt.expiresIn as SignOptions['expiresIn'] }
    )
    await this.withAudit(
      admin.id,
      'platform.login',
      'platform_admin',
      String(admin.id),
      undefined,
      ipAddress,
      (transaction) => transaction.platformAdmin.update({
        where: { id: admin.id },
        data: { lastLogin: new Date() },
      })
    )
    const permissions = await prisma.platformAdminPermission.findMany({
      where: { platformAdminId: admin.id },
      include: { permission: true },
    })

    return {
      token,
      admin: {
        id: admin.id,
        email: admin.email,
        fullName: admin.fullName,
        permissions: permissions.map(({ permission }) => permission.key),
      },
    }
  }

  async getAdmin(adminId: number) {
    const admin = await prisma.platformAdmin.findUnique({
      where: { id: adminId },
      include: { permissions: { include: { permission: true } } },
    })
    if (!admin) throw new Error('Platform administrator not found')
    return {
      id: admin.id,
      email: admin.email,
      fullName: admin.fullName,
      permissions: admin.permissions.map(({ permission }) => permission.key),
    }
  }

  async getOverview() {
    const started = Date.now()
    await prisma.$queryRaw`SELECT 1`
    const databaseLatencyMs = Date.now() - started
    const [
      businesses,
      activeBusinesses,
      users,
      products,
      sales,
      orders,
      subscriptions,
      openIncidents,
      recentBusinesses,
    ] = await Promise.all([
      prisma.business.count(),
      prisma.business.count({ where: { status: 'active' } }),
      prisma.user.count(),
      prisma.product.count(),
      prisma.sale.count(),
      prisma.order.count(),
      prisma.platformSubscription.count({ where: { status: 'active' } }),
      prisma.platformSecurityIncident.count({ where: { status: 'open' } }),
      prisma.business.findMany({
        take: 8,
        orderBy: { createdAt: 'desc' },
        select: { id: true, name: true, status: true, createdAt: true },
      }),
    ])
    const memory = process.memoryUsage()
    const cpu = process.cpuUsage()

    return {
      metrics: {
        businesses,
        activeBusinesses,
        users,
        products,
        sales,
        orders,
        activeSubscriptions: subscriptions,
        openSecurityIncidents: openIncidents,
      },
      performance: {
        uptimeSeconds: Math.floor(process.uptime()),
        databaseLatencyMs,
        memoryUsageBytes: memory.rss,
        heapUsedBytes: memory.heapUsed,
        heapTotalBytes: memory.heapTotal,
        cpuUserMicros: cpu.user,
        cpuSystemMicros: cpu.system,
        nodeVersion: process.version,
        environment: config.env,
      },
      recentBusinesses,
      sampledAt: new Date().toISOString(),
    }
  }

  async listBusinesses() {
    return prisma.business.findMany({
      take: 500,
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { users: true, branches: true, products: true, sales: true, orders: true } },
      },
    })
  }

  async createBusiness(adminId: number, data: {
    name: string
    email?: string
    phone?: string
    city?: string
    country?: string
    currency?: string
    timezone?: string
  }, ipAddress?: string) {
    return this.withAudit(adminId, 'business.created', 'business', (business: { id: number }) => String(business.id), { name: data.name }, ipAddress, (transaction) =>
      transaction.business.create({ data: { ...data, status: 'active' } })
    )
  }

  async updateBusiness(adminId: number, businessId: number, data: {
    name?: string
    email?: string | null
    phone?: string | null
    status?: 'active' | 'inactive' | 'suspended'
  }, ipAddress?: string) {
    return this.withAudit(adminId, 'business.updated', 'business', String(businessId), data, ipAddress, (transaction) =>
      transaction.business.update({ where: { id: businessId }, data })
    )
  }

  async listModules() {
    for (const module of PLATFORM_MODULES) {
      await prisma.platformModule.upsert({
        where: { key: module.key },
        create: module,
        update: { name: module.name, description: module.description },
      })
    }
    return prisma.platformModule.findMany({
      orderBy: { name: 'asc' },
      include: { _count: { select: { businessModules: true } } },
    })
  }

  async updateModule(adminId: number, key: string, enabled: boolean, ipAddress?: string) {
    return this.withAudit(adminId, 'module.updated', 'module', key, { enabled }, ipAddress, (transaction) =>
      transaction.platformModule.update({ where: { key }, data: { enabled } })
    )
  }

  async listBusinessModules(businessId: number) {
    const business = await prisma.business.findUnique({ where: { id: businessId }, select: { id: true } })
    if (!business) throw new Error('Business not found')
    await this.listModules()
    const [allModules, overrides] = await Promise.all([
      prisma.platformModule.findMany({ orderBy: { name: 'asc' } }),
      prisma.platformBusinessModule.findMany({ where: { businessId } }),
    ])
    const overrideMap = new Map(overrides.map((override) => [override.moduleKey, override.enabled]))
    return allModules.map((module) => ({
      key: module.key,
      name: module.name,
      globalEnabled: module.enabled,
      enabled: module.enabled && (overrideMap.get(module.key) ?? true),
    }))
  }

  async getEnabledBusinessModules(businessId: number): Promise<string[] | null> {
    const [allModuleCount, enabledModules, disabledOverrides] = await Promise.all([
      prisma.platformModule.count(),
      prisma.platformModule.findMany({ where: { enabled: true }, select: { key: true } }),
      prisma.platformBusinessModule.findMany({ where: { businessId, enabled: false }, select: { moduleKey: true } }),
    ])
    if (allModuleCount === 0) return null
    const disabled = new Set(disabledOverrides.map(({ moduleKey }) => moduleKey))
    return enabledModules.map(({ key }) => key).filter((key) => !disabled.has(key))
  }

  async updateBusinessModules(adminId: number, businessId: number, updates: Array<{ key: string; enabled: boolean }>, ipAddress?: string) {
    const availableModules = await prisma.platformModule.findMany({
      where: { key: { in: updates.map((update) => update.key) } },
      select: { key: true },
    })
    if (availableModules.length !== new Set(updates.map((update) => update.key)).size) {
      throw new Error('One or more platform modules are invalid')
    }

    await this.withAudit(adminId, 'business.modules_updated', 'business', String(businessId), { modules: updates }, ipAddress, async (transaction) => {
      await transaction.business.findUniqueOrThrow({ where: { id: businessId }, select: { id: true } })
      for (const update of updates) {
        await transaction.platformBusinessModule.upsert({
          where: { businessId_moduleKey: { businessId, moduleKey: update.key } },
          create: { businessId, moduleKey: update.key, enabled: update.enabled },
          update: { enabled: update.enabled },
        })
      }
      return true
    })
    return this.listBusinessModules(businessId)
  }

  async listPlans() {
    return prisma.platformSubscriptionPlan.findMany({
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { subscriptions: true } } },
    })
  }

  async createPlan(adminId: number, data: {
    code: string
    name: string
    description?: string
    price: number
    currency: string
    billingInterval: string
    modules: string[]
    limits?: Record<string, number>
    isActive?: boolean
  }, ipAddress?: string) {
    const availableModules = await this.listModules()
    const enabledKeys = new Set(availableModules.filter((module) => module.enabled).map((module) => module.key))
    if (data.modules.some((key) => !enabledKeys.has(key))) {
      throw new Error('Subscription plans can include only modules enabled platform-wide')
    }

    return this.withAudit(adminId, 'subscription_plan.created', 'subscription_plan', (plan: { id: number }) => String(plan.id), { code: data.code }, ipAddress, (transaction) =>
      transaction.platformSubscriptionPlan.create({
        data: {
          ...data,
          modules: jsonInput(data.modules),
          limits: data.limits ? jsonInput(data.limits) : Prisma.JsonNull,
        },
      })
    )
  }

  async updatePlan(adminId: number, planId: number, data: {
    name?: string
    description?: string | null
    price?: number
    currency?: string
    billingInterval?: string
    modules?: string[]
    limits?: Record<string, number> | null
    isActive?: boolean
  }, ipAddress?: string) {
    if (data.modules) {
      const availableModules = await this.listModules()
      const enabledKeys = new Set(availableModules.filter((module) => module.enabled).map((module) => module.key))
      if (data.modules.some((key) => !enabledKeys.has(key))) {
        throw new Error('Subscription plans can include only modules enabled platform-wide')
      }
    }

    return this.withAudit(adminId, 'subscription_plan.updated', 'subscription_plan', String(planId), data, ipAddress, (transaction) =>
      transaction.platformSubscriptionPlan.update({
        where: { id: planId },
        data: {
          ...data,
          modules: data.modules ? jsonInput(data.modules) : undefined,
          limits: data.limits === undefined ? undefined : data.limits === null ? Prisma.JsonNull : jsonInput(data.limits),
        },
      })
    )
  }

  async listSubscriptions() {
    return prisma.platformSubscription.findMany({
      take: 500,
      orderBy: { createdAt: 'desc' },
      include: {
        business: { select: { id: true, name: true, status: true } },
        plan: { select: { id: true, code: true, name: true, price: true, currency: true, billingInterval: true } },
      },
    })
  }

  async createSubscription(adminId: number, data: {
    businessId: number
    planId: number
    status?: string
    startsAt?: string
    endsAt?: string
    nextBillingAt?: string
    provider?: string
    externalSubscriptionId?: string
  }, ipAddress?: string) {
    const [business, plan] = await Promise.all([
      prisma.business.findUnique({ where: { id: data.businessId }, select: { status: true } }),
      prisma.platformSubscriptionPlan.findUnique({ where: { id: data.planId }, select: { isActive: true } }),
    ])
    if (!business) throw new Error('Business not found')
    if (business.status !== 'active') throw new Error('A subscription can only be assigned to an active business')
    if (!plan) throw new Error('Subscription plan not found')
    if (!plan.isActive) throw new Error('An inactive subscription plan cannot be assigned')

    return this.withAudit(adminId, 'subscription.created', 'subscription', (subscription: { id: number }) => String(subscription.id), data, ipAddress, async (transaction) => {
      if (data.status === 'active' || data.status === 'trialing') {
        await transaction.platformSubscription.updateMany({
          where: { businessId: data.businessId, status: { in: ['active', 'trialing'] } },
          data: { status: 'canceled', endsAt: new Date() },
        })
      }
      return transaction.platformSubscription.create({
        data: {
          ...data,
          startsAt: data.startsAt ? new Date(data.startsAt) : undefined,
          endsAt: data.endsAt ? new Date(data.endsAt) : undefined,
          nextBillingAt: data.nextBillingAt ? new Date(data.nextBillingAt) : undefined,
        },
      })
    })
  }

  async updateSubscription(adminId: number, id: number, data: { status?: string; planId?: number; endsAt?: string | null; nextBillingAt?: string | null }, ipAddress?: string) {
    return this.withAudit(adminId, 'subscription.updated', 'subscription', String(id), data, ipAddress, async (transaction) => {
      const current = await transaction.platformSubscription.findUniqueOrThrow({
        where: { id },
        select: { businessId: true },
      })
      if (data.planId !== undefined) {
        const plan = await transaction.platformSubscriptionPlan.findUniqueOrThrow({
          where: { id: data.planId },
          select: { isActive: true },
        })
        if (!plan.isActive) throw new Error('An inactive subscription plan cannot be assigned')
      }
      if (data.status === 'active' || data.status === 'trialing') {
        await transaction.platformSubscription.updateMany({
          where: { businessId: current.businessId, id: { not: id }, status: { in: ['active', 'trialing'] } },
          data: { status: 'canceled', endsAt: new Date() },
        })
      }
      return transaction.platformSubscription.update({
        where: { id },
        data: {
          ...data,
          endsAt: data.endsAt === undefined ? undefined : data.endsAt === null ? null : new Date(data.endsAt),
          nextBillingAt: data.nextBillingAt === undefined ? undefined : data.nextBillingAt === null ? null : new Date(data.nextBillingAt),
        },
      })
    })
  }

  async listPlatformPermissions() {
    for (const permission of PLATFORM_PERMISSIONS) {
      await prisma.platformPermission.upsert({
        where: { key: permission.key },
        create: permission,
        update: { description: permission.description },
      })
    }
    return prisma.platformPermission.findMany({ orderBy: { key: 'asc' } })
  }

  async listAdmins() {
    return prisma.platformAdmin.findMany({
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        email: true,
        fullName: true,
        status: true,
        lastLogin: true,
        createdAt: true,
        permissions: { include: { permission: true } },
      },
    })
  }

  async createAdmin(adminId: number, data: { email: string; fullName: string; password: string }, ipAddress?: string) {
    const email = data.email.trim().toLowerCase()
    const fullName = data.fullName.trim()
    const passwordHash = await hashPassword(data.password)
    return this.withAudit(adminId, 'platform_admin.created', 'platform_admin', (result: { id: number }) => String(result.id), { email }, ipAddress, (transaction) =>
      transaction.platformAdmin.create({
        data: { email, fullName, passwordHash },
        select: { id: true, email: true, fullName: true, status: true, createdAt: true },
      })
    )
  }

  async updateAdminStatus(adminId: number, targetAdminId: number, status: 'active' | 'inactive' | 'suspended', ipAddress?: string) {
    if (adminId === targetAdminId && status !== 'active') {
      throw new Error('You cannot deactivate your own platform administrator account')
    }

    if (status !== 'active') {
      const target = await prisma.platformAdmin.findUnique({
        where: { id: targetAdminId },
        select: { permissions: { select: { permission: { select: { key: true } } } } },
      })
      const targetCanManageAdmins = target?.permissions.some(({ permission }) =>
        permission.key === 'platform_admins.manage' || permission.key === 'permissions.manage'
      )
      if (targetCanManageAdmins) {
        const remainingAdmins = await prisma.platformAdmin.count({
          where: {
            id: { not: targetAdminId },
            status: 'active',
            permissions: { some: { permission: { key: { in: ['platform_admins.manage', 'permissions.manage'] } } } },
          },
        })
        if (remainingAdmins === 0) throw new Error('Cannot deactivate the last platform administrator with permission management access')
      }
    }

    return this.withAudit(adminId, 'platform_admin.status_updated', 'platform_admin', String(targetAdminId), { status }, ipAddress, (transaction) =>
      transaction.platformAdmin.update({
        where: { id: targetAdminId },
        data: { status },
        select: { id: true, email: true, fullName: true, status: true },
      })
    )
  }

  async updateAdminPermissions(adminId: number, targetAdminId: number, permissionKeys: string[], ipAddress?: string) {
    if (adminId === targetAdminId && !permissionKeys.some((key) => ['platform_admins.manage', 'permissions.manage'].includes(key))) {
      const activeAdmins = await prisma.platformAdmin.count({
        where: {
          status: 'active',
          permissions: { some: { permission: { key: { in: ['platform_admins.manage', 'permissions.manage'] } } } },
        },
      })
      if (activeAdmins <= 1) throw new Error('Cannot remove the last platform administrator permission management access')
    }

    const permissions = await prisma.platformPermission.findMany({
      where: { key: { in: permissionKeys } },
    })
    if (permissions.length !== new Set(permissionKeys).size) {
      throw new Error('One or more platform permissions are invalid')
    }
    return this.withAudit(adminId, 'platform_admin.permissions_updated', 'platform_admin', String(targetAdminId), { permissions: permissionKeys }, ipAddress, async (transaction) => {
      await transaction.platformAdminPermission.deleteMany({ where: { platformAdminId: targetAdminId } })
      if (permissions.length) {
        await transaction.platformAdminPermission.createMany({
          data: permissions.map(({ id }) => ({ platformAdminId: targetAdminId, permissionId: id })),
        })
      }
      return transaction.platformAdmin.findUniqueOrThrow({
        where: { id: targetAdminId },
        select: { id: true, email: true, fullName: true, status: true },
      })
    })
  }

  async listSettings() {
    return prisma.platformSetting.findMany({ orderBy: { key: 'asc' } })
  }

  async updateSetting(adminId: number, key: string, value: unknown, description?: string, ipAddress?: string) {
    return this.withAudit(adminId, 'platform_setting.updated', 'platform_setting', key, { description }, ipAddress, (transaction) =>
      transaction.platformSetting.upsert({
        where: { key },
        create: { key, value: jsonInput(value), description },
        update: { value: jsonInput(value), description },
      })
    )
  }

  async listIntegrations() {
    return prisma.platformIntegration.findMany({ orderBy: { name: 'asc' } })
  }

  async saveIntegration(adminId: number, data: {
    key: string
    name: string
    provider: string
    status: string
    settings?: Record<string, string>
  }, ipAddress?: string) {
    return this.withAudit(adminId, 'integration.updated', 'integration', data.key, { name: data.name, status: data.status }, ipAddress, (transaction) =>
      transaction.platformIntegration.upsert({
        where: { key: data.key },
        create: { ...data, settings: data.settings ? jsonInput(data.settings) : undefined },
        update: {
          name: data.name,
          provider: data.provider,
          status: data.status,
          settings: data.settings ? jsonInput(data.settings) : undefined,
        },
      })
    )
  }

  async listIncidents() {
    return prisma.platformSecurityIncident.findMany({
      take: 500,
      orderBy: { createdAt: 'desc' },
    })
  }

  async createIncident(adminId: number, data: { severity: string; category: string; summary: string; details?: string }, ipAddress?: string) {
    return this.withAudit(adminId, 'security_incident.created', 'security_incident', (result: { id: number }) => String(result.id), { severity: data.severity, category: data.category }, ipAddress, (transaction) =>
      transaction.platformSecurityIncident.create({ data })
    )
  }

  async updateIncident(adminId: number, id: number, data: { status: string }, ipAddress?: string) {
    return this.withAudit(adminId, 'security_incident.updated', 'security_incident', String(id), data, ipAddress, (transaction) =>
      transaction.platformSecurityIncident.update({
        where: { id },
        data: { status: data.status, resolvedAt: data.status === 'resolved' ? new Date() : null },
      })
    )
  }

  async listAuditLogs(skip = 0, take = 100) {
    const [platformLogs, tenantLogs] = await Promise.all([
      prisma.platformAuditLog.findMany({
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: { platformAdmin: { select: { email: true, fullName: true } } },
      }),
      prisma.auditLog.findMany({
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { email: true, fullName: true } },
          business: { select: { id: true, name: true } },
        },
      }),
    ])
    return [...platformLogs.map((entry) => ({
      id: `platform-${entry.id}`,
      source: 'platform',
      action: entry.action,
      resourceType: entry.resourceType,
      resourceId: entry.resourceId,
      actor: entry.platformAdmin?.fullName ?? 'Former platform administrator',
      business: null,
      createdAt: entry.createdAt,
      details: entry.details,
    })), ...tenantLogs.map((entry) => ({
      id: `business-${entry.id}`,
      source: 'business',
      action: `${entry.module}.${entry.action}`,
      resourceType: entry.resourceType ?? entry.module,
      resourceId: entry.resourceId?.toString() ?? null,
      actor: entry.user?.fullName ?? 'System',
      business: entry.business?.name ?? null,
      createdAt: entry.createdAt,
      details: { oldValues: entry.oldValues, newValues: entry.newValues },
    }))].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, take)
  }

  private async withAudit<T>(
    platformAdminId: number,
    action: string,
    resourceType: string,
    resourceId: string | ((result: T) => string) | undefined,
    details: unknown,
    ipAddress: string | undefined,
    operation: (transaction: Prisma.TransactionClient) => Promise<T>
  ): Promise<T> {
    return prisma.$transaction(async (transaction) => {
      const result = await operation(transaction)
      await transaction.platformAuditLog.create({
        data: {
          platformAdminId,
          action,
          resourceType,
          resourceId: typeof resourceId === 'function' ? resourceId(result) : resourceId,
          details: details === undefined ? undefined : jsonInput(details),
          ipAddress,
        },
      })
      return result
    })
  }
}

export const platformService = new PlatformService()
