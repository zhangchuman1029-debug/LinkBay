import { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Bell,
  CalendarDays,
  CalendarPlus2,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  Clock3,
  Compass,
  Copy,
  ExternalLink,
  Globe2,
  Heart,
  ImagePlus,
  MapPin,
  Menu,
  MessageCircle,
  MoreHorizontal,
  Plus,
  QrCode,
  Search,
  Send,
  Settings2,
  ShieldCheck,
  Sparkles,
  UsersRound,
  X,
} from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import {
  communities as starterCommunities,
  communityMembers,
  currentUser,
  events as starterEvents,
  imageSet,
  initialPosts,
  type Community,
  type EventItem,
  type Post,
} from './data/mock'
import { requestCommunityRecommendations, resolveCommunityRecommendations } from './services/ai.js'
import { agentService, inferTask } from './services/agent.js'
import type { CommunityDraft, EventPlan, PlanInput, Task } from './services/agent.js'
import { externalDemoContent } from './data/externalDemo'
import { ExternalCommunitiesPage, ExternalCommunityDetail, platformLabel } from './components/ExternalCommunities'
import { hasExternalCommunityUrl, readExternalCommunities, removeExternalCommunity, saveExternalCommunity } from './services/externalCommunities.js'
import type { ExternalCommunity, ExternalCommunityContent } from './services/externalCommunities.js'

type Screen = 'communities' | 'feed' | 'events' | 'assistant' | 'profile' | 'detail' | 'external-detail'
type ModalKind = 'create' | 'verify' | 'event' | 'post' | 'settings' | null
const navigation: { id: Exclude<Screen, 'detail' | 'external-detail'>; label: string; shortLabel: string; icon: typeof Compass }[] = [
  { id: 'communities', label: '社群', shortLabel: '社群', icon: Compass },
  { id: 'feed', label: '动态', shortLabel: '动态', icon: MessageCircle },
  { id: 'events', label: '活动', shortLabel: '活动', icon: CalendarDays },
  { id: 'assistant', label: 'AI 助手', shortLabel: 'AI', icon: Sparkles },
  { id: 'profile', label: '我的', shortLabel: '我的', icon: UsersRound },
]

function cn(...values: Array<string | false | undefined>) {
  return values.filter(Boolean).join(' ')
}

