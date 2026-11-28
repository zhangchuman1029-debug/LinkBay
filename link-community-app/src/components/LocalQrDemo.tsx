import { useCallback, useEffect, useRef, useState } from 'react'
import jsQR from 'jsqr'
import { Check, LogOut, Plus, RefreshCw, ScanLine, ShieldCheck, Upload, X } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { buildDemoQrUrl, readDemoQrToken } from '../services/demoQr.js'
import './LocalQrDemo.css'

type User = { id: string; email: string; name: string }
type Invitation = { id: string; token: string; expires: number; kind: 'create' | 'join' }
type Dashboard = {
  user: User
  owned: Array<{ id: string; name: string; status: 'draft' | 'active'; count: number }>
  joined: Array<{ id: string; name: string }>
  pending: Array<{ id: string; community: string; member: string }>
  requests: Array<{ id: string; community: string; status: string }>
}

class DemoRequestError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

async function request<T>(path: string, body?: object): Promise<T> {
  const response = await fetch(path, {
    method: body ? 'POST' : 'GET',
    credentials: 'same-origin',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  const result = await response.json().catch(() => undefined)
  if (!response.ok || !result) throw new DemoRequestError(response.status, result?.error || '本地演示服务暂时不可用。')
  return result as T
}

export function LocalQrDemo() {
  const [dashboard, setDashboard] = useState<Dashboard | null>(null)
  const [email, setEmail] = useState('organizer@baylink.test')
  const [password, setPassword] = useState('BayLinkDemo123!')
  const [communityName, setCommunityName] = useState('')
  const [invitation, setInvitation] = useState<Invitation | null>(null)
  const [queuedToken, setQueuedToken] = useState('')
  const [preview, setPreview] = useState<{ name: string; kind: 'create' | 'join' } | null>(null)
  const [showScanner, setShowScanner] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const userId = dashboard?.user.id
  const activeInvitation = invitation && invitation.expires > Date.now()

  const refresh = useCallback(async () => {
    try {
      setDashboard(await request<Dashboard>('/api/demo/me'))
    } catch (error) {
      if (error instanceof DemoRequestError && error.status === 401) setDashboard(null)
    }
  }, [])

  useEffect(() => {
    const url = new URL(window.location.href)
    const incoming = url.searchParams.get('scan')
    if (incoming) {
      setQueuedToken(incoming)
      url.searchParams.delete('scan')
      window.history.replaceState({}, '', url.pathname + url.search)
    }
    void refresh()
  }, [refresh])

  useEffect(() => {
    if (!dashboard) return undefined
    const timer = window.setInterval(() => { void refresh() }, 1000)
    return () => window.clearInterval(timer)
  }, [dashboard?.user.id, refresh])

  useEffect(() => {
    if (!userId || !queuedToken) return
    let current = true
    void request<{ name: string; kind: 'create' | 'join' }>('/api/demo/scan/preview', { token: queuedToken })
      .then(value => { if (current) setPreview(value) })
      .catch((error) => {
        if (!current) return
        setQueuedToken('')
        setError(error instanceof Error ? error.message : '无法读取二维码。')
      })
    return () => { current = false }
  }, [userId, queuedToken])

  async function login(event: React.FormEvent) {
    event.preventDefault()
    setError('')
    try {
      await request<User>('/api/demo/login', { email, password })
      await refresh()
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : '无法登录演示账号。')
    }
  }

  async function logout() {
    try {
      await request('/api/demo/logout', {})
      setDashboard(null)
      setInvitation(null)
      setPreview(null)
      setQueuedToken('')
      setNotice('')
      setError('')
    } catch {
      setError('暂时无法退出，请重试。')
    }
  }

  async function createCommunity(event: React.FormEvent) {
    event.preventDefault()
    try {
      const result = await request<Invitation>('/api/demo/communities', { name: communityName })
      setCommunityName('')
      await refresh()
      setInvitation(result)
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : '无法创建演示社群。')
    }
  }

  async function issueInvite(communityId: string, kind: Invitation['kind']) {
    try {
      setInvitation(await request<Invitation>('/api/demo/communities/' + communityId + '/invite', { kind }))
    } catch (inviteError) {
      setError(inviteError instanceof Error ? inviteError.message : '无法生成二维码。')
    }
  }

  async function confirmScan() {
    if (!queuedToken) return
    try {
      const result = await request<{ status: 'confirmed' | 'pending' }>('/api/demo/scan', { token: queuedToken })
      setNotice(result.status === 'confirmed' ? '扫码认证已记录，创建者页面会更新进度。' : '入群申请已提交，等待组织者批准。')
      setPreview(null)
      setQueuedToken('')
      await refresh()
    } catch (scanError) {
      setError(scanError instanceof Error ? scanError.message : '扫码失败，请重试。')
    }
  }

  function acceptScannedValue(value: string) {
    setShowScanner(false)
    setError('')
    try {
      setQueuedToken(readDemoQrToken(value, window.location.origin))
    } catch (scanError) {
      setError(scanError instanceof Error ? scanError.message : '这不是 BayLink 本地演示二维码。')
    }
  }

  async function approve(requestId: string) {
    try {
      await request('/api/demo/requests/' + requestId + '/approve', {})
      await refresh()
      setNotice('入群申请已批准。')
    } catch (approvalError) {
      setError(approvalError instanceof Error ? approvalError.message : '无法批准申请。')
    }
  }

  async function complete(communityId: string) {
    try {
      await request('/api/demo/communities/' + communityId + '/complete', {})
      await refresh()
      setInvitation(null)
      setNotice('社群认证完成，成员关系已写入本地数据库。')
    } catch (completeError) {
      setError(completeError instanceof Error ? completeError.message : '认证暂未完成。')
    }
  }

  if (!dashboard) return <main className="local-demo-shell">
    <section className="local-demo-card local-demo-login">
      <span className="local-demo-brand"><span className="brand-mark"><span /><span /><span /></span>BayLink</span>
      <span className="eyebrow">LOCAL QR DEMO</span><h1>登录扫码演示</h1>
      <p>选择演示身份后输入统一密码。三个账号共用本机的演示数据库。</p>
      <div className="local-demo-accounts">{[
        ['organizer@baylink.test', '组织者'], ['member1@baylink.test', '成员 1'], ['member2@baylink.test', '成员 2'],
      ].map(([account, label]) => <button type="button" key={account} onClick={() => { setEmail(account); setPassword('BayLinkDemo123!') }}><b>{label}</b><small>{account}</small></button>)}</div>
      <form onSubmit={login} className="local-demo-form"><label>邮箱<input type="email" value={email} onChange={event => setEmail(event.target.value)} required /></label><label>密码<input type="password" value={password} onChange={event => setPassword(event.target.value)} required /></label><button className="button button-dark" type="submit">登录演示账号</button></form>
      <small className="local-demo-disclaimer"><ShieldCheck size={14} />仅限本地演示环境，勿用于真实账户。</small>
      {error && <p className="local-demo-error" role="alert">{error}</p>}
    </section>
  </main>

  return <main className="local-demo-shell">
    <header className="local-demo-header"><span className="local-demo-brand"><span className="brand-mark"><span /><span /><span /></span>BayLink <small>扫码演示</small></span><span className="local-demo-user">{dashboard.user.name} · {dashboard.user.email}<button onClick={() => void logout()} aria-label="退出登录"><LogOut size={16} /></button></span></header>
    <div className="local-demo-layout">
      <section className="local-demo-card">
        <span className="eyebrow">SHARED LOCAL DATABASE</span><h1>跨设备社群认证</h1><p>所有状态保存在运行 BayLink 的电脑。手机请连接同一 Wi‑Fi 并访问相同 HTTPS 地址。</p>
        <div className="local-demo-actions"><button className="button button-outline" onClick={() => setShowScanner(true)}><ScanLine size={16} />扫描邀请二维码</button><button className="button button-text" onClick={() => void refresh()}><RefreshCw size={15} />刷新状态</button></div>
        {dashboard.user.id === 'organizer' && <form className="local-demo-create" onSubmit={createCommunity}><label>创建测试社群<input value={communityName} onChange={event => setCommunityName(event.target.value)} placeholder="例如：香港周末摄影社" maxLength={40} required /></label><button className="button button-dark" type="submit"><Plus size={15} />生成现场认证二维码</button></form>}
        <h2>我创建的社群</h2>
        {dashboard.owned.map(community => <article className="local-demo-community" key={community.id}><div><b>{community.name}</b><small>{community.status === 'draft' ? '现场认证 ' + community.count + ' / 2' : '已完成认证'}</small></div><div className="local-demo-actions">{community.status === 'active' && <button className="button button-outline" onClick={() => void issueInvite(community.id, 'join')}>生成入群邀请</button>}{community.status === 'draft' && community.count < 2 && <button className="button button-outline" onClick={() => void issueInvite(community.id, 'create')}>重新生成现场码</button>}{community.status === 'draft' && community.count >= 2 && <button className="button button-dark" onClick={() => void complete(community.id)}>完成创建</button>}</div></article>)}
        {dashboard.pending.length > 0 && <><h2>待处理入群申请</h2>{dashboard.pending.map(item => <article className="local-demo-community" key={item.id}><div><b>{item.member}</b><small>申请加入「{item.community}」</small></div><button className="button button-dark" onClick={() => void approve(item.id)}>批准</button></article>)}</>}
        {dashboard.joined.length > 0 && <><h2>已加入的社群</h2>{dashboard.joined.map(item => <article className="local-demo-community" key={item.id}><div><b>{item.name}</b><small>已加入</small></div></article>)}</>}
        {dashboard.requests.map(item => <p className="local-demo-request" key={item.id}>「{item.community}」的申请状态：{item.status === 'pending' ? '等待组织者批准' : item.status === 'approved' ? '已加入' : '已处理'}</p>)}
      </section>
      <aside className="local-demo-card local-demo-help"><span className="eyebrow">TEST ACCOUNTS</span><h2>三人扫码流程</h2><ol><li>组织者创建社群并展示二维码。</li><li>两位成员分别登录、扫描并确认。</li><li>组织者看到认证人数更新后完成创建。</li><li>创建者生成入群码，成员申请后由创建者批准。</li></ol><p>二维码两分钟后过期。同一成员重复扫描只计一次。</p></aside>
    </div>
    {notice && <div className="local-demo-notice" role="status">{notice}<button onClick={() => setNotice('')} aria-label="关闭"><X size={15} /></button></div>}
    {error && <div className="local-demo-error-banner" role="alert">{error}<button onClick={() => setError('')} aria-label="关闭"><X size={15} /></button></div>}
    {invitation && <div className="local-demo-overlay" onClick={() => setInvitation(null)}><section className="local-demo-dialog" onClick={event => event.stopPropagation()}><button className="local-demo-close" onClick={() => setInvitation(null)} aria-label="关闭"><X size={18} /></button><span className="eyebrow">{invitation.kind === 'create' ? 'CREATE VERIFICATION' : 'JOIN INVITATION'}</span><h2>{invitation.kind === 'create' ? '邀请两位成员现场扫码' : '邀请成员扫码申请加入'}</h2>{activeInvitation ? <><div className="qr-paper"><QRCodeSVG value={buildDemoQrUrl(window.location.origin, invitation.token)} size={220} level="H" includeMargin /></div><p>二维码剩余 {Math.max(0, Math.ceil((invitation.expires - Date.now()) / 1000))} 秒。请其他设备扫描后确认。</p><button className="button button-outline" onClick={() => { void navigator.clipboard.writeText(buildDemoQrUrl(window.location.origin, invitation.token)).then(() => setNotice('演示链接已复制'), () => setError('无法复制链接，可用相机扫描或上传二维码图片。')) }}>复制扫码链接</button></> : <p>二维码已过期。</p>}<button className="button button-text" onClick={() => void issueInvite(invitation.id, invitation.kind)}>重新生成</button></section></div>}
    {preview && <div className="local-demo-overlay"><section className="local-demo-dialog"><span className="eyebrow">SCAN CONFIRMATION</span><h2>{preview.kind === 'create' ? '现场认证' : '申请加入社群'}</h2><p>{preview.kind === 'create' ? '确认你已在现场为「' + preview.name + '」完成认证吗？' : '确认向「' + preview.name + '」提交入群申请吗？'}</p><div className="local-demo-actions"><button className="button button-text" onClick={() => { setPreview(null); setQueuedToken('') }}>取消</button><button className="button button-dark" onClick={() => void confirmScan()}><Check size={15} />确认</button></div></section></div>}
    {showScanner && <Scanner onClose={() => setShowScanner(false)} onDetected={acceptScannedValue} />}
  </main>
}

