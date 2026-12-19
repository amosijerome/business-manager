import { Router } from 'express';
import { z } from 'zod';
import auditController from '../controllers/audit.controller';
import { authenticate, authorize } from '../middleware/auth';
import { validate } from '../middleware/validate';

const auditQuerySchema = z.object({
  query: z.object({
    page: z.string().regex(/^\d+$/).optional(),
    limit: z.string().regex(/^\d+$/).optional(),
    module: z.enum(['products', 'inventory']).optional(),
    action: z.string().min(1).max(50).optional(),
    startDate: z.string().datetime({ offset: true }).optional(),
    endDate: z.string().datetime({ offset: true }).optional(),
  }),
});

const router = Router();

router.get(
  '/',
  authenticate,
  authorize('audit.view', 'roles.view'),
  validate(auditQuerySchema),
  auditController.getAuditLogs.bind(auditController),
);

export default router;
