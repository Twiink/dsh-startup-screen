import fs from 'node:fs/promises'
import path from 'node:path'
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { TOTP, Secret } from 'otpauth'
import QRCode from 'qrcode'

const digest = (value) => createHash('sha256').update(value).digest('hex')
const fresh = () => ({ version: 1, enabled: false })
const equal = (a, b) => typeof a === 'string' && typeof b === 'string' && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))

export class AuthError extends Error {
  constructor(status, message, retryAfter) { super(message); this.status = status; this.retryAfter = retryAfter }
}

/** One protected credential file per profile. No secrets enter the visual configuration. */
export class StartupAuth {
  constructor({ home, profile = 'default', now = Date.now }) {
    this.directory = path.join(home, 'credentials', 'dsh-startup-screen')
    this.file = path.join(this.directory, digest(String(profile)) + '.json')
    this.label = String(profile).slice(0, 80)
    this.now = now
    this.sessions = new Set()
    this.pending = new Map()
    this.csrf = randomBytes(32).toString('hex')
    this.failures = 0
    this.blockedUntil = 0
    this.queue = Promise.resolve()
  }

  async read() {
    try {
      const state = JSON.parse(await fs.readFile(this.file, 'utf8'))
      if (state.version !== 1 || typeof state.enabled !== 'boolean') throw new Error()
      if (state.enabled && (!/^[A-Z2-7]{32}$/.test(state.secret || '') || !Array.isArray(state.recoveryHashes) || state.recoveryHashes.some((h) => !/^[a-f0-9]{64}$/.test(h)) || !Number.isSafeInteger(state.lastCounter))) throw new Error()
      return state
    } catch (error) {
      if (error.code === 'ENOENT') return fresh()
      throw new AuthError(503, '无法读取启动解锁凭据，请检查凭据文件后重试。')
    }
  }

  async write(state) {
    const temp = this.file + '.' + randomBytes(8).toString('hex') + '.tmp'
    try {
      await fs.mkdir(this.directory, { recursive: true, mode: 0o700 })
      await fs.chmod(this.directory, 0o700)
      await fs.writeFile(temp, JSON.stringify(state), { mode: 0o600, flag: 'wx' })
      await fs.rename(temp, this.file)
    } catch {
      await fs.unlink(temp).catch(() => {})
      throw new AuthError(503, '无法保存启动解锁凭据，设置没有生效。')
    }
  }

  serial(fn) {
    const operation = this.queue.then(fn)
    this.queue = operation.catch(() => {})
    return operation
  }

  totp(secret) { return new TOTP({ issuer: 'DSH Startup', label: this.label, algorithm: 'SHA1', digits: 6, period: 30, secret }) }

  async status(session) {
    const state = await this.read()
    return { supported: true, enabled: state.enabled, bound: state.enabled, unlocked: !state.enabled || this.sessions.has(digest(session || '')), recoveryRemaining: state.recoveryHashes?.length || 0, csrf: this.csrf }
  }

  async summary() {
    try { const { csrf, unlocked, ...summary } = await this.status(); return summary }
    catch { return { supported: true, enabled: true, bound: true, error: '启动解锁凭据不可用。' } }
  }

  throttle() {
    const seconds = Math.ceil((this.blockedUntil - this.now()) / 1000)
    if (seconds > 0) throw new AuthError(429, '尝试次数过多，请稍后再试。', seconds)
  }

  failed() {
    this.failures++
    if (this.failures >= 5) { this.failures = 0; this.blockedUntil = this.now() + 60_000; throw new AuthError(429, '尝试次数过多，请 60 秒后重试。', 60) }
    throw new AuthError(401, '验证码无效、已使用或已过期，请重新输入。')
  }