function App() {
  const [screen, setScreen] = useState<Screen>('communities')
  const [selectedCommunityId, setSelectedCommunityId] = useState('lens-club')
  const [communities, setCommunities] = useState(starterCommunities)
  const [posts, setPosts] = useState(initialPosts)
  const [events, setEvents] = useState(starterEvents)
  const [modal, setModal] = useState<ModalKind>(null)
  const [selectedEvent, setSelectedEvent] = useState<EventItem | null>(null)
  const [toast, setToast] = useState('')
  const [search, setSearch] = useState('')
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [assistantTask, setAssistantTask] = useState<Task | undefined>()
  const [assistantPrompt, setAssistantPrompt] = useState('')
  const [agentOrigin, setAgentOrigin] = useState<Screen>('communities')
  const [agentDraft, setAgentDraft] = useState<CommunityDraft | undefined>()
  const [externalCommunities, setExternalCommunities] = useState<ExternalCommunity[]>(() => {
    try {
      return readExternalCommunities(window.localStorage, 'baylink-demo-user')
    } catch {
      return []
    }
  })
  const [selectedExternalCommunityId, setSelectedExternalCommunityId] = useState('')
  const [communityCategory, setCommunityCategory] = useState<'my' | 'external'>('my')

  const selectedCommunity = communities.find((community) => community.id === selectedCommunityId) ?? communities[0]
  const selectedExternalCommunity = externalCommunities.find((community) => community.id === selectedExternalCommunityId)
  const joinedCommunities = communities.filter((community) => community.joined)

  function showToast(message: string) {
    setToast(message)
    window.setTimeout(() => setToast(''), 2800)
  }

  function navigate(next: Screen) {
    setScreen(next)
    setMobileMenuOpen(false)
  }

  function openAgent(task?: Task, prompt = '') {
    if (task === 'create') { setAgentDraft(undefined); setModal('create'); return }
    setAgentOrigin(screen)
    setAssistantTask(task)
    setAssistantPrompt(prompt)
    navigate('assistant')
  }

  function saveAgentPlan(plan: EventPlan, input: PlanInput) {
    const communityId = input.communityId || selectedCommunityId
    const community = communities.find((item) => item.id === communityId)
    const nextEvent: EventItem = {
      id: Date.now(),
      communityId,
      title: plan.title,
      date: input.date.includes('-') ? input.date.slice(5).replace('-', '.') : input.date,
      weekday: '待确认',
      time: '时间待确认',
      place: input.location,
      city: input.city,
      attendees: 0,
      capacity: input.participants,
      cover: community?.cover ?? imageSet.city,
      tag: input.eventType,
      host: community?.name ?? 'BayLink 活动草稿',
      price: `预算上限 ¥${input.budget}`,
    }
    setEvents((current) => [nextEvent, ...current])
    showToast('活动方案已保存到活动列表')
  }

  function openCommunity(community: Community) {
    setSelectedCommunityId(community.id)
    navigate('detail')
  }

  function addExternalCommunity(community: ExternalCommunity) {
    try {
      if (hasExternalCommunityUrl(window.localStorage, 'baylink-demo-user', community.externalUrl)) {
        showToast('这个社群链接已经添加过了')
        return
      }
      saveExternalCommunity(window.localStorage, community)
      setExternalCommunities(readExternalCommunities(window.localStorage, 'baylink-demo-user'))
      showToast('链接已保存，尚未获得平台授权')
    } catch {
      showToast('暂时无法保存链接，请检查浏览器存储设置')
    }
  }

  function openExternalCommunity(community: ExternalCommunity) {
    setSelectedExternalCommunityId(community.id)
    setCommunityCategory('external')
    navigate('external-detail')
  }

  function removeExternal(community: ExternalCommunity) {
    try {
      const removed = removeExternalCommunity(window.localStorage, community.id, 'baylink-demo-user')
      if (!removed) return
      setExternalCommunities(readExternalCommunities(window.localStorage, 'baylink-demo-user'))
      setScreen('communities')
      setCommunityCategory('external')
      showToast('外部社群链接和本地缓存已移除')
    } catch {
      showToast('移除失败，请稍后重试')
    }
  }

  function addCommunity(community: Community) {
    setCommunities((current) => [community, ...current])
    setSelectedCommunityId(community.id)
    setModal(null)
    navigate('detail')
    showToast('社群已建立，线下认证成员已加入')
  }

  function toggleLike(postId: number) {
    setPosts((current) => current.map((post) => post.id === postId
      ? { ...post, liked: !post.liked, likes: post.likes + (post.liked ? -1 : 1) }
      : post))
  }

  function publishPost(text: string) {
    const nextPost: Post = {
      id: Date.now(),
      communityId: selectedCommunityId,
      author: currentUser.name,
      avatar: currentUser.avatar,
      time: '刚刚',
      text,
      likes: 0,
      comments: 0,
    }
    setPosts((current) => [nextPost, ...current])
    setModal(null)
    showToast('动态已发布到社群')
  }

  function openEvent(event: EventItem) {
    setSelectedEvent(event)
    setModal('event')
  }

  function toggleRegistration(eventId: number) {
    setEvents((current) => current.map((event) => event.id === eventId
      ? { ...event, joined: !event.joined, attendees: event.attendees + (event.joined ? -1 : 1) }
      : event))
    const event = events.find((item) => item.id === eventId)
    showToast(event?.joined ? '已取消报名' : '报名成功，活动详情已保存')
    setSelectedEvent((current) => current ? { ...current, joined: !current.joined } : current)
  }

  function createEvent(event: EventItem) {
    setEvents((current) => [event, ...current])
    setModal(null)
    showToast('活动已发布')
  }

  const searchResults = useMemo(() => {
    if (!search.trim()) return []
    const query = search.toLowerCase()
    return communities.filter((community) => `${community.name} ${community.category} ${community.city}`.toLowerCase().includes(query))
  }, [communities, search])

  const mainContent = screen === 'external-detail' && selectedExternalCommunity
    ? <ExternalCommunityDetail
        community={selectedExternalCommunity}
        content={externalDemoContent.filter((item) => item.externalCommunityId === selectedExternalCommunity.id)}
        onBack={() => { setCommunityCategory('external'); navigate('communities') }}
        onRemove={() => removeExternal(selectedExternalCommunity)}
      />
    : screen === 'detail'
    ? <CommunityDetail
        community={selectedCommunity}
        posts={posts.filter((post) => post.communityId === selectedCommunity.id)}
        events={events.filter((event) => event.communityId === selectedCommunity.id)}
        onLike={toggleLike}
        onOpenEvent={openEvent}
        onCreatePost={() => setModal('post')}
        onToast={showToast}
      />
    : screen === 'communities'
      ? <CommunitiesPage
          communities={communities}
          externalCommunities={externalCommunities}
          category={communityCategory}
          onCategoryChange={setCommunityCategory}
          onAddExternal={addExternalCommunity}
          onOpenExternal={openExternalCommunity}
          onRemoveExternal={removeExternal}
          onExternalDiscover={() => { setCommunityCategory('external'); navigate('communities') }}
          events={events}
          onOpenCommunity={openCommunity}
          onOpenEvent={openEvent}
          onVerify={(community) => { setSelectedCommunityId(community.id); setModal('verify') }}
          onCreate={() => setModal('create')}
          onOpenAgent={openAgent}
        />
      : screen === 'feed'
        ? <FeedPage
            communities={communities}
            externalContent={externalDemoContent}
            posts={posts}
            onLike={toggleLike}
            onCreate={() => setModal('post')}
            onOpenCommunity={(id) => { setSelectedCommunityId(id); navigate('detail') }}
          />
        : screen === 'events'
          ? <EventsPage events={events} communities={communities} onOpenEvent={openEvent} onCreate={() => setModal('event')} />
          : screen === 'assistant'
            ? <AssistantPage
                key={`${assistantTask ?? 'agent'}-${assistantPrompt}`}
                task={assistantTask}
                initialPrompt={assistantPrompt}
                context={agentOrigin === 'detail' ? selectedCommunity : undefined}
                origin={agentOrigin}
                interests={currentUser.interests}
                communities={communities}
                events={events}
                onBack={() => navigate(agentOrigin)}
                onOpenCommunity={openCommunity}
                onCreateCommunity={(draft) => { setAgentDraft(draft); setModal('create') }}
                onSavePlan={saveAgentPlan}
                externalContent={externalDemoContent}
                onToast={showToast}
              />
            : <ProfilePage communities={joinedCommunities} onOpenCommunity={openCommunity} onSettings={() => setModal('settings')} />

  return (
    <div className="app-shell">
      <aside className={cn('sidebar', mobileMenuOpen && 'sidebar-open')}>
        <div className="brand-lockup" onClick={() => navigate('communities')} role="button" tabIndex={0}>
          <span className="brand-mark"><span /><span /><span /></span>
          <span className="brand-name">BayLink</span>
        </div>

        <div className="sidebar-caption">空间</div>
        <nav className="primary-nav" aria-label="主导航">
          {navigation.map(({ id, label, icon: Icon }) => (
            <button className={cn('nav-item', screen === id && 'nav-item-active')} key={id} onClick={() => navigate(id)}>
              <Icon size={19} strokeWidth={1.8} />
              <span>{label}</span>
              {id === 'feed' && <span className="nav-unread" />}
            </button>
          ))}
        </nav>

        <div className="sidebar-section-head">
          <span>我的社群</span>
          <button className="icon-button tiny" aria-label="创建社群" onClick={() => setModal('create')}><Plus size={16} /></button>
        </div>
        <div className="community-shortcuts">
          {joinedCommunities.map((community) => (
            <button key={community.id} className={cn('community-shortcut', screen === 'detail' && selectedCommunityId === community.id && 'shortcut-active')} onClick={() => openCommunity(community)}>
              <span className="shortcut-dot" style={{ background: community.accent }} />
              <span className="shortcut-name">{community.name}</span>
              {community.online && <span className="shortcut-online" />}
            </button>
          ))}
        </div>

        <div className="sidebar-spacer" />
        <button className="offline-note" onClick={() => { setSelectedCommunityId('lens-club'); setModal('verify') }}>
          <span className="offline-note-icon"><QrCode size={17} /></span>
          <span><b>在线下相遇</b><small>社群由现场开始</small></span>
          <ArrowUpRight size={15} className="offline-arrow" />
        </button>
        <button className="user-switcher" onClick={() => navigate('profile')}>
          <img src={currentUser.avatar} alt="林知夏" />
          <span className="user-switcher-copy"><b>{currentUser.name}</b><small>{currentUser.city}</small></span>
          <MoreHorizontal size={19} />
        </button>
      </aside>

      <div className="app-main">
        <header className="topbar">
          <button className="icon-button mobile-menu-button" aria-label="打开导航" onClick={() => setMobileMenuOpen((open) => !open)}><Menu size={20} /></button>
          <div className="breadcrumbs">
            <span>BayLink</span>
            {screen === 'detail' && <><ChevronRight size={14} /><span className="breadcrumb-current">{selectedCommunity.name}</span></>}
          </div>
          <div className="topbar-actions">
            <div className="search-wrap">
              <Search size={17} />
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="搜索社群、兴趣或活动..." aria-label="搜索社群和活动" />
              {search && <button aria-label="清除搜索" onClick={() => setSearch('')}><X size={14} /></button>}
              {search && <div className="search-results">
                <div className="search-result-label">社群</div>
                {searchResults.length ? searchResults.slice(0, 4).map((community) => (
                  <button key={community.id} onClick={() => { openCommunity(community); setSearch('') }}>
                    <img src={community.cover} alt="" /><span><b>{community.name}</b><small>{community.city} · {community.members} 位成员</small></span><ChevronRight size={15} />
                  </button>
                )) : <p>没有找到相关社群</p>}
              </div>}
            </div>
            <button className="topbar-agent-button" onClick={() => openAgent()} aria-label="打开 BayLink AI"><span className="topbar-agent-orb"><Sparkles size={14} /></span><span>问 BayLink AI</span></button>
            <button className="topbar-bell icon-button" aria-label="通知" onClick={() => showToast('你暂时没有新的通知')}><Bell size={18} /><i /></button>
            <button className="topbar-avatar" aria-label="打开个人资料" onClick={() => navigate('profile')}><img src={currentUser.avatar} alt="" /></button>
          </div>
        </header>

        <main className="page-frame">{mainContent}</main>
      </div>

      <MobileNav screen={screen} onNavigate={navigate} />
      {modal === 'create' && <CreateCommunityModal initialDraft={agentDraft} onClose={() => { setModal(null); setAgentDraft(undefined) }} onComplete={(community) => { addCommunity(community); setAgentDraft(undefined) }} />}
      {modal === 'verify' && <VerificationModal community={selectedCommunity} onClose={() => setModal(null)} onToast={showToast} />}
      {modal === 'post' && <CreatePostModal community={selectedCommunity} communities={joinedCommunities} onClose={() => setModal(null)} onPublish={publishPost} />}
      {modal === 'event' && (selectedEvent
        ? <EventModal event={events.find((item) => item.id === selectedEvent.id) ?? selectedEvent} community={communities.find((item) => item.id === selectedEvent.communityId)} onClose={() => { setModal(null); setSelectedEvent(null) }} onRegister={toggleRegistration} />
        : <CreateEventModal community={selectedCommunity} onClose={() => setModal(null)} onCreate={createEvent} />)}
      {modal === 'settings' && <SettingsModal onClose={() => setModal(null)} onToast={showToast} />}
      {toast && <div className="toast"><CircleCheck size={17} />{toast}</div>}
    </div>
  )
}

function MobileNav({ screen, onNavigate }: { screen: Screen; onNavigate: (screen: Screen) => void }) {
  return <nav className="mobile-nav" aria-label="移动端导航">
    {navigation.map(({ id, shortLabel, icon: Icon }) => (
      <button className={cn(screen === id && 'mobile-nav-active')} key={id} onClick={() => onNavigate(id)}>
        <Icon size={20} strokeWidth={1.8} />
        <span>{shortLabel}</span>
      </button>
    ))}
  </nav>
}

function PageHeading({ eyebrow, title, subtitle, action }: { eyebrow?: string; title: string; subtitle?: string; action?: React.ReactNode }) {
  return <div className="page-heading">
    <div>{eyebrow && <div className="eyebrow">{eyebrow}</div>}<h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>
    {action && <div className="page-heading-action">{action}</div>}
  </div>
}

