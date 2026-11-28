import { defineConfig, loadEnv } from 'vite'
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { AiRequestError, DEFAULT_AIPING_MODEL, executeAiTask } from './server/ai-core.js'
import { executeAgentRequest } from './server/agent-core.js'
import { allowDiscoveryRequest } from './server/discovery-rate-limit.js'
import { createPublicSearch } from './server/public-search.js'
import { createPublicCrawler } from './server/public-crawler.js'
import { createSearxncrawlMcp } from './server/searxncrawl-mcp.js'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const searchEnv = loadEnv(mode, process.cwd(), 'SEARXCRAWL_')
  return {
    build: { rollupOptions: { input: resolve('index.html') } },
    plugins: [
      react(),
      {
        name: 'baylink-local-qr-demo-api',
        async configureServer(server) {
          const { createPersistentDemoMiddleware } = await import('./demo/api.mjs')
          const demo = createPersistentDemoMiddleware(undefined, false)
          server.middlewares.use((req, res, next) => {
            const path = req.url?.split('?')[0] ?? ''
            if (path !== '/demo.html' && !path.startsWith('/api/demo/')) return next()
            const address = req.socket.remoteAddress
            if (address !== '127.0.0.1' && address !== '::1' && address !== '::ffff:127.0.0.1') {
              res.writeHead(404).end()
              return
            }
            return demo.middleware(req, res, next)
          })
          server.httpServer?.once('close', demo.close)
        },
      },
      {
        name: 'baylink-agent-local-api',
        configureServer(server) {
          server.middlewares.use('/api/agent', async (req, res) => {
            const reply = (status: number, payload: unknown) => {
              res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
              res.end(JSON.stringify(payload))
            }
            if (req.method !== 'POST') return reply(405, { error: '只支持 POST 请求。' })
            if (!allowDiscoveryRequest(`agent:${req.socket.remoteAddress ?? 'local'}`)) {
              return reply(429, { error: 'Agent 请求较多，请稍后重试。' })
            }
            try {
              let search
              try {
                search = createPublicSearch({
                  mcpEndpoint: searchEnv.SEARXCRAWL_MCP_URL,
                  mcpToken: searchEnv.SEARXCRAWL_MCP_TOKEN,
                  mcpSearchTool: searchEnv.SEARXCRAWL_SEARCH_TOOL,
                  searxngUrl: env.SEARXNG_URL,
                })
              } catch {}
              const chunks: Buffer[] = []
              let bytes = 0
              for await (const data of req) {
                const chunk = Buffer.isBuffer(data) ? data : Buffer.from(data)
                bytes += chunk.length
                if (bytes <= 16 * 1024) chunks.push(chunk)
              }
              if (bytes > 16 * 1024) return reply(413, { error: '请求内容过长，请缩短后重试。' })
              const result = await executeAgentRequest(JSON.parse(Buffer.concat(chunks).toString()), {
                apiKey: env.AIPING_API_KEY,
                model: env.AIPING_MODEL || DEFAULT_AIPING_MODEL,
                search,
              })
              return reply(200, result)
            } catch (error) {
              if (error instanceof AiRequestError || error?.publicMessage) return reply(error.status, { error: error.publicMessage })
              if (error instanceof SyntaxError) return reply(400, { error: '请求内容无效。' })
              return reply(500, { error: 'Agent 服务暂时不可用，请稍后重试。' })
            }
          })
        },
      },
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
      {
        name: 'baylink-community-discovery-api',
        configureServer(server) {
          server.middlewares.use('/api/community-discovery', async (req, res) => {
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
              const { DiscoveryRequestError, discoverCommunities } = await import('./server/community-discovery-core.js')
              const { DEFAULT_AIPING_MODEL, executeAiTask } = await import('./server/ai-core.js')
              const { allowDiscoveryRequest } = await import('./server/discovery-rate-limit.js')
              if (!allowDiscoveryRequest(req.socket.remoteAddress ?? 'local-client')) return reply(429, { error: '搜索请求较多，请稍后再试。' })
              const mcp = env.SEARXCRAWL_MCP_URL
                ? createSearxncrawlMcp({
                  endpoint: env.SEARXCRAWL_MCP_URL,
                  token: env.SEARXCRAWL_MCP_TOKEN,
                  searchTool: env.SEARXCRAWL_SEARCH_TOOL,
                  crawlTool: env.SEARXCRAWL_CRAWL_TOOL,
                })
                : env.SEARXNG_URL ? { search: createPublicSearch({ searxngUrl: env.SEARXNG_URL }), crawl: createPublicCrawler() } : undefined
              const aiOptions = env.AIPING_API_KEY
                ? { apiKey: env.AIPING_API_KEY, model: env.AIPING_MODEL || DEFAULT_AIPING_MODEL }
                : undefined
              const prepareSearch = aiOptions
                ? async (query: string) => {
                  const response = await executeAiTask({ task: 'prepare-community-search', input: { query } }, aiOptions)
                  return response.result.queries
                }
                : undefined
              const extract = aiOptions
                ? async (input: unknown) => {
                  const response = await executeAiTask({ task: 'extract-communities', input }, aiOptions)
                  return response.result
                }
                : undefined
              const result = await discoverCommunities(JSON.parse(Buffer.concat(chunks).toString()), { mcp, prepareSearch, extract })
              reply(200, result)
            } catch (error) {
              if (error instanceof SyntaxError) return reply(400, { error: '请求内容无效。' })
              if (error instanceof AiRequestError) return reply(error.status, { error: error.publicMessage })
              if (error instanceof Error && error.name === 'DiscoveryRequestError') return reply(Number((error as Error & { status?: number }).status) || 400, { error: (error as Error & { publicMessage?: string }).publicMessage })
              if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) return reply(504, { error: '公开社群搜索响应超时，请稍后重试。' })
              if (!env.SEARXCRAWL_MCP_URL && !env.SEARXNG_URL) return reply(503, { error: '公开社群搜索服务尚未配置。' })
              reply(502, { error: '公开社群搜索暂时不可用，请稍后重试。' })
            }
          })
        },
      },
    ],
  }
})
