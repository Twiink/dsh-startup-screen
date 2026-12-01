import { createPanel } from './panel.js'
import { selfBootEntry } from './self-boot.js'
export function createPlugin(react) {
  const base = window.__DSH_STARTUP_BASE__ || '/dsh-startup'
  const API = base + '/config'
  if (!document.querySelector('link[data-plugin-css="dsh-startup-screen"]')) {
    const link = document.createElement('link')
    link.rel = 'stylesheet'; link.href = base + '/settings.css'; link.dataset.pluginCss = 'dsh-startup-screen'
    document.head.appendChild(link)
  }
  const Panel = createPanel(react, API, () => selfBootEntry(API, { manual: true }))
  const h = react.createElement
  const inject = ['slots']
  function apply(ctx) {
    selfBootEntry(API)
    ctx.slots.inject('settings.section', function () {
      return ctx.slots.register(
        { name: 'settings.section', id: 'startup-screen', order: 26, label: '启动动画' },
        function () { return h(Panel, {}) }
      )
    })
  }
  return { apply, inject }
}
