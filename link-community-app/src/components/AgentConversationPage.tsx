import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowUpRight, CalendarDays, Compass, Copy, Plus, Send, ShieldCheck } from 'lucide-react'
import { requestCommunityRecommendations, resolveCommunityRecommendations } from '../services/ai.js'
import { agentService } from '../services/agent.js'
import type { AgentSource, CommunityDraft, EventPlan, PlanInput, Task } from '../services/agent.js'
import { buildPlanFollowUp, discoverOpenCommunities, getMissingPlanFields, inferGuideIntent, mergePlanDetails } from '../services/agentConversation.js'
import type { PlanDraft } from '../services/agentConversation.js'
import type { Community, EventItem } from '../data/mock'
import type { ExternalCommunity } from '../services/externalCommunities.js'

type GuideMessage = {
  id: number
  role: 'user' | 'assistant'
  text: string
  communities?: Array<{ community: Community; reason: string }>
  communitySource?: 'ai' | 'directory'
  plan?: EventPlan
  planInput?: PlanInput
  events?: EventItem[]
  sources?: AgentSource[]
  action?: 'create' | 'events'
  retryPlan?: PlanDraft
}

export function AgentConversationPage(props: {
  task?: Task
  initialPrompt: string
  context?: Community
  interests: string[]
  communities: Community[]
  events: EventItem[]
  externalCommunities: ExternalCommunity[]
  onBack: () => void
  onOpenCommunity: (community: Community) => void
  onOpenEvent: (event: EventItem) => void
  onOpenCreate: (draft?: CommunityDraft) => void
  onSavePlan: (plan: EventPlan, input: PlanInput) => void
  onGoEvents: () => void
  onToast: (message: string) => void
}) {
  const [messages, setMessages] = useState<GuideMessage[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [pendingPlan, setPendingPlan] = useState<PlanDraft | null>(null)
  const [lastIntent, setLastIntent] = useState<'discover' | 'plan' | 'event-discovery' | 'create' | null>(null)
  const [lastDiscoveryQuery, setLastDiscoveryQuery] = useState('')
  const scrollRef = useRef<HTMLDivElement>(null)
  const initialized = useRef(false)

  function addMessage(message: Omit<GuideMessage, 'id'>) {
    setMessages((current) => [...current, { ...message, id: Date.now() + Math.random() }])
  }

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, busy])

  useEffect(() => {
    if (initialized.current) return
    initialized.current = true
    if (props.initialPrompt.trim()) {
      void sendToAgent(props.initialPrompt.trim())
    } else {
      addMessage({
        role: 'assistant',
        text: props.context
          ? '你好，我可以帮你了解「' + props.context.name + '」的公开资料，或一起规划下一次活动。社群内部内容仍按成员权限开放。'
          : '你好，我是 BayLink AI 社群向导。你可以问我有哪些社群开放探索、按兴趣推荐社群，或一起策划活动。',
      })
    }
  }, [])

  async function discover(query: string) {
    setLastIntent('discover')
    setLastDiscoveryQuery(query)
    const candidates = props.communities.filter((community) => !community.joined)
    const directoryResults = discoverOpenCommunities(candidates, query)
    setBusy(true)
    let networkAnswer = ''
    let sources: AgentSource[] = []
    try {
      const networkResponse = await agentService.ask({
        task: 'communities', message: query,
        history: messages.slice(-8).map(({ role, text }) => ({ role, content: text })),
        communities: props.externalCommunities,
      })
      networkAnswer = networkResponse.answer
      sources = networkResponse.sources
    } catch (error) {
      networkAnswer = error instanceof Error ? error.message : '网络搜索暂时不可用。'
    }
    try {
      const response = await requestCommunityRecommendations({
        interests: [...props.interests, query].filter(Boolean).slice(0, 10),
        communities: candidates.slice(0, 50).map(({ id, name, category, city, description }) => ({ id, name, category, city, description })),
      })
      const allowedIds = new Set(directoryResults.map((community) => community.id))
      const aiResults = resolveCommunityRecommendations(response.items, candidates)
        .filter(({ community }) => allowedIds.has(community.id))
      if (aiResults.length) {
        setBusy(false)
        addMessage({
          role: 'assistant',
          text: `${networkAnswer ? `${networkAnswer}\n\n` : ''}我根据你的地区和兴趣整理了这些 BayLink 可探索社群。加入仍需按社群要求完成邀请或认证。`,
          communities: aiResults,
          communitySource: 'ai',
          sources,
        })
        return
      }
    } catch {
      // Continue with local matching over the visible, unjoined community directory.
    }
    addMessage({
      role: 'assistant',
      text: `${networkAnswer ? `${networkAnswer}\n\n` : ''}${directoryResults.length
        ? '以下结果按 BayLink 当前可探索社群目录匹配。'
        : '我暂时没有在 BayLink 开放目录里找到匹配项。可以换一个兴趣关键词或城市再试。'}`,
      communities: directoryResults.map((community) => ({ community, reason: '目录匹配 · ' + community.category + ' · ' + community.city })),
      communitySource: 'directory',
      sources,
    })
    setBusy(false)
  }

  async function planActivity(draft: PlanDraft) {
    setPendingPlan(null)
    setBusy(true)
    const city = draft.city ?? props.context?.city.split(/[ ·,，]/)[0] ?? '深圳'
    const planInput: PlanInput = {
      eventType: draft.theme ?? '线下兴趣活动',
      participants: draft.participants ?? 10,
      budget: draft.budget ?? 1000,
      city,
      date: draft.date ?? '日期待确认',
      location: draft.location ?? city + '公共场地（待确认）',
      communityId: props.context?.id ?? props.communities.find((community) => community.joined)?.id,
    }
    try {
      const plan = await agentService.plan(planInput)
      addMessage({
        role: 'assistant',
        text: plan.source === 'live'
          ? '我先按你给出的条件整理了一版活动建议。日期和具体地点可以继续补充或修改。'
          : 'AI 服务暂不可用，下面是按你给出的条件整理的本地演示方案。日期和具体地点可以继续补充或修改。',
        plan,
        planInput,
      })
    } catch (error) {
      addMessage({
        role: 'assistant',
        text: error instanceof Error ? error.message : '活动建议暂时无法生成，请重试。',
        retryPlan: draft,
      })
    } finally {
      setBusy(false)
    }
  }

  function suggestedDefaults(draft: PlanDraft): PlanDraft {
    const participants = draft.participants ?? 10
    return {
      theme: draft.theme ?? '城市漫步',
      city: draft.city ?? props.context?.city.split(/[ ·,，]/)[0] ?? '深圳',
      participants,
      budget: draft.budget ?? participants * 100,
      date: draft.date ?? '下周末',
      location: draft.location ?? (draft.city ?? props.context?.city.split(/[ ·,，]/)[0] ?? '深圳') + '公共场地（待确认）',
    }
  }

  async function sendToAgent(text: string) {
    if (busy || !text.trim()) return
    addMessage({ role: 'user', text })
    setInput('')
    const inferred = props.task === 'create' && !lastIntent ? 'create'
      : props.task === 'external-search' || props.task === 'cross-community-summary' ? 'external-search'
        : props.task === 'event-discovery' ? 'event-discovery'
          : inferGuideIntent(text)
    const intent = pendingPlan ? 'plan' : inferred === 'help' && lastIntent ? lastIntent : inferred
    if (intent === 'plan') {
      setLastIntent('plan')
      let draft = mergePlanDetails(text, pendingPlan ?? {})
      if (pendingPlan && /按建议|按你说|可以|好|默认|你定/.test(text)) draft = suggestedDefaults(draft)
      const missing = getMissingPlanFields(draft)
      if (missing.length) {
        setPendingPlan(draft)
        addMessage({ role: 'assistant', text: buildPlanFollowUp(missing) })
        return
      }
      addMessage({ role: 'assistant', text: '收到，我按「' + draft.theme + '」、' + draft.city + '、' + draft.participants + ' 人和 ¥' + draft.budget + ' 的条件整理方案。' })
      await planActivity(draft)
      return
    }
    if (intent === 'discover') {
      await discover(text)
      return
    }
    if (intent === 'event-discovery') {
      setLastIntent('event-discovery')
      const city = ['香港', '深圳', '广州', '澳门'].find((item) => text.includes(item))
      const terms = ['漫展', '摄影', '徒步', '咖啡', '桌游', 'AI', '工作坊', '城市漫步'].filter((term) => text.toLowerCase().includes(term.toLowerCase()))
      const results = props.events.filter((event) => (!city || event.city.includes(city))
        && (!terms.length || terms.some((term) => (event.title + ' ' + event.tag).toLowerCase().includes(term.toLowerCase()))))
      setBusy(true)
      try {
        const response = await agentService.ask({
          task: 'events', message: text,
          history: messages.slice(-8).map(({ role, text: content }) => ({ role, content })),
          communities: props.externalCommunities,
        })
        addMessage({ role: 'assistant', text: `${response.answer}${results.length ? '\n\nBayLink 活动目录中也有以下活动。' : ''}`, events: results, action: results.length ? 'events' : undefined, sources: response.sources })
      } catch (error) {
        addMessage({ role: 'assistant', text: `${error instanceof Error ? error.message : '网络搜索暂时不可用。'}${results.length ? '\n\n以下仅为 BayLink 当前活动目录结果。' : ''}`, events: results, action: results.length ? 'events' : undefined })
      } finally {
        setBusy(false)
      }
      return
    }
    if (intent === 'external-search') {
      setLastIntent('discover')
      setBusy(true)
      try {
        const response = await agentService.ask({
          task: 'communities', message: text,
          history: messages.slice(-8).map(({ role, text: content }) => ({ role, content })),
          communities: props.externalCommunities,
        })
        addMessage({ role: 'assistant', text: response.answer, sources: response.sources })
      } catch (error) {
        addMessage({ role: 'assistant', text: error instanceof Error ? error.message : '网络搜索暂时不可用。' })
      } finally {
        setBusy(false)
      }
      return
    }
    if (intent === 'create') {
      setLastIntent('create')
      addMessage({ role: 'assistant', text: '我可以带你进入社群创建流程。确认后你仍可检查资料，并完成现有的线下认证步骤。', action: 'create' })
      return
    }
    if (/还有|其他|再推荐|更多/.test(text) && lastIntent === 'discover' && lastDiscoveryQuery) {
      await discover(lastDiscoveryQuery)
      return
    }
    setBusy(true)
    try {
      const response = await agentService.ask({
        task: 'chat', message: text,
        history: messages.slice(-8).map(({ role, text: content }) => ({ role, content })),
      })
      addMessage({ role: 'assistant', text: response.answer, sources: response.sources })
    } catch (error) {
      addMessage({ role: 'assistant', text: error instanceof Error ? error.message : 'Agent 暂时不可用，请稍后重试。' })
    } finally {
      setBusy(false)
    }
  }

  function clearConversation() {
    setMessages([{ id: Date.now(), role: 'assistant', text: '对话已清空。你可以继续问我社群推荐或活动建议。' }])
    setPendingPlan(null)
    setLastIntent(null)
    setLastDiscoveryQuery('')
  }

  return <div className="bay-agent-page guide-agent-page">
    <header className="bay-agent-header">
      <button className="agent-back-button" onClick={props.onBack}><ArrowLeft size={16} />返回</button>
      <div className="bay-agent-brand"><span className="agent-orb agent-orb-small" /><span><b>BayLink AI</b><small>Your AI Guide to Meaningful Connections.</small></span></div>
      <button className="agent-clear" onClick={clearConversation}>清空对话</button>
    </header>
    <div className="guide-agent-scroll" ref={scrollRef}>
      <div className="agent-context-strip"><ShieldCheck size={14} /><span>推荐仅使用当前可探索社群目录和你有权访问的资料</span></div>
      {!messages.length && <section className="agent-welcome"><span className="eyebrow">CONNECT BEYOND BOUNDARIES</span><span className="agent-orb agent-orb-large" /><h1>你好，我是 BayLink AI。</h1><h2>今天想开启怎样的连接？</h2><p>问我开放社群、兴趣推荐，或一起策划线下活动。</p></section>}
      <div className="agent-quick-grid">{[
        { label: '发现社群', prompt: '香港有哪些可以加入的开放社群？', icon: Compass },
        { label: '策划活动', prompt: '我想策划一个活动，请给我建议', icon: CalendarDays },
        { label: '创建社群', prompt: '我想创建一个社群', icon: Plus },
      ].map(({ label, prompt, icon: Icon }) => <button key={label} onClick={() => void sendToAgent(prompt)}><Icon size={16} />{label}</button>)}</div>
      <div className="agent-conversation">
        {messages.map((message) => <article className={'agent-message ' + message.role} key={message.id}>
          <div className="message-label">{message.role === 'assistant' ? 'BayLink AI' : '你'}</div>
          <p>{message.text}</p>
          {message.sources?.length ? <div className="agent-source-links"><span>公开来源</span>{message.sources.map((source) => <a href={source.url} target="_blank" rel="noreferrer" key={source.url}><b>{source.title}</b><small>{source.community ? `${source.community} · ` : ''}{source.platform}{source.publishedAt ? ` · ${source.publishedAt}` : ''}</small><ArrowUpRight size={14} /></a>)}</div> : null}
          {message.retryPlan && <button className="text-action" onClick={() => void planActivity(message.retryPlan!)}>重试 <ArrowUpRight size={14} /></button>}
          {message.communities?.length ? <div className="agent-result-list">
            <span className="agent-source-note">{message.communitySource === 'ai' ? 'AI 推荐 · BayLink 社群目录' : 'BayLink 社群目录匹配'}</span>
            {message.communities.map(({ community, reason }) => <article className="agent-community" key={community.id}>
              <img src={community.cover} alt="" />
              <span><b>{community.name}</b><small>{community.category} · {community.city}</small><small>{community.members} 位成员 · {reason}</small></span>
              <button className="button button-outline button-small" onClick={() => props.onOpenCommunity(community)}>查看社群</button>
            </article>)}
          </div> : null}
          {message.plan && message.planInput && <AgentPlanResult plan={message.plan} input={message.planInput} onSave={() => { props.onSavePlan(message.plan!, message.planInput!); props.onToast('活动草稿已保存') }} onGoEvents={props.onGoEvents} />}
          {message.events?.map((event) => <button className="agent-event-result" key={event.id} onClick={() => props.onOpenEvent(event)}><span><CalendarDays size={16} /></span><span><b>{event.title}</b><small>{event.city} · {event.date} · {event.place}</small></span><ArrowUpRight size={15} /></button>)}
          {message.action === 'events' && <button className="button button-outline button-small" onClick={props.onGoEvents}>查看全部活动 <ArrowUpRight size={14} /></button>}
          {message.action === 'create' && <button className="button button-outline button-small" onClick={() => props.onOpenCreate()}><Plus size={14} />进入创建流程</button>}
          {message.role === 'assistant' && <button className="agent-copy" aria-label="复制回答" onClick={() => { void navigator.clipboard.writeText(message.text).then(() => props.onToast('回答已复制')).catch(() => props.onToast('复制失败，请手动选择文本')) }}><Copy size={13} />复制</button>}
        </article>)}
        {busy && <div className="agent-thinking"><span className="agent-orb agent-orb-tiny" /><span>正在整理建议…</span></div>}
      </div>
    </div>
    <form className="agent-compose-dock guide-agent-compose" onSubmit={(event) => { event.preventDefault(); void sendToAgent(input.trim()) }}>
      <textarea value={input} onChange={(event) => setInput(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); void sendToAgent(input.trim()) } }} placeholder={pendingPlan ? '补充活动主题、城市、人数或预算…' : '告诉我你想做什么…'} rows={1} disabled={busy} aria-label="和 BayLink AI 对话" />
      <button type="submit" disabled={busy || !input.trim()} aria-label="发送消息"><Send size={17} /></button>
    </form>
  </div>
}

