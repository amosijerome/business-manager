import { PrismaClient } from '@prisma/client';
import { logger } from '../utils/logger';
import { getPaginationParams } from '../utils/pagination';

const prisma = new PrismaClient();

export class CategoryService {
  /**
   * Get all categories with pagination and filtering
   */
  async getAllCategories(options: {
    page?: number;
    limit?: number;
    search?: string;
    businessId?: number;
    parentId?: number;
    status?: string;
  }) {
    const { skip, take, page } = getPaginationParams(options.page, options.limit);

    // Build where clause
    const where: any = {};

    if (options.businessId) {
      where.businessId = options.businessId;
    }

    if (options.parentId !== undefined) {
      where.parentId = options.parentId;
    }

    if (options.status) {
      where.status = options.status;
    }

    if (options.search) {
      where.OR = [
        { name: { contains: options.search } },
        { description: { contains: options.search } },
      ];
    }

    // Get categories with pagination
    const [categories, total] = await Promise.all([
      prisma.category.findMany({
        where,
        skip,
        take,
        include: {
          business: {
            select: {
              id: true,
              name: true,
            },
          },
          parent: {
            select: {
              id: true,
              name: true,
            },
          },
          _count: {
            select: {
              products: true,
              children: true,
            },
          },
        },
        orderBy: {
          name: 'asc',
        },
      }),
      prisma.category.count({ where }),
    ]);

    return {
      data: categories,
      pagination: {
        page,
        limit: take,
        total,
        totalPages: Math.ceil(total / take),
      },
    };
  }

  /**
   * Get category by ID
   */
  async getCategoryById(id: number) {
    const category = await prisma.category.findUnique({
      where: { id },
      include: {
        business: {
          select: {
            id: true,
            name: true,
          },
        },
        parent: {
          select: {
            id: true,
            name: true,
          },
        },
        children: {
          select: {
            id: true,
            name: true,
            status: true,
          },
          orderBy: {
            name: 'asc',
          },
        },
        _count: {
          select: {
            products: true,
            children: true,
          },
        },
      },
    });

    if (!category) {
      throw new Error('Category not found');
    }

    return category;
  }

  /**
   * Get category hierarchy (tree structure)
   */
  async getCategoryTree(businessId: number) {
    const categories = await prisma.category.findMany({
      where: {
        businessId,
        status: 'active',
      },
      include: {
        _count: {
          select: {
            products: true,
          },
        },
      },
      orderBy: {
        name: 'asc',
      },
    });

    // Build tree structure
    const categoryMap = new Map();
    const tree: any[] = [];

    // First pass: create map
    categories.forEach(category => {
      categoryMap.set(category.id, {
        ...category,
        children: [],
      });
    });

    // Second pass: build tree
    categories.forEach(category => {
      const node = categoryMap.get(category.id);
      if (category.parentId) {
        const parent = categoryMap.get(category.parentId);
        if (parent) {
          parent.children.push(node);
        }
      } else {
        tree.push(node);
      }
    });

    return tree;
  }

  /**
   * Create new category
   */
  async createCategory(data: {
    businessId: number;
    name: string;
    description?: string | null;
    parentId?: number | null;
    status?: 'active' | 'inactive';
  }) {
    // Verify business exists
    const business = await prisma.business.findUnique({
      where: { id: data.businessId },
    });

    if (!business) {
      throw new Error('Business not found');
    }

    // Check if category name already exists in this business
    const existingCategory = await prisma.category.findFirst({
      where: {
        businessId: data.businessId,
        name: data.name,
      },
    });

    if (existingCategory) {
      throw new Error('Category name already exists in this business');
    }

    // If parent is specified, verify it exists and belongs to same business
    if (data.parentId) {
      const parent = await prisma.category.findFirst({
        where: {
          id: data.parentId,
          businessId: data.businessId,
        },
      });

      if (!parent) {
        throw new Error('Parent category not found or does not belong to this business');
      }
    }

    // Create category
    const category = await prisma.category.create({
      data,
      include: {
        business: {
          select: {
            id: true,
            name: true,
          },
        },
        parent: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    logger.info(`Category created: ${category.name} (ID: ${category.id})`);

    return category;
  }

  /**
   * Update category
   */
  async updateCategory(id: number, data: Partial<{
    name: string;
    description: string | null;
    parentId: number | null;
    status: 'active' | 'inactive';
  }>) {
    // Check if category exists
    const existingCategory = await prisma.category.findUnique({
      where: { id },
    });

    if (!existingCategory) {
      throw new Error('Category not found');
    }

    // If name is being updated, check uniqueness
    if (data.name && data.name !== existingCategory.name) {
      const nameExists = await prisma.category.findFirst({
        where: {
          businessId: existingCategory.businessId,
          name: data.name,
          id: { not: id },
        },
      });

      if (nameExists) {
        throw new Error('Category name already exists in this business');
      }
    }

    // If parent is being updated, verify it exists and prevent circular reference
    if (data.parentId !== undefined) {
      if (data.parentId === id) {
        throw new Error('Category cannot be its own parent');
      }

      if (data.parentId) {
        const parent = await prisma.category.findFirst({
          where: {
            id: data.parentId,
            businessId: existingCategory.businessId,
          },
        });

        if (!parent) {
          throw new Error('Parent category not found or does not belong to this business');
        }

        // Check for circular reference
        const isCircular = await this.checkCircularReference(data.parentId, id);
        if (isCircular) {
          throw new Error('Cannot create circular reference in category hierarchy');
        }
      }
    }

    // Update category
    const category = await prisma.category.update({
      where: { id },
      data,
      include: {
        business: {
          select: {
            id: true,
            name: true,
          },
        },
        parent: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    logger.info(`Category updated: ${category.name} (ID: ${category.id})`);

    return category;
  }

  /**
   * Delete category
   */
  async deleteCategory(id: number) {
    // Check if category exists
    const category = await prisma.category.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            products: true,
            children: true,
          },
        },
      },
    });

    if (!category) {
      throw new Error('Category not found');
    }

    // Check if category has any products
    if (category._count.products > 0) {
      throw new Error(
        'Cannot delete category with existing products. Move or delete products first.'
      );
    }

    // Check if category has any children
    if (category._count.children > 0) {
      throw new Error(
        'Cannot delete category with subcategories. Delete or move subcategories first.'
      );
    }

    // Delete category
    await prisma.category.delete({
      where: { id },
    });

    logger.info(`Category deleted: ID ${id}`);

    return { message: 'Category deleted successfully' };
  }

  /**
   * Check for circular reference in category hierarchy
   */
  private async checkCircularReference(parentId: number, categoryId: number): Promise<boolean> {
    let currentId: number | null = parentId;

    while (currentId !== null) {
      if (currentId === categoryId) {
        return true; // Circular reference detected
      }

      const parent: { parentId: number | null } | null = await prisma.category.findUnique({
        where: { id: currentId },
        select: { parentId: true },
      });

      currentId = parent?.parentId || null;
    }

    return false; // No circular reference
  }
}

export default new CategoryService();
