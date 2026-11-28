import { lookup } from 'node:dns/promises'
import net from 'node:net'

const MAX_QUERY_LENGTH = 240
const MAX_SEARCH_RESULTS = 12
const MAX_CRAWLS = 4
const discoveryCache = new Map()
const DISCOVERY_CACHE_TTL_MS = 5 * 60 * 1000
const CACHE_PAGE_SIZE = 4

export class DiscoveryRequestError extends Error {
  constructor(status, publicMessage) {
    super(publicMessage)
    this.name = 'DiscoveryRequestError'
    this.status = status
    this.publicMessage = publicMessage
  }
}

function requireQuery(value) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > MAX_QUERY_LENGTH) {
    throw new DiscoveryRequestError(400, '请输入不超过 240 个字符的搜索内容。')
  }
  return value.trim()
}

function searchQueries(query) {
  return [query, `${query} 社群 community group`]
}

function normalizedSearchResults(value) {
  if (Array.isArray(value)) return value
  if (value && Array.isArray(value.results)) return value.results
  if (value && Array.isArray(value.items)) return value.items
  return []
}

function normalizeCandidate(value) {
  if (!value || typeof value !== 'object') return null
  let parsed
  try {
    parsed = new URL(value.url ?? value.link)
  } catch {
    return null
  }
  parsed.hash = ''
  const title = typeof value.title === 'string' ? value.title.slice(0, 200) : ''
  const description = typeof (value.content ?? value.snippet) === 'string' ? (value.content ?? value.snippet).slice(0, 800) : ''
  return { title, sourceUrl: parsed.toString(), description }
}

function isPrivateAddress(address) {
  const family = net.isIP(address)
  if (family === 4) {
    const [a, b] = address.split('.').map(Number)
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224
  }
  if (family === 6) {
    const normalized = address.toLowerCase()
    return normalized === '::' || normalized === '::1' || normalized.startsWith('fc') || normalized.startsWith('fd') || /^fe[89ab]/.test(normalized) || normalized.startsWith('::ffff:')
  }
  return true
}

export async function isPublicHttpsUrl(value, resolveHost = lookup) {
  let url
  try {
    url = new URL(value)
  } catch {
    return false
  }
  if (url.protocol !== 'https:' || url.username || url.password) return false
  const hostname = url.hostname.toLowerCase().replace(/\.$/, '')
  if (!hostname || hostname === 'localhost' || hostname.endsWith('.localhost') || hostname.endsWith('.local') || hostname.endsWith('.internal')) return false
  if (net.isIP(hostname)) return !isPrivateAddress(hostname)
  try {
    const addresses = await resolveHost(hostname, { all: true, verbatim: true })
    return addresses.length > 0 && addresses.every(({ address }) => !isPrivateAddress(address))
  } catch {
    return false
  }
}

export async function discoverCommunities(body, { mcp, prepareSearch, extract, resolveHost = lookup, now = () => new Date().toISOString() }) {
  const query = requireQuery(body?.query)
  const pageOffset = body?.offset ?? 0
  if (!Number.isInteger(pageOffset) || pageOffset < 0 || pageOffset % CACHE_PAGE_SIZE !== 0 || pageOffset > 8) {
    throw new DiscoveryRequestError(400, '搜索结果页码无效。')
  }
  if (!mcp || typeof mcp.search !== 'function' || typeof mcp.crawl !== 'function') {
    throw new DiscoveryRequestError(503, '公开社群搜索服务尚未配置。')
  }
  const cacheKey = query.toLocaleLowerCase()
  const cached = discoveryCache.get(cacheKey)
  let searchResult = cached && cached.expiresAt > Date.now() ? cached : undefined
  if (searchResult?.pagesByOffset[pageOffset]) return searchResult.pagesByOffset[pageOffset]

  if (!searchResult) {
    const plannedQueries = prepareSearch ? await prepareSearch(query) : []
    const queries = [...new Set([query, ...(Array.isArray(plannedQueries) ? plannedQueries : [])])].slice(0, 4)
    const candidates = new Map()
    for (const searchQuery of [...new Set([...queries, ...searchQueries(query)])].slice(0, 4)) {
      const found = normalizedSearchResults(await mcp.search(searchQuery))
      for (const raw of found) {
        const candidate = normalizeCandidate(raw)
        if (candidate && !candidates.has(candidate.sourceUrl)) candidates.set(candidate.sourceUrl, candidate)
        if (candidates.size >= MAX_SEARCH_RESULTS) break
      }
    }

    const safeCandidates = []
    for (const candidate of candidates.values()) {
      if (await isPublicHttpsUrl(candidate.sourceUrl, resolveHost)) safeCandidates.push(candidate)
      if (safeCandidates.length >= MAX_SEARCH_RESULTS) break
    }
    searchResult = { candidates: safeCandidates, pagesByOffset: {}, expiresAt: Date.now() + DISCOVERY_CACHE_TTL_MS }
    discoveryCache.set(cacheKey, searchResult)
  }

  const pageCandidates = searchResult.candidates.slice(pageOffset, pageOffset + MAX_CRAWLS)
  const pages = []
  for (let offset = 0; offset < pageCandidates.length; offset += 2) {
    const batch = pageCandidates.slice(offset, offset + 2)
    const crawled = await Promise.all(batch.map(async (candidate) => {
      try {
        const content = await mcp.crawl(candidate.sourceUrl)
        const text = typeof content === 'string' ? content : JSON.stringify(content)
        return { ...candidate, content: text.slice(0, 8_000), discoveredAt: now() }
      } catch {
        return { ...candidate, content: '', discoveredAt: now(), crawlStatus: 'unavailable' }
      }
    }))
    pages.push(...crawled)
  }

  let communities = []
  let extractionAvailable = false
  if (extract && pages.length) {
    const extracted = await extract({ query, pages })
    communities = Array.isArray(extracted?.items) ? extracted.items : []
    extractionAvailable = true
  }
  const result = { query, pages, communities, extractionAvailable, hasMore: pageOffset + pageCandidates.length < searchResult.candidates.length }
  searchResult.pagesByOffset[pageOffset] = result
  if (discoveryCache.size > 100) {
    const oldestKey = discoveryCache.keys().next().value
    if (oldestKey) discoveryCache.delete(oldestKey)
  }
  return result
}
