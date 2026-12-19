import { Router } from 'express'
import { storefrontController } from '../controllers/storefront.controller'
import { authenticate, hasRole } from '../middleware/auth'
import { authLimiter } from '../middleware/rateLimiter'
import { requireBusinessModule } from '../middleware/businessModule'

const router = Router()
const customerAccess = hasRole('customer')
const sellerAccess = hasRole('super_admin', 'business_owner', 'business_manager', 'sales_officer')

router.get('/stores', storefrontController.stores)
router.post('/register', authLimiter, storefrontController.register)
router.post('/register-business', authLimiter, storefrontController.registerBusiness)

router.get('/catalog', authenticate, customerAccess, requireBusinessModule('storefront'), storefrontController.catalog)
router.get('/orders', authenticate, customerAccess, requireBusinessModule('storefront'), storefrontController.customerOrders)
router.post('/orders', authenticate, customerAccess, requireBusinessModule('storefront'), storefrontController.createOrder)
router.post('/orders/:orderId/payment', authenticate, customerAccess, requireBusinessModule('storefront'), storefrontController.submitPayment)

router.get('/seller/orders', authenticate, sellerAccess, requireBusinessModule('sales'), storefrontController.sellerOrders)
router.post('/seller/orders/:orderId/request-payment', authenticate, sellerAccess, requireBusinessModule('sales'), storefrontController.requestPayment)
router.post('/seller/orders/:orderId/payments/:paymentId/verify', authenticate, sellerAccess, requireBusinessModule('sales'), storefrontController.verifyPayment)
router.post('/seller/orders/:orderId/ship', authenticate, sellerAccess, requireBusinessModule('sales'), storefrontController.markShipped)
router.post('/seller/orders/:orderId/deliver', authenticate, sellerAccess, requireBusinessModule('sales'), storefrontController.markDelivered)
router.post('/seller/orders/:orderId/cancel', authenticate, sellerAccess, requireBusinessModule('sales'), storefrontController.cancelOrder)

export default router
