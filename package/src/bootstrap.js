import { getGate } from './auth/gate.js'

const data = document.getElementById('dsh-startup-data')
if (data) {
  try {
    const payload = JSON.parse(data.textContent)
    window.__DSH_STARTUP__ = payload.config
    window.__DSH_STARTUP_VERSION__ = payload.version
    window.__DSH_STARTUP_BOOT__ = 'index'
    window.__DSH_STARTUP_BASE__ = payload.base
    const config = payload.config
    const gate = getGate(config)
    const root = document.getElementById('dsh-startup-root')
    function release() {
      if (!gate.isUnlocked()) return
      root?.remove()
      document.documentElement.classList.remove('dsu-lock')
      gate.releasePage()
    }
    let shown = !config.enabled
    try {
      if (config.mode === 'session' && sessionStorage.getItem('dsh-startup-screen:shown') === '1') shown = true
      if (config.mode === 'daily' && localStorage.getItem('dsh-startup-screen:day') === new Date().toISOString().slice(0, 10)) shown = true
    } catch { /* Storage unavailable: play the animation. */ }
    window.__DSH_STARTUP_NO_ANIMATION__ = shown
    if (shown && gate.isUnlocked()) { window.__DSH_STARTUP_SKIP__ = true; release() }
    else {
      document.documentElement.classList.add('dsu-lock')
      gate.lockPage()
      gate.initialize()
      setTimeout(() => {
        if (!document.getElementById('dsh-startup-root')?.classList.contains('dsu-boot')) return
        window.__DSH_STARTUP_FAILED__ = true
        if (gate.isUnlocked()) release()
        else gate.ensure().then(release)
      }, 9000)
    }
  } catch { /* Static retry form remains visible if bootstrap data is damaged. */ }
}
