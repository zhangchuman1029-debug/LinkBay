const AIPING_CHAT_URL = 'https://aiping.cn/api/v1/chat/completions'
export const DEFAULT_AIPING_MODEL = 'DeepSeek-R1-0528'
const MAX_REQUEST_BYTES = 16 * 1024
const MAX_TEXT_LENGTH = 180
const ALLOWED_CITIES = new Set(['深圳', '香港', '广州', '澳门'])

export class AiRequestError extends Error {
  constructor(status, publicMessage) {
    super(publicMessage)
    this.name = 'AiRequestError'
    this.status = status
    this.publicMessage = publicMessage
  }
}

function invalidRequest(message = '请求内容无效，请检查输入后重试。') {
  return new AiRequestError(400, message)
}

function requireText(value, field, maxLength = 80) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > maxLength) {
    throw invalidRequest(`${field}不正确，请检查后重试。`)
  }
  return value.trim()
}

function validateAiInput(body) {
  let serialized
  try {
    serialized = JSON.stringify(body)
  } catch {
    throw invalidRequest()
  }
  if (typeof serialized !== 'string') throw invalidRequest()
  if (new TextEncoder().encode(serialized).byteLength > MAX_REQUEST_BYTES) {
    throw new AiRequestError(413, '请求内容过长，请缩短后重试。')
  }
  if (!body || typeof body !== 'object' || Array.isArray(body) || !body.input || typeof body.input !== 'object' || Array.isArray(body.input)) {
    throw invalidRequest()
  }

  if (body.task === 'plan') {
    const { eventType, participants, budget, city } = body.input
    if (!Number.isInteger(participants) || participants < 2 || participants > 200) throw invalidRequest('参与人数需在 2 到 200 人之间。')
    if (!Number.isFinite(budget) || budget < 0 || budget > 20_000) throw invalidRequest('预算需在 0 到 20,000 之间。')
    if (!ALLOWED_CITIES.has(city)) throw invalidRequest('请选择有效的活动城市。')
    return {
      task: body.task,
      input: {
        eventType: requireText(eventType, '活动类型', 40),
        participants,
        budget,
        city,
      },
    }
  }

  if (body.task === 'recommend') {
    const { interests, communities } = body.input
    if (!Array.isArray(interests) || interests.length > 10) throw invalidRequest('兴趣列表不正确。')
    if (!Array.isArray(communities) || communities.length > 50) throw invalidRequest('社群列表不正确。')
    const normalizedInterests = interests.map((interest) => requireText(interest, '兴趣', 60))
    const normalizedCommunities = communities.map((community) => {
      if (!community || typeof community !== 'object' || Array.isArray(community)) throw invalidRequest('社群信息不正确。')
      return {
        id: requireText(community.id, '社群 ID', 80),
        name: requireText(community.name, '社群名称', 80),
        category: requireText(community.category, '社群类型', 80),
        city: requireText(community.city, '社群城市', 80),
        description: requireText(community.description, '社群介绍', 240),
      }
    })
    return { task: 'recommend', input: { interests: normalizedInterests, communities: normalizedCommunities } }
  }

  throw invalidRequest('不支持此 AI 功能。')
}

function buildMessages(request) {
  if (request.task === 'plan') {
    return [
      {
        role: 'system',
        content: '你是 BayLink 的活动策划助手。根据用户给出的城市、活动类型、人数和预算，生成简体中文活动灵感。只输出 JSON，不要 Markdown 或额外文本。结构必须为 {"lead": string, "timeline": [{"time": string, "title": string, "description": string}, ...共 3 项], "budget": [{"label": string, "amount": number}, ...共 2 项]}。预算两项合计不得超过用户预算，不要编造场地已预订、活动已发布或其他已发生的事实。',
      },
      { role: 'user', content: JSON.stringify(request.input) },
    ]
  }

  return [
    {
      role: 'system',
      content: '你是 BayLink 的社群发现助手。根据用户兴趣，最多推荐 3 个候选社群。只能使用候选列表中的 id，不能发明社群或信息；理由用简体中文简短说明兴趣匹配。只输出 JSON，结构为 {"items": [{"communityId": string, "reason": string}]}，不要 Markdown 或额外文本。',
    },
    { role: 'user', content: JSON.stringify(request.input) },
  ]
}

