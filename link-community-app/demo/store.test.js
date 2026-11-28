import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

test('two distinct members confirm creation and membership survives restart', async t => {
  const { openStore } = await import('./store.mjs')
  const directory = mkdtempSync(join(tmpdir(), 'baylink-demo-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const file = join(directory, 'demo.sqlite')
  let store = openStore(file)
  try {
    const [owner, first, second] = accounts(store)
    const { id, token } = store.create(owner, '本地摄影社')
    assert.throws(() => store.scan(owner, token), { status: 409 })
    store.scan(first, token)
    store.scan(first, token)
    assert.equal(store.dashboard(owner).owned.find(item => item.id === id).count, 1)
    assert.throws(() => store.complete(owner, id), { status: 409 })
    store.scan(second, token)
    assert.throws(() => store.complete(second, id), { status: 403 })
    store.complete(owner, id)
    assert.throws(() => store.scan(second, token), { status: 410 })
    store.close()
    store = openStore(file)
    assert.ok(store.dashboard(second).joined.some(item => item.id === id))
  } finally {
    store.close()
  }
})

test('join QR expires, can be claimed by one member, and only the organizer can approve', async () => {
  const { openStore } = await import('./store.mjs')
  let now = 0
  const store = openStore(':memory:', () => now)
  try {
    const [owner, first, second] = accounts(store)
    const id = store.dashboard(owner).owned[0].id
    const expired = store.issue(owner, id, 'join')
    now = expired.expires
    assert.throws(() => store.scan(first, expired.token), { status: 410 })
    const invitation = store.issue(owner, id, 'join')
    const request = store.scan(first, invitation.token)
    assert.equal(store.scan(first, invitation.token).id, request.id)
    assert.throws(() => store.scan(second, invitation.token), { status: 409 })
    assert.throws(() => store.approve(second, request.id), { status: 403 })
    assert.equal(store.dashboard(first).joined.length, 0)
    now = invitation.expires
    store.approve(owner, request.id)
    assert.equal(store.dashboard(first).requests[0].status, 'approved')
    assert.equal(store.dashboard(first).joined[0].id, id)
    assert.throws(() => store.approve(owner, request.id), { status: 409 })
  } finally {
    store.close()
  }
})

test('sessions authenticate only seeded accounts and logout invalidates the token', async () => {
  const { openStore } = await import('./store.mjs')
  const store = openStore(':memory:')
  try {
    assert.throws(() => store.login('organizer@baylink.test', 'wrong'), { status: 401 })
    const { token } = store.login('organizer@baylink.test', 'BayLinkDemo123!')
    assert.equal(store.authenticate(token).id, 'organizer')
    store.logout(token)
    assert.equal(store.authenticate(token), null)
  } finally {
    store.close()
  }
})

function accounts(store) {
  return ['organizer', 'member1', 'member2'].map(name =>
    store.login(name + '@baylink.test', 'BayLinkDemo123!').user)
}
