import test from 'node:test'
import assert from 'node:assert/strict'
import { createPublicSearch } from './public-search.js'

test('queries the configured SearXNG JSON endpoint and preserves indexed result links', async () => {
  let requestedUrl
  let requestedHeaders
  const search = createPublicSearch({
    searxngUrl: 'http://127.0.0.1:8080/',
    fetchImpl: async (url, options) => {
      requestedUrl = url.toString()
      requestedHeaders = options.headers
      return Response.json({ results: [{ title: '公开活动', url: 'https://example.org/event', content: '活动消息' }] })
    },
  })

  const result = await search('香港 摄影 公开活动')

  assert.equal(requestedUrl, 'http://127.0.0.1:8080/search?q=%E9%A6%99%E6%B8%AF+%E6%91%84%E5%BD%B1+%E5%85%AC%E5%BC%80%E6%B4%BB%E5%8A%A8&format=json')
  assert.match(requestedHeaders.Accept, /application\/json/)
  assert.equal(result.results[0].url, 'https://example.org/event')
})

test('uses the existing searxNcrawl MCP service when configured', async () => {
  let called = false
  const search = createPublicSearch({
    mcpEndpoint: 'https://search.example/mcp',
    mcpToken: 'server-token',
    searxngUrl: 'http://127.0.0.1:8080',
    fetchImpl: async (_url, options) => {
      const method = JSON.parse(options.body).method
      if (method === 'initialize') return Response.json({ result: {} }, { headers: { 'Mcp-Session-Id': 'test-session' } })
      if (method === 'notifications/initialized') return new Response(null, { status: 202 })
      if (method === 'tools/list') return Response.json({ result: { tools: [{ name: 'search', inputSchema: { properties: { query: {} } } }] } })
      called = true
      assert.equal(options.headers.Authorization, 'Bearer server-token')
      return Response.json({ result: { structuredContent: { results: [] } } })
    },
  })

  await search('香港活动')
  assert.equal(called, true)
})

test('rejects malformed search service configuration and maps failures safely', async () => {
  assert.throws(() => createPublicSearch({}), /搜索服务尚未配置/)
  const search = createPublicSearch({ searxngUrl: 'http://127.0.0.1:8080', fetchImpl: async () => new Response('secret upstream detail', { status: 503 }) })
  await assert.rejects(search('香港活动'), (error) => error.status === 503 && !error.publicMessage.includes('secret upstream detail'))
})
