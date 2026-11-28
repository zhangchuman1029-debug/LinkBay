import { useMemo, useState } from 'react'
import { ArrowUpRight, Compass, ExternalLink, Globe2, MapPin, Search, ShieldCheck, Sparkles, UsersRound, X } from 'lucide-react'
import type { ExternalPlatform } from '../services/externalCommunities.js'
import { validateExternalLink } from '../services/externalCommunities.js'

export type DiscoveredCommunity = {
  id: string
  name: string | null
  description: string | null
  platform: ExternalPlatform
  sourceUrl: string
  location: string | null
  interests: string[]
  languages: string[]
  accessibility: 'publicly_discoverable' | 'public_content_accessible' | 'authorization_required' | 'unavailable_or_expired'
  summary: string | null
  publicEvents: string[]
  discoveredAt?: string
}

const accessLabels: Record<DiscoveredCommunity['accessibility'], string> = {
  publicly_discoverable: '公开可发现',
  public_content_accessible: '可读取公开内容',
  authorization_required: '需要平台授权',
  unavailable_or_expired: '链接不可用或已过期',
}

const platformLabels: Record<ExternalPlatform, string> = {
  telegram: 'Telegram', discord: 'Discord', whatsapp: 'WhatsApp', other: '其他平台',
}

function mapDiscoveryResults(payload: any): DiscoveredCommunity[] {
  const extracted = Array.isArray(payload?.communities) ? payload.communities : []
  const pages = Array.isArray(payload?.pages) ? payload.pages : []
  const extractedByUrl = new Map(extracted.map((item: DiscoveredCommunity) => [item.sourceUrl, item]))
  return pages.map((page: { title: string; sourceUrl: string; description: string; content: string; discoveredAt: string }) => {
    const extractedCommunity = extractedByUrl.get(page.sourceUrl)
    if (extractedCommunity) return { ...extractedCommunity, discoveredAt: page.discoveredAt }
    const link = validateExternalLink(page.sourceUrl)
    return {
      id: page.sourceUrl,
      name: page.title || null,
      description: page.description || page.content?.slice(0, 240) || null,
      platform: link.ok ? link.platform : 'other',
      sourceUrl: page.sourceUrl,
      location: null,
      interests: [],
      languages: [],
      accessibility: page.content ? 'public_content_accessible' : 'publicly_discoverable',
      summary: null,
      publicEvents: [],
      discoveredAt: page.discoveredAt,
    }
  })
}

