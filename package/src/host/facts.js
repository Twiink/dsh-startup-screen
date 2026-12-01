/** FNV-1a → 8 位十六进制短指纹。只用于显示"同一台机器每次一致"，不是安全用途。 */
function shortHash(text) {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h.toString(16).toUpperCase().padStart(8, '0')
}

export const factsCache = { value: null, started: false }

/**
 * 异步采集一次真实事实并写入缓存；幂等，重复调用返回同一个对象。
 * 结果对象在采集过程中逐步填充（ready 置真表示采完），
 * 所以 tapIndex 无论何时读到都不会是 undefined。
 */
export function collectFacts(ctx) {
  if (factsCache.started) return factsCache.value
  factsCache.started = true
  const facts = { ready: false }
  factsCache.value = facts

  const get = (n) => { try { return typeof ctx.get === 'function' ? ctx.get(n) : undefined } catch (e) { return undefined } }

  ;(async () => {
    try {
      const pc = get('profileContext') || {}
      facts.profile = pc.name ? String(pc.name).toUpperCase() : null
      facts.workspace = pc.cwd ? String(pc.cwd).split(/[\\/]/).filter(Boolean).pop() : null
      facts.bundleCount = Array.isArray(pc.startedBundles) ? pc.startedBundles.length : null
    } catch (e) { /* noop */ }

    try {
      const sp = get('sandboxPolicy')
      let mode = sp && sp.defaultMode
      if (!mode && sp && typeof sp.resolve === 'function') {
        const r = sp.resolve()
        mode = r && r.mode
      }
      facts.sandbox = mode ? String(mode) : null
    } catch (e) { /* noop */ }

    try {
      const md = get('agentDefaultModel')
      if (md && typeof md.currentSelection === 'function') {
        const sel = await md.currentSelection()
        facts.model = sel && sel.model ? String(sel.model) : null
      }
    } catch (e) { /* noop */ }

    try {
      const pm = get('pluginManager')
      if (pm && typeof pm.listBundles === 'function') {
        const list = await pm.listBundles()
        if (Array.isArray(list) && list.length) {
          facts.bundleCount = list.length
          const base = list.find((b) => b && /dsh-base$/.test(String(b.name || '')))
          const core = base || list[0]
          if (core && core.version) facts.version = String(core.version).replace(/^v/, '')
        }
      }
    } catch (e) { /* noop */ }

    try {
      const inv = get('pluginInventory')
      if (inv && typeof inv.list === 'function') {
        const r = await inv.list()
        const entries = r && Array.isArray(r.entries) ? r.entries : (Array.isArray(r) ? r : [])
        if (entries.length) {
          facts.plugins = entries.length
          facts.activePlugins = entries.filter((e) => e && e.fiberPhase === 'active').length
        }
      }
    } catch (e) { /* noop */ }

    try {
      const s = get('sessions')
      if (s && typeof s.list === 'function') {
        const r = await s.list()
        if (Array.isArray(r)) facts.sessions = r.length
      }
    } catch (e) { /* noop */ }

    /* 指纹只取"这台机器上稳定"的项；会话数会变，不参与，
       否则每次开机指纹都不同，首尾呼应就失去意义。 */
    facts.hash = shortHash([
      facts.profile, facts.version, facts.model, facts.sandbox,
      facts.plugins, facts.bundleCount, facts.workspace
    ].map((x) => (x === null || x === undefined) ? '-' : String(x)).join('|'))
    facts.ready = true
  })().catch(() => { facts.ready = true })

  return facts
}
