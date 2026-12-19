import prisma from '@/config/database'
import { logger } from '@/utils/logger'
import { createPaginatedResponse, calculateOffset } from '@/utils/pagination'
import type { PaginationParams } from '@/types'

interface CreateBusinessData {
  name: string
  registrationNumber?: string
  taxNumber?: string
  email?: string
  phone?: string
  address?: string
  city?: string
  country?: string
  currency?: string
  timezone?: string
  financialYearStart?: Date
}

interface UpdateBusinessData extends Partial<CreateBusinessData> {
  status?: 'active' | 'inactive' | 'suspended'
}

interface CreateBranchData {
  businessId: number
  name: string
  code: string
  location?: string
  phone?: string
  email?: string
  managerId?: number
}

interface UpdateBranchData extends Partial<Omit<CreateBranchData, 'businessId'>> {
  status?: 'active' | 'inactive'
}

/**
 * Business Management Service
 */
export class BusinessService {
  // ===========================
  // BUSINESS MANAGEMENT
  // ===========================

  /**
   * Get all businesses with pagination
   */
  async getAllBusinesses(params: PaginationParams) {
    const offset = calculateOffset(params.page, params.limit)

    const [businesses, total] = await Promise.all([
      prisma.business.findMany({
        skip: offset,
        take: params.limit,
        include: {
          _count: {
            select: {
              branches: true,
              users: true,
              customers: true,
              products: true,
            },
          },
        },
        orderBy: params.sortBy ? { [params.sortBy]: params.sortOrder } : { createdAt: 'desc' },
      }),
      prisma.business.count(),
    ])

    return createPaginatedResponse(businesses, total, params)
  }

  /**
   * Get business by ID
   */
  async getBusinessById(businessId: number) {
    const business = await prisma.business.findUnique({
      where: { id: businessId },
      include: {
        branches: {
          where: { status: 'active' },
          orderBy: { name: 'asc' },
        },
        _count: {
          select: {
            users: true,
            customers: true,
            suppliers: true,
            products: true,
            sales: true,
          },
        },
      },
    })

    if (!business) {
      throw new Error('Business not found')
    }

    return business
  }

  /**
   * Create a new business
   */
  async createBusiness(data: CreateBusinessData) {
    const business = await prisma.business.create({
      data: {
        ...data,
        financialYearStart: data.financialYearStart ? new Date(data.financialYearStart) : undefined,
        status: 'active',
      },
      include: {
        _count: {
          select: {
            branches: true,
            users: true,
          },
        },
      },
    })

    logger.info(`Business created: ${business.name} (ID: ${business.id})`)

    return business
  }

  /**
   * Update business
   */
  async updateBusiness(businessId: number, data: UpdateBusinessData) {
    // Check if business exists
    const existing = await prisma.business.findUnique({
      where: { id: businessId },
    })

    if (!existing) {
      throw new Error('Business not found')
    }

    const business = await prisma.business.update({
      where: { id: businessId },
      data: {
        ...data,
        financialYearStart: data.financialYearStart ? new Date(data.financialYearStart) : undefined,
      },
      include: {
        _count: {
          select: {
            branches: true,
            users: true,
          },
        },
      },
    })

    logger.info(`Business updated: ${business.name} (ID: ${business.id})`)

    return business
  }

  /**
   * Delete business (soft delete by setting status to inactive)
   */
  async deleteBusiness(businessId: number) {
    // Check if business exists
    const business = await prisma.business.findUnique({
      where: { id: businessId },
      include: {
        _count: {
          select: {
            users: true,
            branches: true,
          },
        },
      },
    })

    if (!business) {
      throw new Error('Business not found')
    }

    // Check if business has active users or branches
    if (business._count.users > 0) {
      throw new Error('Cannot delete business with existing users. Remove all users first.')
    }

    if (business._count.branches > 0) {
      throw new Error('Cannot delete business with existing branches. Remove all branches first.')
    }

    // Perform actual deletion
    await prisma.business.delete({
      where: { id: businessId },
    })

    logger.info(`Business deleted: ${business.name} (ID: ${business.id})`)

    return true
  }

  // ===========================
  // BRANCH MANAGEMENT
  // ===========================

