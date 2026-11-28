import test from 'node:test'
import assert from 'node:assert/strict'
import { executeAgentRequest } from './agent-core.js'

function mockAi(answer, calls = []) {
  return async (url, options) => {
    calls.push({ url, body: JSON.parse(options.body) })
    return Response.json({ choices: [{ message: { content: answer } }] })
  }
}

test('public activity search grounds the answer in numbered snippets and returns the actual source URL', async () => {
  const calls = []
  const response = await executeAgentRequest({ task: 'events', message: '香港 12 月的电影活动' }, {
    apiKey: 'test-key',
    search: async (query) => {
      assert.match(query, /香港 12 月的电影活动/)
      return { results: [{ title: '香港独立电影放映', url: 'https://example.org/events/film', content: '12 月 12 日在香港举办公开放映。', published_date: '2026-11-20' }] }
    },
    fetchImpl: mockAi('{"answer":"12 月 12 日在香港有公开放映 [1]。"}', calls),
  })
  assert.equal(calls[0].url, 'https://aiping.cn/api/v1/chat/completions')
  const evidence = JSON.parse(calls[0].body.messages.at(-1).content)
  assert.equal(evidence.sources[0].citation, 1)
  assert.equal(evidence.sources[0].excerpt, '12 月 12 日在香港举办公开放映。')
  assert.equal(response.sources[0].url, 'https://example.org/events/film')
  assert.match(response.answer, /\[1\]/)
})

test('searches each selected community without exposing invite tokens and rejects unrelated results', async () => {
  const queries = []
  const response = await executeAgentRequest({
    task: 'events',
    message: '近期活动 https://t.me/+privateMessageInvite',
    communities: [
      { platform: 'telegram', name: '海边摄影', url: 'https://t.me/seaside_photo' },
      { platform: 'discord', name: '深港摄影小组', url: 'https://discord.gg/privateSavedInvite' },
    ],
  }, {
    apiKey: 'test-key',
    search: async (query) => {
      queries.push(query)
      return [
        { title: '近期活动', url: 'https://t.me/s/seaside_photo/8', snippet: '公开活动' },
        { title: '其他活动', url: 'https://t.me/s/other_channel/5', content: '无关活动' },
        { title: '深港摄影小组', url: 'https://discord.com/blog/example', content: '公开活动' },
      ]
    },
    fetchImpl: mockAi('{"answer":"两个社群都有公开活动 [1][2]。"}'),
  })
  assert.equal(queries.length, 2)
  assert.ok(queries.some((query) => query.startsWith('site:t.me/s/seaside_photo')))
  assert.ok(queries.some((query) => query.startsWith('site:discord.com 深港摄影小组')))
  assert.doesNotMatch(queries.join(' '), /privateMessageInvite|privateSavedInvite/)
  assert.deepEqual(response.sources.map(({ community }) => community), ['海边摄影', '深港摄影小组'])
})

test('chat calls the model with recent context and drops pasted URLs', async () => {
  const calls = []
  const response = await executeAgentRequest({
    task: 'chat', message: '怎么了解平台？ https://t.me/+private',
    history: [{ role: 'user', content: '你好' }],
  }, { apiKey: 'test-key', fetchImpl: mockAi('可以从公开的活动页发现聚会。', calls) })
  assert.equal(calls.length, 1)
  assert.equal(calls[0].body.messages[1].content, '你好')
  assert.equal(calls[0].body.messages[2].content, '怎么了解平台？')
  assert.deepEqual(response.sources, [])
})

test('an invite-only selection asks for a public identifier without querying for private content', async () => {
  const response = await executeAgentRequest({
    task: 'events', message: '整理近期活动',
    communities: [{ platform: 'whatsapp', name: '', url: 'https://chat.whatsapp.com/privateToken' }],
  }, { search: async () => assert.fail('must not search private invite') })
  assert.match(response.answer, /公开名称/)
  assert.deepEqual(response.sources, [])
})

test('returns public source links even if AIPing summarization is unavailable', async () => {
  const response = await executeAgentRequest({ task: 'events', message: '活动' }, {
    search: async () => [{ title: '公开来源', link: 'https://example.org/events', snippet: '公开日程。' }],
  })
  assert.match(response.answer, /AI 服务尚未配置/)
  assert.equal(response.sources[0].url, 'https://example.org/events')
})

test('public search distinguishes missing configuration, provider failure and empty results', async () => {
  const request = { task: 'events', message: '香港活动' }
  await assert.rejects(executeAgentRequest(request), (error) => error.status === 503)
  await assert.rejects(
    executeAgentRequest(request, { search: async () => { throw new Error('private provider response') } }),
    (error) => error.status === 502 && !error.publicMessage.includes('private provider response'),
  )
  const response = await executeAgentRequest(request, { search: async () => [] })
  assert.deepEqual(response.sources, [])
  assert.match(response.answer, /没有搜到/)
})

test('filters non-HTTPS, duplicate and private group entry links from public sources', async () => {
  const response = await executeAgentRequest({ task: 'communities', message: '香港社群' }, {
    search: async () => [
      { title: '来源', url: 'https://example.org/one', content: '公开消息。' },
      { title: '重复', url: 'https://example.org/one#anchor', content: '重复。' },
      { title: '非 HTTPS', url: 'http://example.org/two', content: '不应采用。' },
      { title: '群组', url: 'https://chat.whatsapp.com/privateToken', content: '不应采用。' },
    ],
  })
  assert.deepEqual(response.sources.map(({ url }) => url), ['https://example.org/one'])
})

test('rejects unsupported tasks and oversized conversation histories', async () => {
  await assert.rejects(executeAgentRequest({ task: 'free-proxy', message: '问题' }), (error) => error.status === 400)
  await assert.rejects(executeAgentRequest({
    task: 'chat', message: '问题', history: Array.from({ length: 9 }, () => ({ role: 'user', content: '过长历史' })),
  }), (error) => error.status === 400)
})
