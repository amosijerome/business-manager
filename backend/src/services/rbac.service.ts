import prisma from '@/config/database'
import { logger } from '@/utils/logger'

/**
 * Role-Based Access Control Service
 */
export class RBACService {
  /**
   * Get all roles
   */
  async getAllRoles() {
    return prisma.role.findMany({
      include: {
        rolePermissions: {
          include: {
            permission: true,
          },
        },
        _count: {
          select: {
            userRoles: true,
          },
        },
      },
      orderBy: {
        name: 'asc',
      },
    })
  }

  /**
   * Get role by ID
   */
  async getRoleById(roleId: number) {
    const role = await prisma.role.findUnique({
      where: { id: roleId },
      include: {
        rolePermissions: {
          include: {
            permission: true,
          },
        },
        _count: {
          select: {
            userRoles: true,
          },
        },
      },
    })

    if (!role) {
      throw new Error('Role not found')
    }

    return role
  }

  /**
   * Create a new role
   */
  async createRole(data: { name: string; description?: string }) {
    // Check if role already exists
    const existingRole = await prisma.role.findUnique({
      where: { name: data.name },
    })

    if (existingRole) {
      throw new Error('Role with this name already exists')
    }

    const role = await prisma.role.create({
      data: {
        name: data.name,
        description: data.description,
        isSystem: false,
      },
      include: {
        rolePermissions: {
          include: {
            permission: true,
          },
        },
      },
    })

    logger.info(`Role created: ${role.name}`)

    return role
  }

  /**
   * Update role
   */
  async updateRole(roleId: number, data: { name?: string; description?: string }) {
    // Check if role exists
    const role = await prisma.role.findUnique({
      where: { id: roleId },
    })

    if (!role) {
      throw new Error('Role not found')
    }

    // Prevent updating system roles
    if (role.isSystem) {
      throw new Error('Cannot update system role')
    }

    // Check if new name conflicts with existing role
    if (data.name && data.name !== role.name) {
      const existingRole = await prisma.role.findUnique({
        where: { name: data.name },
      })

      if (existingRole) {
        throw new Error('Role with this name already exists')
      }
    }

    const updatedRole = await prisma.role.update({
      where: { id: roleId },
      data,
      include: {
        rolePermissions: {
          include: {
            permission: true,
          },
        },
      },
    })

    logger.info(`Role updated: ${updatedRole.name}`)

    return updatedRole
  }

  /**
   * Delete role
   */
  async deleteRole(roleId: number) {
    // Check if role exists
    const role = await prisma.role.findUnique({
      where: { id: roleId },
      include: {
        _count: {
          select: {
            userRoles: true,
          },
        },
      },
    })

    if (!role) {
      throw new Error('Role not found')
    }

    // Prevent deleting system roles
    if (role.isSystem) {
      throw new Error('Cannot delete system role')
    }

    // Check if role is assigned to users
    if (role._count.userRoles > 0) {
      throw new Error('Cannot delete role that is assigned to users')
    }

    await prisma.role.delete({
      where: { id: roleId },
    })

    logger.info(`Role deleted: ${role.name}`)

    return true
  }

  /**
   * Get all permissions
   */
  async getAllPermissions() {
    return prisma.permission.findMany({
      orderBy: [
        { module: 'asc' },
        { action: 'asc' },
      ],
    })
  }

  /**
   * Get permissions grouped by module
   */
  async getPermissionsByModule() {
    const permissions = await prisma.permission.findMany({
      orderBy: [
        { module: 'asc' },
        { action: 'asc' },
      ],
    })

    // Group by module
    const grouped = permissions.reduce((acc, permission) => {
      if (!acc[permission.module]) {
        acc[permission.module] = []
      }
      acc[permission.module].push(permission)
      return acc
    }, {} as Record<string, typeof permissions>)

    return grouped
  }

  /**
   * Create a new permission
   */
  async createPermission(data: { module: string; action: string; description?: string }) {
    // Check if permission already exists
    const existingPermission = await prisma.permission.findFirst({
      where: {
        module: data.module,
        action: data.action,
      },
    })

    if (existingPermission) {
      throw new Error('Permission with this module and action already exists')
    }

    const permission = await prisma.permission.create({
      data,
    })

    logger.info(`Permission created: ${permission.module}.${permission.action}`)

    return permission
  }

