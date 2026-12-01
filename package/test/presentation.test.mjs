import test from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULTS } from '../src/shared/defaults.js'
import { normalize } from '../src/host/config.js'
import { normalizePresentation, mergePresentation, formatCopy, identityRows } from '../src/shared/presentation.js'

test('old visual configs acquire blue defaults, six copy slots and independent display options', () => {
  const legacy = normalize({ identity: '林同学', theme: 'light' })
  assert.equal(legacy.theme, 'light')
  assert.equal(legacy.welcomeTemplate, '欢迎回来，{name}')
  assert.equal(legacy.steps.length, 6)
  assert.equal(DEFAULTS.theme, 'dark')
  assert.equal(DEFAULTS.accent, '#4d6bfe')
  legacy.steps[0].zh = '另一份配置'
  legacy.show.name = false
  assert.equal(normalize({}).steps[0].zh, '需要访问许可')
  assert.equal(normalize({}).show.name, true)
  assert.equal(Object.hasOwn(legacy, 'auth'), false)
})

test('partial patches preserve other saved copy and visibility while rejecting playback overrides', () => {
  const first = normalize({ show: { level: false }, steps: [{ zh: '请授权', action: 'auto' }] })
  const next = normalize(mergePresentation(first, { show: { id: false }, steps: [{ log: '等待 {name}' }, { action: 'auto', hold: 0 }], auth: { enabled: true } }))
  assert.equal(next.steps[0].zh, '请授权')
  assert.equal(next.steps[0].log, '等待 {name}')
  assert.equal(next.show.level, false)
  assert.equal(next.show.id, false)
  assert.equal(next.show.name, true)
  assert.equal(Object.hasOwn(next.steps[0], 'action'), false)
  assert.equal(Object.hasOwn(next.steps[1], 'hold'), false)
  assert.equal(Object.hasOwn(next, 'auth'), false)
  assert.equal(next.steps.length, 6)
  assert.deepEqual(normalize(mergePresentation(first, null)), first)
})

test('templates render names, literal identifiers, access levels and real session fingerprints', () => {
  const config = normalize({ identity: '林同学', identityId: '工号-0421', accessLevel: '5', show: { level: false } })
  assert.equal(formatCopy('欢迎回来，{name} / {id} / {level}', config), '欢迎回来，林同学 / 工号-0421 / 5')
  assert.equal(formatCopy(config.steps[5].logEn, config, { hash: 'A7F31C4E' }), 'IDENTITY VERIFIED · SESSION A7F31C4E')
  assert.equal(formatCopy(config.steps[5].logEn, config), 'IDENTITY VERIFIED · SESSION --------')
  assert.deepEqual(identityRows(config).map(row => row[1]), ['林同学', '工号-0421'])
  assert.equal(formatCopy('{name}', { identity: '<img src=x onerror=alert(1)>' }), '<img src=x onerror=alert(1)>')
})

test('malformed presentation inputs fall back safely and cannot supply extra fields', () => {
  const config = normalizePresentation({ welcomeTemplate: { html: '<script>' }, show: { id: 'false', level: 'true', unknown: true }, steps: [null, { zh: 123, log: '长'.repeat(400), audio: 'remote' }] })
  assert.equal(config.welcomeTemplate, DEFAULTS.welcomeTemplate)
  assert.equal(config.show.id, false)
  assert.equal(config.show.level, true)
  assert.equal(Object.hasOwn(config.show, 'unknown'), false)
  assert.equal(config.steps[0].zh, '需要访问许可')
  assert.equal(config.steps[1].zh, '123')
  assert.equal(config.steps[1].log.length, 256)
  assert.equal(Object.hasOwn(config.steps[1], 'audio'), false)
  assert.equal(normalizePresentation({ steps: [] }).steps.length, 6)
})
