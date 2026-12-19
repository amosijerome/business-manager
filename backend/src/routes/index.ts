import { Router } from 'express'
import authRoutes from './auth.routes'
import rbacRoutes from './rbac.routes'
import businessRoutes from './business.routes'
import customerRoutes from './customer.routes'
import supplierRoutes from './supplier.routes'
import categoryRoutes from './category.routes'
import productRoutes from './product.routes'
import inventoryRoutes from './inventory.routes'
import purchaseRoutes from './purchase.routes'
import saleRoutes from './sale.routes'
import quotationRoutes from './quotation.routes'
import invoiceRoutes from './invoice.routes'
import paymentRoutes from './payment.routes'
import expenseRoutes from './expense.routes'
import financialRoutes from './financial.routes'
import hrRoutes from './hr.routes'
import reportsRoutes from './reports.routes'
import notificationRoutes from './notification.routes'
import settingsRoutes from './settings.routes'
import auditRoutes from './audit.routes'
import storefrontRoutes from './storefront.routes'
import platformRoutes from './platform.routes'
import cameraRoutes from './camera.routes'
import aiRoutes from './ai.routes'
import analyticsRoutes from './analytics.routes'
import { authenticate } from '@/middleware/auth'
import { requireBusinessModule } from '@/middleware/businessModule'
import { getBusinessModules } from '@/controllers/businessModule.controller'

const router = Router()

/**
 * API Routes
 */

// Health check is public and must precede the authenticated business router.
router.get('/health', (_req, res) => {
  res.json({
    success: true,
    message: 'API is healthy',
    timestamp: new Date().toISOString(),
  })
})

// Authentication routes
router.use('/auth', authRoutes)

// Platform administration uses a separate identity and permission set.
router.use('/platform', platformRoutes)

// Camera administration and recordings are scoped to the authenticated business.
router.use('/cameras', cameraRoutes)

// RBAC routes
router.use('/rbac', rbacRoutes)

// Customer storefront public registration routes must precede the authenticated business router.
router.use('/storefront', storefrontRoutes)

router.get('/business/modules', authenticate, getBusinessModules)

// Business and branch routes
router.use(businessRoutes)

// Customer routes
router.use('/customers', authenticate, requireBusinessModule('customers'), customerRoutes)

// Supplier routes
router.use('/suppliers', authenticate, requireBusinessModule('purchases'), supplierRoutes)

// Category routes
router.use('/categories', authenticate, requireBusinessModule('products'), categoryRoutes)

// Product routes
router.use('/products', authenticate, requireBusinessModule('products'), productRoutes)

// Inventory routes
router.use('/inventory', authenticate, requireBusinessModule('inventory'), inventoryRoutes)

// Purchase Order routes
router.use('/purchases', authenticate, requireBusinessModule('purchases'), purchaseRoutes)

// Sales routes
router.use('/sales', authenticate, requireBusinessModule('sales'), saleRoutes)

// Quotation routes
router.use('/quotations', authenticate, requireBusinessModule('sales'), quotationRoutes)

// Invoice routes
router.use('/invoices', authenticate, requireBusinessModule('finance'), invoiceRoutes)

// Payment routes
router.use('/payments', authenticate, requireBusinessModule('finance'), paymentRoutes)

// Expense routes
router.use('/expenses', authenticate, requireBusinessModule('finance'), expenseRoutes)

// Financial & Accounting routes
router.use('/financial', authenticate, requireBusinessModule('finance'), financialRoutes)

// HR routes
router.use('/hr', authenticate, requireBusinessModule('hr'), hrRoutes)

// Reports & Analytics routes
router.use('/reports', authenticate, requireBusinessModule('reports'), reportsRoutes)

// Notification routes
router.use('/notifications', notificationRoutes)

// System Settings routes
router.use('/settings', settingsRoutes)

// Read-only audit trail
router.use('/audit-logs', auditRoutes)

// AI Business Assistant
router.use('/ai', authenticate, aiRoutes)

// Analytics module
router.use('/analytics', authenticate, analyticsRoutes)

export default router