function parseModelJson(content) {
  if (typeof content !== 'string') throw new AiRequestError(502, 'AI 返回格式暂时无法识别，请重试。')
  const normalized = content.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  try {
    return JSON.parse(normalized)
  } catch {
    throw new AiRequestError(502, 'AI 返回格式暂时无法识别，请重试。')
  }
}

function validatePlanOutput(value, requestedBudget) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new AiRequestError(502, 'AI 暂时没有生成可用方案，请重试。')
  const lead = requireModelText(value.lead)
  if (!Array.isArray(value.timeline) || value.timeline.length !== 3) throw new AiRequestError(502, 'AI 暂时没有生成可用方案，请重试。')
  const timeline = value.timeline.map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new AiRequestError(502, 'AI 暂时没有生成可用方案，请重试。')
    return { time: requireModelText(item.time), title: requireModelText(item.title), description: requireModelText(item.description) }
  })
  if (!Array.isArray(value.budget) || value.budget.length !== 2) throw new AiRequestError(502, 'AI 暂时没有生成可用方案，请重试。')
  const budget = value.budget.map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item) || !Number.isFinite(item.amount) || item.amount < 0) {
      throw new AiRequestError(502, 'AI 暂时没有生成可用方案，请重试。')
    }
    return { label: requireModelText(item.label), amount: item.amount }
  })
  if (budget.reduce((sum, item) => sum + item.amount, 0) > requestedBudget) {
    throw new AiRequestError(502, 'AI 生成的预算超出上限，请重试。')
  }
  return { lead, timeline, budget }
}

function requireModelText(value) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > MAX_TEXT_LENGTH) {
    throw new AiRequestError(502, 'AI 暂时没有生成可用内容，请重试。')
  }
  return value.trim()
}

function validateRecommendationOutput(value, communities) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || !Array.isArray(value.items)) {
    throw new AiRequestError(502, 'AI 暂时没有生成可用推荐，请重试。')
  }
  const allowedIds = new Set(communities.map((community) => community.id))
  const seenIds = new Set()
  const items = []
  for (const item of value.items) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue
    if (typeof item.communityId !== 'string' || !allowedIds.has(item.communityId) || seenIds.has(item.communityId)) continue
    let reason
    try {
      reason = requireModelText(item.reason)
    } catch {
      continue
    }
    seenIds.add(item.communityId)
    items.push({ communityId: item.communityId, reason })
    if (items.length === 3) break
  }
  return { items }
}

export async function executeAiTask(body, { apiKey, model, fetchImpl = fetch }) {
  const request = validateAiInput(body)
  if (!apiKey || !model) throw new AiRequestError(503, 'AI 服务尚未配置。')
  if (request.task === 'recommend' && request.input.communities.length === 0) {
    return { task: 'recommend', result: { items: [] } }
  }

  let response
  try {
    response = await fetchImpl(AIPING_CHAT_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages: buildMessages(request), stream: false, max_tokens: 1200 }),
      signal: AbortSignal.timeout(30_000),
    })
  } catch {
    throw new AiRequestError(502, 'AI 服务暂时不可用，请稍后重试。')
  }

  if (!response.ok) throw new AiRequestError(502, 'AI 服务暂时不可用，请稍后重试。')
  let payload
  try {
    payload = await response.json()
  } catch {
    throw new AiRequestError(502, 'AI 返回格式暂时无法识别，请重试。')
  }
  const output = parseModelJson(payload?.choices?.[0]?.message?.content)
  let result
  if (request.task === 'recommend') {
    result = validateRecommendationOutput(output, request.input.communities)
  } else {
    result = validatePlanOutput(output, request.input.budget)
  }
  return { task: request.task, result }
}
