import { Request, Response, NextFunction } from 'express'
import { AuthRequest } from '@/types'
import { authService } from '@/services'
import { verifyRefreshToken, generateAccessToken } from '@/utils/jwt'
import { sendSuccess, sendCreated, sendError } from '@/utils/response'
import { logger } from '@/utils/logger'
import { InvalidPasswordResetTokenError } from '@/services/auth.service'
import { EmailDeliveryNotConfiguredError } from '@/services/email.service'

const getErrorMessage = (error: unknown): string => {
  if (error instanceof Error) return error.message
  return 'An unexpected error occurred'
}

/**
 * Authentication Controller
 */
export class AuthController {
  /**
   * Register a new user
   * POST /api/auth/register
   */
  async register(req: Request, res: Response, next: NextFunction) {
    void next
    try {
      const result = await authService.register(req.body)

      return sendCreated(res, result, 'User registered successfully')
    } catch (error: unknown) {
      logger.error('Registration error:', error)
      return sendError(res, getErrorMessage(error), 400)
    }
  }

  /**
   * Login user
   * POST /api/auth/login
   */
  async login(req: Request, res: Response, next: NextFunction) {
    void next
    try {
      const result = await authService.login(req.body)

      return sendSuccess(res, result, 'Login successful')
    } catch (error: unknown) {
      logger.error('Login error:', error)
      return sendError(res, getErrorMessage(error), 401)
    }
  }

  /**
   * Logout user
   * POST /api/auth/logout
   */
  async logout(req: AuthRequest, res: Response, next: NextFunction) {
    void next
    try {
      // In a production app, you might want to blacklist the token
      // For now, we just return success (client will remove token)
      logger.info(`User logged out: ${req.user?.email}`)

      return sendSuccess(res, null, 'Logout successful')
    } catch (error: unknown) {
      logger.error('Logout error:', error)
      return sendError(res, getErrorMessage(error), 500)
    }
  }

  /**
   * Refresh access token
   * POST /api/auth/refresh
   */
  async refreshToken(req: Request, res: Response, next: NextFunction) {
    void next
    try {
      const { refreshToken } = req.body

      // Verify refresh token
      const payload = verifyRefreshToken(refreshToken)

      // Generate new access token
      const accessToken = generateAccessToken({
        userId: payload.userId,
        email: payload.email,
        businessId: payload.businessId,
        branchId: payload.branchId,
      })

      return sendSuccess(res, { accessToken }, 'Token refreshed successfully')
    } catch (error: unknown) {
      logger.error('Token refresh error:', error)
      return sendError(res, 'Invalid or expired refresh token', 401)
    }
  }

  /**
   * Get current user
   * GET /api/auth/me
   */
  async getCurrentUser(req: AuthRequest, res: Response, next: NextFunction) {
    void next
    try {
      if (!req.user) {
        return sendError(res, 'User not authenticated', 401)
      }

      const user = await authService.getCurrentUser(req.user.id)

      return sendSuccess(res, user, 'User retrieved successfully')
    } catch (error: unknown) {
      logger.error('Get current user error:', error)
      return sendError(res, getErrorMessage(error), 500)
    }
  }

  /**
   * Change password
   * POST /api/auth/change-password
   */
  async changePassword(req: AuthRequest, res: Response, next: NextFunction) {
    void next
    try {
      if (!req.user) {
        return sendError(res, 'User not authenticated', 401)
      }

      const { currentPassword, newPassword } = req.body

      await authService.changePassword(req.user.id, currentPassword, newPassword)

      return sendSuccess(res, null, 'Password changed successfully')
    } catch (error: unknown) {
      logger.error('Change password error:', error)
      return sendError(res, getErrorMessage(error), 400)
    }
  }

  /**
   * Request a password reset email.
   * POST /api/auth/forgot-password
   */
  async forgotPassword(req: Request, res: Response, next: NextFunction) {
    void next
    try {
      const { email } = req.body

      await authService.requestPasswordReset(email)

      return sendSuccess(
        res,
        null,
        'If an account exists for this email, password reset instructions will be sent'
      )
    } catch (error: unknown) {
      if (error instanceof EmailDeliveryNotConfiguredError) {
        logger.error('Password recovery is unavailable because email delivery is not configured')
        return sendError(res, 'Password recovery is temporarily unavailable. Please contact support.', 503)
      }

      logger.error('Forgot password error:', error)
      return sendError(res, 'Unable to process the password reset request', 500)
    }
  }

  /**
   * Reset a password using a one-time email token.
   * POST /api/auth/reset-password
   */
  async resetPassword(req: Request, res: Response, next: NextFunction) {
    void next
    try {
      const { token, password } = req.body
      await authService.resetPassword(token, password)

      return sendSuccess(res, null, 'Password reset successful')
    } catch (error: unknown) {
      if (error instanceof InvalidPasswordResetTokenError) {
        return sendError(res, error.message, 400)
      }

      logger.error('Reset password error:', error)
      return sendError(res, 'Unable to reset the password', 500)
    }
  }
}

export const authController = new AuthController()
