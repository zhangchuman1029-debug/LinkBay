import type { Community } from '../data/mock'
import type { ActivityPlanInput, ActivityPlanResult } from './ai'
import type { ExternalCommunity } from './externalCommunities'

export const cities = ['深圳', '香港', '广州', '澳门'] as const
export const categories = ['兴趣活动', '校园社团', '寝室生活', '朋友小组', '行业交流'] as const
export const AGENT_MESSAGE_LIMIT = 600
export type Task = 'discover' | 'plan' | 'create' | 'external-search' | 'cross-community-summary' | 'event-discovery'
export type CommunityDraft = { name: string; description: string; category: string; city: string; interests: string }
export type PlanInput = ActivityPlanInput & { communityId?: string; date: string; location: string }
export type EventPlan = ActivityPlanResult & { title: string; promo: string; source: 'demo' | 'live' }
export type AgentSource = { title: string; url: string; platform: string; community?: string; publishedAt: string | null; excerpt: string }
export type AgentTask = 'chat' | 'communities' | 'events'

const phraseSets = [
  ['摄影', '拍照', '相机', '胶片', '街拍', '摄影师', 'photography', 'photo'],
  ['咖啡', '围桌', '读书', 'coffee'],
  ['ai', '人工智能', '创意', '创作', '模型', '工作坊', '短片'],
  ['徒步', '爬山', '户外', '登山', '山海', 'hiking'],
  ['校园', '寝室', '室友', '大学生', '宿舍', 'dorm'],
  ['城市漫步', 'citywalk', '街头', '城市文化', '漫游'],
]

export function discover<T extends Pick<Community, 'name' | 'city' | 'category' | 'description' | 'members'>>(catalog: T[], query: string): T[] {
  const normalized = query.toLowerCase().replace(/香港|深圳|广州|澳門|澳门/g, (city) => city === '澳門' ? '澳门' : city)
  const areas = cities.filter((city) => normalized.includes(city))
  const matchedSets = phraseSets.filter((set) => set.some((phrase) => normalized.includes(phrase)))
  const compact = /小组|小型|小规模|人少|small/i.test(normalized)
  const tokens = normalized
    .replace(/(?:帮我|我想|想要?|请|推荐|发现|寻找|找找?|参加|加入|适合|关于|附近|同好|城市|社群|社区|小组|小型|小规模|人少|偏好|一个|一些|有关|和|在|的|有)/g, ' ')
    .replace(/香港|深圳|广州|澳门|small|community|near|find|recommend|group/gi, ' ')
    .split(/[\s，。！？、,!?;；]+/).filter((word) => word.length >= 2)
  return catalog.flatMap((community) => {
    if (areas.length && !areas.some((city) => community.city.includes(city))) return []
    const searchable = `${community.name} ${community.category} ${community.description}`.toLowerCase()
    const score = matchedSets.filter((set) => set.some((phrase) => searchable.includes(phrase))).length * 3
      + tokens.filter((word) => searchable.includes(word)).length * 4
    if ((tokens.length || matchedSets.length) && !score) return []
    return [{ community, score }]
  }).sort((a, b) => b.score - a.score || (compact ? a.community.members - b.community.members : 0))
    .slice(0, 4).map(({ community }) => community)
}

export function inferTask(input: string): Task | undefined {
  if (/活动发现|发现活动|event discovery/i.test(input)) return 'event-discovery'
  if (/跨社群|多社群.*(总结|摘要)|跨群.*(总结|摘要)|cross-community/i.test(input)) return 'cross-community-summary'
  if (/外部社群|外部消息|第三方社群|external community|external message/i.test(input)) return 'external-search'
  if (/((创建|建立|建个|成立|组建).*(社群|小组|社区|社团))|create.*(community|group)/i.test(input)) return 'create'
  if (/策划|規劃|规划|安排|组织.*活动|预算|[0-9０-９]+\s*人|plan.*event/i.test(input)) return 'plan'
  if (/找|推荐|推薦|社群|小组|同好|community|group/i.test(input)) return 'discover'
}

