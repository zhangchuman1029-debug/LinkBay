import test from 'node:test'
import assert from 'node:assert/strict'

const plan = {
  lead: '在街区慢慢走，留时间认识彼此。',
  timeline: [
    { time: '15:00', title: '街角集合', description: '认识同行成员。' },
    { time: '15:30', title: '沿街漫步', description: '一起发现街区细节。' },
    { time: '17:00', title: '分享与交流', description: '找个地方聊聊见闻。' },
  ],
  budget: [
    { label: '饮品与场地', amount: 240 },
    { label: '活动物料', amount: 160 },
  ],
}

const planRequest = {
  task: 'plan',
  input: { eventType: '城市漫步', participants: 12, budget: 500, city: '深圳' },
}

const recommendationRequest = {
  task: 'recommend',
  input: {
    interests: ['摄影'],
    communities: [
      { id: 'c1', name: '影像社', category: '兴趣', city: '深圳', description: '一起拍照。' },
    ],
  },
}

function upstreamResponse(content, status = 200) {
  return new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status })
}

async function loadCore() {
  return import('./ai-core.js')
}

test('plan calls AIPing with the configured model and validates its JSON result', async () => {
  const { executeAiTask } = await loadCore()
  const fetchImpl = async (url, options) => {
    assert.equal(url, 'https://aiping.cn/api/v1/chat/completions')
    assert.equal(options.headers.Authorization, 'Bearer test-key')
    const request = JSON.parse(options.body)
    assert.equal(request.model, 'test-model')
    assert.deepEqual(request.response_format, { type: 'json_object' })
    assert.equal(request.stream, false)
    return upstreamResponse(JSON.stringify(plan))
  }

  const result = await executeAiTask(planRequest, {
    apiKey: 'test-key',
    model: 'test-model',
    fetchImpl,
  })

  assert.deepEqual(result, { task: 'plan', result: plan })
})

test('event plan prompt includes the requested date and venue', async () => {
  const { executeAiTask } = await loadCore()
  const plannedRequest = {
    task: 'plan',
    input: { eventType: '漫展', participants: 12, budget: 500, city: '香港', date: '下周六', location: '铜锣湾（待确认）' },
  }
  const fetchImpl = async (_url, options) => {
    const body = JSON.parse(options.body)
    const userPrompt = body.messages.find((message) => message.role === 'user').content
    assert.deepEqual(JSON.parse(userPrompt), plannedRequest.input)
    return upstreamResponse(JSON.stringify(plan))
  }
  await executeAiTask(plannedRequest, { apiKey: 'test-key', model: 'test-model', fetchImpl })
})

test('recommend removes unknown and duplicate community IDs', async () => {
  const { executeAiTask } = await loadCore()
  const fetchImpl = async () => upstreamResponse(JSON.stringify({ items: [
    { communityId: 'c1', reason: '兴趣相近。' },
    { communityId: 'unknown', reason: '不应展示。' },
    { communityId: 'c1', reason: '重复项。' },
  ] }))

  const result = await executeAiTask(recommendationRequest, {
    apiKey: 'test-key',
    model: 'test-model',
    fetchImpl,
  })

  assert.deepEqual(result, {
    task: 'recommend',
    result: { items: [{ communityId: 'c1', reason: '兴趣相近。' }] },
  })
})

test('rejects unsupported AI tasks before calling AIPing', async () => {
  const { executeAiTask } = await loadCore()
  let calls = 0

  await assert.rejects(
    executeAiTask({ task: 'unknown', input: {} }, {
      apiKey: 'test-key',
      model: 'test-model',
      fetchImpl: async () => { calls += 1 },
    }),
    (error) => error.status === 400,
  )
  assert.equal(calls, 0)
})

test('rejects missing AIPing credentials with a service configuration error', async () => {
  const { executeAiTask } = await loadCore()

  await assert.rejects(
    executeAiTask(planRequest, { apiKey: '', model: 'test-model' }),
    (error) => error.status === 503,
  )
})

test('rejects oversized request data before calling AIPing', async () => {
  const { executeAiTask } = await loadCore()
  let calls = 0
  const oversizedRequest = {
    task: 'recommend',
    input: { interests: ['摄影'], communities: [{ ...recommendationRequest.input.communities[0], description: 'x'.repeat(20_000) }] },
  }

  await assert.rejects(
    executeAiTask(oversizedRequest, {
      apiKey: 'test-key',
      model: 'test-model',
      fetchImpl: async () => { calls += 1 },
    }),
    (error) => error.status === 413,
  )
  assert.equal(calls, 0)
})

