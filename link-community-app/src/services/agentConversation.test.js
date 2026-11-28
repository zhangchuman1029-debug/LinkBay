import test from 'node:test'
import assert from 'node:assert/strict'

const communities = [
  { id: 'slow-table', name: '慢桌计划', city: '香港 · 中环', category: '生活 · 咖啡', description: '和新朋友喝咖啡聊天。', members: 54 },
  { id: 'hike-together', name: '山海之间', city: '深圳 · 香港', category: '户外 · 徒步', description: '周末徒步认识沿途的人。', members: 210 },
  { id: 'joined-photo', name: '街拍小组', city: '香港', category: '摄影', description: '一起拍摄香港街景。', members: 18, joined: true },
]

test('recognizes natural-language open-community discovery and filters to unjoined communities', async () => {
  const { discoverOpenCommunities, inferGuideIntent } = await import('./agentConversation.ts')
  const query = '香港有哪些可以加入的开放社群？我对咖啡感兴趣'
  assert.equal(inferGuideIntent(query), 'discover')
  assert.deepEqual(discoverOpenCommunities(communities, query).map((community) => community.id), ['slow-table'])
})

test('does not show every city community when an unsupported interest has no directory match', async () => {
  const { discoverOpenCommunities } = await import('./agentConversation.ts')
  assert.deepEqual(discoverOpenCommunities(communities, '我对陶艺方向感兴趣，请推荐香港相关开放社群'), [])
})

test('asks for missing event-planning details and accepts them in a follow-up', async () => {
  const { getMissingPlanFields, mergePlanDetails } = await import('./agentConversation.ts')
  const initial = mergePlanDetails('我想策划一个活动', {})
  assert.deepEqual(getMissingPlanFields(initial), ['主题', '城市', '人数', '预算', '日期', '地点'])
  const completed = mergePlanDetails('漫展活动，香港，12人，预算3000元', initial)
  assert.deepEqual(getMissingPlanFields(completed), ['日期', '地点'])
  assert.deepEqual(completed, { theme: '漫展', city: '香港', participants: 12, budget: 3000 })
})

test('suggested defaults can complete an unfinished event draft after confirmation', async () => {
  const { getMissingPlanFields, mergePlanDetails } = await import('./agentConversation.ts')
  const initial = mergePlanDetails('帮我策划活动', {})
  const followUp = mergePlanDetails('好，按建议来', initial)
  const completed = {
    theme: followUp.theme ?? '城市漫步',
    city: followUp.city ?? '深圳',
    participants: followUp.participants ?? 10,
    budget: followUp.budget ?? (followUp.participants ?? 10) * 100,
    date: followUp.date ?? '下周末',
    location: followUp.location ?? '香港公共场地（待确认）',
  }
  assert.deepEqual(getMissingPlanFields(completed), [])
  assert.deepEqual(completed, { theme: '城市漫步', city: '深圳', participants: 10, budget: 1000, date: '下周末', location: '香港公共场地（待确认）' })
})

test('recognizes planning intent without losing supplied constraints', async () => {
  const { inferGuideIntent, mergePlanDetails, getMissingPlanFields } = await import('./agentConversation.ts')
  const query = '帮我策划一场香港漫展活动，12人，预算3000元，下周六，地点铜锣湾'
  const draft = mergePlanDetails(query, {})
  assert.equal(inferGuideIntent(query), 'plan')
  assert.deepEqual(getMissingPlanFields(draft), [])
  assert.deepEqual(draft, { theme: '漫展', city: '香港', participants: 12, budget: 3000, date: '下周六', location: '铜锣湾' })
})

test('asks for a date and venue and parses them during event-planning follow-up', async () => {
  const { getMissingPlanFields, mergePlanDetails } = await import('./agentConversation.ts')
  const partial = mergePlanDetails('策划漫展，香港，12人，预算3000元', {})
  assert.deepEqual(getMissingPlanFields(partial), ['日期', '地点'])
  const complete = mergePlanDetails('下周六，地点铜锣湾', partial)
  assert.deepEqual(getMissingPlanFields(complete), [])
  assert.deepEqual(complete, { theme: '漫展', city: '香港', participants: 12, budget: 3000, date: '下周六', location: '铜锣湾' })
})

test('requests a valid participant count and budget range', async () => {
  const { getMissingPlanFields } = await import('./agentConversation.ts')
  assert.deepEqual(getMissingPlanFields({ theme: '漫展', city: '香港', participants: 500, budget: 30_000, date: '周末', location: '中环' }), ['人数', '预算'])
})

test('platform questions and unrelated follow-ups stay in chat while activity discovery stays available', async () => {
  const { inferGuideIntent, resolveGuideIntent } = await import('./agentConversation.ts')
  assert.equal(inferGuideIntent('BayLink 的社群是怎么加入的？'), 'help')
  assert.equal(inferGuideIntent('这个周末香港有哪些摄影活动？'), 'event-discovery')
  assert.equal(resolveGuideIntent('谢谢，你能介绍一下自己吗？', { city: '香港' }), 'help')
  assert.equal(resolveGuideIntent('下周六，地点铜锣湾', { city: '香港' }), 'plan')
  assert.equal(resolveGuideIntent('好，按建议来', { city: '香港' }), 'plan')
})
