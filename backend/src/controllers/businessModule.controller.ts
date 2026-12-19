import { NextFunction, Response } from 'express'
import { AuthRequest } from '@/types'
import { platformService } from '@/services/platform.service'
import { sendError, sendSuccess } from '@/utils/response'

export const getBusinessModules = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  if (!req.user) return sendError(res, 'Authentication required', 401)
  try {
    const modules = await platformService.getEnabledBusinessModules(req.user.businessId)
    return sendSuccess(res, { modules }, 'Business modules retrieved successfully')
  } catch (error) {
    return next(error)
  }
}
