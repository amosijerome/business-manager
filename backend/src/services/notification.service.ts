import prisma from '../config/database'
import { Prisma } from '@prisma/client'

/**
 * Notification Service
 * Handles notification generation, delivery, and management
 */

export type NotificationType =
  | 'low_stock'
  | 'out_of_stock'
  | 'invoice_overdue'
  | 'invoice_due_soon'
  | 'expense_pending'
  | 'leave_request'
  | 'purchase_order'
  | 'payment_received'
  | 'order_status'
  | 'system'
  | 'general'

interface CreateNotificationData {
  userId?: number
  type: NotificationType
  title: string
  message: string
  data?: any
}

/**
 * Create a new notification
 */
export async function createNotification(data: CreateNotificationData) {
  const notification = await prisma.notification.create({
    data: {
      userId: data.userId || null,
      type: data.type,
      title: data.title,
      message: data.message,
      data: data.data || null,
      isRead: false,
    },
  })

  return notification
}

/**
 * Create multiple notifications in bulk
 */
export async function createBulkNotifications(notifications: CreateNotificationData[]) {
  const created = await prisma.notification.createMany({
    data: notifications.map((n) => ({
      userId: n.userId || null,
      type: n.type,
      title: n.title,
      message: n.message,
      data: n.data || null,
      isRead: false,
    })),
  })

  return created
}

/**
 * Get user notifications with pagination
 */
export async function getUserNotifications(
  userId: number,
  page: number,
  limit: number,
  filters: {
    isRead?: boolean
    type?: string
  }
) {
  const skip = (page - 1) * limit

  const where: Prisma.NotificationWhereInput = {
    userId,
    ...(filters.isRead !== undefined && { isRead: filters.isRead }),
    ...(filters.type && { type: filters.type }),
  }

  const [notifications, total] = await Promise.all([
    prisma.notification.findMany({
      where,
      orderBy: {
        createdAt: 'desc',
      },
      skip,
      take: limit,
    }),
    prisma.notification.count({ where }),
  ])

  return {
    data: notifications,
    pagination: {
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    },
  }
}

/**
 * Get notification by ID
 */
export async function getNotificationById(id: number, userId: number) {
  const notification = await prisma.notification.findFirst({
    where: {
      id,
      userId,
    },
  })

  if (!notification) {
    throw new Error('Notification not found')
  }

  return notification
}

/**
 * Mark notification as read
 */
export async function markNotificationAsRead(id: number, userId: number) {
  const notification = await prisma.notification.findFirst({
    where: {
      id,
      userId,
    },
  })

  if (!notification) {
    throw new Error('Notification not found')
  }

  const updated = await prisma.notification.update({
    where: { id },
    data: { isRead: true },
  })

  return updated
}

/**
 * Mark all notifications as read
 */
export async function markAllNotificationsAsRead(userId: number, type?: string) {
  const where: Prisma.NotificationWhereInput = {
    userId,
    isRead: false,
    ...(type && { type }),
  }

  const result = await prisma.notification.updateMany({
    where,
    data: { isRead: true },
  })

  return result
}

/**
 * Delete notification
 */
export async function deleteNotification(id: number, userId: number) {
  const notification = await prisma.notification.findFirst({
    where: {
      id,
      userId,
    },
  })

  if (!notification) {
    throw new Error('Notification not found')
  }

  await prisma.notification.delete({
    where: { id },
  })

  return { message: 'Notification deleted successfully' }
}

/**
 * Get unread notification count
 */
export async function getUnreadCount(userId: number, type?: string) {
  const where: Prisma.NotificationWhereInput = {
    userId,
    isRead: false,
    ...(type && { type }),
  }

  const count = await prisma.notification.count({ where })

  return { count, type: type || 'all' }
}

/**
 * Delete old read notifications (cleanup)
 */
export async function deleteOldNotifications(daysOld: number = 30) {
  const cutoffDate = new Date()
  cutoffDate.setDate(cutoffDate.getDate() - daysOld)

  const result = await prisma.notification.deleteMany({
    where: {
      isRead: true,
      createdAt: {
        lt: cutoffDate,
      },
    },
  })

  return result
}

// ==============================================
// NOTIFICATION GENERATORS
// ==============================================

/**
 * Generate low stock notifications
 */
