import jwt, { Secret, SignOptions } from 'jsonwebtoken'
import { config } from '@/config'
import { JWTPayload } from '@/types'

const accessSecret = config.jwt.secret as Secret
const refreshSecret = config.jwt.refreshSecret as Secret

/**
 * Generate access token
 */
export const generateAccessToken = (payload: Omit<JWTPayload, 'type'>): string => {
  return jwt.sign(
    { ...payload, type: 'access' },
    accessSecret,
    { expiresIn: config.jwt.expiresIn as SignOptions['expiresIn'] }
  )
}

/**
 * Generate refresh token
 */
export const generateRefreshToken = (payload: Omit<JWTPayload, 'type'>): string => {
  return jwt.sign(
    { ...payload, type: 'refresh' },
    refreshSecret,
    { expiresIn: config.jwt.refreshExpiresIn as SignOptions['expiresIn'] }
  )
}

/**
 * Verify access token
 */
export const verifyAccessToken = (token: string): JWTPayload => {
  try {
    return jwt.verify(token, accessSecret) as JWTPayload
  } catch (error) {
    throw new Error('Invalid or expired access token')
  }
}

/**
 * Verify refresh token
 */
export const verifyRefreshToken = (token: string): JWTPayload => {
  try {
    return jwt.verify(token, refreshSecret) as JWTPayload
  } catch (error) {
    throw new Error('Invalid or expired refresh token')
  }
}

/**
 * Generate token pair (access + refresh)
 */
export const generateTokenPair = (payload: Omit<JWTPayload, 'type'>) => {
  return {
    accessToken: generateAccessToken(payload),
    refreshToken: generateRefreshToken(payload),
  }
}
