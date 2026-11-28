import { AiRequestError } from './ai-core.js'
import { createSearxncrawlMcp } from './searxncrawl-mcp.js'

function safeFailure(status = 502) {
  return new AiRequestError(status, '网络搜索暂时不可用，请稍后重试。')
}

export function createPublicSearch({ mcpEndpoint, mcpToken, mcpSearchTool, searxngUrl, fetchImpl = fetch } = {}) {
  if (!mcpEndpoint && !searxngUrl) throw new AiRequestError(503, '搜索服务尚未配置。')
  if (mcpEndpoint) {
    return createSearxncrawlMcp({ endpoint: mcpEndpoint, token: mcpToken, searchTool: mcpSearchTool, fetchImpl }).search
  }

  let baseUrl
  try {
    baseUrl = new URL(searxngUrl)
    if (!['http:', 'https:'].includes(baseUrl.protocol) || baseUrl.username || baseUrl.password) throw new Error()
  } catch {
    throw new AiRequestError(503, '搜索服务配置无效。')
  }

  return async function search(query) {
    const url = new URL('search', baseUrl.href.endsWith('/') ? baseUrl : `${baseUrl.href}/`)
    url.searchParams.set('q', query)
    url.searchParams.set('format', 'json')
    let response
    try {
      response = await fetchImpl(url, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(9_000),
      })
    } catch (error) {
      if (error?.name === 'TimeoutError' || error?.name === 'AbortError') throw new AiRequestError(504, '网络搜索响应超时，请稍后重试。')
      throw safeFailure()
    }
    if (!response.ok) throw safeFailure([429, 503].includes(response.status) ? response.status : 502)
    try {
      return await response.json()
    } catch {
      throw safeFailure()
    }
  }
}
