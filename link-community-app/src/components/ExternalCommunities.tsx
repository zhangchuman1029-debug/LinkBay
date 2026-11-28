import { useMemo, useState } from 'react'
import { ArrowLeft, ArrowUpRight, Check, ChevronDown, ExternalLink, Globe2, Link2, Plus, Search, ShieldCheck, Trash2, X } from 'lucide-react'
import type { ExternalCommunity, ExternalCommunityContent, ExternalPlatform } from '../services/externalCommunities.js'
import { createExternalCommunity, validateExternalLink } from '../services/externalCommunities.js'

const platformLabels: Record<ExternalPlatform, string> = {
  telegram: 'Telegram',
  discord: 'Discord',
  whatsapp: 'WhatsApp',
  other: '其他平台',
}

const statusLabels: Record<ExternalCommunity['connectionStatus'], string> = {
  link_saved: '仅保存链接 · 未授权',
  authorization_required: '需要平台授权',
  authorized: '已授权',
  unavailable: '内容暂不可用',
}

export function platformLabel(platform: ExternalPlatform) {
  return platformLabels[platform]
}

export function ExternalCommunitiesPage({
  ownerId,
  communities,
  onAdd,
  onOpen,
  onRemove,
  onDiscover,
}: {
  ownerId: string
  communities: ExternalCommunity[]
  onAdd: (community: ExternalCommunity) => void
  onOpen: (community: ExternalCommunity) => void
  onRemove: (community: ExternalCommunity) => void
  onDiscover: () => void
}) {
  const [search, setSearch] = useState('')
  const [platform, setPlatform] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [showAdd, setShowAdd] = useState(false)
  const visible = useMemo(() => communities.filter((community) => {
    const matchesPlatform = platform === 'all' || community.platform === platform
    const matchesStatus = statusFilter === 'all' || community.connectionStatus === statusFilter
    const matchesSearch = `${community.name} ${community.description} ${community.externalUrl}`.toLowerCase().includes(search.toLowerCase())
    return matchesPlatform && matchesStatus && matchesSearch
  }), [communities, platform, statusFilter, search])

  return <section className="external-communities-page">
    <div className="external-page-heading">
      <div><span className="eyebrow">COMMUNITIES · OUTSIDE BAYLINK</span><h2>External Communities</h2><p>保存其他平台的社群链接，在 BayLink 集中查看可用信息。</p></div>
      <button className="button button-dark" onClick={() => setShowAdd(true)}><Plus size={16} />添加社群链接</button>
    </div>
    <div className="external-discovery-banner"><span className="external-discovery-icon"><Globe2 size={19} /></span><div><b>发现公开社群</b><small>浏览已公开或经授权接入的外部社群。链接保存不代表平台授权。</small></div><button className="text-action" onClick={onDiscover}>查看发现入口 <ArrowUpRight size={14} /></button></div>
    <div className="external-list-tools"><label className="external-search"><Search size={15} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="搜索名称、简介或链接" aria-label="搜索外部社群" />{search && <button aria-label="清除搜索" onClick={() => setSearch('')}><X size={14} /></button>}</label><label className="external-platform-filter"><span>平台</span><select value={platform} onChange={(event) => setPlatform(event.target.value)}><option value="all">全部平台</option>{Object.entries(platformLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select><ChevronDown size={14} /></label><label className="external-platform-filter"><span>状态</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">全部状态</option><option value="link_saved">仅保存链接</option><option value="authorization_required">需要授权</option><option value="authorized">已授权</option><option value="unavailable">内容不可用</option></select><ChevronDown size={14} /></label></div>
    {visible.length ? <div className="external-community-list">{visible.map((community) => <article className="external-community-card" key={community.id}>
      <div className={`external-platform-mark platform-${community.platform}`} aria-hidden="true">{community.platform === 'other' ? <Globe2 size={19} /> : community.platform.slice(0, 1).toUpperCase()}</div>
      <div className="external-community-copy"><div className="external-community-title"><h3>{community.name || '社群名称尚未读取'}</h3><span className="external-platform-name">{platformLabels[community.platform]}</span>{community.isDemo && <span className="demo-label">Demo</span>}</div><p>{community.description || '平台未提供可读取的公开简介。你可以填写自己的备注。'}</p><div className="external-community-meta"><span className="connection-state"><i />{statusLabels[community.connectionStatus]}</span>{community.lastSyncAt && <span>最近同步 {new Date(community.lastSyncAt).toLocaleString()}</span>}<span>{community.permissionScope.length ? `授权内容 ${community.permissionScope.join('、')}` : '可查看内容：原平台链接'}</span></div><div className="external-community-link"><Link2 size={13} /><span>{community.externalUrl || '未提供社群链接'}</span></div></div>
      <div className="external-community-actions"><button className="button button-outline button-small" onClick={() => onOpen(community)}>查看详情 <ArrowUpRight size={14} /></button>{!community.isDemo && <button className="icon-button tiny" aria-label={`移除 ${community.name || '外部社群'}`} onClick={() => onRemove(community)}><Trash2 size={15} /></button>}</div>
    </article>)}</div> : <div className="external-empty"><span><Globe2 size={21} /></span><h3>{communities.length ? '没有匹配的社群' : '添加你的第一个外部社群'}</h3><p>{communities.length ? '换个平台筛选条件或搜索词试试。' : '粘贴公开链接或邀请链接。BayLink 会识别平台，但不会访问或读取私密群消息。'}</p>{!communities.length && <button className="button button-outline" onClick={() => setShowAdd(true)}><Plus size={15} />添加社群链接</button>}</div>}
    {showAdd && <ExternalCommunityAddModal ownerId={ownerId} communities={communities} onClose={() => setShowAdd(false)} onAdd={(community) => { onAdd(community); setShowAdd(false) }} />}
  </section>
}

function ExternalCommunityAddModal({ ownerId, communities, onClose, onAdd }: {
  ownerId: string
  communities: ExternalCommunity[]
  onClose: () => void
  onAdd: (community: ExternalCommunity) => void
}) {
  const [url, setUrl] = useState('')
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const validation = url.trim() ? validateExternalLink(url) : undefined
  const duplicate = validation?.ok && communities.some((community) => community.externalUrl === validation.url)
  const platform = validation?.ok ? validation.platform : undefined
  const error = duplicate ? '这个链接已经添加过了。' : validation && !validation.ok ? validation.reason : ''

  function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!validation?.ok || duplicate) return
    onAdd(createExternalCommunity({
      id: `external-${crypto.randomUUID?.() ?? Date.now().toString(36)}`,
      ownerId,
      url: validation.url,
      name,
      description,
    }))
  }

  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="modal-panel modal-medium external-add-modal" role="dialog" aria-modal="true" aria-labelledby="external-add-title">
    <div className="modal-header"><div><span className="eyebrow">EXTERNAL COMMUNITIES</span><h2 id="external-add-title">添加外部社群</h2></div><button className="icon-button" onClick={onClose} aria-label="关闭"><X size={18} /></button></div>
    <form className="external-add-form" onSubmit={submit}>
      <label>社群链接<input value={url} onChange={(event) => setUrl(event.target.value)} placeholder="粘贴 https:// 开头的公开或邀请链接" autoFocus /></label>
      {platform && <div className="external-detected-platform"><span className={`external-platform-mark platform-${platform}`}>{platform === 'other' ? <Globe2 size={17} /> : platform.slice(0, 1).toUpperCase()}</span><span><b>识别为 {platformLabels[platform]}</b><small>BayLink 只分析链接格式，不会访问该链接。</small></span><Check size={15} /></div>}
      <p className="external-unavailable-note"><ShieldCheck size={15} />邀请链接无法证明你已获平台授权。社群名称、简介和消息不会自动读取。</p>
      <label>显示名称（可选）<input value={name} onChange={(event) => setName(event.target.value)} placeholder="未填写时显示“社群名称尚未读取”" maxLength={80} /></label>
      <label>简介或备注（可选）<textarea value={description} onChange={(event) => setDescription(event.target.value)} placeholder="仅保存你填写的备注，不会从平台抓取" rows={3} maxLength={300} /></label>
      {error && <p className="external-form-error" role="alert">{error}</p>}
      <div className="modal-footnote"><ShieldCheck size={15} />保存后状态会显示为“仅保存链接 · 未授权”。</div>
      <div className="modal-actions"><button type="button" className="button button-text" onClick={onClose}>取消</button><button className="button button-dark" type="submit" disabled={!validation?.ok || Boolean(duplicate)}>保存链接 <ArrowUpRight size={15} /></button></div>
    </form>
  </section></div>
}

