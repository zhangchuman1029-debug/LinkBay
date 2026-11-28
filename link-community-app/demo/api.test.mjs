import test from 'node:test'
import assert from 'node:assert/strict'
import { openStore } from './store.mjs'

async function loadApi() {
  return import('./api.mjs')
}

function call(middleware, method, url, { cookie = '', body } = {}) {
  const res = { statusCode: undefined, headers: {}, payload: undefined, setHeader(name, value) { this.headers[name] = value }, end(value = '') { this.payload = value ? JSON.parse(value) : undefined } }
  const req = {
    method,
    url,
    headers: { cookie, origin: 'https://baylink.test' },
    async *[Symbol.asyncIterator]() {
      if (body) yield Buffer.from(JSON.stringify(body))
    },
  }
  return Promise.resolve(middleware(req, res, () => { res.statusCode = 404 })).then(() => ({ statusCode: res.statusCode, headers: res.headers, payload: res.payload }))
}

test('demo api uses the session cookie and persists scan approvals', async () => {
  const { createDemoMiddleware } = await loadApi()
  const store = openStore(':memory:')
  const api = createDemoMiddleware(store)
  try {
    assert.equal((await call(api, 'GET', '/api/demo/me')).statusCode, 401)
    const login = await call(api, 'POST', '/api/demo/login', {
      body: { email: 'organizer@baylink.test', password: 'BayLinkDemo123!' },
    })
    assert.equal(login.statusCode, 200)
    assert.match(login.headers['Set-Cookie'], /HttpOnly/)
    assert.match(login.headers['Set-Cookie'], /Secure/)
    const cookie = login.headers['Set-Cookie'].split(';')[0]
    assert.equal((await call(api, 'GET', '/api/demo/me', { cookie })).statusCode, 200)
    const first = await call(api, 'POST', '/api/demo/login', { body: { email: 'member1@baylink.test', password: 'BayLinkDemo123!' } })
    const second = await call(api, 'POST', '/api/demo/login', { body: { email: 'member2@baylink.test', password: 'BayLinkDemo123!' } })
    const firstCookie = first.headers['Set-Cookie'].split(';')[0]
    const secondCookie = second.headers['Set-Cookie'].split(';')[0]
    const invite = await call(api, 'POST', '/api/demo/communities/demo-community/invite', { cookie, body: { kind: 'join' } })
    const joinScan = await call(api, 'POST', '/api/demo/scan', { cookie: firstCookie, body: { token: invite.payload.token } })
    assert.equal(joinScan.payload.status, 'pending')
    assert.equal((await call(api, 'GET', '/api/demo/me', { cookie })).payload.pending[0].id, joinScan.payload.id)
    assert.equal((await call(api, 'POST', '/api/demo/requests/' + joinScan.payload.id + '/approve', { cookie })).statusCode, 200)
    assert.equal((await call(api, 'GET', '/api/demo/me', { cookie: firstCookie })).payload.joined[0].id, 'demo-community')
    const created = await call(api, 'POST', '/api/demo/communities', { cookie, body: { name: '测试摄影社' } })
    const token = created.payload.token
    assert.equal((await call(api, 'POST', '/api/demo/scan/preview', { cookie: firstCookie, body: { token } })).statusCode, 200)
    assert.equal((await call(api, 'POST', '/api/demo/scan', { cookie: firstCookie, body: { token } })).statusCode, 201)
    assert.equal((await call(api, 'POST', '/api/demo/scan', { cookie: firstCookie, body: { token } })).statusCode, 201)
    assert.equal((await call(api, 'POST', '/api/demo/communities/' + created.payload.id + '/complete', { cookie })).statusCode, 409)
    assert.equal((await call(api, 'POST', '/api/demo/scan', { cookie: secondCookie, body: { token } })).statusCode, 201)
    assert.equal((await call(api, 'POST', '/api/demo/communities/' + created.payload.id + '/complete', { cookie })).statusCode, 200)
    assert.equal((await call(api, 'GET', '/api/demo/me', { cookie: firstCookie })).payload.joined[0].name, '测试摄影社')
    const logout = await call(api, 'POST', '/api/demo/logout', { cookie })
    assert.equal(logout.statusCode, 200)
    assert.equal((await call(api, 'GET', '/api/demo/me', { cookie })).statusCode, 401)
  } finally {
    store.close()
  }
})

test('demo middleware leaves non-demo routes to Vite', async () => {
  const { createDemoMiddleware } = await loadApi()
  const store = openStore(':memory:')
  const api = createDemoMiddleware(store)
  try {
    let passed = false
    await api({ url: '/api/ai', method: 'GET', headers: {} }, {}, () => { passed = true })
    assert.equal(passed, true)
  } finally {
    store.close()
  }
})
