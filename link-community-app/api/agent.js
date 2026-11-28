import { AiRequestError, DEFAULT_AIPING_MODEL } from '../server/ai-core.js'
import { executeAgentRequest } from '../server/agent-core.js'
import { allowDiscoveryRequest } from '../server/discovery-rate-limit.js'
import { createPublicSearch } from '../server/public-search.js'

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: '只支持 POST 请求。' })
  if (!allowDiscoveryRequest(`agent:${req.socket?.remoteAddress ?? 'serverless'}`)) {
    return res.status(429).json({ error: 'Agent 请求较多，请稍后重试。' })
  }
  try {
    let search
    try {
      search = createPublicSearch({
        mcpEndpoint: process.env.SEARXCRAWL_MCP_URL,
        mcpToken: process.env.SEARXCRAWL_MCP_TOKEN,
        mcpSearchTool: process.env.SEARXCRAWL_SEARCH_TOOL,
        searxngUrl: process.env.SEARXNG_URL,
      })
    } catch {}
    const result = await executeAgentRequest(req.body, {
      apiKey: process.env.AIPING_API_KEY,
      model: process.env.AIPING_MODEL || DEFAULT_AIPING_MODEL,
      search,
    })
    return res.status(200).json(result)
  } catch (error) {
    if (error instanceof AiRequestError) return res.status(error.status).json({ error: error.publicMessage })
    return res.status(error?.status ?? 500).json({ error: error?.publicMessage ?? 'Agent 服务暂时不可用，请稍后重试。' })
  }
}