  /** Called only inside serial(): consuming a code and persisting it is one operation. */
  async prove(state, payload) {
    this.throttle()
    if (payload.recoveryCode) {
      const normalized = String(payload.recoveryCode).replace(/[\s-]/g, '').toUpperCase()
      const index = state.recoveryHashes.findIndex((h) => equal(h, digest(normalized)))
      if (index < 0) this.failed()
      state.recoveryHashes.splice(index, 1)
    } else {
      const code = String(payload.code || '').trim()
      if (!/^\d{6}$/.test(code)) this.failed()
      const timestamp = this.now()
      const delta = this.totp(state.secret).validate({ token: code, timestamp, window: 1, afterCounter: state.lastCounter })
      if (delta === null) this.failed()
      state.lastCounter = Math.floor(timestamp / 30_000) + delta
    }
    await this.write(state)
    this.failures = 0
  }

  recoveryCodes() {
    return Array.from({ length: 10 }, () => randomBytes(16).toString('hex').toUpperCase().match(/.{4}/g).join('-'))
  }

  issueSession() {
    const session = randomBytes(32).toString('hex')
    this.sessions.add(digest(session))
    return session
  }

  async operate(action, payload = {}) {
    return this.serial(async () => {
      const state = await this.read()
      if (action === 'setup') {
        if (state.enabled) await this.prove(state, payload)
        for (const [id, p] of this.pending) if (p.expires <= this.now()) this.pending.delete(id)
        if (this.pending.size >= 8) throw new AuthError(429, '待完成的绑定过多，请稍后重试。', 60)
        const secret = new Secret({ size: 20 }).base32
        const setupId = randomBytes(32).toString('hex')
        const pending = { secret, expires: this.now() + 600_000, generation: digest(String(state.enabled) + (state.secret || '')) }
        const uri = this.totp(secret).toString()
        const qr = await QRCode.toString(uri, { type: 'svg', margin: 4, errorCorrectionLevel: 'M' })
        this.pending.set(setupId, pending)
        return { setupId, secret, uri, qr }
      }
      if (action === 'confirm') {
        this.throttle()
        const pending = this.pending.get(payload.setupId)
        if (!pending || pending.expires <= this.now()) { this.pending.delete(payload.setupId); throw new AuthError(410, '绑定已过期，请重新开始。') }
        if (pending.generation !== digest(String(state.enabled) + (state.secret || ''))) throw new AuthError(409, '解锁设置已变更，请重新开始绑定。')
        if (payload.saved === true) {
          if (!pending.codes) throw new AuthError(400, '请先验证新绑定并保存恢复码。')
          await this.write({ version: 1, enabled: true, secret: pending.secret, lastCounter: pending.lastCounter, recoveryHashes: pending.codes.map((c) => digest(c.replaceAll('-', ''))) })
          this.sessions.clear()
          this.pending.clear()
          this.failures = 0
          return { ...(await this.status()), session: this.issueSession(), unlocked: true }
        }
        if (pending.codes) throw new AuthError(409, '恢复码已展示，请确认保存或重新开始绑定。')
        const code = String(payload.code || '').trim()
        const timestamp = this.now()
        const delta = /^\d{6}$/.test(code) ? this.totp(pending.secret).validate({ token: code, timestamp, window: 1 }) : null
        if (delta === null) this.failed()
        pending.lastCounter = Math.floor(timestamp / 30_000) + delta
        pending.codes = this.recoveryCodes()
        this.failures = 0
        return { recoveryCodes: pending.codes }
      }
      if (!state.enabled) throw new AuthError(409, '尚未启用启动解锁。')
      if (!['verify', 'disable', 'recovery'].includes(action)) throw new AuthError(404, '接口不存在。')
      await this.prove(state, payload)
      if (action === 'verify') return { unlocked: true, session: this.issueSession() }
      if (action === 'disable') {
        await this.write(fresh())
        this.sessions.clear()
        this.pending.clear()
        return { ...(await this.status()) }
      }
      const codes = this.recoveryCodes()
      state.recoveryHashes = codes.map((c) => digest(c.replaceAll('-', '')))
      await this.write(state)
      return { recoveryCodes: codes }
    })
  }

  dispose() { this.sessions.clear(); this.pending.clear() }
}
