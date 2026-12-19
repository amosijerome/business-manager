import { z } from 'zod'

/**
 * Validation schemas for Notification management
 */

// Get notifications schema
export const getNotificationsSchema = z.object({
  query: z.object({
    page: z.string().regex(/^\d+$/).optional().default('1'),
    limit: z.string().regex(/^\d+$/).optional().default('20'),
    isRead: z.enum(['true', 'false']).optional(),
    type: z.string().optional(),
  }),
})

// Get notification by ID schema
export const getNotificationSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'Invalid notification ID'),
  }),
})

// Mark notification as read schema
export const markAsReadSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'Invalid notification ID'),
  }),
})

// Mark all as read schema
export const markAllAsReadSchema = z.object({
  body: z.object({
    type: z.string().optional(),
  }),
})

// Delete notification schema
export const deleteNotificationSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'Invalid notification ID'),
  }),
})

// Get unread count schema (no params needed, uses authenticated user)
export const getUnreadCountSchema = z.object({
  query: z.object({
    type: z.string().optional(),
  }),
})
