import { Router } from 'express';
import * as quotationController from '../controllers/quotation.controller';
import { authenticate, authorize } from '../middleware/auth';

const router = Router();

router.use(authenticate);

router.get(
  '/',
  authorize('sales.view'),
  quotationController.getAllQuotations,
);

router.get(
  '/:id',
  authorize('sales.view'),
  quotationController.getQuotationById,
);

router.post(
  '/',
  authorize('sales.create'),
  quotationController.createQuotation,
);

router.put(
  '/:id',
  authorize('sales.update'),
  quotationController.updateQuotation,
);

router.post(
  '/:id/send',
  authorize('sales.update'),
  quotationController.sendQuotation,
);

router.post(
  '/:id/accept',
  authorize('sales.update'),
  quotationController.acceptQuotation,
);

router.post(
  '/:id/reject',
  authorize('sales.update'),
  quotationController.rejectQuotation,
);

router.post(
  '/:id/convert',
  authorize('sales.update'),
  quotationController.convertQuotationToOrder,
);

export default router;
