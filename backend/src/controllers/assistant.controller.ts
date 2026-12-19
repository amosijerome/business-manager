import { NextFunction, Response } from 'express';
import { AuthRequest } from '@/types';
import { successResponse } from '@/utils/response';
import { AssistantServiceError, assistantService } from '@/services/assistant.service';
import { EmailDeliveryNotConfiguredError } from '@/services/email.service';

const handleError = (error: unknown, next: NextFunction) => {
  if (error instanceof AssistantServiceError) {
    return next(Object.assign(new Error(error.message), { statusCode: error.statusCode }));
  }
  if (error instanceof EmailDeliveryNotConfiguredError) {
    return next(Object.assign(new Error('Email delivery is not configured. Contact your administrator.'), { statusCode: 503 }));
  }
  return next(error);
};

export const getInsights = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const insights = await assistantService.getInsights(req.user!.businessId, req.user!.branchId);
    return successResponse(res, insights, 'Business insights generated successfully');
  } catch (error) {
    return handleError(error, next);
  }
};

export const answerQuestion = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const answer = await assistantService.answerQuestion(
      req.user!.businessId,
      req.user!.branchId,
      req.body.question
    );
    return successResponse(res, answer, 'Business assistant response generated successfully');
  } catch (error) {
    return handleError(error, next);
  }
};

export const getSchedule = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const schedule = await assistantService.getSchedule(req.user!.businessId, req.user!.id);
    return successResponse(res, schedule, 'Report schedule retrieved successfully');
  } catch (error) {
    return handleError(error, next);
  }
};

export const updateSchedule = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const schedule = await assistantService.configureSchedule(
      req.user!.businessId,
      req.user!.id,
      req.body.enabled,
      req.body.cadence
    );
    return successResponse(res, schedule, 'Report schedule updated successfully');
  } catch (error) {
    return handleError(error, next);
  }
};

export const emailReport = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await assistantService.sendReportNow(
      req.user!.businessId,
      req.user!.id,
      req.user!.branchId
    );
    return successResponse(res, result, 'Business report sent successfully');
  } catch (error) {
    return handleError(error, next);
  }
};
