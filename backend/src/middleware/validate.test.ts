import type { NextFunction, Request, Response } from 'express'
import { z } from 'zod'
import { validate } from './validate'

describe('validate middleware', () => {
  it('passes parsed body, query, and params to downstream handlers', async () => {
    const queryValues = { page: '12' }
    const req = Object.create({
      get query() {
        return queryValues
      },
    }) as Request
    req.body = { name: '  BMOS  ' }
    req.params = { id: '42' }

    const schema = z.object({
      body: z.object({ name: z.string().trim() }),
      query: z.object({ page: z.string().transform(Number) }),
      params: z.object({ id: z.string().transform(Number) }),
    })
    const next = jest.fn() as NextFunction

    await validate(schema)(req, {} as Response, next)

    expect(req.body).toEqual({ name: 'BMOS' })
    expect(req.query).toEqual({ page: 12 })
    expect(req.params).toEqual({ id: 42 })
    expect(next).toHaveBeenCalledTimes(1)
  })
})