function CommunitiesPage({
  communities,
  externalCommunities,
  category,
  onCategoryChange,
  onAddExternal,
  onOpenExternal,
  onRemoveExternal,
  onExternalDiscover,
  events,
  onOpenCommunity,
  onOpenEvent,
  onVerify,
  onCreate,
  onOpenAgent,
}: {
  communities: Community[]
  externalCommunities: ExternalCommunity[]
  category: 'my' | 'external'
  onCategoryChange: (category: 'my' | 'external') => void
  onAddExternal: (community: ExternalCommunity) => void
  onOpenExternal: (community: ExternalCommunity) => void
  onRemoveExternal: (community: ExternalCommunity) => void
  onExternalDiscover: () => void
  events: EventItem[]
  onOpenCommunity: (community: Community) => void
  onOpenEvent: (event: EventItem) => void
  onVerify: (community: Community) => void
  onCreate: () => void
  onOpenAgent: (task?: Task, prompt?: string) => void
}) {
  const myCommunities = communities.filter((community) => community.joined)
  const discovery = communities.filter((community) => !community.joined)
  const featuredEvent = events[0]

  if (category === 'external') {
    return <div className="external-communities-layout">
      <div className="community-category-tabs" role="tablist" aria-label="社群分类">
        <button role="tab" aria-selected="false" onClick={() => onCategoryChange('my')}>My Communities</button>
        <button role="tab" aria-selected="true" className="active">External Communities <span>{externalCommunities.length}</span></button>
      </div>
      <ExternalCommunitiesPage
        ownerId="baylink-demo-user"
        communities={externalCommunities}
        onAdd={onAddExternal}
        onOpen={onOpenExternal}
        onRemove={onRemoveExternal}
        onDiscover={() => onOpenAgent('external-search', '浏览外部社群 Demo 示例')}
      />
    </div>
  }

  return <div className="content-grid communities-layout">
    <section className="main-column">
      <div className="community-category-tabs" role="tablist" aria-label="社群分类">
        <button role="tab" aria-selected="true" className="active">My Communities</button>
        <button role="tab" aria-selected="false" onClick={() => onCategoryChange('external')}>External Communities <span>{externalCommunities.length}</span></button>
      </div>
      <div className="welcome-row">
        <div>
          <div className="eyebrow"><span className="eyebrow-dot" /> CONNECT BEYOND BOUNDARIES</div>
          <h1>让每一次相遇，<br className="small-only" />都有连接的可能。</h1>
          <p>发现同频的人，加入有趣的社群，让线下的相遇延续到线上。</p>
        </div>
        <button className="button button-dark" onClick={onCreate}><Plus size={17} />创建社群</button>
      </div>

      <HomepageAgentCard onOpenAgent={onOpenAgent} />

      <section className="feature-event" onClick={() => onOpenEvent(featuredEvent)} role="button" tabIndex={0}>
        <img src={imageSet.city} alt="夜色里的城市街景" />
        <div className="feature-event-shade" />
        <div className="feature-event-content">
          <span className="feature-pill"><CalendarDays size={13} /> 本周精选活动</span>
          <h2>夜色入镜，<br />在南头古城慢慢走。</h2>
          <p>和湾区街头影像志一起，重新认识熟悉的城市。</p>
          <span className="feature-event-meta"><MapPin size={14} /> 南头古城 · 12 月 5 日 周六</span>
        </div>
        <span className="feature-event-cta">看看活动 <ArrowUpRight size={15} /></span>
      </section>

      <section className="section-block">
        <SectionTitle title="我的社群" detail="这些地方，已经有熟悉的面孔。" action={<button className="text-action" onClick={() => onCreate()}>创建新的 <ArrowRight size={15} /></button>} />
        <div className="community-grid my-community-grid">
          {myCommunities.slice(0, 3).map((community) => <CommunityTile key={community.id} community={community} onClick={() => onOpenCommunity(community)} />)}
        </div>
      </section>

      <section className="section-block discover-block">
        <SectionTitle title="探索社群" detail="根据你选择的兴趣，为你找到附近的同好。" action={<button className="text-action" onClick={() => onVerify(discovery[0] ?? communities[0])}>线下认证 <QrCode size={15} /></button>} />
        <div className="discover-row">
          {discovery.map((community) => <DiscoverCard key={community.id} community={community} onClick={() => onVerify(community)} />)}
          <button className="external-discovery-card" onClick={onExternalDiscover}><span><Globe2 size={20} /></span><b>发现外部社群</b><small>浏览其他平台的公开或授权社群</small><ArrowUpRight size={16} /></button>
        </div>
      </section>
    </section>

    <aside className="right-column home-aside">
      <div className="aside-heading"><span>附近正在发生</span><button onClick={() => onOpenEvent(featuredEvent)}>全部活动 <ArrowRight size={14} /></button></div>
      <div className="upcoming-list">
        {events.slice(0, 3).map((event) => <UpcomingEvent key={event.id} event={event} onClick={() => onOpenEvent(event)} />)}
      </div>
      <div className="aside-divider" />
      <div className="cross-city-note">
        <div className="cross-city-icon"><Globe2 size={17} /></div>
        <div><span className="eyebrow">湾区 · 同城之外</span><h3>香港 ↔ 深圳</h3><p>这个周末，另一座城市也有同好活动。</p></div>
        <button aria-label="查看跨城活动" onClick={() => onOpenEvent(events[2] ?? featuredEvent)}><ArrowUpRight size={17} /></button>
      </div>
      <div className="aside-tip"><Sparkles size={16} /><p>社群从线下开始。<br /><span>每一位新成员，都经由现场相遇。</span></p></div>
    </aside>
  </div>
}

function HomepageAgentCard({ onOpenAgent }: { onOpenAgent: (task?: Task, prompt?: string) => void }) {
  const [prompt, setPrompt] = useState('')
  const quickActions: Array<{ label: string; task: Task; icon: typeof Compass; prompt: string }> = [
    { label: '发现社群', task: 'discover', icon: Compass, prompt: '帮我发现一个适合我的社群' },
    { label: '策划活动', task: 'plan', icon: CalendarDays, prompt: '帮我策划一场活动' },
    { label: '创建社群', task: 'create', icon: Plus, prompt: '帮我创建一个社群' },
  ]
  return <section className="homepage-agent" aria-label="BayLink AI 社群向导">
    <div className="homepage-agent-art"><span className="agent-orb-glow" /><span className="agent-orb"><i /><b /><em /></span><span className="agent-orb-ring ring-one" /><span className="agent-orb-ring ring-two" /></div>
    <div className="homepage-agent-content">
      <div className="homepage-agent-kicker"><Sparkles size={13} /> BayLink AI <span>·</span> Community Agent</div>
      <h2>你好，我是 BayLink AI。</h2>
      <p>今天想开启怎样的连接？发现同频的人，策划有趣的活动，或者从零建立一个社群。</p>
      <form className="homepage-agent-input" onSubmit={(event) => { event.preventDefault(); if (prompt.trim()) onOpenAgent(inferTask(prompt), prompt.trim()) }}>
        <input aria-label="给 BayLink AI 发消息" value={prompt} onChange={(event) => setPrompt(event.target.value)} placeholder="告诉我你想做什么..." />
        <button type="submit" disabled={!prompt.trim()} aria-label="发送消息"><ArrowRight size={16} /></button>
      </form>
      <div className="homepage-agent-actions">{quickActions.map(({ label, task, icon: Icon, prompt: taskPrompt }) => <button key={task} onClick={() => onOpenAgent(task, taskPrompt)}><Icon size={14} />{label}<ArrowUpRight size={11} /></button>)}</div>
    </div>
    <span className="homepage-agent-glass" />
  </section>
}

function SectionTitle({ title, detail, action }: { title: string; detail?: string; action?: React.ReactNode }) {
  return <div className="section-title-row"><div><h2>{title}</h2>{detail && <p>{detail}</p>}</div>{action}</div>
}