export async function generateLowStockNotifications(businessId: number) {
  // Get products with low stock
  const lowStockProducts = await prisma.product.findMany({
    where: {
      businessId,
      status: 'active',
    },
    include: {
      inventory: true,
    },
  })

  const notifications: CreateNotificationData[] = []

  // Get users with inventory_view permission
  const inventoryUsers = await prisma.user.findMany({
    where: {
      businessId,
      status: 'active',
      userRoles: {
        some: {
          role: {
            rolePermissions: {
              some: {
                permission: {
                  module: 'inventory',
                  action: 'view',
                },
              },
            },
          },
        },
      },
    },
    select: { id: true },
  })

  for (const product of lowStockProducts) {
    const totalStock = product.inventory.reduce((sum, inv) => sum + inv.quantity, 0)

    if (totalStock === 0) {
      // Out of stock
      for (const user of inventoryUsers) {
        notifications.push({
          userId: user.id,
          type: 'out_of_stock',
          title: 'Product Out of Stock',
          message: `${product.name} (${product.sku}) is completely out of stock`,
          data: {
            productId: product.id,
            productName: product.name,
            sku: product.sku,
            currentStock: 0,
          },
        })
      }
    } else if (totalStock <= product.reorderLevel) {
      // Low stock
      for (const user of inventoryUsers) {
        notifications.push({
          userId: user.id,
          type: 'low_stock',
          title: 'Low Stock Alert',
          message: `${product.name} (${product.sku}) is running low. Current: ${totalStock}, Reorder Level: ${product.reorderLevel}`,
          data: {
            productId: product.id,
            productName: product.name,
            sku: product.sku,
            currentStock: totalStock,
            reorderLevel: product.reorderLevel,
          },
        })
      }
    }
  }

  if (notifications.length > 0) {
    await createBulkNotifications(notifications)
  }

  return { created: notifications.length }
}

/**
 * Generate overdue invoice notifications
 */
export async function generateOverdueInvoiceNotifications(businessId: number) {
  const today = new Date()
  today.setHours(0, 0, 0, 0)

  // Get overdue invoices
  const overdueInvoices = await prisma.invoice.findMany({
    where: {
      businessId,
      dueDate: {
        lt: today,
      },
      status: {
        in: ['sent', 'partial'],
      },
    },
    include: {
      customer: true,
    },
  })

  if (overdueInvoices.length === 0) {
    return { created: 0 }
  }

  // Get users with invoice_view permission
  const invoiceUsers = await prisma.user.findMany({
    where: {
      businessId,
      status: 'active',
      userRoles: {
        some: {
          role: {
            rolePermissions: {
              some: {
                permission: {
                  module: 'invoices',
                  action: 'view',
                },
              },
            },
          },
        },
      },
    },
    select: { id: true },
  })

  const notifications: CreateNotificationData[] = []

  for (const invoice of overdueInvoices) {
    const daysOverdue = Math.floor((today.getTime() - invoice.dueDate.getTime()) / (1000 * 60 * 60 * 24))

    for (const user of invoiceUsers) {
      notifications.push({
        userId: user.id,
        type: 'invoice_overdue',
        title: 'Overdue Invoice',
        message: `Invoice ${invoice.invoiceNumber} for ${invoice.customer.fullName} is ${daysOverdue} day(s) overdue. Balance: $${invoice.balance}`,
        data: {
          invoiceId: invoice.id,
          invoiceNumber: invoice.invoiceNumber,
          customerId: invoice.customerId,
          customerName: invoice.customer.fullName,
          balance: invoice.balance.toString(),
          daysOverdue,
        },
      })
    }
  }

  if (notifications.length > 0) {
    await createBulkNotifications(notifications)
  }

  return { created: notifications.length }
}

/**
 * Generate due soon invoice notifications (3 days before due date)
 */
export async function generateDueSoonInvoiceNotifications(businessId: number) {
  const today = new Date()
  today.setHours(0, 0, 0, 0)

  const threeDaysFromNow = new Date(today)
  threeDaysFromNow.setDate(threeDaysFromNow.getDate() + 3)

  // Get invoices due in 3 days
  const dueSoonInvoices = await prisma.invoice.findMany({
    where: {
      businessId,
      dueDate: {
        gte: today,
        lte: threeDaysFromNow,
      },
      status: {
        in: ['sent', 'partial'],
      },
    },
    include: {
      customer: true,
    },
  })

  if (dueSoonInvoices.length === 0) {
    return { created: 0 }
  }

  // Get users with invoice_view permission
  const invoiceUsers = await prisma.user.findMany({
    where: {
      businessId,
      status: 'active',
      userRoles: {
        some: {
          role: {
            rolePermissions: {
              some: {
                permission: {
                  module: 'invoices',
                  action: 'view',
                },
              },
            },
          },
        },
      },
    },
    select: { id: true },
  })

  const notifications: CreateNotificationData[] = []

  for (const invoice of dueSoonInvoices) {
    const daysUntilDue = Math.ceil((invoice.dueDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24))

    for (const user of invoiceUsers) {
      notifications.push({
        userId: user.id,
        type: 'invoice_due_soon',
        title: 'Invoice Due Soon',
        message: `Invoice ${invoice.invoiceNumber} for ${invoice.customer.fullName} is due in ${daysUntilDue} day(s). Balance: $${invoice.balance}`,
        data: {
          invoiceId: invoice.id,
          invoiceNumber: invoice.invoiceNumber,
          customerId: invoice.customerId,
          customerName: invoice.customer.fullName,
          balance: invoice.balance.toString(),
          daysUntilDue,
        },
      })
    }
  }

  if (notifications.length > 0) {
    await createBulkNotifications(notifications)
  }

  return { created: notifications.length }
}

