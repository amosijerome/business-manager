import { Request, Response, NextFunction } from 'express'
import { Prisma } from '@prisma/client'
import { ZodError } from 'zod'
import multer from 'multer'
import { logger } from '@/utils/logger'
import { sendError, sendValidationError } from '@/utils/response'

/**
 * Global error handler middleware
 */
export const errorHandler = (
  error: Error,
  req: Request,
  res: Response,
  _next: NextFunction
) => {
  logger.error('Error occurred:', {
    message: error.message,
    stack: error.stack,
    path: req.path,
    method: req.method,
  })

  // Zod validation errors
  if (error instanceof ZodError) {
    const errors = error.errors.map((err) => `${err.path.join('.')}: ${err.message}`)
    return sendValidationError(res, errors)
  }

  if (error instanceof multer.MulterError) {
    const statusCode = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400
    return sendError(res, error.message, statusCode)
  }

  // Prisma errors
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    switch (error.code) {
      case 'P2002':
        return sendError(res, 'A record with this value already exists', 409)
      case 'P2025':
        return sendError(res, 'Record not found', 404)
      case 'P2003':
        return sendError(res, 'Foreign key constraint failed', 400)
      default:
        return sendError(res, 'Database operation failed', 500)
    }
  }

  // JWT errors
  if (error.name === 'JsonWebTokenError') {
    return sendError(res, 'Invalid token', 401)
  }

  if (error.name === 'TokenExpiredError') {
    return sendError(res, 'Token expired', 401)
  }

  // Default error response
  type ErrorWithStatus = Error & { statusCode?: number }
  const statusCode = (error as ErrorWithStatus).statusCode ?? 500
  const message = process.env.NODE_ENV === 'production'
    ? 'Internal server error'
    : error.message

  return sendError(res, message, statusCode)
}

/**
 * 404 Not Found handler
 */
export const notFoundHandler = (req: Request, res: Response) => {
  return sendError(res, `Route ${req.method} ${req.path} not found`, 404)
}
