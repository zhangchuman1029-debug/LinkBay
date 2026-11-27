async function requestTask(task, input, fetchImpl = fetch) {
  const response = await fetchImpl('/api/ai', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ task, input }),
  })

  let payload
  try {
    payload = await response.json()
  } catch {
    throw new Error('AI 服务返回了无法识别的结果，请稍后重试。')
  }

  if (!response.ok) {
    throw new Error(typeof payload?.error === 'string' ? payload.error : 'AI 服务暂时不可用，请稍后重试。')
  }
  if (payload?.task !== task || !payload.result || typeof payload.result !== 'object') {
    throw new Error('AI 返回了无法识别的结果，请重试。')
  }
  return payload.result
}

export function requestActivityPlan(input, fetchImpl) {
  return requestTask('plan', input, fetchImpl)
}

export function requestCommunityRecommendations(input, fetchImpl) {
  return requestTask('recommend', input, fetchImpl)
}

export function resolveCommunityRecommendations(recommendations, communities) {
  const communitiesById = new Map(communities.map((community) => [community.id, community]))
  const seenIds = new Set()
  return recommendations.flatMap((recommendation) => {
    const community = communitiesById.get(recommendation.communityId)
    if (!community || seenIds.has(community.id) || typeof recommendation.reason !== 'string') return []
    seenIds.add(community.id)
    return [{ community, reason: recommendation.reason }]
  })
}
