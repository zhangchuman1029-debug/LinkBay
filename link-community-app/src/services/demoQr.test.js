import test from 'node:test'
import assert from 'node:assert/strict'
import { buildDemoQrUrl, localQrDemoHref, readDemoQrToken } from './demoQr.ts'

test('offers the QR demo from loopback development or the dedicated LAN demo', () => {
  assert.equal(localQrDemoHref(true, 'development', 'localhost'), '/demo.html')
  assert.equal(localQrDemoHref(true, 'development', '192.168.1.5'), undefined)
  assert.equal(localQrDemoHref(true, 'demo', '192.168.1.5'), '/demo.html')
  assert.equal(localQrDemoHref(false, 'production', 'localhost'), undefined)
})

test('allows local HTTP invites for same-computer testing while requiring HTTPS on the LAN', () => {
  const token = 'a'.repeat(64)
  const origin = 'http://localhost:5173'
  const url = buildDemoQrUrl(origin, token)
  assert.equal(readDemoQrToken(url, origin), token)
  assert.throws(() => buildDemoQrUrl('http://192.168.1.5:5173', token), /HTTPS/)
})

test('demo invite QR URLs stay on the current HTTPS origin', () => {
  const url = buildDemoQrUrl('https://192.168.1.5:5173', 'a'.repeat(64))
  assert.equal(url, 'https://192.168.1.5:5173/demo.html?scan=' + 'a'.repeat(64))
  assert.equal(readDemoQrToken(url, 'https://192.168.1.5:5173'), 'a'.repeat(64))
})

test('demo scanner rejects other origins, routes, and malformed tokens', () => {
  const expected = 'https://192.168.1.5:5173'
  assert.throws(() => readDemoQrToken('https://bad.test/?local-demo=qr&scan=' + 'a'.repeat(64), expected))
  assert.throws(() => readDemoQrToken('https://192.168.1.5:5173/?scan=' + 'a'.repeat(64), expected))
  assert.throws(() => readDemoQrToken('https://192.168.1.5:5173/demo.html?local-demo=qr&scan=short', expected))
})
