import { createHash, randomBytes } from 'node:crypto'
import prisma from '@/config/database'
import { hashPassword, comparePassword } from '@/utils/password'
import { generateTokenPair } from '@/utils/jwt'
import { logger } from '@/utils/logger'
import { ensureBusinessHasActiveSubscription } from '@/services/settings.service'
import {
  EmailDeliveryNotConfiguredError,
  isEmailDeliveryConfigured,
  sendPasswordResetEmail,
} from './email.service'

interface RegisterData {
  username: string
  email: string
  password: string
  fullName: string
  phone?: string
  businessId: number
  branchId?: number
  roleId: number
}

interface LoginData {
  email: string
  password: string
}

export class InvalidPasswordResetTokenError extends Error {
  constructor() {
    super('Invalid or expired password reset token')
    this.name = 'InvalidPasswordResetTokenError'
  }
}

/**
 * Authentication Service
 */
export class AuthService {
  /**
   * Register a new user
   */
  async register(data: RegisterData) {
    // Check if user already exists
    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [{ email: data.email }, { username: data.username }],
      },
    })

    if (existingUser) {
      if (existingUser.email === data.email) {
        throw new Error('Email already exists')
      }
      if (existingUser.username === data.username) {
        throw new Error('Username already exists')
      }
    }

    // Verify business exists
    const business = await prisma.business.findUnique({
      where: { id: data.businessId },
    })

    if (!business) {
      throw new Error('Business not found')
    }

    // Verify branch exists if provided
    if (data.branchId) {
      const branch = await prisma.branch.findUnique({
        where: { id: data.branchId },
      })

      if (!branch || branch.businessId !== data.businessId) {
        throw new Error('Branch not found or does not belong to this business')
      }
    }

    // Verify role exists
    const role = await prisma.role.findUnique({
      where: { id: data.roleId },
    })

    if (!role) {
      throw new Error('Role not found')
    }

    // Hash password
    const passwordHash = await hashPassword(data.password)

    // Create user
    const user = await prisma.user.create({
      data: {
        username: data.username,
        email: data.email,
        passwordHash,
        fullName: data.fullName,
        phone: data.phone,
        businessId: data.businessId,
        branchId: data.branchId,
        status: 'active',
      },
      include: {
        business: true,
        branch: true,
      },
    })

    // Assign role to user
    await prisma.userRole.create({
      data: {
        userId: user.id,
        roleId: data.roleId,
      },
    })

    logger.info(`User registered: ${user.email}`)

    // Generate tokens
    const tokens = generateTokenPair({
      userId: user.id,
      email: user.email,
      businessId: user.businessId,
      branchId: user.branchId || undefined,
    })

    // Get user with roles and permissions
    const userWithRoles = await this.getUserWithPermissions(user.id)

    return {
      user: userWithRoles,
      tokens,
    }
  }

  /**
   * Login user
   */
  async login(data: LoginData) {
    // Find user by email
    const user = await prisma.user.findUnique({
      where: { email: data.email },
      include: {
        business: true,
        branch: true,
      },
    })

    if (!user) {
      throw new Error('Invalid email or password')
    }

    // Check if user is active
    if (user.status !== 'active') {
      throw new Error('Account is inactive or suspended')
    }
    if (user.business.status !== 'active') {
      throw new Error('Business account is inactive or suspended')
    }

    // Verify password
    const isPasswordValid = await comparePassword(data.password, user.passwordHash)

    if (!isPasswordValid) {
      throw new Error('Invalid email or password')
    }

    const subscription = await ensureBusinessHasActiveSubscription(user.businessId)

    // Update last login
    await prisma.user.update({
      where: { id: user.id },
      data: { lastLogin: new Date() },
    })

    logger.info(`User logged in: ${user.email}`)

    // Generate tokens
    const tokens = generateTokenPair({
      userId: user.id,
      email: user.email,
      businessId: user.businessId,
      branchId: user.branchId || undefined,
    })

    // Get user with roles and permissions
    const userWithRoles = await this.getUserWithPermissions(user.id)

    return {
      user: userWithRoles,
      subscription,
      tokens,
    }
  }

  /**
   * Get current user
   */
  async getCurrentUser(userId: number) {
    const user = await this.getUserWithPermissions(userId)

    if (!user) {
      throw new Error('User not found')
    }

    await ensureBusinessHasActiveSubscription(user.businessId)

    return user
  }

  /**
   * Change password
   */
  async changePassword(userId: number, currentPassword: string, newPassword: string) {
    // Get user
    const user = await prisma.user.findUnique({
      where: { id: userId },
    })

    if (!user) {
      throw new Error('User not found')
    }

    // Verify current password
    const isPasswordValid = await comparePassword(currentPassword, user.passwordHash)

    if (!isPasswordValid) {
      throw new Error('Current password is incorrect')
    }

    // Hash new password
    const passwordHash = await hashPassword(newPassword)

    // Update password
    await prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    })

    logger.info(`Password changed for user: ${user.email}`)

    return true
  }

  /**
   * Create and email a short-lived password reset token.
   */
  async requestPasswordReset(email: string): Promise<void> {
    const token = randomBytes(32).toString('hex')
    const tokenHash = createHash('sha256').update(token).digest('hex')
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000)

    if (!isEmailDeliveryConfigured()) {
      throw new EmailDeliveryNotConfiguredError()
    }

    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, status: true },
    })

    if (!user || user.status !== 'active') {
      return
    }

    await prisma.passwordResetToken.upsert({
      where: { userId: user.id },
      create: { userId: user.id, tokenHash, expiresAt },
      update: { tokenHash, expiresAt, createdAt: new Date() },
    })

    try {
      await sendPasswordResetEmail(user.email, token)
    } catch (error) {
      try {
        await prisma.passwordResetToken.deleteMany({ where: { tokenHash } })
      } catch (cleanupError) {
        logger.error('Failed to remove an undelivered password reset token', cleanupError)
      }

      logger.error('Password reset email delivery failed', error)
    }
  }

  /**
   * Consume a valid reset token and replace the user's password.
   */
  async resetPassword(token: string, password: string): Promise<void> {
    const tokenHash = createHash('sha256').update(token).digest('hex')
    const now = new Date()
    const resetToken = await prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      include: { user: { select: { id: true, status: true } } },
    })

    if (!resetToken || resetToken.expiresAt <= now || resetToken.user.status !== 'active') {
      throw new InvalidPasswordResetTokenError()
    }

    const passwordHash = await hashPassword(password)

    await prisma.$transaction(async (transaction) => {
      const consumed = await transaction.passwordResetToken.deleteMany({
        where: {
          id: resetToken.id,
          tokenHash,
          expiresAt: { gt: now },
        },
      })

      if (consumed.count !== 1) {
        throw new InvalidPasswordResetTokenError()
      }

      await transaction.user.update({
        where: { id: resetToken.userId },
        data: { passwordHash },
      })

      await transaction.passwordResetToken.deleteMany({
        where: { userId: resetToken.userId },
      })
    })

    logger.info('Password reset completed')
  }

  /**
   * Get user with roles and permissions
   */
  private async getUserWithPermissions(userId: number) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        business: true,
        branch: true,
        customerProfile: true,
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
      return null
    }

    // Extract roles and permissions
    const roles = user.userRoles.map((ur) => ({
      id: ur.role.id,
      name: ur.role.name,
      description: ur.role.description,
    }))

    const permissionsSet = new Set<string>()
    user.userRoles.forEach((ur) => {
      ur.role.rolePermissions.forEach((rp) => {
        permissionsSet.add(`${rp.permission.module}.${rp.permission.action}`)
      })
    })

    const permissions = Array.from(permissionsSet)

    // Remove sensitive data
    const { passwordHash, ...userWithoutPassword } = user

    return {
      ...userWithoutPassword,
      roles,
      permissions,
    }
  }
}

export const authService = new AuthService()
