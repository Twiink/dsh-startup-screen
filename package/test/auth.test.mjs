import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { TOTP, Secret } from 'otpauth'
import { StartupAuth } from '../src/host/auth.js'

async function fixture(t) {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), 'startup-auth-test-'))
  let time = Date.UTC(2026, 10, 30, 12)
  const auth = new StartupAuth({ home, profile: 'web', now: () => time })
  t.after(async () => { auth.dispose(); await fs.rm(home, { recursive: true, force: true }) })
  const tick = () => { time += 30_000 }
  const code = (secret, offset = 0) => new TOTP({ secret, digits: 6, period: 30, algorithm: 'SHA1' }).generate({ timestamp: time + offset * 30_000 })
  const enroll = async () => {
    const setup = await auth.operate('setup')
    const result = await auth.operate('confirm', { setupId: setup.setupId, code: code(setup.secret) })
    const active = await auth.operate('confirm', { setupId: setup.setupId, saved: true })
    return { setup, codes: result.recoveryCodes, active }
  }
  return { home, auth, tick, code, enroll, advance: (ms) => { time += ms } }
}

test('default off; pending/cancelled setup never enables the gate', async (t) => {
  const { auth } = await fixture(t)
  assert.equal((await auth.status()).enabled, false)
  const setup = await auth.operate('setup')
  assert.equal((await auth.status()).enabled, false)
  assert.ok(setup.qr.startsWith('<svg'))
  assert.ok(setup.uri.startsWith('otpauth://totp/'))
  assert.equal(Object.hasOwn(await auth.summary(), 'secret'), false)
})

test('binding requires a valid code and an explicit recovery-code acknowledgement', async (t) => {
  const { auth, code } = await fixture(t)
  const setup = await auth.operate('setup')
  await assert.rejects(auth.operate('confirm', { setupId: setup.setupId, saved: true }), { status: 400 })
  await assert.rejects(auth.operate('confirm', { setupId: setup.setupId, code: 'bad' }), { status: 401 })
  const confirmed = await auth.operate('confirm', { setupId: setup.setupId, code: code(setup.secret) })
  assert.equal(confirmed.recoveryCodes.length, 10)
  assert.equal(new Set(confirmed.recoveryCodes).size, 10)
  assert.equal((await auth.status()).enabled, false)
  const active = await auth.operate('confirm', { setupId: setup.setupId, saved: true })
  assert.equal((await auth.status(active.session)).unlocked, true)
  assert.equal((await auth.status('forged-session')).unlocked, false)
  assert.equal((await auth.status()).enabled, true)
  await assert.rejects(auth.operate('confirm', { setupId: setup.setupId, saved: true }), { status: 410 })
})

test('TOTP accepts adjacent time steps and rejects replay, including after a restart', async (t) => {
  const f = await fixture(t)
  const { setup } = await f.enroll()
  await assert.rejects(f.auth.operate('verify', { code: f.code(setup.secret) }), { status: 401 })
  f.tick()
  const accepted = await f.auth.operate('verify', { code: f.code(setup.secret, 1) })
  assert.equal(accepted.unlocked, true)
  const restarted = new StartupAuth({ home: f.home, profile: 'web' })
  assert.equal((await restarted.status(accepted.session)).unlocked, false)
  restarted.now = f.auth.now
  await assert.rejects(restarted.operate('verify', { code: f.code(setup.secret, 1) }), { status: 401 })
  f.advance(90_000)
  await assert.rejects(f.auth.operate('verify', { code: f.code(setup.secret, -2) }), { status: 401 })
  assert.equal((await f.auth.operate('verify', { code: f.code(setup.secret, -1) })).unlocked, true)
})

test('five failures cause a 60 second server-side cooldown', async (t) => {
  const f = await fixture(t)
  const { setup } = await f.enroll()
  for (let i = 0; i < 4; i++) await assert.rejects(f.auth.operate('verify', { code: 'invalid' }), { status: 401 })
  await assert.rejects(f.auth.operate('verify', { code: 'invalid' }), { status: 429, retryAfter: 60 })
  f.tick()
  await assert.rejects(f.auth.operate('verify', { code: f.code(setup.secret) }), { status: 429 })
  f.advance(30_000)
  assert.equal((await f.auth.operate('verify', { code: f.code(setup.secret) })).unlocked, true)
})

