const COMMUNITY_STORAGE_KEY = 'baylink.externalCommunities.v1'
const CONTENT_STORAGE_PREFIX = 'baylink.externalCommunityContent.v1.'

const platformHosts = {
  telegram: new Set(['t.me', 'telegram.me', 'telegram.dog']),
  discord: new Set(['discord.gg', 'discord.com', 'www.discord.com']),
  whatsapp: new Set(['chat.whatsapp.com', 'whatsapp.com', 'www.whatsapp.com']),
}

export const externalCommunityStorageKey = COMMUNITY_STORAGE_KEY

export function externalContentStorageKey(communityId) {
  return `${CONTENT_STORAGE_PREFIX}${communityId}`
}

export function detectPlatform(value) {
  let hostname
  try {
    hostname = new URL(value).hostname.toLowerCase()
  } catch {
    return 'other'
  }

  for (const [platform, hosts] of Object.entries(platformHosts)) {
    if (hosts.has(hostname)) return platform
    if (platform === 'discord' && hostname.endsWith('.discord.com')) return platform
    if (platform === 'whatsapp' && hostname.endsWith('.whatsapp.com')) return platform
  }
  return 'other'
}

export function validateExternalLink(value) {
  const raw = typeof value === 'string' ? value.trim() : ''
  if (!raw) return { ok: false, reason: '请输入社群链接。' }

  try {
    const url = new URL(raw)
    if (url.protocol !== 'https:') return { ok: false, reason: '为保护连接安全，请使用 HTTPS 链接。' }
    if (!url.hostname || url.username || url.password) return { ok: false, reason: '链接格式无效，请检查后重试。' }
    return { ok: true, url: url.toString(), platform: detectPlatform(url.toString()) }
  } catch {
    return { ok: false, reason: '链接格式无效，请粘贴完整的 HTTPS 链接。' }
  }
}

export function createExternalCommunity(input, now = new Date().toISOString()) {
  const validation = validateExternalLink(input?.url)
  if (!validation.ok) throw new Error(validation.reason)

  const name = typeof input.name === 'string' ? input.name.trim() : ''
  const description = typeof input.description === 'string' ? input.description.trim() : ''
  const discovery = normalizeDiscoveryMetadata(input.discovery)
  return {
    id: input.id,
    ownerId: input.ownerId,
    platform: validation.platform,
    externalCommunityId: null,
    name,
    description,
    avatarUrl: null,
    externalUrl: validation.url,
    connectionStatus: 'link_saved',
    permissionScope: [],
    profileSource: ['user', 'platform', 'web'].includes(input.profileSource)
      ? input.profileSource
      : name || description ? 'user' : 'unavailable',
    isDemo: false,
    createdAt: now,
    updatedAt: now,
    ...(discovery ? { discovery } : {}),
  }
}

export function readExternalCommunities(storage, ownerId) {
  if (!ownerId) return []

  try {
    const stored = storage.getItem(COMMUNITY_STORAGE_KEY)
    const records = stored ? JSON.parse(stored) : []
    if (!Array.isArray(records)) return []
    return records.filter((record) => isValidStoredRecord(record) && record.ownerId === ownerId)
  } catch {
    return []
  }
}

export function saveExternalCommunity(storage, community) {
  const current = readAllExternalCommunities(storage)
  const next = [...current.filter((record) => record.id !== community.id), community]
  storage.setItem(COMMUNITY_STORAGE_KEY, JSON.stringify(next))
}

export function hasExternalCommunityUrl(storage, ownerId, url) {
  const validation = validateExternalLink(url)
  if (!validation.ok) return false
  return readExternalCommunities(storage, ownerId).some((record) => record.externalUrl === validation.url)
}

export function removeExternalCommunity(storage, id, ownerId) {
  const current = readAllExternalCommunities(storage)
  const target = current.find((record) => record.id === id && record.ownerId === ownerId)
  if (!target) return false

  storage.setItem(COMMUNITY_STORAGE_KEY, JSON.stringify(current.filter((record) => record.id !== id)))
  storage.removeItem(externalContentStorageKey(id))
  return true
}

function readAllExternalCommunities(storage) {
  try {
    const stored = storage.getItem(COMMUNITY_STORAGE_KEY)
    const records = stored ? JSON.parse(stored) : []
    return Array.isArray(records) ? records.filter(isValidStoredRecord) : []
  } catch {
    return []
  }
}

function isValidStoredRecord(record) {
  if (!record || typeof record.id !== 'string' || typeof record.ownerId !== 'string') return false
  if (!['telegram', 'discord', 'whatsapp', 'other'].includes(record.platform)) return false
  if (!['link_saved', 'authorization_required', 'authorized', 'unavailable'].includes(record.connectionStatus)) return false
  if (typeof record.name !== 'string' || typeof record.description !== 'string' || !Array.isArray(record.permissionScope)) return false
  if (record.discovery !== undefined && !normalizeDiscoveryMetadata(record.discovery)) return false
  return validateExternalLink(record.externalUrl).ok
}

function normalizeDiscoveryMetadata(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const allowed = new Set(['publicly_discoverable', 'public_content_accessible', 'authorization_required', 'unavailable_or_expired'])
  if (!allowed.has(value.accessibility)) return undefined
  const list = (entries, maximum) => Array.isArray(entries)
    ? entries.filter((entry) => typeof entry === 'string').slice(0, maximum).map((entry) => entry.trim().slice(0, 180)).filter(Boolean)
    : []
  return {
    location: typeof value.location === 'string' ? value.location.trim().slice(0, 180) : null,
    interests: list(value.interests, 8),
    languages: list(value.languages, 6),
    accessibility: value.accessibility,
    summary: typeof value.summary === 'string' ? value.summary.trim().slice(0, 180) : null,
    publicEvents: list(value.publicEvents, 5),
    discoveredAt: typeof value.discoveredAt === 'string' ? value.discoveredAt.slice(0, 40) : null,
  }
}

function unavailable(operation) {
  return async () => ({ available: false, operation, reason: '此平台尚未配置官方授权接入。' })
}

export const externalCommunityAdapters = Object.fromEntries(
  ['telegram', 'discord', 'whatsapp', 'other'].map((platform) => [platform, {
    detectPlatform: (url) => detectPlatform(url),
    validateLink: (url) => validateExternalLink(url),
    connectCommunity: unavailable('connectCommunity'),
    fetchCommunityInfo: unavailable('fetchCommunityInfo'),
    fetchAuthorizedMessages: unavailable('fetchAuthorizedMessages'),
    syncCommunityContent: unavailable('syncCommunityContent'),
    disconnectCommunity: unavailable('disconnectCommunity'),
  }]),
)
