import { chmodSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { openStore, DemoError } from './store.mjs'

function cookies(header = '') {
  return Object.fromEntries(header.split(';').flatMap(part => {
    const index = part.indexOf('=')
    return index < 0 ? [] : [[part.slice(0, index).trim(), decodeURIComponent(part.slice(index + 1).trim())]]
  }))
}

function send(res, status, payload, cookie) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  if (cookie) res.setHeader('Set-Cookie', cookie)
  res.end(payload === undefined ? '' : JSON.stringify(payload))
}

async function body(req) {
  let text = ''
  for await (const chunk of req) {
    text += chunk
    if (Buffer.byteLength(text) > 16_384) throw new DemoError(413, '请求内容过长。')
  }
  try {
    const parsed = JSON.parse(text || '{}')
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error()
    return parsed
  } catch {
    throw new DemoError(400, '请求内容无效。')
  }
}

export function createDemoMiddleware(store, { secureCookie = true } = {}) {
  return async (req, res, next) => {
    const url = new URL(req.url || '/', 'https://baylink.local')
    if (!url.pathname.startsWith('/api/demo/')) return next()
    try {
      const sessionToken = cookies(req.headers.cookie).baylink_demo
      if (req.method === 'POST' && url.pathname === '/api/demo/login') {
        const input = await body(req)
        const { user, token } = store.login(input.email, input.password)
        const secure = secureCookie ? '; Secure' : ''
        return send(res, 200, user, `baylink_demo=${token}; HttpOnly; SameSite=Strict; Max-Age=28800; Path=/${secure}`)
      }
      if (req.method === 'POST' && url.pathname === '/api/demo/logout') {
        store.logout(sessionToken)
        const secure = secureCookie ? '; Secure' : ''
        return send(res, 200, { ok: true }, `baylink_demo=; HttpOnly; SameSite=Strict; Max-Age=0; Path=/${secure}`)
      }

      const user = store.authenticate(sessionToken)
      if (!user) throw new DemoError(401, '请先登录演示账号。')
      if (req.method === 'GET' && url.pathname === '/api/demo/me') return send(res, 200, store.dashboard(user))

      if (req.method === 'POST' && url.pathname === '/api/demo/communities') {
        const input = await body(req)
        return send(res, 201, store.create(user, input.name))
      }
      const invitation = url.pathname.match(/^\/api\/demo\/communities\/([^/]+)\/invite$/)
      if (req.method === 'POST' && invitation) {
        const input = await body(req)
        return send(res, 200, store.issue(user, invitation[1], input.kind || 'join'))
      }
      if (req.method === 'POST' && url.pathname === '/api/demo/scan/preview') {
        const input = await body(req)
        return send(res, 200, store.preview(user, input.token))
      }
      if (req.method === 'POST' && url.pathname === '/api/demo/scan') {
        const input = await body(req)
        return send(res, 201, store.scan(user, input.token))
      }
      const completion = url.pathname.match(/^\/api\/demo\/communities\/([^/]+)\/complete$/)
      if (req.method === 'POST' && completion) {
        store.complete(user, completion[1])
        return send(res, 200, { ok: true })
      }
      const approval = url.pathname.match(/^\/api\/demo\/requests\/([^/]+)\/approve$/)
      if (req.method === 'POST' && approval) {
        store.approve(user, approval[1])
        return send(res, 200, { ok: true })
      }
      return send(res, 404, { error: '演示接口不存在。' })
    } catch (error) {
      return send(res, error instanceof DemoError ? error.status : 500, {
        error: error instanceof DemoError ? error.message : '演示服务失败，请稍后重试。',
      })
    }
  }
}

export function createPersistentDemoMiddleware(directory = '.data', secureCookie = true) {
  const file = process.env.BAYLINK_DEMO_DB || resolve(directory, 'baylink-demo.sqlite')
  mkdirSync(dirname(file), { recursive: true })
  if (!process.env.BAYLINK_DEMO_DB) chmodSync(dirname(file), 0o700)
  const store = openStore(file)
  chmodSync(file, 0o600)
  return { middleware: createDemoMiddleware(store, { secureCookie }), close: () => store.close() }
}
