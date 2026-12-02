import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'

const laravel = process.env.API_PROXY ?? 'http://localhost:8000'

// Production: built into Laravel's public/app (assets under /app/), and Laravel serves index.html for every
// non-API URL, so pages live at / and the API at /api on the same domain (no CORS, plain session cookies).
// Dev: Vite serves the pages at / and forwards /api and /storage (uploaded photos) to Laravel.
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/app/' : '/',
  plugins: [
    tanstackRouter({
      target: 'react',
      routesDirectory: './src/app/routes',
      generatedRouteTree: './src/app/routeTree.gen.ts',
      autoCodeSplitting: true,
    }),
    react(),
    tailwindcss(),
  ],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: { outDir: 'backend/public/app', emptyOutDir: true },
  server: {
    proxy: { '/api': laravel, '/storage': laravel },
    // Docker on Windows doesn't forward file-change events into the container, so look for changes ourselves.
    watch: { usePolling: true, interval: 500 },
  },
}))
