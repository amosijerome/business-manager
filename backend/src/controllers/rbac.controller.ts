import { Request, Response, NextFunction } from 'express'
import { AuthRequest } from '@/types'
import { rbacService } from '@/services'
import { sendSuccess, sendCreated, sendError, sendNotFound } from '@/utils/response'
import { logger } from '@/utils/logger'

const getErrorMessage = (error: unknown): string => {
  if (error instanceof Error) return error.message
  return 'An unexpected error occurred'
}

/**
 * RBAC Controller
 */
export class RBACController {
  // ===========================
  // ROLE MANAGEMENT
  // ===========================

  /**
   * Get all roles
   * GET /api/rbac/roles
   */
  async getAllRoles(_req: Request, res: Response, _next: NextFunction) {
    try {
      const roles = await rbacService.getAllRoles()

      return sendSuccess(res, roles, 'Roles retrieved successfully')
    } catch (error: unknown) {
      logger.error('Get all roles error:', error)
      return sendError(res, getErrorMessage(error), 500)
    }
  }

  /**
   * Get role by ID
   * GET /api/rbac/roles/:id
   */
  async getRoleById(req: Request, res: Response, _next: NextFunction) {
    try {
      const roleId = parseInt(req.params.id)
      const role = await rbacService.getRoleById(roleId)

      return sendSuccess(res, role, 'Role retrieved successfully')
    } catch (error: unknown) {
      logger.error('Get role by ID error:', error)
      if (error instanceof Error && error.message === 'Role not found') {
        return sendNotFound(res, error.message)
      }
      return sendError(res, getErrorMessage(error), 500)
    }
  }

  /**
   * Create role
   * POST /api/rbac/roles
   */
  async createRole(req: Request, res: Response, _next: NextFunction) {
    try {
      const role = await rbacService.createRole(req.body)

      return sendCreated(res, role, 'Role created successfully')
    } catch (error: unknown) {
      logger.error('Create role error:', error)
      return sendError(res, getErrorMessage(error), 400)
    }
  }

  /**
   * Update role
   * PUT /api/rbac/roles/:id
   */
  async updateRole(req: Request, res: Response, _next: NextFunction) {
    try {
      const roleId = parseInt(req.params.id)
      const role = await rbacService.updateRole(roleId, req.body)

      return sendSuccess(res, role, 'Role updated successfully')
    } catch (error: unknown) {
      logger.error('Update role error:', error)
      if (error instanceof Error && error.message === 'Role not found') {
        return sendNotFound(res, error.message)
      }
      return sendError(res, getErrorMessage(error), 400)
    }
  }

  /**
   * Delete role
   * DELETE /api/rbac/roles/:id
   */
  async deleteRole(req: Request, res: Response, _next: NextFunction) {
    try {
      const roleId = parseInt(req.params.id)
      await rbacService.deleteRole(roleId)

      return sendSuccess(res, null, 'Role deleted successfully')
    } catch (error: unknown) {
      logger.error('Delete role error:', error)
      if (error instanceof Error && error.message === 'Role not found') {
        return sendNotFound(res, error.message)
      }
      return sendError(res, getErrorMessage(error), 400)
    }
  }

  // ===========================
  // PERMISSION MANAGEMENT
  // ===========================

  /**
   * Get all permissions
   * GET /api/rbac/permissions
   */
  async getAllPermissions(_req: Request, res: Response, _next: NextFunction) {
    try {
      const permissions = await rbacService.getAllPermissions()

      return sendSuccess(res, permissions, 'Permissions retrieved successfully')
    } catch (error: unknown) {
      logger.error('Get all permissions error:', error)
      return sendError(res, getErrorMessage(error), 500)
    }
  }

  /**
   * Get permissions grouped by module
   * GET /api/rbac/permissions/grouped
   */
  async getPermissionsByModule(_req: Request, res: Response, _next: NextFunction) {
    try {
      const permissions = await rbacService.getPermissionsByModule()

      return sendSuccess(res, permissions, 'Permissions retrieved successfully')
    } catch (error: unknown) {
      logger.error('Get permissions by module error:', error)
      return sendError(res, getErrorMessage(error), 500)
    }
  }

  /**
   * Create permission
   * POST /api/rbac/permissions
   */
  async createPermission(req: Request, res: Response, _next: NextFunction) {
    try {
      const permission = await rbacService.createPermission(req.body)

      return sendCreated(res, permission, 'Permission created successfully')
    } catch (error: unknown) {
      logger.error('Create permission error:', error)
      return sendError(res, getErrorMessage(error), 400)
    }
  }

