import type { Community } from '../data/mock'
import type { ActivityPlanInput, ActivityPlanResult } from './ai'

export declare const cities: readonly ['深圳', '香港', '广州', '澳门']
export declare const AGENT_MESSAGE_LIMIT = 600
export declare const categories: readonly ['兴趣活动', '校园社团', '寝室生活', '朋友小组', '行业交流']
export type Task = 'discover' | 'plan' | 'create' | 'external-search' | 'cross-community-summary' | 'event-discovery'
export type CommunityDraft = { name: string; description: string; category: string; city: string; interests: string }
export type PlanInput = ActivityPlanInput & { communityId?: string; date: string; location: string }
export type EventPlan = ActivityPlanResult & { title: string; promo: string; source: 'demo' | 'live' }
export type AgentSource = { title: string; url: string; platform: string; community?: string; publishedAt: string | null; excerpt: string }
export type AgentTask = 'chat' | 'communities' | 'events'
export declare function discover<T extends Pick<Community, 'name' | 'city' | 'category' | 'description' | 'members'>>(catalog: T[], query: string): T[]
export declare function inferTask(input: string): Task | undefined
export declare const agentService: {
  ask(input: { task: AgentTask; message: string; history: Array<{ role: 'user' | 'assistant'; content: string }>; communities?: import('./externalCommunities.js').ExternalCommunity[] }, fetchImpl?: typeof fetch, signal?: AbortSignal): Promise<{ answer: string; sources: AgentSource[] }>
  plan(input: PlanInput, fetchImpl?: typeof fetch, signal?: AbortSignal): Promise<EventPlan>
}
