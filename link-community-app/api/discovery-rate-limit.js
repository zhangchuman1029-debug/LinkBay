const requestsByClient = new Map()

export function allowDiscoveryRequest(clientId, { now = Date.now, limit = 8, windowMs = 60_000 } = {}) {
  const timestamp = now()
  const recentRequests = (requestsByClient.get(clientId) ?? []).filter((requestAt) => timestamp - requestAt < windowMs)
  if (recentRequests.length >= limit) {
    requestsByClient.set(clientId, recentRequests)
    return false
  }
  recentRequests.push(timestamp)
  requestsByClient.set(clientId, recentRequests)
  if (requestsByClient.size > 2_000) {
    for (const [key, timestamps] of requestsByClient) {
      if (timestamps.every((requestAt) => timestamp - requestAt >= windowMs)) requestsByClient.delete(key)
    }
  }
  return true
}
