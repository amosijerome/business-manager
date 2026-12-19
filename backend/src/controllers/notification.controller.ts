import { Response, NextFunction } from 'express'
import * as notificationService from '../services/notification.service'
import { successResponse } from '../utils/response'
import { AuthRequest } from '../types'

/**
 * Notification Controllers
 */

/**
 * Get user notifications with pagination
 * GET /api/notifications
 */
export async function getUserNotifications(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const userId = req.user?.id
    if (!userId) {
      return next(new Error('User not authenticated'))
    }

    const page = parseInt(req.query.page as string) || 1
    const limit = parseInt(req.query.limit as string) || 20

    const filters = {
      isRead: req.query.isRead === 'true' ? true : req.query.isRead === 'false' ? false : undefined,
      type: req.query.type as string | undefined,
    }

    const result = await notificationService.getUserNotifications(userId, page, limit, filters)

    return successResponse(
      res,
      result.data,
      'Notifications retrieved successfully',
      result.pagination
    )
  } catch (error) {
    return next(error)
  }
}

/**
 * Get notification by ID
 * GET /api/notifications/:id
 */
export async function getNotification(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const userId = req.user?.id
    if (!userId) {
      return next(new Error('User not authenticated'))
    }
    const id = parseInt(req.params.id)

    const notification = await notificationService.getNotificationById(id, userId)

    return successResponse(res, notification, 'Notification retrieved successfully')
  } catch (error) {
    return next(error)
  }
}

/**
 * Mark notification as read
 * PUT /api/notifications/:id/read
 */
export async function markAsRead(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const userId = req.user?.id
    if (!userId) {
      return next(new Error('User not authenticated'))
    }
    const id = parseInt(req.params.id)

    const notification = await notificationService.markNotificationAsRead(id, userId)

    return successResponse(res, notification, 'Notification marked as read')
  } catch (error) {
    return next(error)
  }
}

/**
 * Mark all notifications as read
 * POST /api/notifications/read-all
 */
export async function markAllAsRead(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const userId = req.user?.id
    if (!userId) {
      return next(new Error('User not authenticated'))
    }
    const type = req.body.type as string | undefined

    const result = await notificationService.markAllNotificationsAsRead(userId, type)

    return successResponse(
      res,
      { count: result.count },
      'All notifications marked as read'
    )
  } catch (error) {
    return next(error)
  }
}

/**
 * Delete notification
 * DELETE /api/notifications/:id
 */
export async function deleteNotification(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const userId = req.user?.id
    if (!userId) {
      return next(new Error('User not authenticated'))
    }
    const id = parseInt(req.params.id)

    const result = await notificationService.deleteNotification(id, userId)

    return successResponse(res, result, 'Notification deleted successfully')
  } catch (error) {
    return next(error)
  }
}

/**
 * Get unread notification count
 * GET /api/notifications/unread-count
 */
export async function getUnreadCount(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const userId = req.user?.id
    if (!userId) {
      return next(new Error('User not authenticated'))
    }
    const type = req.query.type as string | undefined

    const result = await notificationService.getUnreadCount(userId, type)

    return successResponse(res, result, 'Unread count retrieved successfully')
  } catch (error) {
    return next(error)
  }
}

/**
 * Generate system notifications (admin only)
 * POST /api/notifications/generate
 */
export async function generateNotifications(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const businessId = req.user?.businessId
    if (!businessId) {
      return next(new Error('User not authenticated'))
    }

    const result = await notificationService.generateAllNotifications(businessId)

    return successResponse(
      res,
      result,
      `Generated ${result.total} notifications`
    )
  } catch (error) {
    return next(error)
  }
}
