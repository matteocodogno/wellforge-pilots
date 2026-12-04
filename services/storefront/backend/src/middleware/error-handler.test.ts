import { Hono } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { afterEach, describe, expect, it } from 'vitest'
import { z } from 'zod'
import { errorHandler } from './error-handler'

// A throwaway app whose only route throws what the test hands it.
const appThrowing = (error: unknown) => {
  const app = new Hono()
  app.onError(errorHandler)
  app.get('/boom', () => {
    throw error
  })
  return app
}

describe('errorHandler', () => {
  const nodeEnv = process.env.NODE_ENV
  afterEach(() => {
    process.env.NODE_ENV = nodeEnv
  })

  it('passes a 4xx HTTPException through with its status and message', async () => {
    const res = await appThrowing(new HTTPException(404, { message: 'nope' })).request('/boom')
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: 'nope' })
  })

  it('reports an unsupported media type as 400', async () => {
    const res = await appThrowing(new HTTPException(415, { message: 'Unsupported' })).request(
      '/boom'
    )
    expect(res.status).toBe(400)
  })

  it('keeps a 5xx HTTPException as a generic 500', async () => {
    const res = await appThrowing(new HTTPException(503, { message: 'secret' })).request('/boom')
    expect(res.status).toBe(500)
    expect((await res.json()).error).toBe('Internal server error')
  })

  it('turns a validation failure into 400 with its issues', async () => {
    const parsed = z.object({ name: z.string() }).safeParse({})
    const res = await appThrowing(parsed.error).request('/boom')
    const body = await res.json()

    expect(res.status).toBe(400)
    expect(body.error).toBe('Validation failed')
    expect(body.issues[0].path).toEqual(['name'])
  })

  it('hides the message of any other error outside development', async () => {
    process.env.NODE_ENV = 'production'
    const res = await appThrowing(new Error('db password is hunter2')).request('/boom')
    const body = await res.json()

    expect(res.status).toBe(500)
    expect(body).toEqual({ error: 'Internal server error' })
  })

  it('shows the message in development', async () => {
    process.env.NODE_ENV = 'development'
    const res = await appThrowing(new Error('boom')).request('/boom')

    expect((await res.json()).message).toBe('boom')
  })
})
