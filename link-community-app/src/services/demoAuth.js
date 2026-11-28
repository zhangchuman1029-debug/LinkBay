const SESSION_KEY = 'baylink.demo.session.v1'

export function createGuestDemoSession(now = new Date().toISOString()) {
  return {
    email: 'guest@baylink.demo',
    displayName: '访客',
    isDemo: true,
    isGuest: true,
    createdAt: now,
  }
}

export function readDemoSession(storage) {
  try {
    const value = storage.getItem(SESSION_KEY)
    if (!value) return null
    const session = JSON.parse(value)
    if (session?.isDemo !== true || typeof session.email !== 'string') return null
    return session
  } catch {
    return null
  }
}

export function authenticateDemo(input, storage, now = new Date().toISOString()) {
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : ''
  const password = typeof input.password === 'string' ? input.password : ''
  const confirmPassword = typeof input.confirmPassword === 'string' ? input.confirmPassword : ''

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: '请输入有效的邮箱地址。' }
  }
  if (!password) return { ok: false, error: '请输入密码。' }
  if (input.mode === 'register') {
    if (password.length < 8) return { ok: false, error: '演示注册密码至少需要 8 个字符。' }
    if (password !== confirmPassword) return { ok: false, error: '两次输入的密码不一致。' }
  }

  const session = {
    email,
    displayName: email.split('@')[0],
    isDemo: true,
    createdAt: now,
  }
  storage.setItem(SESSION_KEY, JSON.stringify(session))
  return { ok: true, session }
}

export function clearDemoSession(storage) {
  storage.removeItem(SESSION_KEY)
}

export function canAccessAppScreen(session, screen) {
  if (screen === 'public' || screen === 'assistant') return true
  return session?.isDemo === true
}