async function request<T>(task: string, input: object, fetchImpl: typeof fetch, signal?: AbortSignal): Promise<T | undefined> {
  let response: Response
  try {
    response = await fetchImpl('/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ task, input }), signal })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new Error('网络暂时无法连接，请检查连接后重试。')
  }
  if (response.status === 404 || response.status === 503 || response.status === 405) return undefined
  if (response.ok && response.headers.get('content-type')?.includes('text/html')) return undefined
  const payload = await response.json()
  if (!response.ok) throw new Error(payload.error || '服务暂时不可用，请重试。')
  if (payload.task !== task || !payload.result) throw new Error('服务返回格式有误，请重试。')
  return payload.result as T
}

export const agentService = {
  async ask(input: {
    task: AgentTask
    message: string
    history: Array<{ role: 'user' | 'assistant'; content: string }>
    communities?: ExternalCommunity[]
  }, fetchImpl: typeof fetch = fetch, signal?: AbortSignal): Promise<{ answer: string; sources: AgentSource[] }> {
    let response: Response
    try {
      response = await fetchImpl('/api/agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          task: input.task,
          message: input.message,
          history: input.history.slice(-8).map(({ role, content }) => ({ role, content: content.slice(0, AGENT_MESSAGE_LIMIT) })),
          communities: (input.communities ?? []).filter((community) => community.platform !== 'other').slice(0, 8).map(({ platform, name, externalUrl }) => ({ platform, name, url: externalUrl })),
        }),
        signal,
      })
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') throw error
      throw new Error('网络暂时无法连接，请检查连接后重试。')
    }
    const payload = await response.json().catch(() => null)
    if (!response.ok) {
      const fallback = response.status === 504 ? '对话响应超时，请稍后重试。' : 'Agent 服务暂时不可用，请稍后重试。'
      throw new Error(typeof payload?.error === 'string' ? payload.error : fallback)
    }
    if (payload?.task !== input.task || typeof payload.answer !== 'string' || !payload.answer.trim() || !Array.isArray(payload.sources)) {
      throw new Error('Agent 返回了无法识别的结果，请重试。')
    }
    return { answer: payload.answer, sources: payload.sources }
  },

  async plan(input: PlanInput, fetchImpl: typeof fetch = fetch, signal?: AbortSignal): Promise<EventPlan> {
    const result = await request<ActivityPlanResult>('plan', {
      eventType: input.eventType,
      participants: input.participants,
      budget: input.budget,
      city: input.city,
      date: input.date,
      location: input.location,
    }, fetchImpl, signal)
    if (result) return {
      ...result,
      title: `${input.eventType} · ${input.location}`,
      promo: `${input.date}，来${input.location}和同好一起参加${input.eventType}。名额 ${input.participants} 人，欢迎第一次来的朋友。`,
      source: 'live',
    }
    const logistics = Math.floor(input.budget * .6 * 100) / 100
    return {
      source: 'demo',
      title: `${input.eventType} · ${input.location}`,
      lead: `在${input.location}安排一场 ${input.participants} 人的${input.eventType}，通过小组合办和最后的交流，让第一次见面的成员也能参与进来。`,
      timeline: [
        { time: '14:00', title: '集合与介绍', description: `在${input.location}集合，说明当天安排并分组。` },
        { time: '14:30', title: `${input.eventType}体验`, description: '按小组开展活动，组织者为首次参加的成员提供指引。' },
        { time: '16:00', title: '分享与合照', description: '交换心得，确认合照分享范围，收集对下次活动的建议。' },
      ],
      budget: [
        { label: '场地与基础物料', amount: logistics },
        { label: '饮品及备用费用', amount: Math.round((input.budget - logistics) * 100) / 100 },
      ],
      promo: `${input.date}，来${input.location}和同好一起参加${input.eventType}。名额 ${input.participants} 人，欢迎第一次来的朋友。`,
    }
  },
}
