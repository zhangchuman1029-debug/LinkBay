import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { createPersistentDemoMiddleware } from './api.mjs'

const certificates = resolve('.data/certificates')

export default defineConfig({
  configFile: false,
  envDir: false,
  publicDir: false,
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    https: {
      key: readFileSync(resolve(certificates, 'server-key.pem')),
      cert: readFileSync(resolve(certificates, 'server.pem')),
    },
    fs: {
      allow: [process.cwd()],
      deny: ['**/.env', '**/.env.*', '**/*.{crt,pem}', '**/.git/**', '**/.data/**', '**/demo/**', '**/api/**', '**/server/**'],
    },
  },
  plugins: [
    react(),
    {
      name: 'baylink-local-demo-api',
      configureServer(server) {
        const demo = createPersistentDemoMiddleware()
        server.httpServer?.once('close', demo.close)
        server.middlewares.use(demo.middleware)
        server.middlewares.use((req, res, next) => {
          if (req.url?.startsWith('/api/')) {
            res.writeHead(404).end()
          } else {
            next()
          }
        })
      },
    },
  ],
})
