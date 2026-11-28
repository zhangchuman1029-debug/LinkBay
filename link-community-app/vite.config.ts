import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { AiRequestError, DEFAULT_AIPING_MODEL, executeAiTask } from './api/ai-core.js'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'AIPING_')

  return {
    plugins: [
      react(),
      {
        name: 'baylink-ai-local-api',
        configureServer(server) {
          server.middlewares.use('/api/ai', async (req, res) => {
            const reply = (status: number, payload: unknown) => {
              res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
              res.end(JSON.stringify(payload))
            }
            if (req.method !== 'POST') return reply(405, { error: '只支持 POST 请求。' })

            try {
              const chunks: Buffer[] = []
              let bytes = 0
              for await (const data of req) {
                const chunk = Buffer.isBuffer(data) ? data : Buffer.from(data)
                bytes += chunk.length
                if (bytes <= 16 * 1024) chunks.push(chunk)
              }
              if (bytes > 16 * 1024) return reply(413, { error: '请求内容过长。' })
              const result = await executeAiTask(JSON.parse(Buffer.concat(chunks).toString()), {
                apiKey: env.AIPING_API_KEY,
                model: env.AIPING_MODEL || DEFAULT_AIPING_MODEL,
              })
              reply(200, result)
            } catch (error) {
              if (error instanceof AiRequestError) return reply(error.status, { error: error.publicMessage })
              if (error instanceof SyntaxError) return reply(400, { error: '请求内容无效。' })
              reply(500, { error: '请求失败，请稍后重试。' })
            }
          })
        },
      },
    ],
  }
})
