import { NextFunction, Response } from 'express';
import { AuthRequest } from '@/types';
import { successResponse } from '@/utils/response';
import { cameraService } from '@/services/camera.service';
import { CameraServiceError } from '@/services/camera.service-errors';

const handleError = (error: unknown, next: NextFunction) => {
  if (error instanceof CameraServiceError) {
    return next(Object.assign(new Error(error.message), { statusCode: error.statusCode }));
  }
  return next(error);
};

const getScope = (req: AuthRequest) => ({
  businessId: req.user!.businessId,
  branchId: req.user!.branchId,
  userId: req.user!.id,
});

export const list = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    return successResponse(res, await cameraService.list(getScope(req)), 'Cameras retrieved successfully');
  } catch (error) {
    return handleError(error, next);
  }
};

export const create = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const camera = await cameraService.create(
      getScope(req),
      req.body,
      req.ip,
      req.get('user-agent')
    );
    return successResponse(res, camera, 'Camera registered successfully', 201);
  } catch (error) {
    return handleError(error, next);
  }
};

export const update = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const camera = await cameraService.update(
      getScope(req),
      Number(req.params.id),
      req.body,
      req.ip,
      req.get('user-agent')
    );
    return successResponse(res, camera, 'Camera updated successfully');
  } catch (error) {
    return handleError(error, next);
  }
};

export const remove = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    await cameraService.remove(getScope(req), Number(req.params.id), req.ip, req.get('user-agent'));
    return successResponse(res, null, 'Camera removed successfully');
  } catch (error) {
    return handleError(error, next);
  }
};

export const checkHealth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await cameraService.checkHealth(
      getScope(req),
      Number(req.params.id),
      req.ip,
      req.get('user-agent')
    );
    return successResponse(res, result, 'Camera connectivity checked successfully');
  } catch (error) {
    return handleError(error, next);
  }
};

export const setRecording = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const camera = await cameraService.setRecording(
      getScope(req),
      Number(req.params.id),
      req.body.enabled,
      req.ip,
      req.get('user-agent')
    );
    return successResponse(res, camera, 'Camera recording preference updated successfully');
  } catch (error) {
    return handleError(error, next);
  }
};

export const listRecordings = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const recordings = await cameraService.listRecordings(getScope(req), Number(req.params.id));
    return successResponse(res, recordings, 'Camera recordings retrieved successfully');
  } catch (error) {
    return handleError(error, next);
  }
};

export const streamRecording = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const filePath = await cameraService.getRecording(
      getScope(req),
      Number(req.params.id),
      Number(req.params.recordingId)
    );
    res.type('video/mp4');
    res.setHeader('Cache-Control', 'private, no-store');
    return res.sendFile(filePath, { acceptRanges: true }, (error) => {
      if (error && !res.headersSent) next(error);
    });
  } catch (error) {
    return handleError(error, next);
  }
};
