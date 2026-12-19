import { Response, NextFunction } from 'express'
import * as purchaseService from '../services/purchase.service'
import { successResponse } from '../utils/response'
import { AuthRequest } from '../types'

/**
 * Purchase Order Controllers
 */

/**
 * Create a new purchase order
 * POST /api/purchases
 */
export async function createPurchaseOrder(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const businessId = req.user?.businessId
    const branchId = req.user?.branchId
    const userId = req.user?.id

    if (!businessId || !branchId || !userId) {
      return next(new Error('User not authenticated'))
    }

    const purchaseOrder = await purchaseService.createPurchaseOrder(
      businessId,
      branchId,
      userId,
      req.body
    )

    return successResponse(res, purchaseOrder, 'Purchase order created successfully', 201)
  } catch (error) {
    return next(error)
  }
}

/**
 * Create a new purchase requisition
 * POST /api/purchases/requisitions
 */
export async function createPurchaseRequisition(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const businessId = req.user?.businessId
    const branchId = req.user?.branchId
    const userId = req.user?.id

    if (!businessId || !branchId || !userId) {
      return next(new Error('User not authenticated'))
    }

    const requisition = await purchaseService.createPurchaseRequisition(
      businessId,
      branchId,
      userId,
      req.body
    )

    return successResponse(res, requisition, 'Purchase requisition created successfully', 201)
  } catch (error) {
    return next(error)
  }
}

/**
 * List purchase requisitions
 * GET /api/purchases/requisitions
 */
export async function listPurchaseRequisitions(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const businessId = req.user?.businessId
    if (!businessId) {
      return next(new Error('User not authenticated'))
    }

    const branchId = req.user?.branchId
    const page = parseInt(req.query.page as string) || 1
    const limit = parseInt(req.query.limit as string) || 10

    const result = await purchaseService.listPurchaseRequisitions(businessId, branchId, page, limit, {
      status: req.query.status as string | undefined,
      search: req.query.search as string | undefined,
    })

    return successResponse(res, result.data, 'Purchase requisitions retrieved successfully', result.pagination)
  } catch (error) {
    return next(error)
  }
}

/**
 * Get purchase requisition by ID
 * GET /api/purchases/requisitions/:id
 */
export async function getPurchaseRequisition(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const businessId = req.user?.businessId
    if (!businessId) {
      return next(new Error('User not authenticated'))
    }

    const id = parseInt(req.params.id)
    const requisition = await purchaseService.getPurchaseRequisitionById(id, businessId)

    return successResponse(res, requisition, 'Purchase requisition retrieved successfully')
  } catch (error) {
    return next(error)
  }
}

/**
 * Approve purchase requisition
 * POST /api/purchases/requisitions/:id/approve
 */
export async function approvePurchaseRequisition(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const businessId = req.user?.businessId
    const userId = req.user?.id
    if (!businessId || !userId) {
      return next(new Error('User not authenticated'))
    }

    const id = parseInt(req.params.id)
    const requisition = await purchaseService.approvePurchaseRequisition(
      id,
      businessId,
      userId,
      req.body?.notes
    )

    return successResponse(res, requisition, 'Purchase requisition approved successfully')
  } catch (error) {
    return next(error)
  }
}

/**
 * Reject purchase requisition
 * POST /api/purchases/requisitions/:id/reject
 */
export async function rejectPurchaseRequisition(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const businessId = req.user?.businessId
    const userId = req.user?.id
    if (!businessId || !userId) {
      return next(new Error('User not authenticated'))
    }

    const id = parseInt(req.params.id)
    const requisition = await purchaseService.rejectPurchaseRequisition(
      id,
      businessId,
      userId,
      req.body?.reason
    )

    return successResponse(res, requisition, 'Purchase requisition rejected successfully')
  } catch (error) {
    return next(error)
  }
}

/**
 * Create a supplier quote for a requisition
 * POST /api/purchases/requisitions/:id/quotes
 */
export async function createSupplierQuote(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const businessId = req.user?.businessId
    const branchId = req.user?.branchId
    if (!businessId || !branchId) {
      return next(new Error('User not authenticated'))
    }

    const requisitionId = parseInt(req.params.id)
    const supplierId = parseInt(req.body.supplierId)

    const quote = await purchaseService.createSupplierQuote(
      businessId,
      branchId,
      requisitionId,
      supplierId,
      req.body
    )

    return successResponse(res, quote, 'Supplier quote submitted successfully', 201)
  } catch (error) {
    return next(error)
  }
}

/**
 * Compare supplier quotes for a requisition
 * GET /api/purchases/requisitions/:id/quotes/compare
 */
export async function compareSupplierQuotes(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const businessId = req.user?.businessId
    if (!businessId) {
      return next(new Error('User not authenticated'))
    }

    const requisitionId = parseInt(req.params.id)
    const comparison = await purchaseService.compareSupplierQuotes(requisitionId, businessId)

    return successResponse(res, comparison, 'Supplier quote comparison retrieved successfully')
  } catch (error) {
    return next(error)
  }
}

