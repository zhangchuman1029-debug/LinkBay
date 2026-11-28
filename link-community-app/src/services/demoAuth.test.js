import test from 'node:test'
import assert from 'node:assert/strict'
import { authenticateDemo, readDemoSession, clearDemoSession, canAccessAppScreen, createGuestDemoSession } from './demoAuth.js'

class MemoryStorage {
  values = new Map()
  getItem(key) { return this.values.get(key) ?? null }
  setItem(key, value) { this.values.set(key, value) }
  removeItem(key) { this.values.delete(key) }
}

test('demo registration validates fields and never stores the password', () => {
  const storage = new MemoryStorage()
  const result = authenticateDemo({ mode: 'register', email: 'zoe@example.com', password: 'eight-characters', confirmPassword: 'eight-characters' }, storage)

  assert.equal(result.ok, true)
  assert.equal(result.session.email, 'zoe@example.com')
  assert.equal(result.session.isDemo, true)
  assert.ok(![...storage.values.values()].some((value) => value.includes('eight-characters') || value.includes('anything')))
  assert.equal(readDemoSession(storage).email, 'zoe@example.com')
})

test('demo registration rejects invalid and mismatched credentials without creating a session', () => {
  const storage = new MemoryStorage()
  assert.equal(authenticateDemo({ mode: 'register', email: 'bad-email', password: 'short', confirmPassword: 'different' }, storage).ok, false)
  assert.equal(readDemoSession(storage), null)
})

test('demo login needs nonempty valid fields and creates only a demo session', () => {
  const storage = new MemoryStorage()
  assert.equal(authenticateDemo({ mode: 'login', email: '', password: '' }, storage).ok, false)
  const result = authenticateDemo({ mode: 'login', email: 'zoe@example.com', password: 'anything' }, storage)
  assert.equal(result.ok, true)
  assert.equal(readDemoSession(storage).isDemo, true)
  assert.ok(![...storage.values.values()].some((value) => value.includes('eight-characters') || value.includes('anything')))
})

test('only the public welcome and agent are available before demo login', () => {
  assert.equal(canAccessAppScreen(null, 'public'), true)
  assert.equal(canAccessAppScreen(null, 'assistant'), true)
  for (const screen of ['communities', 'feed', 'events', 'profile', 'detail', 'external-detail']) {
    assert.equal(canAccessAppScreen(null, screen), false, screen)
  }
  assert.equal(canAccessAppScreen({ email: 'zoe@example.com', isDemo: true }, 'communities'), true)
})

test('creates an in-memory guest demo session without asking for credentials or storing auth data', () => {
  const session = createGuestDemoSession('2026-11-28T00:00:00.000Z')
  assert.equal(session.isDemo, true)
  assert.equal(session.isGuest, true)
  assert.equal(session.email, 'guest@baylink.demo')
  assert.equal(session.createdAt, '2026-11-28T00:00:00.000Z')
  assert.equal(canAccessAppScreen(session, 'communities'), true)
})

test('logout clears the demo session', () => {
  const storage = new MemoryStorage()
  authenticateDemo({ mode: 'login', email: 'zoe@example.com', password: 'demo-password' }, storage)
  clearDemoSession(storage)
  assert.equal(readDemoSession(storage), null)
})
