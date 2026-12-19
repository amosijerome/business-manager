import { Response } from 'express'
import { ApiResponse } from '@/types'

export type PaginationMeta = {
  page: number
  limit: number
  total: number
  totalPages?: number
  pages?: number
}

/**
 * Send success response
 */
export const sendSuccess = <T>(
  res: Response,
  data: T,
  message: string = 'Success',
  statusCode: number = 200
): Response => {
  const response: ApiResponse<T> = {
    success: true,
    message,
    data,
  }
  return res.status(statusCode).json(response)
}

/**
 * Send error response
 */
export const sendError = (
  res: Response,
  message: string = 'Error occurred',
  statusCode: number = 500,
  errors?: string[]
): Response => {
  const response: ApiResponse = {
    success: false,
    message,
    errors,
  }
  return res.status(statusCode).json(response)
}

/**
 * Send validation error response
 */
export const sendValidationError = (
  res: Response,
  errors: string[]
): Response => {
  return sendError(res, 'Validation failed', 422, errors)
}

/**
 * Send unauthorized response
 */
export const sendUnauthorized = (
  res: Response,
  message: string = 'Unauthorized'
): Response => {
  return sendError(res, message, 401)
}

/**
 * Send forbidden response
 */
export const sendForbidden = (
  res: Response,
  message: string = 'Forbidden - Insufficient permissions'
): Response => {
  return sendError(res, message, 403)
}

/**
 * Send not found response
 */
export const sendNotFound = (
  res: Response,
  message: string = 'Resource not found'
): Response => {
  return sendError(res, message, 404)
}

/**
 * Send created response
 */
export const sendCreated = <T>(
  res: Response,
  data: T,
  message: string = 'Resource created successfully'
): Response => {
  return sendSuccess(res, data, message, 201)
}

/**
 * Send success response with pagination
 */
export function successResponse<T>(
  dataOrRes: T | Response,
  messageOrData?: string | T,
  paginationOrMessage?: PaginationMeta | string,
  paginationOrStatusCode?: PaginationMeta | number,
  maybePaginationOrStatusCode?: PaginationMeta | number
): Response | { success: true; message: string; data: T; pagination?: PaginationMeta } {
  const isResCall =
    !!dataOrRes &&
    typeof dataOrRes === 'object' &&
    'status' in dataOrRes &&
    'json' in dataOrRes

  if (!isResCall) {
    const data = dataOrRes as T
    const message = (messageOrData as string | undefined) ?? 'Success'
    const pagination = typeof paginationOrMessage === 'object' ? paginationOrMessage : undefined
    const response: { success: true; message: string; data: T; pagination?: PaginationMeta } = {
      success: true,
      message,
      data,
    }
    if (pagination) response.pagination = pagination
    return response
  }

  const res = dataOrRes as Response
  const data = messageOrData as T
  const message = (paginationOrMessage as string | undefined) ?? 'Success'
  let pagination: PaginationMeta | undefined
  let statusCode = 200

  if (typeof paginationOrStatusCode === 'number') {
    statusCode = paginationOrStatusCode
    if (maybePaginationOrStatusCode && typeof maybePaginationOrStatusCode === 'object') {
      pagination = maybePaginationOrStatusCode as PaginationMeta
    }
  } else {
    pagination = paginationOrStatusCode
    if (typeof maybePaginationOrStatusCode === 'number') {
      statusCode = maybePaginationOrStatusCode
    }
  }

  const response: { success: true; message: string; data: T; pagination?: PaginationMeta } = {
    success: true,
    message,
    data,
  }
  if (pagination) response.pagination = pagination

  return res.status(statusCode).json(response)
}
