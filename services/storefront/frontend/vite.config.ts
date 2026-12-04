import path from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  // VITE_API_BASE_URL comes from the process env (root mise.toml [env]); loadEnv with the
  // 'VITE_' prefix also picks it up from process.env.
  const env = loadEnv(mode, import.meta.dirname, 'VITE_')
  return {
    plugins: [react()],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, './src'),
      },
    },
    server: {
      proxy: {
        // The browser calls the relative /api/cart… path (same origin, so the cart cookie
        // works without CORS); the prefix is stripped before reaching the backend.
        '/api': {
          target: env.VITE_API_BASE_URL ?? 'http://localhost:3000',
          changeOrigin: true,
          rewrite: (p: string) => p.replace(/^\/api/, ''),
        },
      },
    },
  }
})
