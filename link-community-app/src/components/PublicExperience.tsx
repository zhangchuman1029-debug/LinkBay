import { useState } from 'react'
import { ArrowRight, CalendarDays, Compass, MessageCircle, Play, Send, ShieldCheck, Sparkles, UsersRound } from 'lucide-react'
import { AGENT_MESSAGE_LIMIT, agentService } from '../services/agent.js'
import { authenticateDemo } from '../services/demoAuth.js'
import type { DemoAuthInput, DemoSession } from '../services/demoAuth.js'
import { communities, events } from '../data/mock'

const featureCards = [
  { icon: Compass, title: '发现社群', detail: '按兴趣认识 BayLink 社群，也可保存外部社群链接。' },
  { icon: MessageCircle, title: '浏览动态', detail: '查看已加入社群的近期分享，并按来源筛选动态。' },
  { icon: CalendarDays, title: '参加活动', detail: '发现线下活动，让线上兴趣回到真实相遇。' },
  { icon: Sparkles, title: 'BayLink AI', detail: '获取活动灵感、社群推荐和外部内容演示。' },
]

export function PublicWelcomePage({ onOpenAuth, onStartGuestDemo }: { onOpenAuth: () => void; onStartGuestDemo: () => void }) {
  return <div className="public-welcome">
    <section className="public-hero">
      <div className="public-hero-copy"><span className="eyebrow"><i className="eyebrow-dot" /> CONNECT BEYOND BOUNDARIES</span><h1>兴趣让我们相遇，<br />共同经历让我们连接。</h1><p>发现同频社群、了解城市活动，让每一次线下相遇都能继续发生。</p><div className="public-hero-actions"><button className="button button-dark" onClick={onStartGuestDemo}><Play size={15} />免登录体验 <ArrowRight size={16} /></button><button className="button button-outline" onClick={onOpenAuth}>登录 / 注册</button><a className="public-agent-link" href="#public-agent">先了解 BayLink AI <Sparkles size={14} /></a></div></div>
      <div className="public-hero-art" aria-hidden="true"><div className="public-orbit orbit-one" /><div className="public-orbit orbit-two" /><div className="public-glass-card"><span className="public-glass-icon"><UsersRound size={21} /></span><b>湾区街头影像志</b><small>摄影 · 城市文化</small><div className="public-avatar-row"><i /><i /><i /><span>一起发现城市</span></div></div><span className="public-orb"><Sparkles size={21} /></span></div>
    </section>

    <section className="public-features" aria-labelledby="public-features-title"><div className="public-section-heading"><span className="eyebrow">WHAT YOU CAN DO</span><h2 id="public-features-title">一个空间，连接社群、动态与线下活动。</h2></div><div className="public-feature-grid">{featureCards.map(({ icon: Icon, title, detail }) => <article className="public-feature-card" key={title}><span><Icon size={18} /></span><h3>{title}</h3><p>{detail}</p></article>)}</div><div className="public-feature-note"><span><b>{communities.length}</b> 个社群示例</span><i /><span><b>{events.length}</b> 场活动示例</span><i /><span>5 个核心入口</span></div></section>

    <PublicAgentChat />
    <section className="public-bottom-cta"><div><span className="eyebrow">YOUR BAY AREA, YOUR PEOPLE</span><h2>准备好开始连接了吗？</h2><p>无需创建账户，直接进入访客演示空间。</p></div><div className="public-bottom-actions"><button className="button button-dark" onClick={onStartGuestDemo}><Play size={14} />免登录体验 <ArrowRight size={15} /></button><button className="button button-text" onClick={onOpenAuth}>登录 / 注册</button></div></section>
  </div>
}

