import { DEFAULTS } from '../shared/defaults.js'
window.__DSH_STARTUP_PREVIEW__ = true
window.__DSH_STARTUP_SCRIPT_URL__ = '../lib/splash.js'
window.__DSH_STARTUP_ASSET_URL__ = '../lib/assets'
window.__DSH_STARTUP__ = { ...DEFAULTS, mode: 'always', sound: false, voice: false, bgm: false }
document.documentElement.classList.add('dsu-lock')
