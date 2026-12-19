import { Request, Response, NextFunction } from 'express'
import { AnyZodObject, ZodError } from 'zod'
import { sendValidationError } from '@/utils/response'

/**
 * Validation middleware using Zod schemas
 */
export const validate = (schema: AnyZodObject) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = await schema.parseAsync({
        body: req.body,
        query: req.query,
        params: req.params,
      })

      if (Object.prototype.hasOwnProperty.call(parsed, 'body')) {
        req.body = parsed.body
      }
      if (Object.prototype.hasOwnProperty.call(parsed, 'query')) {
        Object.defineProperty(req, 'query', {
          configurable: true,
          enumerable: true,
          writable: true,
          value: parsed.query,
        })
      }
      if (Object.prototype.hasOwnProperty.call(parsed, 'params')) {
        req.params = parsed.params
      }

      return next()
    } catch (error) {
      if (error instanceof ZodError) {
        const errors = error.errors.map((err) => `${err.path.join('.')}: ${err.message}`)
        return sendValidationError(res, errors)
      }
      return next(error)
    }
  }
}
