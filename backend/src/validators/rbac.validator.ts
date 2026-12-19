import { z } from 'zod'

/**
 * Create role validation schema
 */
export const createRoleSchema = z.object({
  body: z.object({
    name: z
      .string()
      .min(3, 'Role name must be at least 3 characters')
      .max(50, 'Role name must not exceed 50 characters')
      .regex(/^[a-z_]+$/, 'Role name must be lowercase with underscores only'),
    description: z.string().optional(),
  }),
})

/**
 * Update role validation schema
 */
export const updateRoleSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'Invalid role ID'),
  }),
  body: z.object({
    name: z
      .string()
      .min(3, 'Role name must be at least 3 characters')
      .max(50, 'Role name must not exceed 50 characters')
      .regex(/^[a-z_]+$/, 'Role name must be lowercase with underscores only')
      .optional(),
    description: z.string().optional(),
  }),
})

/**
 * Create permission validation schema
 */
export const createPermissionSchema = z.object({
  body: z.object({
    module: z
      .string()
      .min(2, 'Module name must be at least 2 characters')
      .max(50, 'Module name must not exceed 50 characters'),
    action: z
      .string()
      .min(2, 'Action name must be at least 2 characters')
      .max(50, 'Action name must not exceed 50 characters'),
    description: z.string().optional(),
  }),
})

/**
 * Assign permissions to role validation schema
 */
export const assignPermissionsSchema = z.object({
  params: z.object({
    roleId: z.string().regex(/^\d+$/, 'Invalid role ID'),
  }),
  body: z.object({
    permissionIds: z
      .array(z.number().int().positive())
      .min(1, 'At least one permission ID is required'),
  }),
})

/**
 * Assign role to user validation schema
 */
export const assignRoleSchema = z.object({
  params: z.object({
    userId: z.string().regex(/^\d+$/, 'Invalid user ID'),
  }),
  body: z.object({
    roleId: z.number().int().positive('Role ID is required'),
  }),
})

/**
 * Remove role from user validation schema
 */
export const removeRoleSchema = z.object({
  params: z.object({
    userId: z.string().regex(/^\d+$/, 'Invalid user ID'),
    roleId: z.string().regex(/^\d+$/, 'Invalid role ID'),
  }),
})

/**
 * ID parameter validation
 */
export const idParamSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'Invalid ID'),
  }),
})
