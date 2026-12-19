import { NextFunction, Request, Response } from 'express';
import { AuthRequest } from '../types';
import auditService from '../services/audit.service';
import { successResponse } from '../utils/response';

export class AuditController {
  async getAuditLogs(req: Request, res: Response, next: NextFunction) {
    try {
      const user = (req as AuthRequest).user;
      if (!user) return res.status(401).json({ success: false, message: 'User not authenticated' });

      const { page, limit, module, action, startDate, endDate } = req.query;
      const logs = await auditService.getAuditLogs({
        businessId: user.businessId,
        page: page ? Number(page) : undefined,
        limit: limit ? Number(limit) : undefined,
        module: module as string | undefined,
        action: action as string | undefined,
        startDate: startDate as string | undefined,
        endDate: endDate as string | undefined,
      });

      return res.json(successResponse(logs, 'Audit logs retrieved successfully'));
    } catch (error) {
      return next(error);
    }
  }
}

export default new AuditController();
