import { Router } from 'express';
import * as cameraController from '@/controllers/camera.controller';
import { authenticate, authorize } from '@/middleware/auth';
import { validate } from '@/middleware/validate';
import {
  cameraIdSchema,
  cameraRecordingFileSchema,
  createCameraSchema,
  setCameraRecordingSchema,
  updateCameraSchema,
} from '@/validators/camera.validator';

const router = Router();

router.use(authenticate);
router.get('/', authorize('cameras.view'), cameraController.list);
router.post('/', authorize('cameras.manage'), validate(createCameraSchema), cameraController.create);
router.put('/:id', authorize('cameras.manage'), validate(updateCameraSchema), cameraController.update);
router.delete('/:id', authorize('cameras.manage'), validate(cameraIdSchema), cameraController.remove);
router.post('/:id/health-check', authorize('cameras.manage'), validate(cameraIdSchema), cameraController.checkHealth);
router.put('/:id/recording', authorize('cameras.manage'), validate(setCameraRecordingSchema), cameraController.setRecording);
router.get('/:id/recordings', authorize('cameras.view'), validate(cameraIdSchema), cameraController.listRecordings);
router.get(
  '/:id/recordings/:recordingId/video',
  authorize('cameras.view'),
  validate(cameraRecordingFileSchema),
  cameraController.streamRecording
);

export default router;
