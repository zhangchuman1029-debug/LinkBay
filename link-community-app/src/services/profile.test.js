import test from 'node:test'
import assert from 'node:assert/strict'

const fallback = {
  name: 'Lin', englishName: 'Zoe', city: 'Shenzhen', avatar: '/avatar.png', bio: 'Hello',
  interests: ['Photography'], pronouns: 'She/her',
}

function memoryStorage() {
  const values = new Map()
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  }
}

test('profile changes persist independently for each user', async () => {
  const { readUserProfile, saveUserProfile } = await import('./profile.ts')
  const storage = memoryStorage()
  const updated = { ...fallback, name: 'Zoe', englishName: '', bio: '', interests: ['Coffee', 'Photography'] }
  saveUserProfile(storage, 'zoe@example.test', updated)
  assert.deepEqual(readUserProfile(storage, 'zoe@example.test', fallback), updated)
  assert.deepEqual(readUserProfile(storage, 'leo@example.test', fallback), fallback)
})

test('profile reader falls back safely for invalid stored values', async () => {
  const { readUserProfile } = await import('./profile.ts')
  const storage = memoryStorage()
  storage.setItem('baylink.profile.v1.bad', '{invalid')
  assert.deepEqual(readUserProfile(storage, 'bad', fallback), fallback)
})
