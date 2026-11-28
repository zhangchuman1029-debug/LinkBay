import { randomBytes } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const run = args => execFileSync('/usr/bin/openssl', args, { stdio: 'ignore' })

export function ensureCertificates(directory, lanAddresses = []) {
  mkdirSync(directory, { recursive: true, mode: 0o700 })
  const hosts = ['localhost', '127.0.0.1', ...lanAddresses.filter(isPrivateIPv4)]
  const uniqueHosts = [...new Set(hosts)]
  const caKey = join(directory, 'rootCA-key.pem')
  const caCertificate = join(directory, 'rootCA.pem')
  const privateKey = join(directory, 'server-key.pem')
  const certificate = join(directory, 'server.pem')
  const hostFile = join(directory, 'hosts.txt')
  const savedHosts = existsSync(hostFile) ? readFileSync(hostFile, 'utf8').trim().split('\n') : []
  const hostsChanged = savedHosts.join('\n') !== uniqueHosts.join('\n')
  const needsCA = ![caKey, caCertificate].every(existsSync)
  if (needsCA) {
    run(['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-sha256', '-days', '3650', '-keyout', caKey, '-out', caCertificate, '-subj', '/CN=BayLink Local Demo CA'])
    chmodSync(caKey, 0o600)
  }
  if (needsCA || ![privateKey, certificate].every(existsSync) || hostsChanged) {
    const request = join(directory, 'server.csr')
    const extensions = join(directory, 'server.ext')
    const altNames = uniqueHosts.map((host, index) => {
      const type = /^\d+\.\d+\.\d+\.\d+$/.test(host) ? 'IP' : 'DNS'
      return type + '.' + (index + 1) + ' = ' + host
    }).join('\n')
    writeFileSync(extensions, 'basicConstraints=CA:FALSE\nkeyUsage=digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\nsubjectAltName=@alt_names\n[alt_names]\n' + altNames + '\n', { mode: 0o600 })
    run(['req', '-newkey', 'rsa:2048', '-nodes', '-sha256', '-keyout', privateKey, '-out', request, '-subj', '/CN=BayLink Local Demo'])
    chmodSync(privateKey, 0o600)
    run(['x509', '-req', '-in', request, '-CA', caCertificate, '-CAkey', caKey, '-set_serial', '0x' + randomBytes(16).toString('hex'), '-out', certificate, '-days', '365', '-sha256', '-extfile', extensions])
    rmSync(request, { force: true })
    rmSync(extensions, { force: true })
    writeFileSync(hostFile, uniqueHosts.join('\n') + '\n', { mode: 0o600 })
  }
  return { hosts: uniqueHosts, caKey, caCertificate, privateKey, certificate }
}

export function isPrivateIPv4(value) {
  const parts = value.split('.').map(Number)
  if (parts.length !== 4 || parts.some(part => !Number.isInteger(part) || part < 0 || part > 255)) return false
  return parts[0] === 10
    || (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31)
    || (parts[0] === 192 && parts[1] === 168)
}