  /**
   * Delete permission
   * DELETE /api/rbac/permissions/:id
   */
  async deletePermission(req: Request, res: Response, _next: NextFunction) {
    try {
      const permissionId = parseInt(req.params.id)
      await rbacService.deletePermission(permissionId)

      return sendSuccess(res, null, 'Permission deleted successfully')
    } catch (error: unknown) {
      logger.error('Delete permission error:', error)
      if (error instanceof Error && error.message === 'Permission not found') {
        return sendNotFound(res, error.message)
      }
      return sendError(res, getErrorMessage(error), 400)
    }
  }

  // ===========================
  // ROLE-PERMISSION ASSIGNMENT
  // ===========================

  /**
   * Assign permissions to role
   * POST /api/rbac/roles/:roleId/permissions
   */
  async assignPermissionsToRole(req: Request, res: Response, _next: NextFunction) {
    try {
      const roleId = parseInt(req.params.roleId)
      const { permissionIds } = req.body

      const role = await rbacService.assignPermissionsToRole(roleId, permissionIds)

      return sendSuccess(res, role, 'Permissions assigned successfully')
    } catch (error: unknown) {
      logger.error('Assign permissions error:', error)
      return sendError(res, getErrorMessage(error), 400)
    }
  }

  /**
   * Get role permissions
   * GET /api/rbac/roles/:roleId/permissions
   */
  async getRolePermissions(req: Request, res: Response, _next: NextFunction) {
    try {
      const roleId = parseInt(req.params.roleId)
      const permissions = await rbacService.getRolePermissions(roleId)

      return sendSuccess(res, permissions, 'Role permissions retrieved successfully')
    } catch (error: unknown) {
      logger.error('Get role permissions error:', error)
      if (error instanceof Error && error.message === 'Role not found') {
        return sendNotFound(res, error.message)
      }
      return sendError(res, getErrorMessage(error), 500)
    }
  }

  // ===========================
  // USER-ROLE ASSIGNMENT
  // ===========================

  /**
   * Assign role to user
   * POST /api/rbac/users/:userId/roles
   */
  async assignRoleToUser(req: AuthRequest, res: Response, _next: NextFunction) {
    try {
      const userId = parseInt(req.params.userId)
      const { roleId } = req.body
      const assignedBy = req.user?.id

      const userRole = await rbacService.assignRoleToUser(userId, roleId, assignedBy)

      return sendCreated(res, userRole, 'Role assigned to user successfully')
    } catch (error: unknown) {
      logger.error('Assign role to user error:', error)
      return sendError(res, getErrorMessage(error), 400)
    }
  }

  /**
   * Remove role from user
   * DELETE /api/rbac/users/:userId/roles/:roleId
   */
  async removeRoleFromUser(req: Request, res: Response, _next: NextFunction) {
    try {
      const userId = parseInt(req.params.userId)
      const roleId = parseInt(req.params.roleId)

      await rbacService.removeRoleFromUser(userId, roleId)

      return sendSuccess(res, null, 'Role removed from user successfully')
    } catch (error: unknown) {
      logger.error('Remove role from user error:', error)
      return sendError(res, getErrorMessage(error), 400)
    }
  }

  /**
   * Get user roles
   * GET /api/rbac/users/:userId/roles
   */
  async getUserRoles(req: Request, res: Response, _next: NextFunction) {
    try {
      const userId = parseInt(req.params.userId)
      const roles = await rbacService.getUserRoles(userId)

      return sendSuccess(res, roles, 'User roles retrieved successfully')
    } catch (error: unknown) {
      logger.error('Get user roles error:', error)
      if (error instanceof Error && error.message === 'User not found') {
        return sendNotFound(res, error.message)
      }
      return sendError(res, getErrorMessage(error), 500)
    }
  }

  /**
   * Get user permissions
   * GET /api/rbac/users/:userId/permissions
   */
  async getUserPermissions(req: Request, res: Response, _next: NextFunction) {
    try {
      const userId = parseInt(req.params.userId)
      const permissions = await rbacService.getUserPermissions(userId)

      return sendSuccess(res, permissions, 'User permissions retrieved successfully')
    } catch (error: unknown) {
      logger.error('Get user permissions error:', error)
      if (error instanceof Error && error.message === 'User not found') {
        return sendNotFound(res, error.message)
      }
      return sendError(res, getErrorMessage(error), 500)
    }
  }
}

export const rbacController = new RBACController()