function PublicAgentChat() {
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [messages, setMessages] = useState<Array<{ role: 'user' | 'assistant'; content: string }>>([
    { role: 'assistant', content: '你好，我是 BayLink AI。你可以问我平台有哪些功能、外部社群如何接入，或登录前可以体验什么。' },
  ])

  async function sendMessage(event: React.FormEvent) {
    event.preventDefault()
    const text = input.trim()
    if (!text || busy) return
    setBusy(true)
    setError('')
    setInput('')
    setMessages([...messages, { role: 'user', content: text }])
    try {
      const { answer } = await agentService.ask({ task: 'chat', message: text, history: messages })
      setMessages((current) => [...current, { role: 'assistant', content: answer }])
    } catch (requestError) {
      setMessages(messages)
      setInput(text)
      setError(requestError instanceof Error ? requestError.message : 'Agent 暂时无法回复，请稍后重试。')
    } finally {
      setBusy(false)
    }
  }

  return <section id="public-agent" className="public-agent-section" aria-labelledby="public-agent-title">
    <div className="public-agent-intro">
      <span className="public-agent-mark"><Sparkles size={20} /></span>
      <div><h2 id="public-agent-title">想先了解什么？</h2><p>无需登录，直接和 BayLink AI 对话。</p></div>
    </div>
    <div className="public-agent-chat">
      <div className="public-agent-messages" aria-live="polite">
        {messages.map(({ role, content }, index) => (
          <div className={`public-agent-message ${role === 'assistant' ? 'agent' : 'user'}`} key={index}>
            <span>{role === 'assistant' ? 'BayLink AI' : '你'}</span><p>{content}</p>
          </div>
        ))}
        {busy && <p role="status">正在回复…</p>}
      </div>
      {error && <p className="demo-auth-error" role="alert">{error}</p>}
      <form className="public-agent-composer" onSubmit={sendMessage}>
        <input value={input} onChange={(event) => setInput(event.target.value)} maxLength={AGENT_MESSAGE_LIMIT} disabled={busy}
          placeholder="问问 BayLink 的社群、动态、活动或 AI 功能" aria-label="和 BayLink AI 聊天" />
        <button className="button button-dark" type="submit" disabled={busy || !input.trim()} aria-label="发送消息"><Send size={16} /></button>
      </form>
      <div className="public-agent-hint">
        <span>示例问题</span>
        {['外部社群怎么接入？', 'Feed 能看什么？', 'AI 助手有哪些功能？'].map((question) => (
          <button key={question} disabled={busy} onClick={() => setInput(question)}>{question}</button>
        ))}
      </div>
    </div>
  </section>
}

export function DemoAuthPage({ mode, onModeChange, onBack, onSuccess, onStartGuestDemo }: {
  mode: DemoAuthInput['mode']
  onModeChange: (mode: DemoAuthInput['mode']) => void
  onBack: () => void
  onSuccess: (session: DemoSession) => void
  onStartGuestDemo: () => void
}) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')

  function submit(event: React.FormEvent) {
    event.preventDefault()
    setError('')
    try {
      const result = authenticateDemo({ mode, email, password, confirmPassword }, window.localStorage)
      if (!result.ok) {
        setError(result.error)
        return
      }
      onSuccess(result.session)
    } catch {
      setError('浏览器暂时无法保存演示会话，请检查本地存储设置。')
    }
  }

  return <div className="demo-auth-page"><button className="auth-back-link" onClick={onBack}><ArrowRight size={15} />返回公开介绍</button><div className="demo-auth-layout"><section className="demo-auth-story"><span className="eyebrow">A PLACE TO KEEP CONNECTING</span><h1>从一场真实相遇，<br />开始更多可能。</h1><p>加入 BayLink，了解身边的社群，看看大家正在分享什么。</p><div className="auth-story-stat"><span><b>{communities.length}</b> 个社群示例</span><span><b>{events.length}</b> 场活动示例</span></div><button className="auth-guest-entry" onClick={onStartGuestDemo}><Play size={14} />不想登录或注册？直接以访客身份体验 <ArrowRight size={14} /></button></section><section className="demo-auth-card"><div className="auth-card-heading"><span className="eyebrow">BAYLINK ACCOUNT</span><h2>{mode === 'login' ? '欢迎回来' : '演示注册'}</h2><p>{mode === 'login' ? '输入示例邮箱和演示密码，进入 BayLink。' : '使用示例邮箱开始体验 BayLink。'}</p></div><div className="auth-mode-tabs" role="tablist" aria-label="登录或注册"><button role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'active' : ''} onClick={() => onModeChange('login')}>登录</button><button role="tab" aria-selected={mode === 'register'} className={mode === 'register' ? 'active' : ''} onClick={() => onModeChange('register')}>注册</button></div><form className="demo-auth-form" onSubmit={submit}><label>邮箱地址<input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" required /></label><label>密码<input type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder={mode === 'login' ? '输入任意演示密码' : '至少 8 个字符'} required minLength={mode === 'register' ? 8 : 1} /></label>{mode === 'register' && <label>确认密码<input type="password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="再次输入密码" required minLength={8} /></label>}{error && <p className="demo-auth-error" role="alert">{error}</p>}<button className="button button-dark auth-submit" type="submit">{mode === 'login' ? '进入演示空间' : '演示注册'} <ArrowRight size={15} /></button></form><div className="demo-auth-disclosure"><ShieldCheck size={15} /><p><b>这是演示登录/注册</b><br />请勿输入真实密码。BayLink 不会创建真实账户或保存演示密码。</p></div></section></div></div>
}