export function ExternalCommunityDetail({ community, content, onBack, onRemove }: {
  community: ExternalCommunity
  content: ExternalCommunityContent[]
  onBack: () => void
  onRemove: () => void
}) {
  const [section, setSection] = useState<'overview' | 'announcements' | 'messages' | 'resources' | 'events'>('overview')
  const sections = [
    ['overview', 'Overview'], ['announcements', 'Announcements'], ['messages', 'Public Messages'], ['resources', 'Shared Resources'], ['events', 'Events'],
  ] as const
  const relevantContent = content.filter((item) => section === 'overview' || item.contentType === ({ announcements: 'announcement', messages: 'message', resources: 'resource', events: 'event' }[section as 'announcements' | 'messages' | 'resources' | 'events']))
  const safeCommunityUrl = validateExternalLink(community.externalUrl)

  return <div className="narrow-page external-detail-page">
    <button className="external-back-button" onClick={onBack}><ArrowLeft size={16} />External Communities</button>
    <section className="external-detail-hero"><div className={`external-platform-mark platform-${community.platform}`}>{community.platform === 'other' ? <Globe2 size={23} /> : community.platform.slice(0, 1).toUpperCase()}</div><div className="external-detail-heading"><span className="external-platform-name">{platformLabels[community.platform]} · 外部社群</span><h1>{community.name || '社群名称尚未读取'}</h1><p>{community.description || '平台未提供可读取的公开简介。'}</p></div><button className="button button-outline button-small" onClick={onRemove}><Trash2 size={14} />移除</button></section>
    <div className="external-detail-status"><span className="connection-state"><i />{statusLabels[community.connectionStatus]}</span><span>{community.permissionScope.length ? `授权范围：${community.permissionScope.join('、')}` : '没有消息读取权限'}</span>{community.lastSyncAt && <span>最近同步 {new Date(community.lastSyncAt).toLocaleString()}</span>}</div>
    <nav className="external-detail-tabs" aria-label="外部社群详情分类">{sections.map(([id, label]) => <button key={id} className={section === id ? 'active' : ''} onClick={() => setSection(id)}>{label}</button>)}</nav>
    {section === 'overview' && <div className="external-detail-overview"><article><span>Community Overview</span><h2>{community.name || '社群名称尚未读取'}</h2><p>{community.description || '没有可读取的公开简介。链接保存后仍需平台授权，才能访问授权内容。'}</p><div className="external-overview-facts"><span>资料来源 <b>{community.profileSource === 'platform' ? '平台资料' : community.profileSource === 'web' ? '公开网页提取' : community.profileSource === 'user' ? '用户填写' : 'Unavailable'}</b></span><span>接入方式 <b>{statusLabels[community.connectionStatus]}</b></span><span>内容范围 <b>{community.permissionScope.length ? community.permissionScope.join('、') : 'Unavailable'}</b></span></div>{community.discovery && <div className="saved-discovery-details"><span className="eyebrow">PUBLIC SOURCE DETAILS</span>{community.discovery.summary && <p><b>BayLink 生成的摘要</b><br />{community.discovery.summary}</p>}{community.discovery.location && <p><b>地点</b> {community.discovery.location}</p>}{community.discovery.interests.length > 0 && <p><b>兴趣</b> {community.discovery.interests.join('、')}</p>}{community.discovery.languages.length > 0 && <p><b>语言</b> {community.discovery.languages.join('、')}</p>}{community.discovery.publicEvents.length > 0 && <p><b>公开活动摘录</b> {community.discovery.publicEvents.join(' · ')}</p>}{community.discovery.discoveredAt && <small>来源页面验证时间 {new Date(community.discovery.discoveredAt).toLocaleString()}</small>}</div>}</article><div className="external-access-key"><span className="access-public">Public Content</span><span className="access-authorized">Authorized Content</span><span className="access-unavailable">Unavailable Content</span><small>BayLink 保存的来源摘要与公开平台原文分开显示。当前连接没有读取私密消息的权限。</small></div></div>}
    {section !== 'overview' && <div className="external-detail-content">{relevantContent.length ? relevantContent.map((item) => {
      const safeOriginalUrl = item.originalUrl ? validateExternalLink(item.originalUrl) : undefined
      return <article className="external-detail-content-card" key={item.id}><div><span className={`access-${item.accessLevel}`}>{item.isDemo ? 'Demo content' : `${item.accessLevel} content`}</span>{item.authorName && <small>Original Author · {item.authorName}</small>}</div><p>{item.content}</p><small>{item.originalTimestamp ? (item.isDemo ? '演示时间 · ' : '') + new Date(item.originalTimestamp).toLocaleString() : '时间不可用'}</small>{safeOriginalUrl?.ok ? <a href={safeOriginalUrl.url} target="_blank" rel="noopener noreferrer">打开原始内容 <ExternalLink size={13} /></a> : <span className="external-source-unavailable">Source link unavailable</span>}</article>
    }) : <div className="external-unavailable-panel"><span className="access-unavailable">Unavailable Content</span><h2>此内容目前不可读取</h2><p>当前仅保存了社群链接，没有平台授权或官方 API 数据。</p></div>}</div>}
    <div className="external-detail-footer">{safeCommunityUrl.ok ? <a className="button button-outline" href={safeCommunityUrl.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} />返回原平台</a> : <span className="button button-outline" aria-disabled="true">原平台链接不可用</span>}<span>BayLink 不会读取未授权的私密社群消息。</span></div>
  </div>
}
