export type ActivityPlanInput = {
  eventType: string
  participants: number
  budget: number
  city: string
}

export type ActivityPlanResult = {
  lead: string
  timeline: Array<{ time: string; title: string; description: string }>
  budget: Array<{ label: string; amount: number }>
}

export type RecommendationCommunity = {
  id: string
  name: string
  category: string
  city: string
  description: string
}

export type RecommendationInput = {
  interests: string[]
  communities: RecommendationCommunity[]
}

export type CommunityRecommendation = { communityId: string; reason: string }

export function requestActivityPlan(input: ActivityPlanInput, fetchImpl?: typeof fetch): Promise<ActivityPlanResult>
export function requestCommunityRecommendations(
  input: RecommendationInput,
  fetchImpl?: typeof fetch,
): Promise<{ items: CommunityRecommendation[] }>
export function resolveCommunityRecommendations<T extends { id: string }>(
  recommendations: CommunityRecommendation[],
  communities: T[],
): Array<{ community: T; reason: string }>
