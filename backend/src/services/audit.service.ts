import { Prisma } from '@prisma/client';
import prisma from '../config/database';
import { getPaginationParams } from '../utils/pagination';

export interface AuditActor {
  userId: number;
  ipAddress?: string;
  userAgent?: string;
}

interface CreateAuditLogData extends AuditActor {
  businessId: number;
  module: string;
  action: string;
  resourceType?: string;
  resourceId?: number;
  oldValues?: Prisma.InputJsonValue;
  newValues?: Prisma.InputJsonValue;
}

export const recordAuditLog = (
  tx: Prisma.TransactionClient,
  data: CreateAuditLogData,
) => tx.auditLog.create({
  data: {
    userId: data.userId,
    businessId: data.businessId,
    module: data.module,
    action: data.action,
    resourceType: data.resourceType,
    resourceId: data.resourceId,
    oldValues: data.oldValues,
    newValues: data.newValues,
    ipAddress: data.ipAddress,
    userAgent: data.userAgent,
  },
});

export class AuditService {
  async getAuditLogs(options: {
    businessId: number;
    page?: number;
    limit?: number;
    module?: string;
    action?: string;
    startDate?: string;
    endDate?: string;
  }) {
    const { skip, take, page } = getPaginationParams(options.page, options.limit);
    const where: Prisma.AuditLogWhereInput = {
      businessId: options.businessId,
      ...(options.module ? { module: options.module } : {}),
      ...(options.action ? { action: options.action } : {}),
      ...(options.startDate || options.endDate
        ? {
            createdAt: {
              ...(options.startDate ? { gte: new Date(options.startDate) } : {}),
              ...(options.endDate ? { lte: new Date(options.endDate) } : {}),
            },
          }
        : {}),
    };

    const [data, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        skip,
        take,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        include: {
          user: {
            select: { id: true, fullName: true, email: true },
          },
        },
      }),
      prisma.auditLog.count({ where }),
    ]);

    return {
      data,
      pagination: {
        page,
        limit: take,
        total,
        totalPages: Math.ceil(total / take),
      },
    };
  }
}

export default new AuditService();
