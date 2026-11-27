import test from 'node:test'
import assert from 'node:assert/strict'

async function loadService() {
  return import('./ai.js')
}

test('activity plan client sends only task input to the same-origin API', async () => {
  const { requestActivityPlan } = await loadService()
  let requestUrl
  let requestOptions
  const result = { lead: '一起探索城市。', timeline: [], budget: [] }

  const output = await requestActivityPlan(
    { eventType: '城市漫步', participants: 12, budget: 500, city: '深圳' },
    async (url, options) => {
      requestUrl = url
      requestOptions = options
      return { ok: true, json: async () => ({ task: 'plan', result }) }
    },
  )

  assert.equal(requestUrl, '/api/ai')
  assert.equal(requestOptions.method, 'POST')
  assert.equal(requestOptions.headers['Content-Type'], 'application/json')
  assert.deepEqual(JSON.parse(requestOptions.body), {
    task: 'plan',
    input: { eventType: '城市漫步', participants: 12, budget: 500, city: '深圳' },
  })
  assert.deepEqual(output, result)
})

test('community recommendation client returns only the matching task result', async () => {
  const { requestCommunityRecommendations } = await loadService()
  const input = { interests: ['摄影'], communities: [{ id: 'c1', name: '影像社' }] }
  const result = { items: [{ communityId: 'c1', reason: '兴趣相近。' }] }

  const output = await requestCommunityRecommendations(input, async (_url, options) => {
    assert.deepEqual(JSON.parse(options.body), { task: 'recommend', input })
    return { ok: true, json: async () => ({ task: 'recommend', result }) }
  })

  assert.deepEqual(output, result)
})

test('client surfaces safe server errors and rejects mismatched response tasks', async () => {
  const { requestActivityPlan } = await loadService()
  const input = { eventType: '城市漫步', participants: 12, budget: 500, city: '深圳' }

  await assert.rejects(
    requestActivityPlan(input, async () => ({ ok: false, json: async () => ({ error: 'AI 服务尚未配置。' }) })),
    /AI 服务尚未配置/,
  )
  await assert.rejects(
    requestActivityPlan(input, async () => ({ ok: true, json: async () => ({ task: 'recommend', result: {} }) })),
    /无法识别的结果/,
  )
})

test('recommendation resolution preserves ranked order and ignores nonexistent communities', async () => {
  const { resolveCommunityRecommendations } = await loadService()
  const communities = [
    { id: 'c1', name: '影像社' },
    { id: 'c2', name: '徒步社' },
  ]

  const resolved = resolveCommunityRecommendations([
    { communityId: 'c2', reason: '适合周末徒步。' },
    { communityId: 'missing', reason: '不应新增社群。' },
    { communityId: 'c1', reason: '可以一起拍照。' },
    { communityId: 'c2', reason: '重复项。' },
  ], communities)

  assert.deepEqual(resolved, [
    { community: communities[1], reason: '适合周末徒步。' },
    { community: communities[0], reason: '可以一起拍照。' },
  ])
})