function AgentPlanResult({ plan, input, onSave, onGoEvents }: { plan: EventPlan; input: PlanInput; onSave: () => void; onGoEvents: () => void }) {
  return <section className="agent-plan-result">
    <div className="agent-plan-title"><span className="eyebrow">{plan.source === 'live' ? 'AI 活动建议' : '演示活动建议'}</span><h3>{plan.title}</h3></div>
    <p>{plan.lead}</p>
    <div className="agent-plan-meta"><span>{input.city}</span><span>{input.participants} 人</span><span>预算上限 ¥{input.budget}</span></div>
    <h4>活动安排</h4>
    {plan.timeline.map((item) => <div className="agent-plan-step" key={item.time + item.title}><b>{item.time} · {item.title}</b><p>{item.description}</p></div>)}
    <h4>预算估算</h4>
    {plan.budget.map((item) => <div className="agent-plan-budget" key={item.label}><span>{item.label}</span><b>¥{item.amount}</b></div>)}
    <p className="agent-plan-promo">{plan.promo}</p>
    <div className="agent-plan-actions"><button className="button button-outline button-small" onClick={onSave}>保存活动草稿</button><button className="button button-dark button-small" onClick={onGoEvents}>去活动页 <ArrowUpRight size={14} /></button></div>
  </section>
}
