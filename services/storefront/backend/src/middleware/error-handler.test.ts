import { Hono } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { logger } from '@/config/logger'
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

  it.each([400, 499])('passes status %i through (4xx boundaries)', async status => {
    const res = await appThrowing(new HTTPException(status as 400, { message: 'm' })).request(
      '/boom'
    )
    expect(res.status).toBe(status)
    expect(await res.json()).toEqual({ error: 'm' })
  })

  it.each([399, 500])('does not pass status %i through as a 4xx', async status => {
    // CI exports backend/.env.example (NODE_ENV=development), which adds `message`; pin the
    // environment so the assertion is about the status mapping, not about the shell.
    process.env.NODE_ENV = 'production'
    const res = await appThrowing(new HTTPException(status as 500, { message: 'm' })).request(
      '/boom'
    )
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: 'Internal server error' })
  })

  it('maps 415 to 400 but keeps other statuses such as 404 and 413', async () => {
    const r415 = await appThrowing(new HTTPException(415, { message: 'x' })).request('/boom')
    expect(r415.status).toBe(400)
    expect(await r415.json()).toEqual({ error: 'x' })
    const r413 = await appThrowing(new HTTPException(413, { message: 'x' })).request('/boom')
    expect(r413.status).toBe(413)
  })

  it('logs the error with its message, stack, path and method', async () => {
    const spy = vi.spyOn(logger, 'error').mockImplementation(() => undefined)
    const err = new Error('kaboom')
    await appThrowing(err).request('/boom')

    expect(spy).toHaveBeenCalledWith({
      error: 'kaboom',
      stack: err.stack,
      path: '/boom',
      method: 'GET',
    })
    spy.mockRestore()
  })

  it('shows the message in development', async () => {
    process.env.NODE_ENV = 'development'
    const res = await appThrowing(new Error('boom')).request('/boom')

    expect((await res.json()).message).toBe('boom')
  })
})