function CommunityTile({ community, onClick }: { community: Community; onClick: () => void }) {
  return <button className="community-tile" onClick={onClick}>
    <div className="tile-cover"><img src={community.cover} alt="" /><span className="tile-online"><i />{community.online ? '最近活跃' : '稍后再聚'}</span></div>
    <div className="tile-copy"><span className="community-category">{community.category}</span><h3>{community.name}</h3><p><MapPin size={13} />{community.city}<span className="dot-separator">·</span>{community.members} 位成员</p></div>
    <ArrowUpRight size={17} className="tile-arrow" />
  </button>
}

function DiscoverCard({ community, onClick }: { community: Community; onClick: () => void }) {
  return <article className="discover-card">
    <button className="discover-image" onClick={onClick}><img src={community.cover} alt="" /><span>{community.city}</span></button>
    <div className="discover-copy"><div><span className="community-category">{community.category}</span><h3>{community.name}</h3><p>{community.description}</p></div><div className="discover-foot"><span><UsersRound size={14} />{community.members} 位成员</span><button className="button button-outline button-small" onClick={onClick}>现场加入</button></div></div>
  </article>
}

function UpcomingEvent({ event, onClick }: { event: EventItem; onClick: () => void }) {
  return <button className="upcoming-event" onClick={onClick}>
    <span className="date-stamp"><b>{event.date.split('.')[1]}</b><small>DEC</small></span>
    <span className="upcoming-copy"><b>{event.title}</b><small><Clock3 size={12} />{event.time}</small><small><MapPin size={12} />{event.place}</small></span>
    <ChevronRight size={16} />
  </button>
}

function AvatarStack({ count = 4, compact = false }: { count?: number; compact?: boolean }) {
  const avatars = communityMembers.slice(0, Math.min(count, communityMembers.length))
  return <div className={cn('avatar-stack', compact && 'avatar-stack-compact')}>
    {avatars.map((member) => <img key={member.name} src={member.image} alt={member.name} title={member.name} />)}
    {count > avatars.length && <span>+{count - avatars.length}</span>}
  </div>
}

function FeedPage({ communities, posts, externalContent, onLike, onCreate, onOpenCommunity }: {
  communities: Community[]
  posts: Post[]
  externalContent: ExternalCommunityContent[]
  onLike: (id: number) => void
  onCreate: () => void
  onOpenCommunity: (id: string) => void
}) {
  const [sourceFilter, setSourceFilter] = useState<'all' | 'internal' | 'external'>('all')
  const [communityFilter, setCommunityFilter] = useState('全部社群')
  const filteredPosts = posts.filter((post) => sourceFilter !== 'external' && (communityFilter === '全部社群' || communities.find((community) => community.id === post.communityId)?.name === communityFilter))
  const filteredExternalContent = sourceFilter !== 'internal' ? externalContent : []

  return <div className="narrow-page">
    <PageHeading eyebrow="共同经历，慢慢沉淀" title="动态" subtitle="看看你所在的社群，最近分享了什么。" action={<button className="button button-dark" onClick={onCreate}><Plus size={16} />写一条</button>} />
    <div className="feed-toolbar"><div className="feed-filters"><div className="filter-select"><UsersRound size={15} /><select aria-label="动态来源" value={sourceFilter} onChange={(event) => setSourceFilter(event.target.value as typeof sourceFilter)}><option value="all">全部动态</option><option value="internal">My Communities</option><option value="external">External Communities</option></select><ChevronDown size={14} /></div>{sourceFilter !== 'external' && <div className="filter-select"><select aria-label="BayLink 社群筛选" value={communityFilter} onChange={(event) => setCommunityFilter(event.target.value)}><option>全部社群</option>{communities.filter((community) => community.joined).map((community) => <option key={community.id}>{community.name}</option>)}</select><ChevronDown size={14} /></div>}</div><button className="feed-sort" onClick={() => { setSourceFilter('all'); setCommunityFilter('全部社群') }}>重置筛选 <ChevronDown size={14} /></button></div>
    <div className="feed-stream">
      {filteredPosts.map((post) => <PostCard
        key={post.id}
        post={post}
        community={communities.find((community) => community.id === post.communityId)}
        onLike={() => onLike(post.id)}
        onOpenCommunity={() => onOpenCommunity(post.communityId)}
      />)}
      {filteredExternalContent.map((item) => <ExternalFeedCard key={item.id} item={item} />)}
      {!filteredPosts.length && !filteredExternalContent.length && <EmptyState title="这里暂时安静" detail="这个社群还没有新的动态。" />}
    </div>
  </div>
}

function ExternalFeedCard({ item }: { item: (typeof externalDemoContent)[number] }) {
  return <article className="post-card external-feed-card">
    <div className="external-feed-source"><span className={`external-platform-mark platform-${item.platform}`}>{item.platform.slice(0, 1).toUpperCase()}</span><div><b>{platformLabel(item.platform)} · {item.communityName}</b><small>External Community <span className="demo-label">Demo</span></small></div></div>
    <p className="external-feed-text">{item.content}</p>
    <div className="external-feed-meta">{item.authorName && <span>Original Author · {item.authorName}</span>}<span>{item.originalTimestamp ? `演示时间 · ${new Date(item.originalTimestamp).toLocaleString()}` : 'Original timestamp unavailable'}</span></div>
    <div className="external-feed-footer"><span><Globe2 size={13} />来源内容为演示数据</span>{item.originalUrl ? <a href={item.originalUrl} target="_blank" rel="noopener noreferrer">打开原始内容 <ExternalLink size={13} /></a> : <span className="external-source-unavailable">Source link unavailable · Demo</span>}</div>
  </article>
}

function PostCard({ post, community, onLike, onOpenCommunity }: {
  post: Post
  community?: Community
  onLike: () => void
  onOpenCommunity: () => void
}) {
  const [commentsOpen, setCommentsOpen] = useState(false)
  const [commentText, setCommentText] = useState('')
  const [comments, setComments] = useState(['这条光线太好看了。', '我也想去，下次带我！'])
  return <article className="post-card">
    <div className="post-head"><img className="post-author-avatar" src={post.avatar} alt={post.author} /><div className="post-author-copy"><b>{post.author}{post.role && <span className="author-role">{post.role}</span>}</b><small><button onClick={onOpenCommunity}>{community?.name ?? '社群'}</button><span>·</span>{post.time}</small></div><button className="icon-button tiny post-more" aria-label="更多动态操作"><MoreHorizontal size={18} /></button></div>
    <p className="post-text">{post.text}</p>
    {post.image && <button className="post-image" onClick={() => setCommentsOpen((open) => !open)}><img src={post.image} alt="社群成员分享的活动照片" /></button>}
    <div className="post-tools"><button className={cn(post.liked && 'tool-liked')} onClick={onLike}><Heart size={17} fill={post.liked ? 'currentColor' : 'none'} />{post.likes}</button><button onClick={() => setCommentsOpen((open) => !open)}><MessageCircle size={17} />{post.comments + comments.length - 2}</button><button className="post-share" onClick={() => navigator.clipboard?.writeText(window.location.href)}><ArrowUpRight size={16} /></button></div>
    {commentsOpen && <div className="comments-panel"><div className="comments-list">{comments.map((comment, index) => <p key={`${comment}-${index}`}><b>{index === 0 ? 'Mia' : 'Leo'}</b><span>{comment}</span></p>)}</div><form onSubmit={(event) => { event.preventDefault(); if (commentText.trim()) { setComments((current) => [...current, commentText.trim()]); setCommentText('') } }}><input value={commentText} onChange={(event) => setCommentText(event.target.value)} placeholder="留一句友善的话…" /><button aria-label="发送评论"><Send size={15} /></button></form></div>}
  </article>
}

function EventsPage({ events, communities, onOpenEvent, onCreate }: { events: EventItem[]; communities: Community[]; onOpenEvent: (event: EventItem) => void; onCreate: () => void }) {
  const [city, setCity] = useState('全部城市')
  const shown = events.filter((event) => city === '全部城市' || event.city === city)
  return <div className="narrow-page events-page">
    <PageHeading eyebrow="把线上兴趣，带回线下" title="活动" subtitle="在一座城市里，遇见下一位同好。" action={<button className="button button-dark" onClick={onCreate}><CalendarPlus2 size={16} />发布活动</button>} />
    <div className="event-filter-row"><div className="filter-chips"><button className="filter-chip active">即将开始</button><button className="filter-chip">我报名的</button><button className="filter-chip">活动回顾</button></div><div className="city-select"><MapPin size={15} /><select value={city} onChange={(event) => setCity(event.target.value)}><option>全部城市</option><option>深圳</option><option>香港</option></select><ChevronDown size={14} /></div></div>
    {shown.length ? <div className="events-list">{shown.map((event) => <EventCard key={event.id} event={event} community={communities.find((community) => community.id === event.communityId)} onClick={() => onOpenEvent(event)} />)}</div> : <EmptyState title="这个城市还没有活动" detail="试试看看附近的其他城市。" />}
    <div className="event-bottom-note"><Globe2 size={16} /><span>跨城相遇，让兴趣走得更远。</span><button onClick={() => setCity('香港')}>看看香港活动 <ArrowRight size={14} /></button></div>
  </div>
}

