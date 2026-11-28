import test from 'node:test'
import assert from 'node:assert/strict'
import { createSearxncrawlMcp } from './searxncrawl-mcp.js'

test('initializes the protected MCP session and maps search and crawl calls to tool schemas', async () => {
  const requests = []
  const tools = [
    { name: 'web_search', inputSchema: { properties: { q: { type: 'string' } } } },
    { name: 'crawl_page', inputSchema: { properties: { url: { type: 'string' } } } },
  ]
  const fetchImpl = async (_url, options) => {
    const request = JSON.parse(options.body)
    requests.push({ request, authorization: options.headers.Authorization, sessionId: options.headers['Mcp-Session-Id'], protocolVersion: options.headers['MCP-Protocol-Version'] })
    if (request.method === 'initialize') {
      return new Response(JSON.stringify({ jsonrpc: '2.0', id: request.id, result: { protocolVersion: '2025-03-26', capabilities: {}, serverInfo: { name: 'searxncrawl', version: '1' } } }), { headers: { 'Content-Type': 'application/json', 'Mcp-Session-Id': 'test-session' } })
    }
    if (request.method === 'notifications/initialized') return new Response(null, { status: 202 })
    if (request.method === 'tools/list') return new Response(JSON.stringify({ jsonrpc: '2.0', id: request.id, result: { tools } }), { headers: { 'Content-Type': 'application/json' } })
    const value = request.params.name === 'web_search'
      ? { structuredContent: { results: [{ title: 'One', url: 'https://example.org/' }] } }
      : { structuredContent: { text: 'Crawled page' } }
    return new Response(JSON.stringify({ jsonrpc: '2.0', id: request.id, result: value }), { headers: { 'Content-Type': 'application/json' } })
  }
  const mcp = createSearxncrawlMcp({ endpoint: 'http://mcp.internal/mcp', token: 'server-only-token', fetchImpl })

  const search = await mcp.search('Hong Kong AI community')
  const crawl = await mcp.crawl('https://example.org/')

  assert.deepEqual(search, { results: [{ title: 'One', url: 'https://example.org/' }] })
  assert.deepEqual(crawl, { text: 'Crawled page' })
  assert.equal(requests.every(({ authorization }) => authorization === 'Bearer server-only-token'), true)
  assert.equal(requests.at(-1).sessionId, 'test-session')
  assert.equal(requests.at(-1).protocolVersion, '2025-03-26')
  assert.deepEqual(requests.filter(({ request }) => request.method === 'tools/call').map(({ request }) => request.params), [
    { name: 'web_search', arguments: { q: 'Hong Kong AI community' } },
    { name: 'crawl_page', arguments: { url: 'https://example.org/' } },
  ])
})