function Scanner({ onClose, onDetected }: { onClose: () => void; onDetected: (value: string) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const onDetectedRef = useRef(onDetected)
  const [manualCode, setManualCode] = useState('')
  const [error, setError] = useState('')
  onDetectedRef.current = onDetected
  useEffect(() => {
    let active = true
    let frame = 0
    let stream: MediaStream | undefined
    const scan = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
        if (!active || !video.current || !canvas.current) {
          stream.getTracks().forEach(track => track.stop())
          return
        }
        video.current.srcObject = stream
        await video.current.play()
        const context = canvas.current.getContext('2d', { willReadFrequently: true })
        const readFrame = () => {
          if (!active || !video.current || !canvas.current || !context) return
          const width = video.current.videoWidth
          const height = video.current.videoHeight
          if (width && height) {
            const scale = Math.min(1, 720 / width)
            const scanWidth = Math.round(width * scale)
            const scanHeight = Math.round(height * scale)
            canvas.current.width = scanWidth
            canvas.current.height = scanHeight
            context.drawImage(video.current, 0, 0, scanWidth, scanHeight)
            const image = context.getImageData(0, 0, scanWidth, scanHeight)
            const result = jsQR(image.data, scanWidth, scanHeight)
            if (result) { active = false; onDetectedRef.current(result.data); return }
          }
          frame = requestAnimationFrame(readFrame)
        }
        frame = requestAnimationFrame(readFrame)
      } catch {
        setError('无法打开摄像头。请检查浏览器权限，或使用图片扫码。')
      }
    }
    void scan()
    return () => {
      active = false
      cancelAnimationFrame(frame)
      stream?.getTracks().forEach(track => track.stop())
    }
  }, [])
  async function readImage(file?: File) {
    if (!file) return
    try {
      const bitmap = await createImageBitmap(file)
      const surface = document.createElement('canvas')
      surface.width = bitmap.width
      surface.height = bitmap.height
      const context = surface.getContext('2d')
      context?.drawImage(bitmap, 0, 0)
      const image = context?.getImageData(0, 0, bitmap.width, bitmap.height)
      bitmap.close()
      const result = image && jsQR(image.data, image.width, image.height)
      if (!result) throw new Error('图片中没有识别到二维码。')
      onDetected(result.data)
    } catch (imageError) {
      setError(imageError instanceof Error ? imageError.message : '无法读取这张图片。')
    }
  }
  return <div className="local-demo-overlay"><section className="local-demo-dialog local-demo-scanner"><button className="local-demo-close" onClick={onClose} aria-label="关闭"><X size={18} /></button><span className="eyebrow">SCAN BAYLINK QR</span><h2>扫描邀请二维码</h2><video ref={video} playsInline muted autoPlay /><canvas ref={canvas} hidden /><label className="button button-outline"><Upload size={15} />从图片读取<input type="file" accept="image/*" onChange={event => void readImage(event.target.files?.[0])} hidden /></label><form className="local-demo-paste" onSubmit={event => { event.preventDefault(); if (manualCode.trim()) onDetected(manualCode.trim()) }}><input value={manualCode} onChange={event => setManualCode(event.target.value)} placeholder="或粘贴 BayLink 扫码链接" aria-label="粘贴 BayLink 扫码链接" /><button className="button button-dark" type="submit" disabled={!manualCode.trim()}>识别</button></form>{error && <p className="local-demo-error" role="alert">{error}</p>}<button className="button button-text" onClick={onClose}>取消</button></section></div>
}
