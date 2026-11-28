import test from 'node:test'
import assert from 'node:assert/strict'
import { allowDiscoveryRequest } from './discovery-rate-limit.js'

test('limits discovery requests per client within the configured window', () => {
  let timestamp = 10_000
  const now = () => timestamp
  assert.equal(allowDiscoveryRequest('test-client-rate-limit', { now, limit: 2, windowMs: 1_000 }), true)
  assert.equal(allowDiscoveryRequest('test-client-rate-limit', { now, limit: 2, windowMs: 1_000 }), true)
  assert.equal(allowDiscoveryRequest('test-client-rate-limit', { now, limit: 2, windowMs: 1_000 }), false)
  timestamp += 1_001
  assert.equal(allowDiscoveryRequest('test-client-rate-limit', { now, limit: 2, windowMs: 1_000 }), true)
})
