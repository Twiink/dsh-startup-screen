import { startSplash } from '../splash/entry.js'
import { ASSET_BASE, JSON_HEADER, PRESENTATION_PATH, VERIFY_PATH } from './contract.js'

const entry = document.querySelector('.gate-access')
const form = entry.querySelector('form')
const returnPath = form.elements.namedItem('return').value
let destination
let presentation

async function requestJson(path, options, timeout) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)
  try {
    const response = await fetch(path, {
      credentials: 'same-origin',
      cache: 'no-store',
      redirect: 'error',
      referrerPolicy: 'strict-origin',
      signal: controller.signal,
      ...options,
      headers: { Accept: 'application/json', ...options.headers }
    })
    return { response, data: await response.json() }
  } finally {
    clearTimeout(timer)
  }
}

async function readPresentation() {
  try {
    const { response, data } = await requestJson(PRESENTATION_PATH, {}, 2500)
    return response.ok && data?.ok === true && data.config && data.facts ? data : null
  } catch { return null }
}

async function verify(code) {
  let result
  try {
    result = await requestJson(VERIFY_PATH, {
      method: 'POST',
      headers: { [JSON_HEADER]: '1' },
      body: new URLSearchParams({ code, return: returnPath })
    }, 10_000)
  } catch {
    throw new Error('无法连接验证服务，请重试。')
  }
  const { response, data } = result
  if (!response.ok || data?.ok !== true) {
    const message = response.status === 401 ? '接入授权码无效或已过期，请重试。'
      : response.status === 429 ? '尝试次数过多，请稍后再试。'
        : '验证暂时不可用，请重试。'
    throw new Error(message)
  }
  const target = data.redirectTo
  if (typeof target !== 'string' || !target.startsWith('/') || target.startsWith('//')) {
    throw new Error('无法进入 Harness，请重试。')
  }
  const url = new URL(target, location.origin)
  if (url.origin !== location.origin) throw new Error('无法进入 Harness，请重试。')
  destination = url
  presentation = await readPresentation()
}

function handoff() {
  if (!destination) {
    location.replace('/access?' + new URLSearchParams({ basic: '1', return: returnPath }))
    return
  }
  if (destination.pathname === location.pathname && destination.search === location.search) {
    // The gateway boot flag is a fragment. Fetch the authenticated document even on the same URL.
    history.replaceState(null, '', destination)
    location.reload()
  } else {
    location.replace(destination)
  }
}

function hasSplashStyles() {
  try { return document.getElementById('startup-splash-style')?.sheet?.cssRules.length > 0 }
  catch { return false }
}

// With JS or the main stylesheet unavailable, the HTML form still posts to the gateway.
if (hasSplashStyles()) {
  try {
    entry.hidden = true
    window.__DSH_STARTUP_ASSET_URL__ = ASSET_BASE + '/asset'
    startSplash({
      config: {
        identity: '', identityId: '', accessLevel: '',
        identityLine: '', welcomeTemplate: '欢迎回来',
        sound: false, voice: false, bgm: false,
        show: { name: false, id: false, level: false, metadata: false, selfCheck: false }
      },
      verification: { action: VERIFY_PATH, verify, getPresentation: () => presentation },
      onComplete: handoff,
      onFailure: handoff
    })
  } catch { handoff() }
}