/**
 * Generate pending expense approval notifications
 */
export async function generatePendingExpenseNotifications(businessId: number) {
  // Get pending expenses
  const pendingExpenses = await prisma.expense.findMany({
    where: {
      businessId,
      approvalStatus: 'pending',
    },
    include: {
      user: {
        select: {
          id: true,
          fullName: true,
        },
      },
      category: true,
    },
  })

  if (pendingExpenses.length === 0) {
    return { created: 0 }
  }

  // Get users with expense_approve permission
  const approverUsers = await prisma.user.findMany({
    where: {
      businessId,
      status: 'active',
      userRoles: {
        some: {
          role: {
            rolePermissions: {
              some: {
                permission: {
                  module: 'expenses',
                  action: 'approve',
                },
              },
            },
          },
        },
      },
    },
    select: { id: true },
  })

  const notifications: CreateNotificationData[] = []

  for (const expense of pendingExpenses) {
    for (const user of approverUsers) {
      notifications.push({
        userId: user.id,
        type: 'expense_pending',
        title: 'Expense Awaiting Approval',
        message: `Expense ${expense.expenseNumber} from ${expense.user.fullName} for $${expense.amount} requires approval`,
        data: {
          expenseId: expense.id,
          expenseNumber: expense.expenseNumber,
          submittedBy: expense.user.fullName,
          amount: expense.amount.toString(),
          category: expense.category.name,
        },
      })
    }
  }

  if (notifications.length > 0) {
    await createBulkNotifications(notifications)
  }

  return { created: notifications.length }
}

/**
 * Generate pending leave request notifications
 */
export async function generatePendingLeaveNotifications(businessId: number) {
  // Get pending leave requests
  const pendingLeaves = await prisma.leaveRequest.findMany({
    where: {
      employee: {
        businessId,
      },
      status: 'pending',
    },
    include: {
      employee: {
        select: {
          id: true,
          fullName: true,
          businessId: true,
        },
      },
    },
  })

  if (pendingLeaves.length === 0) {
    return { created: 0 }
  }

  // Get users with leave_approve permission
  const approverUsers = await prisma.user.findMany({
    where: {
      businessId,
      status: 'active',
      userRoles: {
        some: {
          role: {
            rolePermissions: {
              some: {
                permission: {
                  module: 'leave',
                  action: 'approve',
                },
              },
            },
          },
        },
      },
    },
    select: { id: true },
  })

  const notifications: CreateNotificationData[] = []

  for (const leave of pendingLeaves) {
    for (const user of approverUsers) {
      notifications.push({
        userId: user.id,
        type: 'leave_request',
        title: 'Leave Request Pending',
        message: `${leave.employee.fullName} has requested ${leave.leaveType} leave from ${leave.startDate.toLocaleDateString()} to ${leave.endDate.toLocaleDateString()} (${leave.days} days)`,
        data: {
          leaveId: leave.id,
          employeeId: leave.employeeId,
          employeeName: leave.employee.fullName,
          leaveType: leave.leaveType,
          startDate: leave.startDate.toISOString(),
          endDate: leave.endDate.toISOString(),
          days: leave.days,
        },
      })
    }
  }

  if (notifications.length > 0) {
    await createBulkNotifications(notifications)
  }

  return { created: notifications.length }
}

/**
 * Send notification to specific user
 */
export async function sendNotificationToUser(
  userId: number,
  type: NotificationType,
  title: string,
  message: string,
  data?: any
) {
  return createNotification({
    userId,
    type,
    title,
    message,
    data,
  })
}

/**
 * Send notification to multiple users
 */
export async function sendNotificationToUsers(
  userIds: number[],
  type: NotificationType,
  title: string,
  message: string,
  data?: any
) {
  const notifications = userIds.map((userId) => ({
    userId,
    type,
    title,
    message,
    data,
  }))

  return createBulkNotifications(notifications)
}

/**
 * Generate all system notifications (called by cron or scheduler)
 */
export async function generateAllNotifications(businessId: number) {
  const results = await Promise.allSettled([
    generateLowStockNotifications(businessId),
    generateOverdueInvoiceNotifications(businessId),
    generateDueSoonInvoiceNotifications(businessId),
    generatePendingExpenseNotifications(businessId),
    generatePendingLeaveNotifications(businessId),
  ])

  const summary = {
    lowStock: results[0].status === 'fulfilled' ? results[0].value.created : 0,
    overdueInvoices: results[1].status === 'fulfilled' ? results[1].value.created : 0,
    dueSoonInvoices: results[2].status === 'fulfilled' ? results[2].value.created : 0,
    pendingExpenses: results[3].status === 'fulfilled' ? results[3].value.created : 0,
    pendingLeaves: results[4].status === 'fulfilled' ? results[4].value.created : 0,
    total: 0,
  }

  summary.total =
    summary.lowStock +
    summary.overdueInvoices +
    summary.dueSoonInvoices +
    summary.pendingExpenses +
    summary.pendingLeaves

  return summary
}