function EventCard({ event, community, onClick }: { event: EventItem; community?: Community; onClick: () => void }) {
  return <article className="event-card">
    <button className="event-card-image" onClick={onClick}><img src={event.cover} alt="" /><span className="event-tag">{event.tag}</span><span className="event-date-float"><b>{event.date.split('.')[1]}</b><small>DEC</small></span></button>
    <div className="event-card-body"><div className="event-byline"><span>{community?.name ?? event.host}</span><span className="event-byline-dot" /><span>{event.city}</span></div><button className="event-title-button" onClick={onClick}><h2>{event.title}</h2><ArrowUpRight size={18} /></button><div className="event-meta-row"><span><Clock3 size={15} />{event.weekday} · {event.time}</span><span><MapPin size={15} />{event.place}</span></div><div className="event-card-footer"><div className="event-people"><AvatarStack count={4} compact /><span>{event.attendees} 人会来</span></div><button className={cn('button', event.joined ? 'button-soft' : 'button-outline', 'button-small')} onClick={onClick}>{event.joined ? '已报名' : '查看并报名'}</button></div></div>
  </article>
}

function CommunityDetail({ community, posts, events, onLike, onOpenEvent, onCreatePost, onToast }: {
  community: Community
  posts: Post[]
  events: EventItem[]
  onLike: (id: number) => void
  onOpenEvent: (event: EventItem) => void
  onCreatePost: () => void
  onToast: (message: string) => void
}) {
  const [tab, setTab] = useState<'动态' | '活动' | '成员' | '关于'>('动态')
  const tabs: Array<'动态' | '活动' | '成员' | '关于'> = ['动态', '活动', '成员', '关于']
  return <div className="community-detail-page">
    <section className="community-hero">
      <img src={community.cover} alt="社群封面" />
      <div className="community-hero-shade" />
      <button className="hero-back" onClick={() => window.history.length > 1 ? window.history.back() : undefined}><ArrowLeft size={17} />社群</button>
      <div className="community-hero-content"><span className="hero-category">{community.category}</span><h1>{community.name}</h1><p>{community.description}</p><div className="hero-location"><MapPin size={14} />{community.city}<span>·</span><UsersRound size={14} />{community.members} 位成员</div></div>
      <div className="community-hero-actions"><button className="hero-action-button" onClick={() => onToast('社群链接已复制')}><ArrowUpRight size={16} />分享</button><button className="hero-action-button" onClick={() => onToast('社群设置已打开')}><Settings2 size={16} />管理</button></div>
    </section>
    <div className="community-subbar"><div className="community-tab-list">{tabs.map((item) => <button key={item} className={cn(tab === item && 'community-tab-active')} onClick={() => setTab(item)}>{item}{item === '动态' && <span>{posts.length}</span>}</button>)}</div><div className="community-subbar-right"><AvatarStack count={4} compact /><span>{community.members} 位成员</span><button className="button button-dark button-small" onClick={() => onToast('请在社群现场展示邀请二维码')}>邀请成员 <Plus size={15} /></button></div></div>
    <div className="community-detail-grid">
      <section className="detail-main">
        {tab === '动态' && <><button className="create-post-inline" onClick={onCreatePost}><img src={currentUser.avatar} alt="" /><span>分享一段共同经历…</span><ImagePlus size={18} /></button><div className="feed-stream detail-feed">{posts.length ? posts.map((post) => <PostCard key={post.id} post={post} community={community} onLike={() => onLike(post.id)} onOpenCommunity={() => undefined} />) : <EmptyState title="社群刚刚相遇" detail="发布第一条动态，让共同经历开始沉淀。" />}</div></>}
        {tab === '活动' && <div className="detail-tab-content"><SectionTitle title="社群活动" detail="在线下见面，让共同兴趣发生。" action={<button className="text-action" onClick={() => onToast('活动创建表单已打开')}>发布活动 <Plus size={15} /></button>} />{events.length ? <div className="events-list detail-events">{events.map((event) => <EventCard key={event.id} event={event} community={community} onClick={() => onOpenEvent(event)} />)}</div> : <EmptyState title="还没有安排活动" detail="约一次线下见面，认识社群里的新朋友。" />}</div>}
        {tab === '成员' && <div className="detail-tab-content"><SectionTitle title="一起在这里的人" detail={`${community.members} 位成员，因为相似的兴趣相聚。`} /><div className="member-grid">{communityMembers.map((member) => <article className="member-card" key={member.name}><img src={member.image} alt={member.name} /><div><b>{member.name}</b><span>{member.role}</span></div><button className="icon-button tiny" onClick={() => onToast(`已打开 ${member.name} 的个人资料`)}><ArrowUpRight size={15} /></button></article>)}</div></div>}
        {tab === '关于' && <div className="detail-tab-content about-content"><span className="community-category">关于这个社群</span><h2>从线下相遇开始，<br />保持对城市的好奇。</h2><p>{community.description} 这里欢迎愿意分享、愿意倾听，也愿意在合适的时机一起出门的人。</p><div className="about-facts"><span><MapPin size={16} />常驻城市 <b>{community.city}</b></span><span><UsersRound size={16} />社群成员 <b>{community.members} 位</b></span><span><ShieldCheck size={16} />加入方式 <b>现场扫码认证</b></span></div></div>}
      </section>
      <aside className="detail-aside"><div className="detail-aside-card"><span className="eyebrow">关于成员</span><div className="member-count-large">{community.members}<span>位成员</span></div><AvatarStack count={5} /><p>每一位新朋友，都从一次真实的相遇开始。</p><button className="button button-outline button-full" onClick={() => onToast('请在活动现场邀请新成员扫码')}>现场邀请新成员 <QrCode size={15} /></button></div><div className="detail-aside-card upcoming-mini"><div className="aside-heading"><span>下一次见面</span><button onClick={() => setTab('活动')}>全部 <ArrowRight size={13} /></button></div>{events[0] ? <button className="mini-event" onClick={() => onOpenEvent(events[0])}><img src={events[0].cover} alt="" /><span><b>{events[0].title}</b><small>{events[0].date} · {events[0].place}</small></span></button> : <p className="muted-small">还没有安排活动</p>}</div></aside>
    </div>
  </div>
}

type AssistantMode = '活动策划' | '社群推荐' | '外部搜索' | '跨社群摘要' | '活动发现'

