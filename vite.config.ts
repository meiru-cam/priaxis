import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 3001,
    strictPort: true,
    proxy: {
      '/api/aw': {
        target: 'http://localhost:5600/api',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/aw/, '')
      },
      '/mcp': {
        target: 'http://localhost:3002',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/mcp/, '')
      }
    }
  },
  preview: {
    port: 3001,
    strictPort: true,
    proxy: {
      '/api/aw': {
        target: 'http://localhost:5600/api',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/aw/, '')
      },
      '/mcp': {
        target: 'http://localhost:3002',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/mcp/, '')
      }
    }
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')
            || id.includes('node_modules/react-router') || id.includes('node_modules/zustand')
            || id.includes('node_modules/styled-components')) {
            return 'react-vendor';
          }
          if (id.includes('node_modules/emoji-picker-react')) {
            return 'ui-vendor';
          }
          // Keep all stores in one chunk to avoid circular dependency warnings
          if (id.includes('/src/stores/')) {
            return 'stores';
          }
        },
      }
    },
    chunkSizeWarningLimit: 600,
  }
})
