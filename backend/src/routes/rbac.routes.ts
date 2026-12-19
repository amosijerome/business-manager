import { Router } from 'express'
import { rbacController } from '@/controllers'
import { authenticate, authorize } from '@/middleware/auth'
import { validate } from '@/middleware/validate'
import {
  createRoleSchema,
  updateRoleSchema,
  createPermissionSchema,
  assignPermissionsSchema,
  assignRoleSchema,
  removeRoleSchema,
  idParamSchema,
} from '@/validators'

const router = Router()

// All RBAC routes require authentication
router.use(authenticate)

// ===========================
// ROLE ROUTES
// ===========================

/**
 * @route   GET /api/rbac/roles
 * @desc    Get all roles
 * @access  Private (requires roles.view permission)
 */
router.get(
  '/roles',
  authorize('roles.view'),
  rbacController.getAllRoles.bind(rbacController)
)

/**
 * @route   GET /api/rbac/roles/:id
 * @desc    Get role by ID
 * @access  Private (requires roles.view permission)
 */
router.get(
  '/roles/:id',
  authorize('roles.view'),
  validate(idParamSchema),
  rbacController.getRoleById.bind(rbacController)
)

/**
 * @route   POST /api/rbac/roles
 * @desc    Create a new role
 * @access  Private (requires roles.create permission)
 */
router.post(
  '/roles',
  authorize('roles.create'),
  validate(createRoleSchema),
  rbacController.createRole.bind(rbacController)
)

/**
 * @route   PUT /api/rbac/roles/:id
 * @desc    Update role
 * @access  Private (requires roles.update permission)
 */
router.put(
  '/roles/:id',
  authorize('roles.update'),
  validate(updateRoleSchema),
  rbacController.updateRole.bind(rbacController)
)

/**
 * @route   DELETE /api/rbac/roles/:id
 * @desc    Delete role
 * @access  Private (requires roles.delete permission)
 */
router.delete(
  '/roles/:id',
  authorize('roles.delete'),
  validate(idParamSchema),
  rbacController.deleteRole.bind(rbacController)
)

// ===========================
// PERMISSION ROUTES
// ===========================

/**
 * @route   GET /api/rbac/permissions
 * @desc    Get all permissions
 * @access  Private (requires roles.view permission)
 */
router.get(
  '/permissions',
  authorize('roles.view'),
  rbacController.getAllPermissions.bind(rbacController)
)

/**
 * @route   GET /api/rbac/permissions/grouped
 * @desc    Get permissions grouped by module
 * @access  Private (requires roles.view permission)
 */
router.get(
  '/permissions/grouped',
  authorize('roles.view'),
  rbacController.getPermissionsByModule.bind(rbacController)
)

/**
 * @route   POST /api/rbac/permissions
 * @desc    Create a new permission
 * @access  Private (requires roles.create permission)
 */
router.post(
  '/permissions',
  authorize('roles.create'),
  validate(createPermissionSchema),
  rbacController.createPermission.bind(rbacController)
)

/**
 * @route   DELETE /api/rbac/permissions/:id
 * @desc    Delete permission
 * @access  Private (requires roles.delete permission)
 */
router.delete(
  '/permissions/:id',
  authorize('roles.delete'),
  validate(idParamSchema),
  rbacController.deletePermission.bind(rbacController)
)

// ===========================
// ROLE-PERMISSION ASSIGNMENT ROUTES
// ===========================

/**
 * @route   POST /api/rbac/roles/:roleId/permissions
 * @desc    Assign permissions to role
 * @access  Private (requires roles.update permission)
 */
router.post(
  '/roles/:roleId/permissions',
  authorize('roles.update'),
  validate(assignPermissionsSchema),
  rbacController.assignPermissionsToRole.bind(rbacController)
)

/**
 * @route   GET /api/rbac/roles/:roleId/permissions
 * @desc    Get role permissions
 * @access  Private (requires roles.view permission)
 */
router.get(
  '/roles/:roleId/permissions',
  authorize('roles.view'),
  rbacController.getRolePermissions.bind(rbacController)
)

// ===========================
// USER-ROLE ASSIGNMENT ROUTES
// ===========================

/**
 * @route   POST /api/rbac/users/:userId/roles
 * @desc    Assign role to user
 * @access  Private (requires users.update permission)
 */
router.post(
  '/users/:userId/roles',
  authorize('users.update'),
  validate(assignRoleSchema),
  rbacController.assignRoleToUser.bind(rbacController)
)

/**
 * @route   DELETE /api/rbac/users/:userId/roles/:roleId
 * @desc    Remove role from user
 * @access  Private (requires users.update permission)
 */
router.delete(
  '/users/:userId/roles/:roleId',
  authorize('users.update'),
  validate(removeRoleSchema),
  rbacController.removeRoleFromUser.bind(rbacController)
)

/**
 * @route   GET /api/rbac/users/:userId/roles
 * @desc    Get user roles
 * @access  Private (requires users.view permission)
 */
router.get(
  '/users/:userId/roles',
  authorize('users.view'),
  rbacController.getUserRoles.bind(rbacController)
)

/**
 * @route   GET /api/rbac/users/:userId/permissions
 * @desc    Get user permissions
 * @access  Private (requires users.view permission)
 */
router.get(
  '/users/:userId/permissions',
  authorize('users.view'),
  rbacController.getUserPermissions.bind(rbacController)
)

export default router
