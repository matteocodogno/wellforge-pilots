import { describe, expect, it } from 'vitest'
import viteConfig from '../../../vite.config'

describe('vite config', () => {
  it('proxies /api to VITE_API_BASE_URL with the prefix stripped', () => {
    const resolved = viteConfig({ command: 'serve', mode: 'development' })
    const proxy = resolved.server?.proxy?.['/api']
    if (!proxy || typeof proxy === 'string') throw new Error('expected /api proxy options')
    expect(proxy.target).toBe(process.env.VITE_API_BASE_URL ?? 'http://localhost:3000')
    expect(typeof proxy.rewrite === 'function' ? proxy.rewrite('/api/cart/lines') : null).toBe(
      '/cart/lines'
    )
  })
})
