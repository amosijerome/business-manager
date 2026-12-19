import { NextFunction, Response } from 'express'
import prisma from '@/config/database'
import { AuthRequest } from '@/types'

export const requireBusinessModule = (moduleKey: string) =>
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Authentication required' })
    }

    try {
      const module = await prisma.platformModule.findUnique({ where: { key: moduleKey } })
      if (!module) return next()
      if (!module.enabled) {
        return res.status(403).json({ success: false, message: 'This module is currently disabled on the BMOS platform' })
      }

      const businessModule = await prisma.platformBusinessModule.findUnique({
        where: { businessId_moduleKey: { businessId: req.user.businessId, moduleKey } },
      })
      if (businessModule && !businessModule.enabled) {
        return res.status(403).json({ success: false, message: 'This module is not enabled for your business' })
      }
      return next()
    } catch (error) {
      return next(error)
    }
  }
