import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { clientEndpoint } from './tools/client-config.mjs'

export default defineConfig(({ mode, command }) => {
  const endpoint = clientEndpoint(loadEnv(mode, '.', 'VITE_'), command === 'build')
  return {
    // Explicitly publish one validated URL. Disable automatic environment export.
    envPrefix: [],
    build: { sourcemap: false },
    define: { 'import.meta.env.VITE_API_ENDPOINT': JSON.stringify(endpoint) },
    server: {
      fs: {
        deny: [
          '.env', '.env.*', '*.{crt,pem,key,p12,pfx,jks}', '**/.git/**', '**/server/**',
          '**/uploads/**', '**/.secrets/**', '.npmrc', '.netrc', '*firebase-adminsdk*.json',
          '*serviceAccount*.json', '*service-account*.json', 'credentials*.json',
        ],
      },
    },
    plugins: [react()],
  }
})