  /**
   * Get all branches with pagination
   */
  async getAllBranches(params: PaginationParams) {
    const offset = calculateOffset(params.page, params.limit)

    const [branches, total] = await Promise.all([
      prisma.branch.findMany({
        skip: offset,
        take: params.limit,
        include: {
          business: {
            select: {
              id: true,
              name: true,
              status: true,
            },
          },
          _count: {
            select: {
              users: true,
              employees: true,
            },
          },
        },
        orderBy: params.sortBy ? { [params.sortBy]: params.sortOrder } : { createdAt: 'desc' },
      }),
      prisma.branch.count(),
    ])

    return createPaginatedResponse(branches, total, params)
  }

  /**
   * Get branches by business ID
   */
  async getBranchesByBusiness(businessId: number) {
    // Verify business exists
    const business = await prisma.business.findUnique({
      where: { id: businessId },
    })

    if (!business) {
      throw new Error('Business not found')
    }

    const branches = await prisma.branch.findMany({
      where: { businessId },
      include: {
        _count: {
          select: {
            users: true,
            employees: true,
          },
        },
      },
      orderBy: { name: 'asc' },
    })

    return branches
  }

  /**
   * Get branch by ID
   */
  async getBranchById(branchId: number) {
    const branch = await prisma.branch.findUnique({
      where: { id: branchId },
      include: {
        business: {
          select: {
            id: true,
            name: true,
            status: true,
          },
        },
        _count: {
          select: {
            users: true,
            employees: true,
            inventory: true,
            sales: true,
          },
        },
      },
    })

    if (!branch) {
      throw new Error('Branch not found')
    }

    return branch
  }

  /**
   * Create a new branch
   */
  async createBranch(data: CreateBranchData) {
    // Verify business exists
    const business = await prisma.business.findUnique({
      where: { id: data.businessId },
    })

    if (!business) {
      throw new Error('Business not found')
    }

    // Check if branch code is unique
    const existingBranch = await prisma.branch.findUnique({
      where: { code: data.code },
    })

    if (existingBranch) {
      throw new Error('Branch code already exists')
    }

    // Verify manager exists if provided
    if (data.managerId) {
      const manager = await prisma.user.findUnique({
        where: { id: data.managerId },
      })

      if (!manager || manager.businessId !== data.businessId) {
        throw new Error('Manager not found or does not belong to this business')
      }
    }

    const branch = await prisma.branch.create({
      data: {
        ...data,
        status: 'active',
      },
      include: {
        business: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    })

    logger.info(`Branch created: ${branch.name} (Code: ${branch.code})`)

    return branch
  }

  /**
   * Update branch
   */
  async updateBranch(branchId: number, data: UpdateBranchData) {
    // Check if branch exists
    const existing = await prisma.branch.findUnique({
      where: { id: branchId },
    })

    if (!existing) {
      throw new Error('Branch not found')
    }

    // Check if new code conflicts with existing branch
    if (data.code && data.code !== existing.code) {
      const existingBranch = await prisma.branch.findUnique({
        where: { code: data.code },
      })

      if (existingBranch) {
        throw new Error('Branch code already exists')
      }
    }

    // Verify manager exists if provided
    if (data.managerId) {
      const manager = await prisma.user.findUnique({
        where: { id: data.managerId },
      })

      if (!manager || manager.businessId !== existing.businessId) {
        throw new Error('Manager not found or does not belong to this business')
      }
    }

    const branch = await prisma.branch.update({
      where: { id: branchId },
      data,
      include: {
        business: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    })

    logger.info(`Branch updated: ${branch.name} (Code: ${branch.code})`)

    return branch
  }

  /**
   * Delete branch
   */
  async deleteBranch(branchId: number) {
    // Check if branch exists
    const branch = await prisma.branch.findUnique({
      where: { id: branchId },
      include: {
        _count: {
          select: {
            users: true,
            employees: true,
          },
        },
      },
    })

    if (!branch) {
      throw new Error('Branch not found')
    }

    // Check if branch has users or employees
    if (branch._count.users > 0) {
      throw new Error('Cannot delete branch with existing users. Reassign users first.')
    }

    if (branch._count.employees > 0) {
      throw new Error('Cannot delete branch with existing employees. Reassign employees first.')
    }

    // Perform deletion
    await prisma.branch.delete({
      where: { id: branchId },
    })

    logger.info(`Branch deleted: ${branch.name} (Code: ${branch.code})`)

    return true
  }
}

export const businessService = new BusinessService()