function AssistantPage(props: {
  task?: Task
  initialPrompt: string
  context?: Community
  interests: string[]
  communities: Community[]
  events: EventItem[]
  externalContent: ExternalCommunityContent[]
  origin: Screen
  onBack: () => void
  onOpenCommunity: (community: Community) => void
  onCreateCommunity: (draft: CommunityDraft) => void
  onSavePlan: (plan: EventPlan, input: PlanInput) => void
  onToast: (message: string) => void
}) {
  const { task, initialPrompt, interests, communities } = props
  const initialMode: AssistantMode = task === 'discover' ? '社群推荐'
    : task === 'external-search' ? '外部搜索'
      : task === 'cross-community-summary' ? '跨社群摘要'
        : task === 'event-discovery' ? '活动发现'
          : '活动策划'
  const [mode, setMode] = useState<AssistantMode>(initialMode)
  const [eventType, setEventType] = useState('城市漫步')
  const [participants, setParticipants] = useState(12)
  const [budget, setBudget] = useState(800)
  const [city, setCity] = useState(props.context?.city.split(/[ ·,，]/)[0] ?? '深圳')
  const [query, setQuery] = useState(initialPrompt || interests.slice(0, 3).join('、'))
  const [plan, setPlan] = useState<EventPlan | null>(null)
  const [recommendations, setRecommendations] = useState<Array<{ community: Community; reason: string }>>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function generatePlan(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setPlan(null)
    try {
      setPlan(await agentService.plan({ eventType, participants, budget, city, date: '', location: city }))
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : '活动方案暂时不可用，请稍后重试。')
    } finally {
      setBusy(false)
    }
  }

  async function findCommunities(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setRecommendations([])
    const candidates = communities.filter((community) => !community.joined).slice(0, 50)
    try {
      const response = await requestCommunityRecommendations({
        interests: [...interests, ...query.split(/[、，,\s]+/)].filter(Boolean).slice(0, 10),
        communities: candidates.map(({ id, name, category, city: communityCity, description }) => ({ id, name, category, city: communityCity, description })),
      })
      setRecommendations(resolveCommunityRecommendations(response.items, candidates))
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : '社群推荐暂时不可用，请稍后重试。')
    } finally {
      setBusy(false)
    }
  }

  return <div className="assistant-page">
    <div className="assistant-intro"><span className="ai-orbit"><Sparkles size={23} /></span><div className="eyebrow">CONNECT BEYOND BOUNDARIES</div><h1>BayLink AI 助手</h1><p>为活动构思安排，也根据兴趣发现社群。</p></div>
    <div className="assistant-tabs">{(['活动策划', '社群推荐', '外部搜索', '跨社群摘要', '活动发现'] as const).map((item) => <button key={item} className={cn(mode === item && 'assistant-tab-active')} onClick={() => { setMode(item); setError('') }}><span>{item === '活动策划' || item === '活动发现' ? <CalendarDays size={17} /> : item === '社群推荐' || item === '跨社群摘要' ? <Compass size={17} /> : <Globe2 size={17} />}</span>{item}<ArrowUpRight size={14} /></button>)}</div>
    {mode === '活动策划' ? <div className="assistant-tool-layout">
      <form className="assistant-form-card" onSubmit={generatePlan}><span className="tool-kicker"><Sparkles size={15} />活动策划</span><h2>为下一次相聚<br />整理一些灵感。</h2><p>填写活动的基本条件，AI 会协助生成一份可继续调整的初稿。</p>
        <label>活动类型<select value={eventType} onChange={(change) => setEventType(change.target.value)}><option>城市漫步</option><option>咖啡围桌</option><option>创作工作坊</option><option>周末徒步</option></select></label>
        <div className="form-two-col"><label>参与人数<input type="number" min="2" max="200" value={participants} onChange={(change) => setParticipants(Number(change.target.value))} required /></label><label>预算上限<input type="number" min="0" max="20000" value={budget} onChange={(change) => setBudget(Number(change.target.value))} required /></label></div>
        <label>活动城市<select value={city} onChange={(change) => setCity(change.target.value)}><option>深圳</option><option>香港</option><option>广州</option><option>澳门</option></select></label>
        <button className="button button-dark button-full" type="submit" disabled={busy}><Sparkles size={16} />{busy ? '正在整理…' : '生成活动灵感'}</button><span className="ai-disclaimer"><ShieldCheck size={13} />内容为建议，具体安排由组织者确认。</span>
      </form>
      <div className="assistant-result-card">{error ? <div className="result-empty"><h3>{error}</h3><p>请稍后重试。</p></div> : plan ? <div className="activity-plan"><span className="eyebrow">活动灵感 · {plan.source === 'live' ? 'AI 生成' : '演示方案'}</span><h2>{city} · {eventType}</h2><p>{plan.lead}</p>{plan.timeline.map((item) => <div className="plan-timeline-item" key={`${item.time}-${item.title}`}><b>{item.time}　{item.title}</b><p>{item.description}</p></div>)}<div className="plan-budget">{plan.budget.map((item) => <div key={item.label}><span>{item.label}</span><b>¥{item.amount}</b></div>)}</div></div> : <div className="result-empty"><span className="eyebrow">从一个想法开始</span><h3>填好条件，<br />一起安排一次见面。</h3><p>生成的内容只是活动初稿，方便你和社群成员继续讨论。</p></div>}</div>
    </div> : mode === '社群推荐' ? <div className="recommendation-page"><div className="recommendation-head"><div><span className="tool-kicker"><Compass size={15} />社群推荐</span><h2>按兴趣发现社群。</h2><p>推荐仅从当前已有社群中筛选。</p></div></div>
      <form className="external-assistant-search" onSubmit={findCommunities}><Search size={15} /><input value={query} onChange={(change) => setQuery(change.target.value)} placeholder="输入兴趣或城市" aria-label="输入兴趣或城市" /><button className="button button-dark" type="submit" disabled={busy}>{busy ? '正在查找…' : '发现社群'}</button></form>
      {error ? <p role="alert">{error}</p> : recommendations.length ? <div className="recommendation-grid">{recommendations.map(({ community, reason }) => <article className="recommendation-card" key={community.id}><img src={community.cover} alt="" /><div className="recommendation-card-copy"><span className="community-category">{community.category} · {community.city}</span><h3>{community.name}</h3><p>{reason}</p></div></article>)}</div> : <div className="result-empty"><h3>输入兴趣，看看有哪些社群。</h3><p>推荐结果来自现有社群资料，不会自动创建成员关系。</p></div>}
    </div> : <ExternalAssistantPanel key={mode} mode={mode} content={props.externalContent} />}
  </div>
}

