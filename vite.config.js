/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'

const pkg = JSON.parse(
  readFileSync(fileURLToPath(new URL('./package.json', import.meta.url)), 'utf-8')
)

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Expone la versión de package.json como constante global, para
  // mostrarla en la UI (pie de la sidebar) sin duplicar el número a mano
  // en dos lugares que se puedan desincronizar.
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  test: {
    // 'node' alcanza para la mayoría (lógica pura); los tests de
    // componentes declaran su propio '@vitest-environment jsdom' por
    // archivo. setupFiles agrega los matchers de jest-dom (toBeDisabled,
    // etc.) a `expect` en todos los tests.
    environment: 'node',
    globals: true,
    setupFiles: ['./src/test-setup.js'],
  },
  // Rutas relativas: imprescindible para que Electron cargue los assets
  // desde file:// al empaquetar la app.
  base: './',
  server: {
    proxy: {
      // Proxies solo para "npm run dev" en navegador (fuera de Electron),
      // donde estas APIs bloquean CORS. En la app de escritorio las
      // peticiones pasan por el proceso principal de Electron.
      '/api/exchangerate': {
        target: 'https://open.er-api.com',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api\/exchangerate/, ''),
      },
      '/api/coingecko': {
        target: 'https://api.coingecko.com',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api\/coingecko/, ''),
      },
      '/api/stooq': {
        target: 'https://stooq.com',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api\/stooq/, ''),
      },
      '/api/yahoo': {
        target: 'https://query1.finance.yahoo.com',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api\/yahoo/, ''),
      },
    },
  },
})
