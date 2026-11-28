import { DatabaseSync } from 'node:sqlite'
import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto'

const hash = value => createHash('sha256').update(value).digest('hex')
const newToken = () => randomBytes(32).toString('hex')

export class DemoError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export function openStore(file, clock = Date.now) {
  const db = new DatabaseSync(file)
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 3000;
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
      salt TEXT NOT NULL, password TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      hash TEXT PRIMARY KEY, user TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS communities (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, owner TEXT NOT NULL REFERENCES users(id),
      status TEXT NOT NULL CHECK (status IN ('draft', 'active'))
    );
    CREATE TABLE IF NOT EXISTS memberships (
      community TEXT REFERENCES communities(id), user TEXT REFERENCES users(id),
      PRIMARY KEY (community, user)
    );
    CREATE TABLE IF NOT EXISTS invitations (
      hash TEXT PRIMARY KEY, community TEXT NOT NULL REFERENCES communities(id),
      kind TEXT NOT NULL CHECK (kind IN ('create', 'join')), expires INTEGER NOT NULL,
      revoked INTEGER NOT NULL DEFAULT 0, claimed_by TEXT REFERENCES users(id)
    );
    CREATE TABLE IF NOT EXISTS scans (
      id TEXT PRIMARY KEY, community TEXT NOT NULL REFERENCES communities(id),
      user TEXT NOT NULL REFERENCES users(id), kind TEXT NOT NULL,
      status TEXT NOT NULL, UNIQUE (community, user, kind)
    );
  `)
  const get = (sql, ...args) => db.prepare(sql).get(...args)
  const all = (sql, ...args) => db.prepare(sql).all(...args)
  const run = (sql, ...args) => db.prepare(sql).run(...args)

  function transaction(operation) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const result = operation()
      db.exec('COMMIT')
      return result
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }

  transaction(() => {
    for (const [id, name] of [['organizer', '组织者'], ['member1', '成员 1'], ['member2', '成员 2']]) {
      if (get('SELECT id FROM users WHERE id = ?', id)) continue
      const salt = randomBytes(16).toString('hex')
      const password = scryptSync('BayLinkDemo123!', salt, 32).toString('hex')
      run('INSERT INTO users VALUES (?, ?, ?, ?, ?)', id, id + '@baylink.test', name, salt, password)
    }
    run("INSERT OR IGNORE INTO communities VALUES ('demo-community', '湾区同好体验社', 'organizer', 'active')")
    run("INSERT OR IGNORE INTO memberships VALUES ('demo-community', 'organizer')")
  })

  function ownedBy(user, id) {
    const community = get('SELECT * FROM communities WHERE id = ?', id)
    if (!community) throw new DemoError(404, '没有找到这个社群。')
    if (community.owner !== user.id) throw new DemoError(403, '只有发起者可以处理。')
    return community
  }

  function issue(user, id, kind) {
    const community = ownedBy(user, id)
    if (kind !== (community.status === 'draft' ? 'create' : 'join')) {
      throw new DemoError(409, '当前社群无法签发这种二维码。')
    }
    const token = newToken()
    const expires = clock() + 120_000
    run('UPDATE invitations SET revoked = 1 WHERE community = ? AND kind = ?', id, kind)
    run('INSERT INTO invitations (hash, community, kind, expires) VALUES (?, ?, ?, ?)',
      hash(token), id, kind, expires)
    return { id, token, expires, kind }
  }

  function lookup(token) {
    if (typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token)) {
      throw new DemoError(400, '这不是有效的 BayLink 二维码。')
    }
    const code = get(`
      SELECT i.*, c.name, c.status, c.owner FROM invitations i
      JOIN communities c ON c.id = i.community WHERE i.hash = ?
    `, hash(token))
    if (!code || code.revoked || code.expires <= clock()) {
      throw new DemoError(410, '二维码已失效，请让组织者重新生成。')
    }
    return code
  }

  function eligible(code, user) {
    if (code.owner === user.id) throw new DemoError(409, '请使用另一位成员的账号扫码。')
    if (code.claimed_by && code.claimed_by !== user.id) throw new DemoError(409, '该邀请已由另一位成员使用。')
    if (code.kind === 'join' && !code.claimed_by
      && get('SELECT user FROM memberships WHERE community = ? AND user = ?', code.community, user.id)) {
      throw new DemoError(409, '你已经加入了这个社群。')
    }
  }

  return {
    close: () => db.close(),
    login(email, password) {
      if (typeof email !== 'string' || typeof password !== 'string' || password.length > 128) {
        throw new DemoError(401, '测试账号或密码不正确。')
      }
      const account = get('SELECT * FROM users WHERE email = ?', email.trim().toLowerCase())
      if (!account || !timingSafeEqual(scryptSync(password, account.salt, 32), Buffer.from(account.password, 'hex'))) {
        throw new DemoError(401, '测试账号或密码不正确。')
      }
      const token = newToken()
      run('DELETE FROM sessions WHERE expires <= ?', clock())
      run('INSERT INTO sessions VALUES (?, ?, ?)', hash(token), account.id, clock() + 28_800_000)
      return { token, user: { id: account.id, email: account.email, name: account.name } }
    },
    authenticate(token) {
      if (!token || !/^[0-9a-f]{64}$/.test(token)) return null
      return get(`
        SELECT u.id, u.name, u.email FROM sessions s JOIN users u ON u.id = s.user
        WHERE s.hash = ? AND s.expires > ?
      `, hash(token), clock()) ?? null
    },
    logout(token) {
      if (token) run('DELETE FROM sessions WHERE hash = ?', hash(token))
    },
    dashboard(user) {
      return {
        user,
        owned: all(`SELECT c.id, c.name, c.status, (
          SELECT count(*) FROM scans s WHERE s.community = c.id AND s.kind = 'create'
        ) AS count FROM communities c WHERE c.owner = ? ORDER BY c.rowid DESC`, user.id),
        joined: all(`SELECT c.id, c.name FROM memberships m JOIN communities c
          ON c.id = m.community WHERE m.user = ? ORDER BY c.rowid DESC`, user.id),
        pending: all(`SELECT s.id, c.name AS community, u.name AS member FROM scans s
          JOIN communities c ON c.id = s.community JOIN users u ON u.id = s.user
          WHERE c.owner = ? AND s.kind = 'join' AND s.status = 'pending'`, user.id),
        requests: all(`SELECT s.id, c.name AS community, s.status FROM scans s
          JOIN communities c ON c.id = s.community WHERE s.user = ? AND s.kind = 'join'
          ORDER BY s.rowid DESC`, user.id),
      }
    },
    create(user, name) {
      if (user.id !== 'organizer') throw new DemoError(403, '请用组织者账号创建演示社群。')
      if (typeof name !== 'string' || !name.trim() || name.trim().length > 40) {
        throw new DemoError(400, '请输入 1 至 40 个字符的社群名称。')
      }
      return transaction(() => {
        const id = randomUUID()
        run("INSERT INTO communities VALUES (?, ?, ?, 'draft')", id, name.trim(), user.id)
        return issue(user, id, 'create')
      })
    },
    issue: (user, id, kind) => transaction(() => issue(user, id, kind)),
    preview(user, token) {
      const code = lookup(token)
      eligible(code, user)
      return { name: code.name, kind: code.kind }
    },
    scan(user, token) {
      return transaction(() => {
        const code = lookup(token)
        eligible(code, user)
        const status = code.kind === 'create' ? 'confirmed' : 'pending'
        run('INSERT OR IGNORE INTO scans VALUES (?, ?, ?, ?, ?)', randomUUID(), code.community, user.id, code.kind, status)
        if (code.kind === 'join') {
          run('UPDATE invitations SET claimed_by = ? WHERE hash = ?', user.id, code.hash)
        }
        return get('SELECT id, kind, status FROM scans WHERE community = ? AND user = ? AND kind = ?',
          code.community, user.id, code.kind)
      })
    },
    complete(user, id) {
      return transaction(() => {
        if (ownedBy(user, id).status === 'active') return
        const { count } = get("SELECT count(*) AS count FROM scans WHERE community = ? AND kind = 'create'", id)
        if (count < 2) throw new DemoError(409, '需两位不同成员确认后才能创建。')
        run("UPDATE communities SET status = 'active' WHERE id = ?", id)
        run('INSERT INTO memberships VALUES (?, ?)', id, user.id)
        run("INSERT INTO memberships SELECT community, user FROM scans WHERE community = ? AND kind = 'create'", id)
        run("UPDATE invitations SET revoked = 1 WHERE community = ? AND kind = 'create'", id)
      })
    },
    approve(user, requestId) {
      return transaction(() => {
        const request = get("SELECT * FROM scans WHERE id = ? AND kind = 'join'", requestId)
        if (!request) throw new DemoError(404, '没有找到这个入群申请。')
        ownedBy(user, request.community)
        if (request.status !== 'pending') throw new DemoError(409, '这个入群申请已经处理过。')
        run("UPDATE scans SET status = 'approved' WHERE id = ?", requestId)
        run('INSERT OR IGNORE INTO memberships VALUES (?, ?)', request.community, request.user)
      })
    },
  }
}
