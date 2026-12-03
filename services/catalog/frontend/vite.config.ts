import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

// The browser calls the API same-origin (`VITE_API_BASE_URL = "/"`), so the dev server and
// `vite preview` forward `/api` to the backend. API_PROXY_TARGET is read here, in Node,
// and is deliberately not VITE_-prefixed: it is never inlined into the bundle.
const apiProxy = {
  '/api': {
    target: process.env.API_PROXY_TARGET ?? 'http://localhost:8080',
    changeOrigin: true,
  },
}

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  server: { proxy: apiProxy },
  preview: { proxy: apiProxy },
})
