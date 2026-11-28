import test from 'node:test'
import assert from 'node:assert/strict'

test('discovery combines city, interest and small-group preferences', async () => {
  const { discover } = await import('./agent.ts')
  const catalog = [
    { id: 'a', name: '香港咖啡', city: '香港', category: '咖啡', description: '', members: 38 },
    { id: 'b', name: '深圳咖啡', city: '深圳', category: '咖啡', description: '', members: 88 },
    { id: 'c', name: '深圳相机', city: '深圳', category: '摄影', description: '', members: 15 },
  ]
  assert.deepEqual(discover(catalog, '想在香港找咖啡小组').map((item) => item.id), ['a'])
  assert.deepEqual(discover(catalog, '香港摄影'), [])
})

test('event mock respects budget and retains the selected date and venue', async () => {
  const { agentService } = await import('./agent.ts')
  const plan = await agentService.plan({
    eventType: '桌游', participants: 12, budget: 159.91, city: '深圳', date: '2026-12-12', location: '南山',
  }, async () => new Response('{}', { status: 503 }))
  assert.equal(plan.source, 'demo')
  assert.match(plan.promo, /2026-12-12.*南山/)
  assert.ok(Math.abs(plan.budget.reduce((sum, item) => sum + item.amount, 0) - 159.91) < 0.00001)
})

test('agent client sends conversation context and only user-saved external community links', async () => {
  const { agentService } = await import('./agent.ts')
  let request
  const result = await agentService.ask({
    task: 'communities',
    message: '近期有哪些活动？',
    history: [{ role: 'user', content: '你好' }],
    communities: [
      { platform: 'telegram', name: '摄影小组', externalUrl: 'https://t.me/+invite', id: 'one', ownerId: 'user', externalCommunityId: null, description: '', avatarUrl: null, connectionStatus: 'link_saved', permissionScope: [], profileSource: 'user', isDemo: false, createdAt: '', updatedAt: '' },
      { platform: 'other', name: '其他社群', externalUrl: 'https://example.com/group', id: 'two', ownerId: 'user', externalCommunityId: null, description: '', avatarUrl: null, connectionStatus: 'link_saved', permissionScope: [], profileSource: 'user', isDemo: false, createdAt: '', updatedAt: '' },
    ],
  }, async (url, options) => {
    request = { url, body: JSON.parse(options.body) }
    return Response.json({ task: 'communities', answer: '找到公开信息。', sources: [] })
  })

  assert.equal(request.url, '/api/agent')
  assert.equal(request.body.message, '近期有哪些活动？')
  assert.deepEqual(request.body.communities, [{ platform: 'telegram', name: '摄影小组', url: 'https://t.me/+invite' }])
  assert.equal(result.answer, '找到公开信息。')
})

test('event plan request sends confirmed date and venue to the AI service', async () => {
  const { agentService } = await import('./agent.ts')
  let requestBody
  await agentService.plan({
    eventType: '漫展', participants: 12, budget: 3000, city: '香港', date: '下周六', location: '铜锣湾',
  }, async (_url, options) => {
    requestBody = JSON.parse(options.body)
    return new Response(JSON.stringify({
      task: 'plan',
      result: {
        lead: '一场轻松的漫展主题聚会。',
        timeline: [
          { time: '14:00', title: '集合', description: '互相认识。' },
          { time: '14:30', title: '主题交流', description: '分享喜欢的作品。' },
          { time: '16:00', title: '合照', description: '拍照并交流。' },
        ],
        budget: [{ label: '场地', amount: 2000 }, { label: '物料', amount: 1000 }],
      },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } })
  })
  assert.deepEqual(requestBody, {
    task: 'plan',
    input: { eventType: '漫展', participants: 12, budget: 3000, city: '香港', date: '下周六', location: '铜锣湾' },
  })
})

test('a long Agent answer can be followed up without exceeding the history limit', async () => {
  const { agentService } = await import('./agent.ts')
  const { executeAgentRequest } = await import('../../server/agent-core.js')
  const result = await agentService.ask({
    task: 'chat', message: '请继续', history: [{ role: 'assistant', content: '这是上一轮回答。'.repeat(150) }],
  }, async (_url, options) => {
    const payload = await executeAgentRequest(JSON.parse(options.body), {
      apiKey: 'test-key',
      fetchImpl: async () => Response.json({ choices: [{ message: { content: '可以继续。' } }] }),
    })
    return Response.json(payload)
  })
  assert.equal(result.answer, '可以继续。')
})

test('a non-JSON gateway error gives a readable chat error', async () => {
  const { agentService } = await import('./agent.ts')
  await assert.rejects(agentService.ask({ task: 'chat', message: '你好', history: [] },
    async () => new Response('<html>Gateway timeout</html>', { status: 504 })), /对话响应超时/)
})
