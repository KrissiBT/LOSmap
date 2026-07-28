/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: '/LOSmap/',
  plugins: [react()],
  server: {
    proxy: {
      // The MeshCore trackers send no CORS headers; proxy them during development.
      '/mcapi': {
        target: 'https://mc.flatuslifir.is',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/mcapi/, ''),
      },
      '/bmapi': {
        target: 'https://map.brkme.sh',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/bmapi/, ''),
      },
    },
  },
  test: {
    environment: 'node',
  },
})
