export type ExternalPlatform = 'telegram' | 'discord' | 'whatsapp' | 'other'
export type ExternalConnectionStatus = 'link_saved' | 'authorization_required' | 'authorized' | 'unavailable'
export type ExternalContentType = 'announcement' | 'message' | 'resource' | 'event'
export type ExternalAccessLevel = 'public' | 'authorized' | 'demo' | 'unavailable'

export type ExternalCommunity = {
  id: string
  ownerId: string
  platform: ExternalPlatform
  externalCommunityId: string | null
  name: string
  description: string
  avatarUrl: string | null
  externalUrl: string
  connectionStatus: ExternalConnectionStatus
  permissionScope: string[]
  profileSource: 'user' | 'platform' | 'web' | 'unavailable'
  isDemo: boolean
  createdAt: string
  updatedAt: string
  lastSyncAt?: string
  discovery?: CommunityDiscoveryMetadata
}

export type CommunityDiscoveryMetadata = {
  location: string | null
  interests: string[]
  languages: string[]
  accessibility: 'publicly_discoverable' | 'public_content_accessible' | 'authorization_required' | 'unavailable_or_expired'
  summary: string | null
  publicEvents: string[]
  discoveredAt: string | null
}

export type ExternalCommunityContent = {
  id: string
  externalCommunityId: string
  platform: ExternalPlatform
  communityName: string
  contentType: ExternalContentType
  authorName?: string
  content: string
  originalUrl?: string
  originalTimestamp?: string
  syncedAt?: string
  accessLevel: ExternalAccessLevel
  isDemo: boolean
}

export type ExternalConnection = {
  id: string
  userId: string
  externalCommunityId: string
  authorizationStatus: 'not_authorized' | 'authorization_required' | 'authorized' | 'revoked'
  grantedScopes: string[]
  connectedAt?: string
  lastSyncAt?: string
}

export type LinkValidation =
  | { ok: true; url: string; platform: ExternalPlatform }
  | { ok: false; reason: string }

export type AdapterUnavailable = {
  available: false
  operation: string
  reason: string
}

export type ExternalCommunityAdapter = {
  detectPlatform(url: string): ExternalPlatform
  validateLink(url: string): LinkValidation
  connectCommunity(input: unknown): Promise<AdapterUnavailable>
  fetchCommunityInfo(input: unknown): Promise<AdapterUnavailable>
  fetchAuthorizedMessages(input: unknown): Promise<AdapterUnavailable>
  syncCommunityContent(input: unknown): Promise<AdapterUnavailable>
  disconnectCommunity(input: unknown): Promise<AdapterUnavailable>
}

export const externalCommunityStorageKey: string
export function externalContentStorageKey(communityId: string): string
export function detectPlatform(url: string): ExternalPlatform
export function validateExternalLink(url: string): LinkValidation
export function createExternalCommunity(input: { id: string; ownerId: string; url: string; name?: string; description?: string; profileSource?: 'user' | 'platform' | 'web'; discovery?: CommunityDiscoveryMetadata }, now?: string): ExternalCommunity
export function readExternalCommunities(storage: Storage, ownerId: string): ExternalCommunity[]
export function saveExternalCommunity(storage: Storage, community: ExternalCommunity): void
export function hasExternalCommunityUrl(storage: Storage, ownerId: string, url: string): boolean
export function removeExternalCommunity(storage: Storage, id: string, ownerId: string): boolean
export const externalCommunityAdapters: Record<ExternalPlatform, ExternalCommunityAdapter>