test('a recovery code is consumed atomically even by simultaneous requests', async (t) => {
  const { auth, enroll } = await fixture(t)
  const { codes } = await enroll()
  const results = await Promise.allSettled([
    auth.operate('verify', { recoveryCode: codes[0].toLowerCase() }),
    auth.operate('verify', { recoveryCode: codes[0] })
  ])
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1)
  assert.equal((await auth.status()).recoveryRemaining, 9)
})

test('credentials are private; public responses contain neither secrets nor recovery digests', async (t) => {
  const { auth, enroll } = await fixture(t)
  const { setup, codes } = await enroll()
  const bytes = await fs.readFile(auth.file, 'utf8')
  assert.ok(bytes.includes(setup.secret))
  assert.ok(codes.every((c) => !bytes.includes(c)))
  if (process.platform !== 'win32') {
    assert.equal((await fs.stat(auth.file)).mode & 0o777, 0o600)
    assert.equal((await fs.stat(auth.directory)).mode & 0o777, 0o700)
  }
  const summary = JSON.stringify(await auth.summary())
  assert.ok(!summary.includes(setup.secret))
  assert.ok(!summary.includes('recoveryHashes'))
  assert.ok(!summary.includes('csrf'))
})

test('disable and recovery regeneration need fresh proof and invalidate old material', async (t) => {
  const { auth, enroll } = await fixture(t)
  const { codes, active } = await enroll()
  await assert.rejects(auth.operate('disable', {}), { status: 401 })
  const regenerated = await auth.operate('recovery', { recoveryCode: codes[0] })
  assert.equal(regenerated.recoveryCodes.length, 10)
  await assert.rejects(auth.operate('verify', { recoveryCode: codes[1] }), { status: 401 })
  await auth.operate('disable', { recoveryCode: regenerated.recoveryCodes[0] })
  assert.equal((await auth.status()).enabled, false)
  assert.equal(auth.sessions.size, 0)
  assert.equal((await auth.read()).secret, undefined)
  assert.ok(active.session)
})

test('rebind keeps the old factor until confirmation; enabling replaces old sessions and codes', async (t) => {
  const f = await fixture(t)
  const { codes, active, setup: original } = await f.enroll()
  const pending = await f.auth.operate('setup', { recoveryCode: codes[0] })
  assert.equal((await f.auth.read()).secret === original.secret, true)
  f.tick()
  await f.auth.operate('confirm', { setupId: pending.setupId, code: f.code(pending.secret) })
  await f.auth.operate('confirm', { setupId: pending.setupId, saved: true })
  assert.equal((await f.auth.status(active.session)).unlocked, false)
  await assert.rejects(f.auth.operate('verify', { recoveryCode: codes[1] }), { status: 401 })
})

test('pending setup expires and profile credentials are isolated', async (t) => {
  const f = await fixture(t)
  const setup = await f.auth.operate('setup')
  f.advance(600_001)
  await assert.rejects(f.auth.operate('confirm', { setupId: setup.setupId, code: f.code(setup.secret) }), { status: 410 })
  await f.enroll()
  const other = new StartupAuth({ home: f.home, profile: 'desktop' })
  assert.equal((await other.status()).enabled, false)
  assert.notEqual(other.file, f.auth.file)
})

test('a corrupt existing credential store fails closed', async (t) => {
  const { auth, enroll } = await fixture(t)
  await enroll()
  await fs.writeFile(auth.file, '{broken', { mode: 0o600 })
  await assert.rejects(auth.status(), { status: 503 })
  const summary = await auth.summary()
  assert.equal(summary.enabled, true)
  assert.ok(summary.error)
})

test('RFC 6238 SHA1 vectors verify at six digits, preserving leading zeros', async (t) => {
  // Public test seed and expected outputs: https://www.rfc-editor.org/rfc/rfc6238#appendix-B
  const { auth } = await fixture(t)
  const secret = Secret.fromUTF8('12345678901234567890').base32
  const vectors = [[59, '287082'], [1111111109, '081804'], [1111111111, '050471'], [1234567890, '005924'], [2000000000, '279037'], [20000000000, '353130']]
  for (const [seconds, code] of vectors) {
    auth.now = () => seconds * 1000
    await auth.write({ version: 1, enabled: true, secret, lastCounter: -1, recoveryHashes: [] })
    assert.equal((await auth.operate('verify', { code })).unlocked, true)
  }
})