  /**
   * Delete permission
   */
  async deletePermission(permissionId: number) {
    const permission = await prisma.permission.findUnique({
      where: { id: permissionId },
    })

    if (!permission) {
      throw new Error('Permission not found')
    }

    await prisma.permission.delete({
      where: { id: permissionId },
    })

    logger.info(`Permission deleted: ${permission.module}.${permission.action}`)

    return true
  }

  /**
   * Assign permissions to role
   */
  async assignPermissionsToRole(roleId: number, permissionIds: number[]) {
    // Verify role exists
    const role = await prisma.role.findUnique({
      where: { id: roleId },
    })

    if (!role) {
      throw new Error('Role not found')
    }

    // Verify all permissions exist
    const permissions = await prisma.permission.findMany({
      where: {
        id: { in: permissionIds },
      },
    })

    if (permissions.length !== permissionIds.length) {
      throw new Error('One or more permissions not found')
    }

    // Remove existing permissions
    await prisma.rolePermission.deleteMany({
      where: { roleId },
    })

    // Assign new permissions
    const rolePermissions = await prisma.rolePermission.createMany({
      data: permissionIds.map((permissionId) => ({
        roleId,
        permissionId,
      })),
      skipDuplicates: true,
    })

    logger.info(`Assigned ${rolePermissions.count} permissions to role: ${role.name}`)

    return this.getRoleById(roleId)
  }

  /**
   * Get role permissions
   */
  async getRolePermissions(roleId: number) {
    const role = await prisma.role.findUnique({
      where: { id: roleId },
      include: {
        rolePermissions: {
          include: {
            permission: true,
          },
        },
      },
    })

    if (!role) {
      throw new Error('Role not found')
    }

    return role.rolePermissions.map((rp) => rp.permission)
  }

  /**
   * Assign role to user
   */
  async assignRoleToUser(userId: number, roleId: number, assignedBy?: number) {
    // Verify user exists
    const user = await prisma.user.findUnique({
      where: { id: userId },
    })

    if (!user) {
      throw new Error('User not found')
    }

    // Verify role exists
    const role = await prisma.role.findUnique({
      where: { id: roleId },
    })

    if (!role) {
      throw new Error('Role not found')
    }

    // Check if already assigned
    const existing = await prisma.userRole.findFirst({
      where: {
        userId,
        roleId,
      },
    })

    if (existing) {
      throw new Error('Role already assigned to this user')
    }

    const userRole = await prisma.userRole.create({
      data: {
        userId,
        roleId,
        assignedBy,
      },
      include: {
        role: true,
      },
    })

    logger.info(`Assigned role ${role.name} to user ID: ${userId}`)

    return userRole
  }

  /**
   * Remove role from user
   */
  async removeRoleFromUser(userId: number, roleId: number) {
    // Check if assignment exists
    const userRole = await prisma.userRole.findFirst({
      where: {
        userId,
        roleId,
      },
      include: {
        role: true,
        user: true,
      },
    })

    if (!userRole) {
      throw new Error('Role assignment not found')
    }

    // Prevent removing the last role from user
    const userRolesCount = await prisma.userRole.count({
      where: { userId },
    })

    if (userRolesCount === 1) {
      throw new Error('Cannot remove the last role from user')
    }

    await prisma.userRole.delete({
      where: {
        id: userRole.id,
      },
    })

    logger.info(`Removed role ${userRole.role.name} from user: ${userRole.user.email}`)

    return true
  }

  /**
   * Get user roles
   */
  async getUserRoles(userId: number) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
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

    if (!user) {
      throw new Error('User not found')
    }

    return user.userRoles.map((ur) => ur.role)
  }

  /**
   * Get user permissions
   */
  async getUserPermissions(userId: number) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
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

    if (!user) {
      throw new Error('User not found')
    }

    // Collect all unique permissions
    const permissionsSet = new Set<string>()
    const permissionsMap = new Map<string, any>()

    user.userRoles.forEach((ur) => {
      ur.role.rolePermissions.forEach((rp) => {
        const key = `${rp.permission.module}.${rp.permission.action}`
        if (!permissionsSet.has(key)) {
          permissionsSet.add(key)
          permissionsMap.set(key, rp.permission)
        }
      })
    })

    return Array.from(permissionsMap.values())
  }
}

export const rbacService = new RBACService()
