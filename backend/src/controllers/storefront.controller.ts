import { NextFunction, Response } from 'express'
import { z } from 'zod'
import { AuthRequest } from '../types'
import { storefrontService } from '../services/storefront.service'

const registerSchema = z.object({
  businessId: z.number().int().positive(),
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(100),
  password: z.string().min(8).regex(/[A-Z]/).regex(/[a-z]/).regex(/[0-9]/),
  phone: z.string().trim().max(20).optional(),
  address: z.string().trim().max(1000).optional(),
})

const registerBusinessSchema = z.object({
  businessName: z.string().trim().min(2).max(200),
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(100),
  password: z.string().min(8).regex(/[A-Z]/).regex(/[a-z]/).regex(/[0-9]/),
  phone: z.string().trim().max(20).optional(),
  city: z.string().trim().max(100).optional(),
})

const orderSchema = z.object({
  items: z.array(z.object({
    productId: z.number().int().positive(),
    quantity: z.number().int().positive(),
  })).min(1).max(100),
  shippingAddress: z.string().trim().min(5).max(1000),
  notes: z.string().trim().max(1000).optional(),
})

const paymentSchema = z.object({
  reference: z.string().trim().min(4).max(100),
})

const verifySchema = z.object({
  approved: z.boolean(),
})

const requestPaymentSchema = z.object({
  paymentInstructions: z.string().trim().min(4).max(1000),
})

const getUser = (req: AuthRequest) => req.user

export class StorefrontController {
  async stores(_req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const stores = await storefrontService.getStores()
      return res.json({ success: true, message: 'Stores loaded', data: stores })
    } catch (error) {
      return next(error)
    }
  }

  async register(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const input = registerSchema.parse(req.body)
      const result = await storefrontService.registerCustomer(input)
      return res.status(201).json({ success: true, message: 'Customer account created', data: result })
    } catch (error) {
      return next(error)
    }
  }

  async registerBusiness(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const input = registerBusinessSchema.parse(req.body)
      const result = await storefrontService.registerBusinessOwner(input)
      return res.status(201).json({ success: true, message: 'Business created and owner signed in', data: result })
    } catch (error) {
      return next(error)
    }
  }

  async catalog(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const user = getUser(req)
      if (!user) return res.status(401).json({ success: false, message: 'Authentication required' })
      const branchId = user.branchId
      if (!branchId) return res.status(400).json({ success: false, message: 'A fulfillment branch is required to view the shop' })
      const products = await storefrontService.getCatalog(user.businessId, branchId)
      return res.json({ success: true, message: 'Store catalog loaded', data: products })
    } catch (error) {
      return next(error)
    }
  }

  async createOrder(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const user = getUser(req)
      if (!user) return res.status(401).json({ success: false, message: 'Authentication required' })
      const input = orderSchema.parse(req.body)
      const order = await storefrontService.createCustomerOrder(user.id, user.businessId, input)
      return res.status(201).json({ success: true, message: 'Order submitted to the seller', data: order })
    } catch (error) {
      return next(error)
    }
  }

  async customerOrders(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const user = getUser(req)
      if (!user) return res.status(401).json({ success: false, message: 'Authentication required' })
      const orders = await storefrontService.getCustomerOrders(user.id, user.businessId)
      return res.json({ success: true, message: 'Your orders loaded', data: orders })
    } catch (error) {
      return next(error)
    }
  }

  async sellerOrders(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const user = getUser(req)
      if (!user) return res.status(401).json({ success: false, message: 'Authentication required' })
      const orders = await storefrontService.getSellerOrders(user.businessId)
      return res.json({ success: true, message: 'Customer orders loaded', data: orders })
    } catch (error) {
      return next(error)
    }
  }

  async requestPayment(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const user = getUser(req)
      if (!user) return res.status(401).json({ success: false, message: 'Authentication required' })
      const { paymentInstructions } = requestPaymentSchema.parse(req.body)
      const order = await storefrontService.requestPayment(
        user.id,
        user.businessId,
        Number(req.params.orderId),
        paymentInstructions,
      )
      return res.json({ success: true, message: 'Payment is now enabled for this order', data: order })
    } catch (error) {
      return next(error)
    }
  }

  async submitPayment(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const user = getUser(req)
      if (!user) return res.status(401).json({ success: false, message: 'Authentication required' })
      const { reference } = paymentSchema.parse(req.body)
      const payment = await storefrontService.submitPayment(
        user.id,
        user.businessId,
        Number(req.params.orderId),
        reference,
      )
      return res.status(201).json({ success: true, message: 'Payment reference submitted for seller verification', data: payment })
    } catch (error) {
      return next(error)
    }
  }

  async verifyPayment(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const user = getUser(req)
      if (!user) return res.status(401).json({ success: false, message: 'Authentication required' })
      const { approved } = verifySchema.parse(req.body)
      const payment = await storefrontService.verifyPayment(
        user.businessId,
        Number(req.params.orderId),
        Number(req.params.paymentId),
        approved,
      )
      return res.json({ success: true, message: approved ? 'Payment verified' : 'Payment rejected', data: payment })
    } catch (error) {
      return next(error)
    }
  }

  async markDelivered(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const user = getUser(req)
      if (!user) return res.status(401).json({ success: false, message: 'Authentication required' })
      const order = await storefrontService.markDelivered(user.businessId, Number(req.params.orderId))
      return res.json({ success: true, message: 'Order marked delivered', data: order })
    } catch (error) {
      return next(error)
    }
  }

  async markShipped(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const user = getUser(req)
      if (!user) return res.status(401).json({ success: false, message: 'Authentication required' })
      const order = await storefrontService.markShipped(user.businessId, Number(req.params.orderId))
      return res.json({ success: true, message: 'Order marked shipped', data: order })
    } catch (error) {
      return next(error)
    }
  }

  async cancelOrder(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const user = getUser(req)
      if (!user) return res.status(401).json({ success: false, message: 'Authentication required' })
      const order = await storefrontService.cancelSellerOrder(user.id, user.businessId, Number(req.params.orderId))
      return res.json({ success: true, message: 'Order cancelled and reserved stock released', data: order })
    } catch (error) {
      return next(error)
    }
  }
}

export const storefrontController = new StorefrontController()
