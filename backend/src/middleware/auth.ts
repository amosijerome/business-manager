import { Response, NextFunction } from 'express'
import { AuthRequest } from '@/types'
import { verifyAccessToken } from '@/utils/jwt'
import { sendUnauthorized } from '@/utils/response'
import prisma from '@/config/database'

/**
 * Authentication middleware - verify JWT token
 */
export const authenticate = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return sendUnauthorized(res, 'No token provided')
  }

  const token = authHeader.substring(7)
  let payload
  try {
    payload = verifyAccessToken(token)
  } catch {
    return sendUnauthorized(res, 'Invalid or expired token')
  }

  try {
    // Get user with roles and permissions
    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      include: {
        business: {
          select: { status: true },
        },
        userRoles: {
          include: {
            role: {
              include: {
                rolePermissions: {
                  include: {
                    permission: true,
                  },
                },
              },
            },
          },
        },
      },
    })

    if (!user || user.status !== 'active' || user.business.status !== 'active') {
      return sendUnauthorized(res, 'User not found or inactive')
    }

    // Extract permissions
    const permissions: string[] = []
    const roles: string[] = []

    user.userRoles.forEach((userRole) => {
      roles.push(userRole.role.name)
      userRole.role.rolePermissions.forEach((rolePermission) => {
        const permissionKey = `${rolePermission.permission.module}.${rolePermission.permission.action}`
        if (!permissions.includes(permissionKey)) {
          permissions.push(permissionKey)
        }
      })
    })

    // Attach user to request
    req.user = {
      id: user.id,
      email: user.email,
      businessId: user.businessId,
      branchId: user.branchId || undefined,
      roles,
      permissions,
    }

    return next()
  } catch (error: unknown) {
    return next(error)
  }
}

/**
 * Check if user has required permission
 */
export const authorize = (...requiredPermissions: string[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return sendUnauthorized(res, 'Authentication required')
    }

    const hasPermission = requiredPermissions.some((permission) =>
      req.user!.permissions.includes(permission)
    )

    if (!hasPermission) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden - Insufficient permissions',
      })
    }

    return next()
  }
}

/**
 * Check if user has any of the required roles
 */
export const hasRole = (...requiredRoles: string[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return sendUnauthorized(res, 'Authentication required')
    }

    const hasRequiredRole = requiredRoles.some((role) =>
      req.user!.roles.includes(role)
      || (role === 'business_owner' && req.user!.roles.some((userRole) => userRole.startsWith('business_owner_')))
    )

    if (!hasRequiredRole) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden - Insufficient role',
      })
    }

    return next()
  }
}

/**
 * Check if user has required permission (module.action format)
 */
export const requirePermission = (module: string, action: string) => {
  const permission = `${module}.${action}`
  return authorize(permission)
}