test('turns upstream errors into a safe gateway error', async () => {
  const { executeAiTask } = await loadCore()

  await assert.rejects(
    executeAiTask(planRequest, {
      apiKey: 'test-key',
      model: 'test-model',
      fetchImpl: async () => upstreamResponse('private provider details', 429),
    }),
    (error) => error.status === 429 && !error.publicMessage.includes('private provider details'),
  )
})

test('maps provider-specific failures to actionable safe messages', async () => {
  const { executeAiTask } = await loadCore()
  const cases = [
    [401, 502, 'AI 服务配置暂时不可用，请联系管理员。'],
    [402, 503, 'AI 服务额度暂时不可用，请稍后重试。'],
    [429, 429, 'AI 请求较多，请稍后重试。'],
    [503, 503, 'AI 服务暂时繁忙，请稍后重试。'],
  ]

  for (const [providerStatus, expectedStatus, expectedMessage] of cases) {
    await assert.rejects(
      executeAiTask(planRequest, {
        apiKey: 'test-key',
        model: 'test-model',
        fetchImpl: async () => new Response(JSON.stringify({ code: providerStatus, msg: 'private provider detail' }), { status: providerStatus }),
      }),
      (error) => error.status === expectedStatus && error.publicMessage === expectedMessage && !error.publicMessage.includes('private provider detail'),
    )
  }
})

test('reports upstream and first-token timeouts with distinct safe guidance', async () => {
  const { executeAiTask } = await loadCore()

  await assert.rejects(
    executeAiTask(planRequest, {
      apiKey: 'test-key', model: 'test-model',
      fetchImpl: async () => { const error = new Error('timeout'); error.name = 'TimeoutError'; throw error },
    }),
    (error) => error.status === 504 && error.publicMessage === 'AI 服务响应超时，请稍后重试。',
  )

  await assert.rejects(
    executeAiTask(planRequest, {
      apiKey: 'test-key', model: 'test-model',
      fetchImpl: async () => new Response(JSON.stringify({ code: 408, msg: 'private first-token timeout' }), { status: 408 }),
    }),
    (error) => error.status === 504 && error.publicMessage === 'AI 首段响应超时，请稍后重试。',
  )
})

test('rejects malformed activity plan output', async () => {
  const { executeAiTask } = await loadCore()

  await assert.rejects(
    executeAiTask(planRequest, {
      apiKey: 'test-key',
      model: 'test-model',
      fetchImpl: async () => upstreamResponse('{"lead":"missing required sections"}'),
    }),
    (error) => error.status === 502,
  )
})

test('extracts community details only from supplied sources and preserves source attribution', async () => {
  const { executeAiTask } = await loadCore()
  const input = {
    query: '香港 AI 社群',
    pages: [{ title: 'AI HK', sourceUrl: 'https://example.org/community', content: 'Public group for AI builders in Hong Kong.' }],
  }
  const fetchImpl = async (_url, options) => {
    const request = JSON.parse(options.body)
    assert.match(request.messages[0].content, /不可信/i)
    return upstreamResponse(JSON.stringify({ items: [{
      sourceIndex: 0,
      name: 'AI Hong Kong',
      description: 'A public community for AI builders.',
      platform: 'other',
      location: 'Hong Kong',
      interests: ['AI'],
      languages: ['English'],
      accessibility: 'public_content_accessible',
      summary: 'The page describes an AI community in Hong Kong.',
    }] }))
  }
  const result = await executeAiTask({ task: 'extract-communities', input }, {
    apiKey: 'test-key', model: 'test-model', fetchImpl,
  })
  assert.deepEqual(result.result.items[0], {
    id: 'community-0',
    name: 'AI Hong Kong',
    description: 'A public community for AI builders.',
    platform: 'other',
    sourceUrl: 'https://example.org/community',
    location: 'Hong Kong',
    interests: ['AI'],
    languages: ['English'],
    accessibility: 'public_content_accessible',
    summary: 'The page describes an AI community in Hong Kong.',
    publicEvents: [],
  })
})

test('prepares a bounded set of multilingual queries from the user request', async () => {
  const { executeAiTask } = await loadCore()
  const result = await executeAiTask({ task: 'prepare-community-search', input: { query: '香港 AI 社群' } }, {
    apiKey: 'test-key', model: 'test-model',
    fetchImpl: async (_url, options) => {
      const request = JSON.parse(options.body)
      assert.match(request.messages[0].content, /多语言/)
      return upstreamResponse(JSON.stringify({ queries: ['香港 AI 兴趣社群', 'Hong Kong artificial intelligence community', 'Hong Kong AI Discord group'] }))
    },
  })
  assert.deepEqual(result.result.queries, ['香港 AI 兴趣社群', 'Hong Kong artificial intelligence community', 'Hong Kong AI Discord group'])
})
