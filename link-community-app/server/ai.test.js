import test from 'node:test'
import assert from 'node:assert/strict'

async function loadHandler() {
  return (await import('../api/ai.js')).default
}

function createResponseRecorder() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) {
      this.statusCode = code
      return this
    },
    json(body) {
      this.body = body
      return this
    },
  }
}

test('AI endpoint rejects methods other than POST', async () => {
  const handler = await loadHandler()
  const response = createResponseRecorder()

  await handler({ method: 'GET' }, response)

  assert.equal(response.statusCode, 405)
  assert.deepEqual(response.body, { error: '只支持 POST 请求。' })
})

test('AI endpoint returns a safe configuration error when the key is missing', async () => {
  const handler = await loadHandler()
  const response = createResponseRecorder()
  const previousKey = process.env.AIPING_API_KEY
  const previousModel = process.env.AIPING_MODEL
  delete process.env.AIPING_API_KEY
  process.env.AIPING_MODEL = 'test-model'

  try {
    await handler({ method: 'POST', body: { task: 'plan', input: { eventType: '城市漫步', participants: 12, budget: 500, city: '深圳' } } }, response)
  } finally {
    if (previousKey === undefined) delete process.env.AIPING_API_KEY
    else process.env.AIPING_API_KEY = previousKey
    if (previousModel === undefined) delete process.env.AIPING_MODEL
    else process.env.AIPING_MODEL = previousModel
  }

  assert.equal(response.statusCode, 503)
  assert.deepEqual(response.body, { error: 'AI 服务尚未配置。' })
})

test('AI endpoint returns task and validated result on success', async () => {
  const handler = await loadHandler()
  const response = createResponseRecorder()
  const previousKey = process.env.AIPING_API_KEY
  const previousModel = process.env.AIPING_MODEL
  const previousFetch = globalThis.fetch
  process.env.AIPING_API_KEY = 'test-key'
  delete process.env.AIPING_MODEL
  let requestedModel
  const plan = {
    lead: '沿街漫步，留时间认识彼此。',
    timeline: [
      { time: '15:00', title: '集合', description: '认识同行成员。' },
      { time: '15:30', title: '漫步', description: '一起探索街区。' },
      { time: '17:00', title: '分享', description: '交流今天的发现。' },
    ],
    budget: [{ label: '场地饮品', amount: 240 }, { label: '物料', amount: 160 }],
  }
  globalThis.fetch = async (_url, options) => {
    requestedModel = JSON.parse(options.body).model
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(plan) } }] }))
  }

  try {
    await handler({ method: 'POST', body: { task: 'plan', input: { eventType: '城市漫步', participants: 12, budget: 500, city: '深圳' } } }, response)
  } finally {
    if (previousKey === undefined) delete process.env.AIPING_API_KEY
    else process.env.AIPING_API_KEY = previousKey
    if (previousModel === undefined) delete process.env.AIPING_MODEL
    else process.env.AIPING_MODEL = previousModel
    globalThis.fetch = previousFetch
  }

  assert.equal(response.statusCode, 200)
  assert.deepEqual(response.body, { task: 'plan', result: plan })
  assert.equal(requestedModel, 'DeepSeek-R1-0528')
})