/**
 * Get purchase order by ID
 * GET /api/purchases/:id
 */
export async function getPurchaseOrder(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const businessId = req.user?.businessId
    if (!businessId) {
      return next(new Error('User not authenticated'))
    }
    const id = parseInt(req.params.id)

    const purchaseOrder = await purchaseService.getPurchaseOrderById(id, businessId)

    return successResponse(res, purchaseOrder, 'Purchase order retrieved successfully')
  } catch (error) {
    return next(error)
  }
}

/**
 * List purchase orders with pagination and filters
 * GET /api/purchases
 */
export async function listPurchaseOrders(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const businessId = req.user?.businessId
    if (!businessId) {
      return next(new Error('User not authenticated'))
    }
    const branchId = req.user?.branchId

    const page = parseInt(req.query.page as string) || 1
    const limit = parseInt(req.query.limit as string) || 10

    const filters = {
      supplierId: req.query.supplierId ? parseInt(req.query.supplierId as string) : undefined,
      status: req.query.status as string | undefined,
      search: req.query.search as string | undefined,
    }

    const result = await purchaseService.listPurchaseOrders(
      businessId,
      branchId,
      page,
      limit,
      filters
    )

    return successResponse(res, result.data, 'Purchase orders retrieved successfully', result.pagination)
  } catch (error) {
    return next(error)
  }
}

/**
 * Update purchase order
 * PUT /api/purchases/:id
 */
export async function updatePurchaseOrder(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const businessId = req.user?.businessId
    if (!businessId) {
      return next(new Error('User not authenticated'))
    }
    const id = parseInt(req.params.id)

    const purchaseOrder = await purchaseService.updatePurchaseOrder(id, businessId, req.body)

    return successResponse(res, purchaseOrder, 'Purchase order updated successfully')
  } catch (error) {
    return next(error)
  }
}

/**
 * Send purchase order to supplier
 * POST /api/purchases/:id/send
 */
export async function sendPurchaseOrder(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const businessId = req.user?.businessId
    if (!businessId) {
      return next(new Error('User not authenticated'))
    }
    const id = parseInt(req.params.id)

    const purchaseOrder = await purchaseService.sendPurchaseOrder(id, businessId)

    return successResponse(res, purchaseOrder, 'Purchase order sent successfully')
  } catch (error) {
    return next(error)
  }
}

/**
 * Receive purchase order items
 * POST /api/purchases/:id/receive
 */
export async function receivePurchaseOrder(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const businessId = req.user?.businessId
    const branchId = req.user?.branchId
    const userId = req.user?.id
    const id = parseInt(req.params.id)

    if (!businessId || !branchId || !userId) {
      return next(new Error('User not authenticated'))
    }

    const purchaseOrder = await purchaseService.receivePurchaseOrder(
      id,
      businessId,
      branchId,
      userId,
      req.body
    )

    return successResponse(res, purchaseOrder, 'Purchase order received successfully')
  } catch (error) {
    return next(error)
  }
}

/**
 * Approve purchase order
 * POST /api/purchases/:id/approve
 */
export async function approvePurchaseOrder(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const businessId = req.user?.businessId
    const userId = req.user?.id
    if (!businessId || !userId) {
      return next(new Error('User not authenticated'))
    }
    const id = parseInt(req.params.id)

    const purchaseOrder = await purchaseService.approvePurchaseOrder(
      id,
      businessId,
      userId,
      req.body?.notes
    )

    return successResponse(res, purchaseOrder, 'Purchase order approved successfully')
  } catch (error) {
    return next(error)
  }
}

/**
 * Reject purchase order
 * POST /api/purchases/:id/reject
 */
export async function rejectPurchaseOrder(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const businessId = req.user?.businessId
    const userId = req.user?.id
    if (!businessId || !userId) {
      return next(new Error('User not authenticated'))
    }
    const id = parseInt(req.params.id)

    const purchaseOrder = await purchaseService.rejectPurchaseOrder(
      id,
      businessId,
      userId,
      req.body?.reason
    )

    return successResponse(res, purchaseOrder, 'Purchase order rejected successfully')
  } catch (error) {
    return next(error)
  }
}

/**
 * Cancel purchase order
 * POST /api/purchases/:id/cancel
 */
export async function cancelPurchaseOrder(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const businessId = req.user?.businessId
    if (!businessId) {
      return next(new Error('User not authenticated'))
    }
    const id = parseInt(req.params.id)

    const purchaseOrder = await purchaseService.cancelPurchaseOrder(id, businessId)

    return successResponse(res, purchaseOrder, 'Purchase order cancelled successfully')
  } catch (error) {
    return next(error)
  }
}

/**
 * Delete purchase order (only draft)
 * DELETE /api/purchases/:id
 */
export async function deletePurchaseOrder(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const businessId = req.user?.businessId
    if (!businessId) {
      return next(new Error('User not authenticated'))
    }
    const id = parseInt(req.params.id)

    const result = await purchaseService.deletePurchaseOrder(id, businessId)

    return successResponse(res, result, 'Purchase order deleted successfully')
  } catch (error) {
    return next(error)
  }
}