function ExternalAssistantPanel({ mode, content }: { mode: Exclude<AssistantMode, '活动策划' | '社群推荐'>; content: ExternalCommunityContent[] }) {
  const [query, setQuery] = useState('')
  const demoContent = content.filter((item) => item.isDemo && item.accessLevel === 'demo')
  const selected = demoContent.filter((item) => mode !== '活动发现' || item.contentType === 'event')
  const terms = query.toLowerCase().split(/[\s，。！？、,!?;；]+/).filter((term) => term.length > 1)
  const results = mode === '跨社群摘要' || !terms.length
    ? selected
    : selected.filter((item) => terms.some((term) => `${item.communityName} ${item.content} ${item.platform}`.toLowerCase().includes(term)))
  const title = mode === '外部搜索' ? 'External Community Search' : mode === '跨社群摘要' ? 'Cross-Community Summary' : 'Event Discovery'
  const description = mode === '跨社群摘要'
    ? `演示摘要依据 ${results.length} 条标记为 Demo 的样例内容整理。`
    : '当前只展示 Demo 样例。BayLink 尚未连接真实平台内容。'

  return <section className="external-assistant-panel">
    <div className="external-assistant-heading"><span className="demo-label">DEMO MODE</span><h2>{title}</h2><p>{description}</p></div>
    {mode === '外部搜索' && <label className="external-assistant-search"><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索示例平台、社群或消息" aria-label="搜索外部 Demo 内容" /></label>}
    {mode === '跨社群摘要' && <div className="external-summary-copy">{results.length ? results.map((item) => <p key={item.id}>“{item.content}” <span>— {item.communityName} · {platformLabel(item.platform)}</span></p>) : <p>当前没有可汇总的 Demo 内容。</p>}</div>}
    {results.length ? <div className="external-assistant-results">{results.map((item) => <article className="external-assistant-card" key={item.id}><div className="external-assistant-card-source"><span className={`external-platform-mark platform-${item.platform}`}>{item.platform.slice(0, 1).toUpperCase()}</span><div><b>{platformLabel(item.platform)} · {item.communityName}</b><small>{item.contentType} · <span className="demo-label">Demo</span></small></div></div><p>{item.content}</p><div className="external-assistant-citation"><span>{item.authorName ? `Original Author · ${item.authorName}` : 'Original Author unavailable'}</span><span>{item.originalTimestamp ? `演示时间 · ${new Date(item.originalTimestamp).toLocaleString()}` : 'Timestamp unavailable'}</span><span>Original link unavailable · Demo</span></div></article>)}</div> : <EmptyState title="没有找到可展示的内容" detail="真实外部内容需要完成平台授权后才能搜索。" />}
  </section>
}

function ProfilePage({ communities, onOpenCommunity, onSettings }: { communities: Community[]; onOpenCommunity: (community: Community) => void; onSettings: () => void }) {
  const [following, setFollowing] = useState(false)
  return <div className="profile-page">
    <PageHeading eyebrow="个人空间" title="我的" subtitle="你的兴趣、社群和共同经历。" action={<button className="icon-button settings-button" aria-label="设置" onClick={onSettings}><Settings2 size={18} /></button>} />
    <section className="profile-hero-card"><div className="profile-cover" /><div className="profile-info"><img src={currentUser.avatar} alt={currentUser.name} /><div className="profile-name-group"><h2>{currentUser.name}<span>她</span></h2><p><MapPin size={14} />{currentUser.city}</p></div><button className="button button-outline profile-edit" onClick={onSettings}>编辑资料</button></div><p className="profile-bio">{currentUser.bio}</p><div className="profile-interests">{currentUser.interests.map((interest) => <span key={interest}>{interest}</span>)}<button onClick={() => setFollowing((value) => !value)}><Plus size={13} />{following ? '已关注偏好' : '添加兴趣'}</button></div><div className="profile-stats"><div><b>{communities.length}</b><span>加入社群</span></div><div><b>12</b><span>参与活动</span></div><div><b>38</b><span>分享动态</span></div><div><b>2024</b><span>加入湾聚</span></div></div></section>
    <section className="section-block profile-community-section"><SectionTitle title="我的社群" detail="因兴趣而相遇，因经历而熟悉。" action={<button className="text-action">查看全部 <ArrowRight size={15} /></button>} /><div className="profile-community-list">{communities.map((community) => <button className="profile-community-row" key={community.id} onClick={() => onOpenCommunity(community)}><img src={community.cover} alt="" /><span><b>{community.name}</b><small>{community.category} · {community.city}</small></span><span className="profile-community-count"><UsersRound size={14} />{community.members}</span><ChevronRight size={17} /></button>)}</div></section>
    <section className="profile-security-note"><ShieldCheck size={18} /><div><b>你的个人社群内容已加密保护</b><p>只有当前社群成员能够访问你分享的内容。</p></div><button onClick={onSettings}>管理安全设置 <ArrowRight size={14} /></button></section>
  </div>
}

function EmptyState({ title, detail }: { title: string; detail: string }) {
  return <div className="empty-state"><span><Compass size={22} /></span><h3>{title}</h3><p>{detail}</p></div>
}

function Modal({ children, onClose, size = 'medium' }: { children: React.ReactNode; onClose: () => void; size?: 'medium' | 'large' | 'small' }) {
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className={cn('modal-panel', `modal-${size}`)} role="dialog" aria-modal="true">{children}</section></div>
}

function ModalHeader({ eyebrow, title, onClose }: { eyebrow?: string; title: string; onClose: () => void }) {
  return <div className="modal-header"><div>{eyebrow && <span className="eyebrow">{eyebrow}</span>}<h2>{title}</h2></div><button className="icon-button" onClick={onClose} aria-label="关闭"><X size={18} /></button></div>
}

function CreateCommunityModal({ initialDraft, onClose, onComplete }: { initialDraft?: CommunityDraft; onClose: () => void; onComplete: (community: Community) => void }) {
  const [step, setStep] = useState(1)
  const [name, setName] = useState(initialDraft?.name ?? '')
  const [description, setDescription] = useState(initialDraft?.description ?? '')
  const [category, setCategory] = useState(initialDraft?.category ?? '兴趣活动')
  const [city, setCity] = useState(initialDraft?.city ?? '深圳')
  const [visibility, setVisibility] = useState('社群成员可见')
  const [verified, setVerified] = useState(1)
  const [seconds, setSeconds] = useState(118)

  useEffect(() => {
    if (step !== 2 || seconds <= 0) return undefined
    const timer = window.setInterval(() => setSeconds((value) => Math.max(0, value - 1)), 1000)
    return () => window.clearInterval(timer)
  }, [step, seconds])

  function finish() {
    onComplete({
      id: `community-${Date.now()}`,
      name: name.trim(),
      category,
      city,
      members: 2,
      description: description.trim() || '从线下相遇开始，一起分享共同经历。',
      cover: 'https://images.unsplash.com/photo-1519608487953-e999c86e7455?auto=format&fit=crop&w=1200&q=88',
      accent: '#c9ddd6',
      online: true,
      joined: true,
    })
  }

  return <Modal onClose={onClose} size="large"><ModalHeader eyebrow={step === 1 ? '新建一个相遇的地方' : '最后一步 · 线下认证'} title={step === 1 ? '创建社群' : '邀请现场成员扫码'} onClose={onClose} />
    {step === 1 ? <form className="modal-form" onSubmit={(event) => { event.preventDefault(); if (name.trim()) setStep(2) }}>
      <div className="creation-progress"><span className="progress-active" /><span /><small>1 / 2</small></div>
      <div className="cover-upload"><div className="cover-upload-icon"><Camera size={20} /></div><div><b>添加社群封面</b><small>选择一张能代表你们的照片</small></div><button type="button" onClick={() => document.getElementById('cover-upload')?.click()}>选择图片</button><input id="cover-upload" type="file" accept="image/*" hidden /></div>
      <label>社群名称 <input value={name} onChange={(event) => setName(event.target.value)} placeholder="例如：湾区街头影像志" maxLength={24} required autoFocus /></label>
      <label>一句话介绍 <textarea value={description} onChange={(event) => setDescription(event.target.value)} placeholder="你们因什么相遇？想一起做什么？" rows={3} maxLength={100} /></label>
      <div className="form-two-col"><label>社群类型<select value={category} onChange={(event) => setCategory(event.target.value)}><option>兴趣活动</option><option>校园社团</option><option>寝室生活</option><option>朋友小组</option><option>行业交流</option></select></label><label>所在城市<select value={city} onChange={(event) => setCity(event.target.value)}><option>深圳</option><option>香港</option><option>广州</option><option>澳门</option></select></label></div>
      <label>可见范围<select value={visibility} onChange={(event) => setVisibility(event.target.value)}><option>社群成员可见</option><option>可被兴趣推荐</option></select></label>
      <div className="modal-footnote"><ShieldCheck size={15} />社群建立需至少两位成员在线下完成认证。</div>
      <div className="modal-actions"><button type="button" className="button button-text" onClick={onClose}>取消</button><button className="button button-dark" type="submit">下一步 <ArrowRight size={16} /></button></div>
    </form> : <div className="verification-setup">
      <div className="creation-progress"><span className="progress-active" /><span className="progress-active" /><small>2 / 2</small></div>
      <div className="verification-layout"><div className="qr-paper"><QRCodeSVG value={`https://link.wanju.local/verify/${encodeURIComponent(name || 'new-community')}?token=${Date.now()}`} size={184} level="H" includeMargin /></div><div className="verification-info"><span className="verification-live"><i />动态二维码有效</span><h3>{name || '新建社群'}</h3><p>请邀请至少一位在场成员扫码。创建者与现场成员都完成认证后，社群即可建立。</p><div className="verification-countdown"><Clock3 size={15} />二维码将在 <b>{`0${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`}</b> 后刷新</div><button className="text-action" onClick={() => { setSeconds(120); }}>刷新二维码 <ArrowRight size={14} /></button></div></div>
      <div className="scan-progress-row"><div className="scan-progress-icon"><UsersRound size={17} /></div><span><b>{verified} / 2</b> 位成员已认证</span><div className="scan-progress-track"><i style={{ width: `${verified * 50}%` }} /></div><button className="button button-outline button-small" onClick={() => setVerified((count) => Math.min(2, count + 1))}>{verified >= 2 ? <><Check size={14} />已确认</> : '模拟扫码'}</button></div>
      <div className="modal-actions"><button type="button" className="button button-text" onClick={() => setStep(1)}><ArrowLeft size={15} />返回修改</button><button className="button button-dark" disabled={verified < 2} onClick={finish}>{verified < 2 ? '等待现场认证' : '完成并进入社群'} <ArrowRight size={16} /></button></div>
    </div>}
  </Modal>
}

function VerificationModal({ community, onClose, onToast }: { community: Community; onClose: () => void; onToast: (message: string) => void }) {
  const [step, setStep] = useState<'scan' | 'confirmed'>('scan')
  const [seconds, setSeconds] = useState(74)
  useEffect(() => {
    if (step !== 'scan' || seconds <= 0) return undefined
    const timer = window.setInterval(() => setSeconds((value) => Math.max(0, value - 1)), 1000)
    return () => window.clearInterval(timer)
  }, [step, seconds])
  return <Modal onClose={onClose} size="medium"><ModalHeader eyebrow="湾聚线下认证" title={step === 'scan' ? '在现场，认识新朋友' : '认证请求已提交'} onClose={onClose} />
    {step === 'scan' ? <div className="verification-modal-body"><p>加入 <b>{community.name}</b> 需要在活动现场由成员邀请并完成扫码认证。</p><div className="qr-paper"><QRCodeSVG value={`https://link.wanju.local/join/${community.id}?invite=local-${Date.now()}`} size={190} level="H" includeMargin /></div><span className="verification-live"><i />等待组织者确认</span><div className="verification-countdown"><Clock3 size={15} />二维码有效期 <b>00:{String(seconds).padStart(2, '0')}</b></div><p className="verification-help">请向现场组织者出示此页面。认证成功后，你会成为社群成员。</p><div className="modal-actions"><button className="button button-outline" onClick={() => { navigator.clipboard?.writeText(`https://link.wanju.local/join/${community.id}`); onToast('邀请链接已复制') }}><Copy size={15} />复制邀请信息</button><button className="button button-dark" onClick={() => setStep('confirmed')}>我已现场扫码 <ArrowRight size={15} /></button></div></div> : <div className="verification-confirmed"><span><CircleCheck size={30} /></span><h3>等待组织者确认</h3><p>当现场组织者确认你的邀请后，社群内容就会向你开放。</p><button className="button button-dark button-full" onClick={onClose}>知道了 <Check size={16} /></button></div>}
  </Modal>
}

function CreatePostModal({ community, communities, onClose, onPublish }: { community: Community; communities: Community[]; onClose: () => void; onPublish: (text: string) => void }) {
  const [text, setText] = useState('')
  const [target, setTarget] = useState(community.id)
  const destination = communities.find((item) => item.id === target) ?? community
  return <Modal onClose={onClose} size="medium"><ModalHeader eyebrow="留下共同经历" title="发布动态" onClose={onClose} /><form className="post-create-form" onSubmit={(event) => { event.preventDefault(); if (text.trim()) onPublish(text.trim()) }}><div className="post-create-target"><img src={destination.cover} alt="" /><span><small>发布到</small><b>{destination.name}</b></span><select value={target} onChange={(event) => setTarget(event.target.value)} aria-label="选择发布社群">{communities.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select><ChevronDown size={14} /></div><div className="post-create-author"><img src={currentUser.avatar} alt="" /><b>{currentUser.name}</b><span><ShieldCheck size={13} />仅社群成员可见</span></div><textarea value={text} onChange={(event) => setText(event.target.value)} placeholder="最近有什么想和大家分享的？" autoFocus rows={5} required /><div className="post-composer-tools"><button type="button" onClick={() => document.getElementById('post-image-upload')?.click()}><ImagePlus size={17} />照片</button><button type="button" onClick={() => { setText((value) => `${value}${value ? '\n' : ''}#线下相遇 `) }}><MapPin size={17} />地点</button><input id="post-image-upload" type="file" accept="image/*" hidden /></div><div className="modal-actions"><button type="button" className="button button-text" onClick={onClose}>取消</button><button className="button button-dark" disabled={!text.trim()}>发布动态 <Send size={15} /></button></div></form></Modal>
}

function EventModal({ event, community, onClose, onRegister }: { event: EventItem; community?: Community; onClose: () => void; onRegister: (id: number) => void }) {
  return <Modal onClose={onClose} size="large"><button className="event-modal-close icon-button" onClick={onClose} aria-label="关闭"><X size={18} /></button><img className="event-modal-cover" src={event.cover} alt="活动现场" /><div className="event-modal-content"><span className="event-tag event-tag-inline">{event.tag}</span><div className="event-modal-title-row"><div><h2>{event.title}</h2><p>{community?.name ?? event.host} · {event.city}</p></div><div className="event-date-card"><b>{event.date.split('.')[1]}</b><small>DEC</small></div></div><div className="event-detail-facts"><span><CalendarDays size={17} /><b>{event.date}</b><small>{event.weekday} · {event.time}</small></span><span><MapPin size={17} /><b>{event.place}</b><small>{event.city}</small></span><span><UsersRound size={17} /><b>{event.attendees} / {event.capacity} 人</b><small>已确认参与</small></span></div><div className="event-description"><h3>关于这次见面</h3><p>这不是一次赶路的活动，而是一个和同好一起慢下来的下午。带上好奇心，也带上你最近喜欢的东西。活动中会留出充足时间让大家认识彼此、自由探索和分享。</p></div><div className="event-modal-footer"><span className="event-price">{event.price}<small>每位参与者</small></span><AvatarStack count={4} compact /><button className={cn('button', event.joined ? 'button-soft' : 'button-dark')} onClick={() => onRegister(event.id)}>{event.joined ? <><Check size={16} />已报名 · 取消</> : <>报名参加 <ArrowRight size={16} /></>}</button></div></div></Modal>
}

function CreateEventModal({ community, onClose, onCreate }: { community: Community; onClose: () => void; onCreate: (event: EventItem) => void }) {
  const [title, setTitle] = useState('')
  const [place, setPlace] = useState('')
  const [city, setCity] = useState('深圳')
  return <Modal onClose={onClose} size="medium"><ModalHeader eyebrow="社群线下活动" title="发布活动" onClose={onClose} /><form className="modal-form" onSubmit={(submitEvent) => { submitEvent.preventDefault(); onCreate({ id: Date.now(), communityId: community.id, title: title.trim(), date: '12.19', weekday: '周六', time: '15:00 — 17:00', place: place.trim(), city, attendees: 1, capacity: 16, cover: community.cover, tag: community.category.split(' · ')[0], host: community.name, price: '免费' }) }}><label>活动名称<input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="给这次见面起个名字" required /></label><div className="form-two-col"><label>活动日期<input type="date" defaultValue="2026-12-19" /></label><label>活动时间<select defaultValue="15:00 — 17:00"><option>15:00 — 17:00</option><option>10:00 — 12:00</option><option>18:00 — 20:00</option></select></label></div><label>活动地点<input value={place} onChange={(event) => setPlace(event.target.value)} placeholder="填写活动地点" required /></label><div className="form-two-col"><label>所在城市<select value={city} onChange={(event) => setCity(event.target.value)}><option>深圳</option><option>香港</option><option>广州</option><option>澳门</option></select></label><label>参与人数<select defaultValue="16 人"><option>8 人</option><option>16 人</option><option>24 人</option><option>不限人数</option></select></label></div><label>活动介绍<textarea placeholder="和大家说说这次见面会做什么。" rows={3} /></label><div className="modal-footnote"><ShieldCheck size={15} />活动仅对社群成员开放报名。</div><div className="modal-actions"><button type="button" className="button button-text" onClick={onClose}>取消</button><button className="button button-dark">发布活动 <CalendarPlus2 size={16} /></button></div></form></Modal>
}

function SettingsModal({ onClose, onToast }: { onClose: () => void; onToast: (message: string) => void }) {
  const [notifications, setNotifications] = useState(true)
  const [previews, setPreviews] = useState(false)
  return <Modal onClose={onClose} size="small"><ModalHeader eyebrow="个人空间" title="设置" onClose={onClose} /><div className="settings-list"><SettingToggle title="社群动态通知" detail="有人发布新动态或活动时提醒我" enabled={notifications} onToggle={() => setNotifications((value) => !value)} /><SettingToggle title="通知显示内容" detail="在锁屏通知中显示动态摘要" enabled={previews} onToggle={() => setPreviews((value) => !value)} /><button className="settings-row" onClick={() => onToast('加密备份状态正常')}><span><b>加密云备份</b><small>最近备份 · 今天 09:42</small></span><span className="settings-status">已开启 <ChevronRight size={14} /></span></button><button className="settings-row" onClick={() => onToast('语言设置已打开')}><span><b>语言偏好</b><small>简体中文 · 繁體中文 · English</small></span><ChevronRight size={15} /></button></div><div className="modal-actions"><button className="button button-dark button-full" onClick={onClose}>完成 <Check size={16} /></button></div></Modal>
}

function SettingToggle({ title, detail, enabled, onToggle }: { title: string; detail: string; enabled: boolean; onToggle: () => void }) {
  return <div className="settings-row"><span><b>{title}</b><small>{detail}</small></span><button className={cn('toggle-switch', enabled && 'toggle-enabled')} onClick={onToggle} role="switch" aria-checked={enabled}><i /></button></div>
}

export default App
