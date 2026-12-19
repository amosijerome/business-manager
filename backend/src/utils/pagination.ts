import { PaginationParams, PaginatedResponse } from '@/types'

/**
 * Calculate pagination offset
 */
export const calculateOffset = (page: number, limit: number): number => {
  return (page - 1) * limit
}

/**
 * Calculate total pages
 */
export const calculateTotalPages = (total: number, limit: number): number => {
  return Math.ceil(total / limit)
}

/**
 * Create paginated response
 */
export const createPaginatedResponse = <T>(
  items: T[],
  total: number,
  params: PaginationParams
): PaginatedResponse<T> => {
  return {
    items,
    pagination: {
      page: params.page,
      limit: params.limit,
      total,
      totalPages: calculateTotalPages(total, params.limit),
    },
  }
}

/**
 * Parse pagination parameters from query
 */
export const parsePaginationParams = (query: any): PaginationParams => {
  const page = Math.max(1, parseInt(query.page as string) || 1)
  const limit = Math.min(100, Math.max(1, parseInt(query.limit as string) || 20))
  const sortBy = query.sortBy as string | undefined
  const sortOrder = (query.sortOrder === 'desc' ? 'desc' : 'asc') as 'asc' | 'desc'

  return {
    page,
    limit,
    sortBy,
    sortOrder,
  }
}

/**
 * Get pagination params - simplified version
 */
export const getPaginationParams = (page?: number, limit?: number) => {
  const currentPage = Math.max(1, page || 1)
  const perPage = Math.min(100, Math.max(1, limit || 20))
  
  return {
    page: currentPage,
    skip: (currentPage - 1) * perPage,
    take: perPage,
  }
}
