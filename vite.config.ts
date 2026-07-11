/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: '/LOSmap/',
  plugins: [react()],
  server: {
    proxy: {
      // The MeshCore tracker sends no CORS headers; proxy it during development.
      '/mcapi': {
        target: 'https://mc.flatuslifir.is',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/mcapi/, ''),
      },
    },
  },
  test: {
    environment: 'node',
  },
})
