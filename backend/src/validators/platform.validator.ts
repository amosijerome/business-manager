import { z } from 'zod'

const idParam = z.object({ params: z.object({ id: z.string().regex(/^\d+$/) }) })

export const platformLoginSchema = z.object({
  body: z.object({
    email: z.string().email(),
    password: z.string().min(1).max(200),
  }),
})

export const platformBusinessSchema = z.object({
  body: z.object({
    name: z.string().min(2).max(200),
    email: z.string().email().optional(),
    phone: z.string().max(20).optional(),
    city: z.string().max(100).optional(),
    country: z.string().max(100).optional(),
    currency: z.string().min(3).max(10).optional(),
    timezone: z.string().max(50).optional(),
  }),
})

export const platformBusinessUpdateSchema = z.object({
  params: z.object({ id: z.string().regex(/^\d+$/) }),
  body: z.object({
    name: z.string().min(2).max(200).optional(),
    email: z.string().email().nullable().optional(),
    phone: z.string().max(20).nullable().optional(),
    status: z.enum(['active', 'inactive', 'suspended']).optional(),
  }).refine((body) => Object.keys(body).length > 0),
})

export const platformModuleSchema = z.object({
  params: z.object({ key: z.string().min(1).max(50) }),
  body: z.object({ enabled: z.boolean() }),
})

export const platformBusinessModulesSchema = z.object({
  params: z.object({ id: z.string().regex(/^\d+$/) }),
  body: z.object({
    modules: z.array(z.object({
      key: z.string().min(1).max(50),
      enabled: z.boolean(),
    })).max(50),
  }),
})

export const platformPlanSchema = z.object({
  body: z.object({
    code: z.string().min(2).max(50).regex(/^[a-z0-9_-]+$/),
    name: z.string().min(2).max(100),
    description: z.string().max(5000).optional(),
    price: z.number().nonnegative(),
    currency: z.string().min(3).max(10).default('USD'),
    billingInterval: z.enum(['monthly', 'quarterly', 'yearly']).default('monthly'),
    modules: z.array(z.string().min(1)).min(1),
    limits: z.record(z.number().int().nonnegative()).optional(),
    isActive: z.boolean().optional(),
  }),
})

export const platformPlanUpdateSchema = z.object({
  params: z.object({ id: z.string().regex(/^\d+$/) }),
  body: z.object({
    name: z.string().min(2).max(100).optional(),
    description: z.string().max(5000).nullable().optional(),
    price: z.number().nonnegative().optional(),
    currency: z.string().min(3).max(10).optional(),
    billingInterval: z.enum(['monthly', 'quarterly', 'yearly']).optional(),
    modules: z.array(z.string().min(1)).min(1).optional(),
    limits: z.record(z.number().int().nonnegative()).nullable().optional(),
    isActive: z.boolean().optional(),
  }).refine((body) => Object.keys(body).length > 0),
})

export const platformSubscriptionSchema = z.object({
  body: z.object({
    businessId: z.number().int().positive(),
    planId: z.number().int().positive(),
    status: z.enum(['active', 'trialing', 'past_due', 'canceled', 'suspended']).default('active'),
    startsAt: z.string().datetime().optional(),
    endsAt: z.string().datetime().optional(),
    nextBillingAt: z.string().datetime().optional(),
    provider: z.string().max(50).optional(),
    externalSubscriptionId: z.string().max(150).optional(),
  }),
})

export const platformSubscriptionUpdateSchema = z.object({
  params: z.object({ id: z.string().regex(/^\d+$/) }),
  body: z.object({
    status: z.enum(['active', 'trialing', 'past_due', 'canceled', 'suspended']).optional(),
    planId: z.number().int().positive().optional(),
    endsAt: z.string().datetime().nullable().optional(),
    nextBillingAt: z.string().datetime().nullable().optional(),
  }).refine((body) => Object.keys(body).length > 0),
})

export const platformAdminCreateSchema = z.object({
  body: z.object({
    email: z.string().email(),
    fullName: z.string().min(2).max(100),
    password: z.string().min(12).max(200),
  }),
})

export const platformAdminStatusSchema = z.object({
  params: z.object({ id: z.string().regex(/^\d+$/) }),
  body: z.object({ status: z.enum(['active', 'inactive', 'suspended']) }),
})

export const platformAdminPermissionSchema = z.object({
  params: z.object({ id: z.string().regex(/^\d+$/) }),
  body: z.object({ permissions: z.array(z.string().min(1)).max(100) }),
})

export const platformSettingSchema = z.object({
  params: z.object({ key: z.string().regex(/^[a-zA-Z0-9._-]{1,100}$/) }),
  body: z.object({
    value: z.unknown(),
    description: z.string().max(255).optional(),
  }),
})

export const platformIntegrationSchema = z.object({
  body: z.object({
    key: z.string().regex(/^[a-z0-9_-]{2,50}$/),
    name: z.string().min(2).max(100),
    provider: z.string().min(2).max(100),
    status: z.enum(['active', 'inactive', 'error']),
    settings: z.record(z.string().max(255)).optional(),
  }),
})

export const platformIncidentSchema = z.object({
  body: z.object({
    severity: z.enum(['low', 'medium', 'high', 'critical']).default('medium'),
    category: z.string().min(2).max(50),
    summary: z.string().min(3).max(200),
    details: z.string().max(10000).optional(),
  }),
})

export const platformIncidentUpdateSchema = z.object({
  params: z.object({ id: z.string().regex(/^\d+$/) }),
  body: z.object({ status: z.enum(['open', 'investigating', 'resolved']) }),
})

export const platformIdParamSchema = idParam
