import { z } from 'zod'

/**
 * Common validation schemas
 */

export const emailSchema = z.string().email('Invalid email address')

export const phoneSchema = z.string().min(10, 'Phone number must be at least 10 digits')

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/[0-9]/, 'Password must contain at least one number')

export const requiredString = (fieldName: string) =>
  z.string().min(1, `${fieldName} is required`)

export const positiveNumber = (fieldName: string) =>
  z.number().min(0, `${fieldName} must be a positive number`)

export const requiredNumber = (fieldName: string) =>
  z.number().min(1, `${fieldName} is required`)

/**
 * Validate email format
 */
export const isValidEmail = (email: string): boolean => {
  return emailSchema.safeParse(email).success
}

/**
 * Validate phone format
 */
export const isValidPhone = (phone: string): boolean => {
  const phoneRegex = /^\+?[\d\s\-()]+$/
  return phoneRegex.test(phone) && phone.replace(/\D/g, '').length >= 10
}

/**
 * Validate password strength
 */
export const isStrongPassword = (password: string): boolean => {
  return passwordSchema.safeParse(password).success
}
