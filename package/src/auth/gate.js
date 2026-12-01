import template from './verification.html'
import { createAuthClient, saveSession } from './client.js'
import { DEFAULTS } from '../shared/defaults.js'
import { normalizePresentation, formatCopy, identityRows } from '../shared/presentation.js'

/** The gate outlives animation replays. Verification comes from the selected server. */
export function getGate(config = {}, external = null) {
  if (window.__DSH_STARTUP_GATE__) { window.__DSH_STARTUP_GATE__.configure(config); return window.__DSH_STARTUP_GATE__ }
  let display = { ...DEFAULTS, ...config, ...normalizePresentation(config) }
  const api = createAuthClient(window.__DSH_STARTUP_BASE__ || '/dsh-startup')
  const preview = window.location?.protocol === 'file:' && window.__DSH_STARTUP_PREVIEW__ === true
  let state = external ? { enabled: true } : config.auth || { enabled: false }
  let unlocked = !state.enabled && !state.error
  let dialog, form, input, message, submit, recovery, retry
  let waiting, resolveWaiting, initializing
  let recoveryMode = false
  let busy = false
  let cooldown = 0
  let cooldownTimer
  const inertElements = new Map()
  let observer

  function isUnlocked() { return !state.enabled && !state.error || unlocked }
  function lockPage() {
    if (!document.body) return
    function capture() {
      for (const element of Array.from(document.body.children)) {
        if (preview && element.dataset?.startupControls === 'true') continue
        if (element.id === 'dsh-startup-root' || element.id === 'dsh-startup-auth' || /^(SCRIPT|LINK|STYLE)$/.test(element.tagName)) continue
        if (!inertElements.has(element)) { inertElements.set(element, element.inert); element.inert = true }
      }
    }
    capture()
    if (!observer && typeof MutationObserver !== 'undefined') { observer = new MutationObserver(capture); observer.observe(document.body, { childList: true }) }
  }
  function releasePage() {
    observer?.disconnect(); observer = null
    for (const [element, inert] of inertElements) element.inert = inert
    inertElements.clear()
  }
  // Replays hide the prompt without granting access or completing verification.
  // The shared wait and cooldown remain active for the next identity stage.
  function hidePrompt() {
    if (dialog?.open) { if (dialog.close) dialog.close(); else dialog.removeAttribute('open') }
    if (input) input.value = ''
    document.getElementById('dsh-startup-root')?.classList.remove('dsu-auth-stage')
  }
  function close() {
    if (cooldownTimer) clearInterval(cooldownTimer)
    hidePrompt()
    if (resolveWaiting) { const done = resolveWaiting; resolveWaiting = null; waiting = null; done() }
  }
  function configure(next) {
    display = { ...display, ...next, ...normalizePresentation({ ...display, ...next }) }
    if (dialog) applyCopy()
  }
  function applyCopy() {
    dialog.dataset.theme = display.theme === 'dark' ? 'dark' : 'light'
    const inline = dialog.classList.contains('dsu-auth-inline')
    dialog.querySelector('label').textContent = recoveryMode ? '一次性恢复码' : display.otpLabel
    dialog.querySelector('#dsu-auth-description').textContent = recoveryMode ? '输入绑定时保存的恢复码，每个只能使用一次。' : inline ? formatCopy(display.otpHint, display) : '输入手机验证器中的六位接入授权码。'
    recovery.textContent = recoveryMode ? '使用接入授权码' : display.recoveryLabel
    submit.textContent = display.otpButton
    const card = dialog.querySelector('.dsu-auth-identity')
    card.textContent = ''
    const rows = external ? [['身份状态', '等待验证']] : identityRows(display)
    card.hidden = !inline || rows.length === 0
    if (inline) for (const [label, value] of rows) {
      const row = document.createElement('div'), caption = document.createElement('span'), text = document.createElement('b')
      caption.textContent = label; text.textContent = value; row.appendChild(caption); row.appendChild(text); card.appendChild(row)
    }
  }
  function errorText(error) { return error?.message || '无法连接验证服务，请重试。' }
  async function refresh() {
    if (preview) {
      const enabled = !!window.__DSH_STARTUP__?.auth?.enabled
      if (enabled && !state.enabled) unlocked = false
      state = { enabled, supported: true, unlocked }
      if (!state.enabled) unlocked = true
      return state
    }
    try {
      state = await api.status()
      unlocked = state.unlocked === true
      if (isUnlocked()) close()
      return state
    } catch (error) {
      state = { ...state, enabled: true, error: errorText(error) }
      unlocked = false
      if (message) { message.textContent = state.error; retry.hidden = false }
      throw error
    }
  }
  function mount() {
    if (dialog) return
    const container = document.createElement('div')
    container.innerHTML = template
    dialog = container.firstElementChild
    dialog.dataset.theme = config.theme === 'dark' ? 'dark' : 'light'
    dialog.lang = 'zh-CN'
    document.body.appendChild(dialog)
    form = dialog.querySelector('form')
    input = dialog.querySelector('input')
    message = dialog.querySelector('[role="status"]')
    submit = dialog.querySelector('[type="submit"]')
    recovery = dialog.querySelector('.dsu-auth-recovery')
    retry = dialog.querySelector('.dsu-auth-retry')
    if (external) {
      form.action = external.action
      recovery.hidden = true
    }
    dialog.addEventListener('cancel', (event) => event.preventDefault())
    input.addEventListener('input', () => { input.removeAttribute('aria-invalid'); if (!busy && !cooldown) message.textContent = '' })
    recovery.addEventListener('click', () => {
      recoveryMode = !recoveryMode
      input.value = ''
      input.name = recoveryMode ? 'recoveryCode' : 'code'
      input.inputMode = recoveryMode ? 'text' : 'numeric'
      input.maxLength = recoveryMode ? 64 : 6
      input.minLength = recoveryMode ? 1 : 6
      input.pattern = recoveryMode ? '[A-Fa-f0-9\\s-]+' : '[0-9]{6}'
      input.autocomplete = recoveryMode ? 'off' : 'one-time-code'
      applyCopy()
      message.textContent = ''
      input.removeAttribute('aria-invalid')
      input.focus()
    })
    retry.addEventListener('click', async () => {
      retry.disabled = true
      try { await refresh(); if (isUnlocked()) close(); else { message.textContent = '连接已恢复，请输入验证码。'; retry.hidden = true } }
      catch (error) { message.textContent = errorText(error) }
      finally { retry.disabled = false }
    })
    form.addEventListener('submit', async (event) => {
      event.preventDefault()
      if (busy || cooldown || !form.reportValidity()) return
      busy = true; submit.disabled = true; message.textContent = '正在验证…'
      try {
        if (external) {
          await external.verify(input.value)
          unlocked = true
        } else if (preview) {
          if (input.value !== '000000') throw new Error('离线演示请输入 000000。')
          unlocked = true
        } else {
          if (state.error || !state.csrf) await refresh()
          if (!isUnlocked()) {
            const result = await api.post('verify', { [recoveryMode ? 'recoveryCode' : 'code']: input.value })
            unlocked = result.unlocked === true
          }
        }
        if (isUnlocked()) close()
      } catch (error) {
        input.setAttribute('aria-invalid', 'true')
        message.textContent = errorText(error)
        if (error.retryAfter) {
          cooldown = Math.max(1, error.retryAfter)
          cooldownTimer = setInterval(() => {
            cooldown--
            message.textContent = cooldown ? `请 ${cooldown} 秒后重试。` : '可以重新输入验证码。'
            if (!cooldown) { clearInterval(cooldownTimer); submit.disabled = false }
          }, 1000)
        }
        if (state.error) retry.hidden = false
        input.focus()
      } finally { busy = false; submit.disabled = cooldown > 0 }
    })
    applyCopy()
  }
  function initialize() {
    if (external) return Promise.resolve(state)
    if (!initializing) initializing = state.enabled || state.error ? refresh().catch(() => state) : Promise.resolve(state)
    return initializing
  }
  async function ensure(options = {}) {
    await initialize()
    if (isUnlocked()) return
    lockPage()
    mount()
    const root = document.getElementById('dsh-startup-root')
    const inline = options.identityStage === true && root?.dataset.stage === '2'
    dialog.classList.toggle('dsu-auth-inline', inline)
    root?.classList.toggle('dsu-auth-stage', inline)
    applyCopy()
    if (!waiting) waiting = new Promise((resolve) => { resolveWaiting = resolve })
    if (!dialog.open) { if (dialog.showModal) dialog.showModal(); else { dialog.setAttribute('open', ''); dialog.setAttribute('role', 'dialog'); dialog.setAttribute('aria-modal', 'true') } }
    if (state.error) { message.textContent = state.error; retry.hidden = false }
    if (preview) message.textContent = '离线模拟：请输入 000000，不会绑定验证器。'
    input.focus()
    return waiting
  }
  const gate = { initialize, ensure, hidePrompt, refresh, configure, isUnlocked, lockPage, releasePage, updateSession(session) { saveSession(session); initializing = null; return refresh() } }
  window.__DSH_STARTUP_GATE__ = gate
  return gate
}
