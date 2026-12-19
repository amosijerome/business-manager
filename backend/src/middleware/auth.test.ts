import type { Response } from 'express'
import prisma from '@/config/database'
import * as jwtUtils from '@/utils/jwt'
import type { AuthRequest } from '@/types'
import { authenticate } from './auth'

describe('authenticate middleware', () => {
  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('returns a generic response for an invalid access token', async () => {
    jest.spyOn(jwtUtils, 'verifyAccessToken').mockImplementation(() => {
      throw new Error('jwt malformed')
    })
    const req = { headers: { authorization: 'Bearer invalid' } } as AuthRequest
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    } as unknown as Response
    const next = jest.fn()

    await authenticate(req, res, next)

    expect(res.status).toHaveBeenCalledWith(401)
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      message: 'Invalid or expired token',
    }))
    expect(next).not.toHaveBeenCalled()
  })

  it('forwards database errors to the application error handler', async () => {
    jest.spyOn(jwtUtils, 'verifyAccessToken').mockReturnValue({
      userId: 1,
      email: 'user@example.com',
      businessId: 1,
      type: 'access',
    })
    const databaseError = new Error('database unavailable')
    jest.spyOn(prisma.user, 'findUnique').mockRejectedValue(databaseError)
    const req = { headers: { authorization: 'Bearer valid' } } as AuthRequest
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    } as unknown as Response
    const next = jest.fn()

    await authenticate(req, res, next)

    expect(next).toHaveBeenCalledWith(databaseError)
    expect(res.status).not.toHaveBeenCalled()
  })
})