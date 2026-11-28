import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ensureCertificates } from './certificates.mjs'

test('local CA signs a TLS certificate for loopback and current LAN addresses', t => {
  const directory = mkdtempSync(join(tmpdir(), 'baylink-certs-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const result = ensureCertificates(directory, ['192.168.1.10'])
  assert.deepEqual(result.hosts, ['localhost', '127.0.0.1', '192.168.1.10'])
  assert.equal(statSync(result.caKey).mode & 0o777, 0o600)
  assert.match(readFileSync(result.certificate, 'utf8'), /BEGIN CERTIFICATE/)
  assert.match(readFileSync(result.privateKey, 'utf8'), /BEGIN PRIVATE KEY/)
  assert.match(readFileSync(result.caCertificate, 'utf8'), /BEGIN CERTIFICATE/)
})

test('LAN address changes regenerate the server certificate with the new SAN', async t => {
  const { mkdtempSync, rmSync, readFileSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const { ensureCertificates } = await import('./certificates.mjs')
  const directory = mkdtempSync(join(tmpdir(), 'baylink-certs-change-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const first = ensureCertificates(directory, ['192.168.1.10'])
  const firstCertificate = readFileSync(first.certificate, 'utf8')
  const next = ensureCertificates(directory, ['192.168.1.11'])
  const nextCertificate = readFileSync(next.certificate, 'utf8')
  assert.notEqual(nextCertificate, firstCertificate)
  assert.match(nextCertificate, /BEGIN CERTIFICATE/)
})
