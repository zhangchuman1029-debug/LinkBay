let requestId = 0

function parseResponse(response, text) {
  if (!response.ok) throw new Error('MCP 服务暂时不可用。')
  if (!text.trim()) return undefined
  if (response.headers.get('content-type')?.includes('text/event-stream')) {
    const events = text.split(/\r?\n\r?\n/)
    for (const event of events.reverse()) {
      const data = event.split(/\r?\n/).filter((line) => line.startsWith('data:')).map((line) => line.slice(5).trim()).join('\n')
      if (!data) continue
      try { return JSON.parse(data) } catch { continue }
    }
    return undefined
  }
  return JSON.parse(text)
}

export function createSearxncrawlMcp({ endpoint, token, searchTool, crawlTool, fetchImpl = fetch }) {
  if (!endpoint) throw new Error('SEARXCRAWL_MCP_URL is required.')
  const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }
  if (token) headers.Authorization = `Bearer ${token}`
  let sessionId
  let protocolVersion
  let initialization
  let toolsPromise

  async function send(method, params = {}, notification = false) {
    const id = ++requestId
    const request = notification
      ? { jsonrpc: '2.0', method, params }
      : { jsonrpc: '2.0', id, method, params }
    const response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        ...headers,
        ...(sessionId ? { 'Mcp-Session-Id': sessionId } : {}),
        ...(protocolVersion ? { 'MCP-Protocol-Version': protocolVersion } : {}),
      },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(18_000),
    })
    sessionId = response.headers.get('Mcp-Session-Id') || sessionId
    if (method === 'initialize') protocolVersion = '2025-03-26'
    if (notification) {
      if (!response.ok) throw new Error('MCP 初始化失败。')
      return undefined
    }
    const payload = parseResponse(response, await response.text())
    if (payload?.error) throw new Error('MCP 工具调用失败。')
    return payload?.result
  }

  async function initialize() {
    if (!initialization) {
      initialization = (async () => {
        await send('initialize', {
          protocolVersion: '2025-03-26',
          capabilities: {},
          clientInfo: { name: 'baylink-community-discovery', version: '1.0.0' },
        })
        await send('notifications/initialized', {}, true)
      })()
    }
    return initialization
  }

  async function getTools() {
    if (!toolsPromise) toolsPromise = initialize().then(() => send('tools/list'))
    const result = await toolsPromise
    return result?.tools ?? []
  }

  async function callTool(action, value) {
    const tools = await getTools()
    const preferredName = action === 'search' ? searchTool ?? process.env.SEARXCRAWL_SEARCH_TOOL : crawlTool ?? process.env.SEARXCRAWL_CRAWL_TOOL
    const tool = tools.find((item) => preferredName && item.name === preferredName)
      ?? tools.find((item) => action === 'search' ? /search/i.test(item.name) : /crawl|fetch|page/i.test(item.name))
    if (!tool) throw new Error(`未找到 searxNcrawl ${action} 工具。`)
    const properties = tool.inputSchema?.properties ?? {}
    const names = Object.keys(properties)
    const expected = action === 'search' ? ['query', 'q', 'search_query'] : ['url', 'uri', 'urls']
    const field = expected.find((name) => names.includes(name)) ?? names[0]
    if (!field) throw new Error(`searxNcrawl ${action} 工具缺少输入字段。`)
    const argumentValue = properties[field]?.type === 'array' && !Array.isArray(value) ? [value] : value
    const result = await send('tools/call', { name: tool.name, arguments: { [field]: argumentValue } })
    if (result?.isError) throw new Error(`searxNcrawl ${action} 调用失败。`)
    if (result?.structuredContent) return result.structuredContent
    const text = result?.content?.filter((item) => item.type === 'text').map((item) => item.text).join('\n')
    if (text) {
      try { return JSON.parse(text) } catch { return text }
    }
    return result
  }

  return {
    search: (query) => callTool('search', query),
    crawl: (url) => callTool('crawl', url),
  }
}
