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
