import type { Community } from '../data/mock'

export type GuideIntent = 'discover' | 'plan' | 'event-discovery' | 'external-search' | 'create' | 'help'
export type PlanDraft = {
  theme?: string
  city?: string
  participants?: number
  budget?: number
  date?: string
  location?: string
}

const cities = ['深圳', '香港', '广州', '澳门']
const interestTerms = [
  '漫展', 'cosplay', '摄影', '拍照', '街拍', '咖啡', '徒步', '登山', '露营', '桌游', '读书',
  '人工智能', 'ai', '短片', '影像', '工作坊', '城市漫步', 'citywalk', '烘焙', '跑步', '羽毛球',
]
const themes = ['漫展', 'cosplay', '摄影', '徒步', '露营', '桌游', '咖啡', '读书会', '工作坊', '短片', '城市漫步', '羽毛球', '跑步', '烘焙']

export function inferGuideIntent(text: string): GuideIntent {
  if (/怎么|如何|是什么|什么意思|介绍一下|能做什么|有什么功能|how\s|what\s/i.test(text)) return 'help'
  if (/(搜索|查找|整理|汇总|摘要).{0,20}(外部社群|外部消息|跨社群|Telegram|Discord|WhatsApp)/i.test(text)) return 'external-search'
  if (/(发现|查找|搜索|推荐|有哪些|想参加).{0,20}活动|活动推荐|event discovery/i.test(text)) return 'event-discovery'
  if (/策划|规划|办一场|做一场|活动建议|活动方案|event plan/i.test(text) || /(?:组织|安排).{0,16}活动/.test(text)) return 'plan'
  if (/创建|建立|建个|成立|组建/.test(text) && /社群|社区|小组|社团/.test(text)) return 'create'
  if (/(?:找|发现|推荐|搜索|有哪些|想加入).{0,25}(?:社群|社区|小组|社团|同好)|(?:find|recommend).{0,25}(?:community|group)/i.test(text)) return 'discover'
  return 'help'
}

export function acceptsPlanDefaults(text: string): boolean {
  return /^(?:好的?[，,\s]*)?(?:按建议(?:来)?|按你说的?(?:来)?|用默认值|你定|可以|好)[。.!！\s]*$/.test(text.trim())
}

export function resolveGuideIntent(text: string, pendingPlan: PlanDraft | null): GuideIntent {
  const intent = inferGuideIntent(text)
  if (intent !== 'help' || !pendingPlan) return intent
  if (acceptsPlanDefaults(text)) return 'plan'
  if (/[？?]|介绍|为什么|怎么|如何|是什么/.test(text)) return 'help'
  const updated = mergePlanDetails(text, pendingPlan)
  return Object.entries(updated).some(([key, value]) => pendingPlan[key as keyof PlanDraft] !== value) ? 'plan' : 'help'
}

export function discoverOpenCommunities<T extends Community>(communities: T[], query: string): T[] {
  const candidates = communities.filter((community) => !community.joined)
  const queryLower = query.toLowerCase()
  const requestedCities = cities.filter((city) => query.includes(city))
  const phraseMatch = query.match(/(?:对|关于|喜欢|寻找|想找|想了解)\s*([^，。！？,;；]{2,20}?)\s*(?:方向|相关|社群|小组|社区|活动|感兴趣|有兴趣|同好)/)
  const phraseInterest = phraseMatch?.[1].trim().replace(/^(?:的|某个|一些)/, '')
  const requestedInterests = [...new Set([
    ...interestTerms.filter((term) => queryLower.includes(term.toLowerCase())),
    ...(phraseInterest && phraseInterest.length >= 2 ? [phraseInterest] : []),
  ])]
  const genericRequest = requestedCities.length === 0 && requestedInterests.length === 0

  return candidates.flatMap((community) => {
    const cityMatch = !requestedCities.length || requestedCities.some((city) => community.city.includes(city))
    if (!cityMatch) return []
    const searchable = `${community.name} ${community.category} ${community.description}`.toLowerCase()
    const interestScore = requestedInterests.filter((term) => searchable.includes(term.toLowerCase())).length
    if (requestedInterests.length && interestScore === 0) return []
    return [{ community, score: interestScore }]
  }).sort((left, right) => right.score - left.score || left.community.members - right.community.members)
    .slice(0, genericRequest ? 4 : 5)
    .map(({ community }) => community)
}

export function mergePlanDetails(text: string, previous: PlanDraft = {}): PlanDraft {
  const city = cities.find((item) => text.includes(item)) ?? previous.city
  const participantsMatch = text.match(/(?:人数|参与人数|大约|约)?\s*(\d{1,3})\s*(?:人|位)/)
  const budgetMatch = text.match(/(?:预算|经费|人均)?\s*[¥￥]?\s*(\d+(?:\.\d+)?)\s*(?:元|块|人民币|¥|￥)/i)
  const dateMatch = text.match(/(?:20\d{2}[-/.年]\d{1,2}[-/.月]\d{1,2}日?|下周六|下周日|本周六|本周日|周末|周[一二三四五六日天]|星期[一二三四五六日天]|\d{1,2}月\d{1,2}日)/)
  const locationMatch = text.match(/(?:地点|场地|集合地点|活动地点)\s*[:：为在]?\s*([^，,。；;\n]{2,30})/)
  const labeledTheme = text.match(/(?:主题|活动类型|想做|做一个|策划一个|办一个)\s*[:：为叫]?[\s「“]?([^，,。；;\n]{2,20})/)
  const labeledThemeValue = labeledTheme?.[1].replace(/[」”]$/, '').trim()
  const theme = themes.find((item) => text.toLowerCase().includes(item.toLowerCase()))
    ?? (labeledThemeValue && !/^(?:活动|社群|聚会|派对|一个活动|一次活动)$/.test(labeledThemeValue) ? labeledThemeValue : previous.theme)

  return {
    ...(theme ? { theme } : {}),
    ...(city ? { city } : {}),
    ...(participantsMatch ? { participants: Number(participantsMatch[1]) } : previous.participants ? { participants: previous.participants } : {}),
    ...(budgetMatch ? { budget: Number(budgetMatch[1]) } : previous.budget !== undefined ? { budget: previous.budget } : {}),
    ...(dateMatch ? { date: dateMatch[0] } : previous.date ? { date: previous.date } : {}),
    ...(locationMatch ? { location: locationMatch[1].trim() } : previous.location ? { location: previous.location } : {}),
  }
}

export function getMissingPlanFields(plan: PlanDraft): string[] {
  return [
    !plan.theme && '主题',
    !plan.city && '城市',
    (!plan.participants || plan.participants < 2 || plan.participants > 200) && '人数',
    (plan.budget === undefined || plan.budget < 0 || plan.budget > 20_000) && '预算',
    !plan.date && '日期',
    !plan.location && '地点',
  ].filter((field): field is string => Boolean(field))
}

export function buildPlanFollowUp(missingFields: string[]): string {
  const questions: Record<string, string> = {
    主题: '想做什么主题？例如漫展、摄影、桌游或城市漫步。',
    城市: '活动计划在哪座城市举行？',
    人数: '预计多少人参加？小型活动可以先按 8–12 人规划。',
    预算: '总预算大约多少？如果还没确定，我可以先按每人 100 元估算。',
    日期: '你希望哪天举行？如果还没定，可以先按下周末作初步安排。',
    地点: '有偏好的场地或集合区域吗？例如中环、南头古城。还没确定的话，我可以先按城市里的公共场地作建议，具体地点由你确认。',
  }
  return `我可以帮你一起策划。${missingFields.map((field) => questions[field]).join(' ')}`
}
