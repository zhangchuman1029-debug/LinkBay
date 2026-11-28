import https from 'node:https'
import { lookup } from 'node:dns/promises'
import net from 'node:net'

const MAX_RESPONSE_BYTES = 1_000_000
const MAX_REDIRECTS = 3
const REQUEST_TIMEOUT_MS = 8_000

function privateAddress(address) {
  const family = net.isIP(address)
  if (family === 4) {
    const [a, b, c] = address.split('.').map(Number)
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b <= 31) || (a === 192 && (b === 168 || b === 0 && c === 0))
      || (a === 100 && b >= 64 && b <= 127) || (a === 198 && (b === 18 || b === 19 || b === 51 && c === 100))
      || (a === 203 && b === 0 && c === 113) || a >= 224
  }
  if (family === 6) {
    const normalized = address.toLowerCase()
    return normalized === '::' || normalized === '::1' || normalized.startsWith('::ffff:')
      || normalized.startsWith('fc') || normalized.startsWith('fd') || /^fe[89ab]/.test(normalized)
      || normalized.startsWith('2001:db8:')
  }
  return true
}

async function resolvePublicAddress(hostname, resolveHost) {
  if (hostname === 'localhost' || hostname.endsWith('.localhost') || hostname.endsWith('.local') || hostname.endsWith('.internal')) return null
  const addresses = net.isIP(hostname)
    ? [{ address: hostname, family: net.isIP(hostname) }]
    : await resolveHost(hostname, { all: true, verbatim: true })
  if (!addresses.length || addresses.some(({ address }) => privateAddress(address))) return null
  return addresses.find(({ family }) => family === 4) ?? addresses[0]
}

function normalizePageText(body, contentType) {
  if (/^text\/html\b/i.test(contentType)) {
    return body
      .replace(/<(script|style|noscript|svg|iframe)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
      .replace(/<(br|hr)\b[^>]*>/gi, '\n')
      .replace(/<\/(p|div|li|h[1-6]|section|article|tr)\s*>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
      .replace(/&quot;|&#34;/gi, '"').replace(/&#39;|&apos;/gi, "'")
      .replace(/&#(\d+);/g, (_match, code) => String.fromCodePoint(Math.min(Number(code), 0x10ffff)))
      .replace(/&#x([\da-f]+);/gi, (_match, code) => String.fromCodePoint(Math.min(parseInt(code, 16), 0x10ffff)))
      .replace(/[\t\r ]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim()
  }
  return body.replace(/\s+/g, ' ').trim()
}

function fetchPage(url, address, requestImpl) {
  return new Promise((resolve, reject) => {
    const options = {
      protocol: 'https:',
      hostname: url.hostname,
      port: 443,
      path: `${url.pathname}${url.search}`,
      method: 'GET',
      servername: net.isIP(url.hostname) ? undefined : url.hostname,
      lookup: (_hostname, lookupOptions, callback) => lookupOptions?.all
        ? callback(null, [address])
        : callback(null, address.address, address.family),
      headers: {
        Accept: 'text/html, text/plain;q=0.8',
        'Accept-Encoding': 'identity',
        'User-Agent': 'BayLinkPublicDiscovery/1.0 (+public community discovery)',
      },
    }
    const request = requestImpl(options, (response) => {
      const status = response.statusCode ?? 0
      if ([301, 302, 303, 307, 308].includes(status)) {
        response.resume?.()
        resolve({ redirect: response.headers.location })
        return
      }
      const contentType = response.headers['content-type'] ?? ''
      if (!/^text\/(html|plain)\b/i.test(contentType)) {
        response.resume?.()
        reject(new Error('unsupported content type'))
        return
      }
      const chunks = []
      let totalBytes = 0
      response.on('data', (chunk) => {
        totalBytes += chunk.length
        if (totalBytes > MAX_RESPONSE_BYTES) {
          request.destroy(new Error('response too large'))
          return
        }
        chunks.push(Buffer.from(chunk))
      })
      response.on('end', () => resolve({ body: Buffer.concat(chunks).toString('utf8'), contentType }))
      response.on('error', reject)
    })
    request.setTimeout(REQUEST_TIMEOUT_MS, () => request.destroy(new Error('request timed out')))
    request.on('error', reject)
    request.end()
  })
}

export function createPublicCrawler({ resolveHost = lookup, requestImpl = https.request } = {}) {
  return async function crawlPublicPage(value) {
    let currentUrl
    try {
      currentUrl = new URL(value)
    } catch {
      throw new Error('public page unavailable')
    }
    for (let redirect = 0; redirect <= MAX_REDIRECTS; redirect += 1) {
      if (currentUrl.protocol !== 'https:' || currentUrl.username || currentUrl.password || currentUrl.port && currentUrl.port !== '443') {
        throw new Error('public page unavailable')
      }
      let address
      try {
        address = await resolvePublicAddress(currentUrl.hostname.toLowerCase().replace(/\.$/, ''), resolveHost)
      } catch {
        address = null
      }
      if (!address) throw new Error('public page unavailable')
      const response = await fetchPage(currentUrl, address, requestImpl)
      if (!response.redirect) return normalizePageText(response.body, response.contentType).slice(0, 8_000)
      if (!response.redirect || redirect === MAX_REDIRECTS) throw new Error('public page unavailable')
      try {
        currentUrl = new URL(response.redirect, currentUrl)
      } catch {
        throw new Error('public page unavailable')
      }
    }
    throw new Error('public page unavailable')
  }
}
