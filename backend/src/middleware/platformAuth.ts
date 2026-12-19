import { NextFunction, Response } from 'express'
import jwt from 'jsonwebtoken'
import { config } from '@/config'
import prisma from '@/config/database'
import { PlatformAuthRequest } from '@/types'

export const authenticatePlatformAdmin = async (
  req: PlatformAuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authorization = req.headers.authorization
  if (!authorization?.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, message: 'Platform administrator authentication required' })
  }

  let payload: jwt.JwtPayload
  try {
    payload = jwt.verify(authorization.slice(7), config.jwt.secret) as jwt.JwtPayload
  } catch {
    return res.status(401).json({ success: false, message: 'Invalid or expired platform administrator token' })
  }

  if (payload.type !== 'platform_admin' || !Number.isInteger(payload.platformAdminId)) {
    return res.status(401).json({ success: false, message: 'Invalid platform administrator token' })
  }

  try {
    const admin = await prisma.platformAdmin.findUnique({
      where: { id: payload.platformAdminId as number },
      include: { permissions: { include: { permission: true } } },
    })

    if (!admin || admin.status !== 'active') {
      return res.status(401).json({ success: false, message: 'Platform administrator account is inactive' })
    }

    req.platformAdmin = {
      id: admin.id,
      email: admin.email,
      fullName: admin.fullName,
      permissions: admin.permissions.map(({ permission }) => permission.key),
    }
    return next()
  } catch (error) {
    return next(error)
  }
}

export const authorizePlatform = (...permissions: string[]) =>
  (req: PlatformAuthRequest, res: Response, next: NextFunction) => {
    if (!req.platformAdmin) {
      return res.status(401).json({ success: false, message: 'Platform administrator authentication required' })
    }

    if (!permissions.some((permission) => req.platformAdmin!.permissions.includes(permission))) {
      return res.status(403).json({ success: false, message: 'Insufficient platform permissions' })
    }

    return next()
  }
