import { DiscoveryRequestError, discoverCommunities } from '../server/community-discovery-core.js'
import { createSearxncrawlMcp } from '../server/searxncrawl-mcp.js'
import { createPublicSearch } from '../server/public-search.js'
import { createPublicCrawler } from '../server/public-crawler.js'
import { AiRequestError, DEFAULT_AIPING_MODEL, executeAiTask } from '../server/ai-core.js'
import { allowDiscoveryRequest } from '../server/discovery-rate-limit.js'

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: '只支持 POST 请求。' })
  const clientId = req.socket?.remoteAddress ?? 'serverless-client'
  if (!allowDiscoveryRequest(clientId)) return res.status(429).json({ error: '搜索请求较多，请稍后再试。' })
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {}
    const mcp = process.env.SEARXCRAWL_MCP_URL
      ? createSearxncrawlMcp({
        endpoint: process.env.SEARXCRAWL_MCP_URL,
        token: process.env.SEARXCRAWL_MCP_TOKEN,
        searchTool: process.env.SEARXCRAWL_SEARCH_TOOL,
        crawlTool: process.env.SEARXCRAWL_CRAWL_TOOL,
      })
      : process.env.SEARXNG_URL
        ? { search: createPublicSearch({ searxngUrl: process.env.SEARXNG_URL }), crawl: createPublicCrawler() }
        : undefined
    const aiOptions = process.env.AIPING_API_KEY
      ? { apiKey: process.env.AIPING_API_KEY, model: process.env.AIPING_MODEL || DEFAULT_AIPING_MODEL }
      : undefined
    const prepareSearch = aiOptions
      ? async (query) => {
        const response = await executeAiTask({ task: 'prepare-community-search', input: { query } }, aiOptions)
        return response.result.queries
      }
      : undefined
    const extract = aiOptions
      ? async (input) => {
        const response = await executeAiTask({ task: 'extract-communities', input }, aiOptions)
        return response.result
      }
      : undefined
    const result = await discoverCommunities(body, { mcp, prepareSearch, extract })
    return res.status(200).json(result)
  } catch (error) {
    if (error instanceof DiscoveryRequestError) return res.status(error.status).json({ error: error.publicMessage })
    if (error instanceof AiRequestError) return res.status(error.status).json({ error: error.publicMessage })
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') return res.status(504).json({ error: '公开社群搜索响应超时，请稍后重试。' })
    if (!process.env.SEARXCRAWL_MCP_URL && !process.env.SEARXNG_URL) return res.status(503).json({ error: '公开社群搜索服务尚未配置。' })
    return res.status(502).json({ error: '公开社群搜索暂时不可用，请稍后重试。' })
  }
}
