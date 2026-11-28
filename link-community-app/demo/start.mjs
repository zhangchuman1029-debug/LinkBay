import { spawn } from 'node:child_process'
import { networkInterfaces } from 'node:os'
import { resolve } from 'node:path'
import { ensureCertificates, isPrivateIPv4 } from './certificates.mjs'

const addresses = [...new Set(Object.values(networkInterfaces()).flatMap(entries =>
  (entries ?? []).filter(entry => entry.family === 'IPv4' && !entry.internal && isPrivateIPv4(entry.address)).map(entry => entry.address)))]
const certificateDirectory = resolve('.data/certificates')
ensureCertificates(certificateDirectory, addresses)
console.log('\nBayLink 本地扫码演示地址')
console.log('电脑：https://localhost:5173/')
for (const address of addresses) console.log('局域网：https://' + address + ':5173/')
console.log('CA 证书：' + resolve(certificateDirectory, 'rootCA.pem'))
console.log('请将 rootCA.pem 安装并信任到每台演示手机。只分发证书，不要分发 CA 私钥。\n')

const child = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'demo/vite.config.mjs', '--mode', 'demo'], {
  stdio: 'inherit',
  env: process.env,
})
const stop = signal => { if (!child.killed) child.kill(signal) }
process.on('SIGINT', () => stop('SIGINT'))
process.on('SIGTERM', () => stop('SIGTERM'))
child.on('exit', (code, signal) => {
  if (signal) process.kill(process.pid, signal)
  else process.exitCode = code ?? 1
})
