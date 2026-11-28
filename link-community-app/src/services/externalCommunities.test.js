import test from 'node:test'
import assert from 'node:assert/strict'
import {
  detectPlatform,
  validateExternalLink,
  createExternalCommunity,
  readExternalCommunities,
  saveExternalCommunity,
  removeExternalCommunity,
  externalCommunityStorageKey,
  externalContentStorageKey,
} from './externalCommunities.js'

class MemoryStorage {
  values = new Map()
  getItem(key) { return this.values.get(key) ?? null }
  setItem(key, value) { this.values.set(key, value) }
  removeItem(key) { this.values.delete(key) }
}

test('detects known platforms and leaves other HTTPS hosts as other', () => {
  assert.equal(detectPlatform('https://t.me/citywalkers'), 'telegram')
  assert.equal(detectPlatform('https://discord.gg/abc123'), 'discord')
  assert.equal(detectPlatform('https://chat.whatsapp.com/abc123'), 'whatsapp')
  assert.equal(detectPlatform('https://example.org/community'), 'other')
})

test('validates HTTPS links and rejects unsafe or malformed input', () => {
  assert.equal(validateExternalLink('https://t.me/citywalkers').ok, true)
  assert.equal(validateExternalLink('http://t.me/citywalkers').ok, false)
  assert.equal(validateExternalLink('javascript:alert(1)').ok, false)
  assert.equal(validateExternalLink('https://user:pass@example.org/community').ok, false)
  assert.equal(validateExternalLink('not a url').ok, false)
})

test('creates a link-saved record without claiming authorization or sync', () => {
  const record = createExternalCommunity({
    id: 'ext-1', ownerId: 'user-1', url: 'https://discord.gg/abc123', name: '', description: '',
  }, '2026-11-28T00:00:00.000Z')
  assert.equal(record.platform, 'discord')
  assert.equal(record.name, '')
  assert.equal(record.connectionStatus, 'link_saved')
  assert.deepEqual(record.permissionScope, [])
  assert.equal(record.lastSyncAt, undefined)
  assert.equal(record.isDemo, false)
})

test('persists extracted public discovery metadata with the saved source link', () => {
  const storage = new MemoryStorage()
  const record = createExternalCommunity({
    id: 'ext-discovered',
    ownerId: 'user-1',
    url: 'https://example.org/community',
    name: 'Hong Kong AI',
    description: 'A public AI community.',
    discovery: {
      location: 'Hong Kong', interests: ['AI'], languages: ['English'],
      accessibility: 'public_content_accessible', summary: 'A summary from the source.',
      publicEvents: ['Monthly meetup'], discoveredAt: '2026-11-28T12:00:00.000Z',
    },
  })
  saveExternalCommunity(storage, record)

  assert.deepEqual(readExternalCommunities(storage, 'user-1')[0].discovery, {
    location: 'Hong Kong', interests: ['AI'], languages: ['English'],
    accessibility: 'public_content_accessible', summary: 'A summary from the source.',
    publicEvents: ['Monthly meetup'], discoveredAt: '2026-11-28T12:00:00.000Z',
  })
})

test('persists records, scopes reads by owner, and removes only the requested owner record and its cache', () => {
  const storage = new MemoryStorage()
  const first = createExternalCommunity({ id: 'ext-1', ownerId: 'user-1', url: 'https://t.me/one' }, '2026-11-28T00:00:00Z')
  const second = createExternalCommunity({ id: 'ext-2', ownerId: 'user-2', url: 'https://discord.gg/two' }, '2026-11-28T00:00:00Z')
  saveExternalCommunity(storage, first)
  saveExternalCommunity(storage, second)
  storage.setItem(externalContentStorageKey(first.id), '[{"isDemo":true}]')

  assert.deepEqual(readExternalCommunities(storage, 'user-1').map(({ id }) => id), ['ext-1'])
  assert.equal(removeExternalCommunity(storage, 'ext-1', 'user-2'), false)
  assert.equal(storage.getItem(externalContentStorageKey('ext-1')), '[{"isDemo":true}]')
  assert.equal(removeExternalCommunity(storage, 'ext-1', 'user-1'), true)
  assert.equal(storage.getItem(externalContentStorageKey('ext-1')), null)
  assert.deepEqual(readExternalCommunities(storage, 'user-1'), [])
  assert.deepEqual(readExternalCommunities(storage, 'user-2').map(({ id }) => id), ['ext-2'])
})

test('malformed storage is treated as empty without throwing', () => {
  const storage = new MemoryStorage()
  storage.setItem(externalCommunityStorageKey, '{bad json')
  assert.deepEqual(readExternalCommunities(storage, 'user-1'), [])
})
