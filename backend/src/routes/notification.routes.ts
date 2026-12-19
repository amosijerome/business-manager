import { Router } from 'express'
import * as notificationController from '../controllers/notification.controller'
import { authenticate, requirePermission } from '../middleware/auth'
import { validate } from '../middleware/validate'
import {
  getNotificationsSchema,
  getNotificationSchema,
  markAsReadSchema,
  markAllAsReadSchema,
  deleteNotificationSchema,
  getUnreadCountSchema,
} from '../validators/notification.validator'

const router = Router()

/**
 * All routes require authentication
 */
router.use(authenticate)

/**
 * @route   GET /api/notifications/unread-count
 * @desc    Get unread notification count
 * @access  Private
 * @note    Must be before /:id route to avoid conflict
 */
router.get(
  '/unread-count',
  validate(getUnreadCountSchema),
  notificationController.getUnreadCount
)

/**
 * @route   GET /api/notifications
 * @desc    Get user notifications with pagination
 * @access  Private
 */
router.get(
  '/',
  validate(getNotificationsSchema),
  notificationController.getUserNotifications
)

/**
 * @route   GET /api/notifications/:id
 * @desc    Get notification by ID
 * @access  Private
 */
router.get(
  '/:id',
  validate(getNotificationSchema),
  notificationController.getNotification
)

/**
 * @route   PUT /api/notifications/:id/read
 * @desc    Mark notification as read
 * @access  Private
 */
router.put(
  '/:id/read',
  validate(markAsReadSchema),
  notificationController.markAsRead
)

/**
 * @route   POST /api/notifications/read-all
 * @desc    Mark all notifications as read
 * @access  Private
 */
router.post(
  '/read-all',
  validate(markAllAsReadSchema),
  notificationController.markAllAsRead
)

/**
 * @route   DELETE /api/notifications/:id
 * @desc    Delete notification
 * @access  Private
 */
router.delete(
  '/:id',
  validate(deleteNotificationSchema),
  notificationController.deleteNotification
)

/**
 * @route   POST /api/notifications/generate
 * @desc    Generate system notifications (admin only)
 * @access  Private - Requires 'notifications_generate' permission
 */
router.post(
  '/generate',
  requirePermission('notifications', 'generate'),
  notificationController.generateNotifications
)

export default router