export function CommunityDiscovery({ onSave }: { onSave: (community: DiscoveredCommunity) => void }) {
  const [query, setQuery] = useState('')
  const [city, setCity] = useState('')
  const [interest, setInterest] = useState('')
  const [platform, setPlatform] = useState<ExternalPlatform | 'all'>('all')
  const [language, setLanguage] = useState('')
  const [results, setResults] = useState<DiscoveredCommunity[]>([])
  const [selected, setSelected] = useState<DiscoveredCommunity | null>(null)
  const [busy, setBusy] = useState(false)
  const [searched, setSearched] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [searchedQuery, setSearchedQuery] = useState('')
  const [hasMore, setHasMore] = useState(false)

  const searchText = useMemo(() => [query, city && `city ${city}`, interest, platform !== 'all' && platformLabels[platform], language && `language ${language}`].filter(Boolean).join(' '), [query, city, interest, platform, language])

  async function searchCommunities(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!searchText.trim()) return
    setBusy(true)
    setSearched(true)
    setSearchedQuery(searchText)
    setError('')
    setNotice('')
    setResults([])
    setHasMore(false)
    try {
      const response = await fetch('/api/community-discovery', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: searchText, offset: 0 }),
      })
      const payload = await response.json()
      if (!response.ok) throw new Error(typeof payload?.error === 'string' ? payload.error : '搜索暂时不可用，请稍后重试。')
      setResults(mapDiscoveryResults(payload))
      setHasMore(Boolean(payload?.hasMore))
      if (!payload?.extractionAvailable) setNotice('AI 提取暂不可用，以下展示经校验的公开来源页面。')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : '搜索暂时不可用，请稍后重试。')
    } finally {
      setBusy(false)
    }
  }

  async function loadMore() {
    if (!hasMore || busy || !searchedQuery) return
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/community-discovery', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: searchedQuery, offset: results.length }),
      })
      const payload = await response.json()
      if (!response.ok) throw new Error(typeof payload?.error === 'string' ? payload.error : '更多搜索结果暂时不可用。')
      const loaded = mapDiscoveryResults(payload)
      setResults((current) => [...current, ...loaded.filter((item) => !current.some((existing) => existing.sourceUrl === item.sourceUrl))])
      setHasMore(Boolean(payload?.hasMore))
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : '更多搜索结果暂时不可用。')
    } finally {
      setBusy(false)
    }
  }

  function saveCommunity(community: DiscoveredCommunity) {
    if (!validateExternalLink(community.sourceUrl).ok) {
      setError('来源链接不符合安全要求，暂时不能保存。')
      return
    }
    onSave(community)
  }

  return <section className="community-discovery-page">
    <header className="discovery-heading">
      <span className="eyebrow"><Compass size={13} /> OPEN COMMUNITY DISCOVERY</span>
      <h1>发现公开社群</h1>
      <p>用自然语言寻找不同平台上公开可访问的兴趣社群。</p>
    </header>
    <form className="discovery-search-form" onSubmit={searchCommunities}>
      <label className="discovery-query"><Search size={19} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="例如 香港 AI 社群、深圳创业者交流" aria-label="描述你想发现的社群" required /><button type="submit" disabled={busy || !searchText.trim()}>{busy ? '正在搜索' : '搜索社群'} <ArrowUpRight size={15} /></button></label>
      <div className="discovery-filters">
        <label><MapPin size={14} /><input value={city} onChange={(event) => setCity(event.target.value)} placeholder="地点" aria-label="地点筛选" /></label>
        <label><Sparkles size={14} /><input value={interest} onChange={(event) => setInterest(event.target.value)} placeholder="兴趣" aria-label="兴趣筛选" /></label>
        <label><Globe2 size={14} /><select value={platform} onChange={(event) => setPlatform(event.target.value as typeof platform)} aria-label="平台筛选"><option value="all">所有平台</option><option value="discord">Discord</option><option value="telegram">Telegram</option><option value="whatsapp">WhatsApp</option><option value="other">其他平台</option></select></label>
        <label><span className="language-filter-mark">文</span><input value={language} onChange={(event) => setLanguage(event.target.value)} placeholder="语言" aria-label="语言筛选" /></label>
      </div>
    </form>
    <p className="discovery-privacy-note"><ShieldCheck size={14} />只搜索公开网页。BayLink 不会访问私密群消息或绕过平台限制。</p>
    {error && <div className="discovery-state discovery-error" role="alert"><h2>搜索遇到问题</h2><p>{error}</p></div>}
    {notice && <p className="discovery-notice">{notice}</p>}
    {busy && <div className="discovery-state"><span className="discovery-spinner" /><h2>正在寻找相关社群</h2><p>搜索公开网页并读取少量相关页面。</p></div>}
    {!busy && !error && searched && results.length === 0 && <div className="discovery-state"><span><UsersRound size={20} /></span><h2>暂时没有找到可确认的社群</h2><p>试试更短的关键词、附近城市或其他平台。</p></div>}
    {!busy && !searched && <div className="discovery-state discovery-state-welcome"><span><Globe2 size={20} /></span><h2>从一个兴趣开始</h2><p>搜索结果会附带原始来源，并清楚标注内容是否公开可读。</p></div>}
    {!busy && results.length > 0 && <div className="discovery-results-heading"><div><span className="eyebrow">SEARCH SOURCES</span><h2>公开来源</h2></div><span>{results.length} 个结果</span></div>}
    {!busy && <div className="discovery-results">{results.map((community) => <article className="discovery-result-card" key={community.id}>
      <div className={`external-platform-mark platform-${community.platform}`}>{community.platform === 'other' ? <Globe2 size={19} /> : platformLabels[community.platform].slice(0, 1)}</div>
      <div className="discovery-result-main"><div className="discovery-result-topline"><span className="external-platform-name">{platformLabels[community.platform]}</span><span className={`discovery-access discovery-access-${community.accessibility}`}>{accessLabels[community.accessibility]}</span></div><h3>{community.name || '名称未能从来源确认'}</h3><p>{community.description || community.summary || '来源中没有可确认的简介。'}</p><div className="discovery-tags">{community.location && <span><MapPin size={12} />{community.location}</span>}{community.interests.map((tag) => <span key={`interest-${tag}`}>{tag}</span>)}{community.languages.map((tag) => <span key={`language-${tag}`}>{tag}</span>)}</div><a className="discovery-source" href={community.sourceUrl} target="_blank" rel="noopener noreferrer"><ExternalLink size={13} />来源网页 <span>{new URL(community.sourceUrl).hostname}</span></a>{community.discoveredAt && <small className="discovery-verified-at">最近验证 {new Date(community.discoveredAt).toLocaleString()}</small>}</div>
      <div className="discovery-result-actions"><button className="button button-outline button-small" onClick={() => setSelected(community)}>查看详情</button><button className="button button-dark button-small" onClick={() => saveCommunity(community)}>保存到外部社群</button></div>
    </article>)}</div>}
    {!busy && hasMore && results.length > 0 && <button className="discovery-load-more" onClick={loadMore}>加载更多结果 <ArrowUpRight size={14} /></button>}
    {selected && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null) }}><section className="modal-panel modal-medium discovery-detail-modal" role="dialog" aria-modal="true" aria-labelledby="discovery-detail-title"><div className="modal-header"><div><span className="eyebrow">PUBLIC SOURCE DETAILS</span><h2 id="discovery-detail-title">{selected.name || '社群资料'}</h2></div><button className="icon-button" onClick={() => setSelected(null)} aria-label="关闭"><X size={18} /></button></div><div className="discovery-detail-content"><div className="discovery-detail-status"><span className={`discovery-access discovery-access-${selected.accessibility}`}>{accessLabels[selected.accessibility]}</span><span>{platformLabels[selected.platform]}</span></div><p>{selected.description || '来源没有提供可确认的社群简介。'}</p>{selected.summary && <div className="discovery-generated-summary"><small>BayLink 生成的摘要</small><p>{selected.summary}</p></div>}<dl>{selected.location && <div><dt>地点</dt><dd>{selected.location}</dd></div>}{selected.interests.length > 0 && <div><dt>兴趣</dt><dd>{selected.interests.join('、')}</dd></div>}{selected.languages.length > 0 && <div><dt>语言</dt><dd>{selected.languages.join('、')}</dd></div>}{selected.publicEvents.length > 0 && <div><dt>公开活动</dt><dd>{selected.publicEvents.join(' · ')}</dd></div>}</dl><a className="button button-outline" href={selected.sourceUrl} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} />打开原始页面</a><small className="discovery-detail-footnote">资料来源于公开网页，缺失信息不会补猜。保存只会保留来源链接，不会加入该社群。</small></div></section></div>}
  </section>
}
