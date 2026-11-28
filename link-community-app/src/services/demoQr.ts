const QR_TOKEN = /^[0-9a-f]{64}$/
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

export function localQrDemoHref(isDevelopment: boolean, mode: string, hostname: string): string | undefined {
  return isDevelopment && (mode === 'demo' || LOOPBACK_HOSTS.has(hostname)) ? '/demo.html' : undefined
}

export function buildDemoQrUrl(origin: string, token: string): string {
  if (!QR_TOKEN.test(token)) throw new Error('扫码链接无效。')
  const url = new URL('/demo.html', origin)
  if (url.protocol !== 'https:' && (url.protocol !== 'http:' || !LOOPBACK_HOSTS.has(url.hostname))) {
    throw new Error('局域网扫码需要 HTTPS 地址。')
  }
  url.searchParams.set('scan', token)
  return url.toString()
}

export function readDemoQrToken(value: string, expectedOrigin: string): string {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new Error('这不是 BayLink 本地演示二维码。')
  }
  if (url.origin !== expectedOrigin || url.pathname !== '/demo.html') {
    throw new Error('二维码来自其他地址，不适用于此演示。')
  }
  const token = url.searchParams.get('scan') ?? ''
  if (!QR_TOKEN.test(token)) throw new Error('二维码内容无效。')
  return token
}
