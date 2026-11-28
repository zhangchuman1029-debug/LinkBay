import test from 'node:test'
import assert from 'node:assert/strict'

function responseRecorder() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) { this.statusCode = code; return this },
    json(body) { this.body = body; return this },
  }
}

test('agent endpoint exposes only public error messages when search is not configured', async () => {
  const handler = (await import('../api/agent.js')).default
  const output = responseRecorder()
  const previous = process.env.SEARXCRAWL_MCP_URL
  delete process.env.SEARXCRAWL_MCP_URL
  try {
    await handler({ method: 'POST', body: { task: 'events', message: '香港活动' } }, output)
  } finally {
    if (previous !== undefined) process.env.SEARXCRAWL_MCP_URL = previous
  }
  assert.equal(output.statusCode, 503)
  assert.deepEqual(output.body, { error: '网络搜索服务尚未配置。' })
})

test('agent endpoint rejects unsupported methods', async () => {
  const handler = (await import('../api/agent.js')).default
  const output = responseRecorder()
  await handler({ method: 'GET' }, output)
  assert.equal(output.statusCode, 405)
})
