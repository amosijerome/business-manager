import { Response, NextFunction } from 'express';
import { AuthRequest } from '../types';
import prisma from '../config/database';
import { successResponse } from '../utils/response';

const ALLOWED_TYPES = ['in', 'out', 'adjustment'] as const;
type MovementType = (typeof ALLOWED_TYPES)[number];

/**
 * POST /api/inventory/movements
 * Records a stock movement (in | out | adjustment) for a product.
 * Body: { productId, branchId, type, quantity, note? }
 */
export const recordStockMovement = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const businessId = req.user!.businessId;
    const userId = req.user!.id;
    const { productId, branchId, type, quantity, note } = req.body as {
      productId: number;
      branchId: number;
      type: string;
      quantity: number;
      note?: string;
    };

    if (!productId || !branchId || !type || quantity == null) {
      res.status(400).json({
        success: false,
        message: 'productId, branchId, type, and quantity are required.',
      });
      return;
    }

    if (!ALLOWED_TYPES.includes(type as MovementType)) {
      res.status(400).json({
        success: false,
        message: `type must be one of: ${ALLOWED_TYPES.join(', ')}.`,
      });
      return;
    }

    if (!Number.isInteger(quantity) || quantity <= 0) {
      res.status(400).json({
        success: false,
        message: 'quantity must be a positive integer.',
      });
      return;
    }

    // Fetch the product to get its current stock and verify ownership
    const product = await prisma.product.findFirst({
      where: { id: Number(productId), businessId },
    });

    if (!product) {
      res.status(404).json({ success: false, message: 'Product not found.' });
      return;
    }

    const previousStock = product.currentStock;
    let newStock: number;

    if (type === 'in') {
      newStock = previousStock + quantity;
    } else if (type === 'out') {
      newStock = previousStock - quantity;
    } else {
      // adjustment: treat quantity as absolute new value
      newStock = quantity;
    }

    // Create movement and update product stock in a transaction
    const [movement] = await prisma.$transaction([
      prisma.stockMovement.create({
        data: {
          businessId,
          branchId: Number(branchId),
          productId: Number(productId),
          movementType: type as MovementType,
          quantity,
          previousStock,
          newStock,
          notes: note ?? null,
          createdBy: userId,
        },
      }),
      prisma.product.update({
        where: { id: Number(productId) },
        data: { currentStock: newStock },
      }),
    ]);

    successResponse(res, movement, 'Stock movement recorded successfully', undefined, 201);
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/inventory/low-stock
 * Returns products whose currentStock is below their reorderLevel (or < 10 when
 * reorderLevel is 0), along with a suggestedReorder quantity.
 */
export const getLowStock = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const businessId = req.user!.businessId;
    const DEFAULT_MIN = 10;
    const DEFAULT_MAX = 20;

    const products = await prisma.product.findMany({
      where: { businessId, status: 'active' },
      select: {
        id: true,
        productCode: true,
        name: true,
        currentStock: true,
        reorderLevel: true,
        unit: true,
      },
    });

    const lowStock = products
      .filter((p) => {
        const minStock = p.reorderLevel > 0 ? p.reorderLevel : DEFAULT_MIN;
        return p.currentStock < minStock;
      })
      .map((p) => {
        const minStock = p.reorderLevel > 0 ? p.reorderLevel : DEFAULT_MIN;
        const suggestedReorder = Math.max(0, DEFAULT_MAX - p.currentStock);
        return {
          id: p.id,
          productCode: p.productCode,
          name: p.name,
          currentStock: p.currentStock,
          minStock,
          suggestedReorder,
          unit: p.unit,
        };
      });

    successResponse(res, lowStock, 'Low-stock products retrieved successfully');
  } catch (error) {
    next(error);
  }
};
