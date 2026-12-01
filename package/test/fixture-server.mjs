// Isolated HTTP host double. Never installs or starts DeepSeek Harness.
import http from 'node:http'
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { createRainyunFixture, tabScript } from './rainyun-fixture.mjs'

const home = await fs.mkdtemp(path.join(os.tmpdir(), 'startup-browser-fixture-'))
process.env.DSH_HOME = home
const root = fileURLToPath(new URL('..', import.meta.url))
let clock = Date.now()
Date.now = () => clock
const { apply } = await import('../lib/index.js')
const routes = new Map()
let tap, dispose, rainyun
const ctx = {
  webServer: {
    register(route) { routes.set(route.path, route); return () => routes.delete(route.path) },
    tapIndex(fn) { tap = fn; return () => {} }
  },
  get(name) {
    if (name === 'connection') return { requestRejection(req) { return req.headers['x-test-reject'] ? 403 : undefined } }
    if (name === 'profileContext') return { name: 'fixture', cwd: 'fixture' }
  },
  effect(fn) { dispose = fn() }
}
const baseConfig = { enabled: true, mode: 'session', speed: 3, sound: false, voice: false, bgm: false, requireInteraction: true }
async function reset({ rainyunMode, ...config } = {}) {
  dispose?.()
  routes.clear()
  rainyun = rainyunMode ? createRainyunFixture() : undefined
  if (rainyun) process.env.DSH_STARTUP_MODE = 'rainyun'
  else delete process.env.DSH_STARTUP_MODE
  await fs.rm(path.join(home, 'credentials'), { recursive: true, force: true })
  await fs.writeFile(path.join(home, 'dsh-startup.json'), JSON.stringify({ ...baseConfig, ...config }))
  apply(ctx)
  await new Promise((resolve) => setTimeout(resolve, 30))
}
await reset()
const settingsBundle = await build({ absWorkingDir: root, stdin: { contents: `import * as React from 'react'; import { createRoot } from 'react-dom/client';
window.__ModuleLoader__ = { load(entry) { const plugin = entry.factory((name) => { if (name === 'react') return React; throw new Error(name) }); plugin.apply({ slots: { inject(name, fn) { fn() }, register(options, render) { createRoot(document.getElementById('root')).render(render()); } } }); } };
`, resolveDir: root }, bundle: true, format: 'iife', write: false })
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://127.0.0.1')
    if (url.pathname === '/__test/reset' && req.method === 'POST') {
      const chunks = []; for await (const chunk of req) chunks.push(chunk)
      await reset(JSON.parse(Buffer.concat(chunks).toString() || '{}'))
      res.end('{}'); return
    }
    if (url.pathname === '/__test/tick') { clock += 30_000; res.end(JSON.stringify({ now: clock })); return }
    if (url.pathname === '/__test/now') { res.end(JSON.stringify({ now: clock })); return }
    if (rainyun && await rainyun.handle(req, res, url)) return
    if (url.pathname === '/__test/tab.js' && rainyun) { res.setHeader('Content-Type', 'application/javascript'); res.end(tabScript); return }
    if (url.pathname === '/__test/settings.js') { res.setHeader('Content-Type', 'application/javascript'); res.end(settingsBundle.outputFiles[0].text); return }
    if (url.pathname === '/api/sessions' && rainyun) { res.setHeader('Content-Type', 'application/json'); res.end('[]'); return }
    if (url.pathname === '/' || url.pathname === '/prefix/') {
      const settings = url.searchParams.has('settings') ? '<script src="/__test/settings.js"></script><script src="/dsh-startup/client.js"></script>' : ''
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      const guard = rainyun ? '<script defer src="/__test/tab.js"></script>' : ''
      res.end(tap('<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' + guard + '</head><body><main id="root"><h1>DeepSeek Harness 测试宿主</h1><button id="app-button">应用按钮</button></main>' + settings + '</body></html>'))
      return
    }
    const pathname = url.pathname.replace(/^\/prefix\//, '/')
    req.url = pathname + url.search
    const route = [...routes.values()].find((r) => r.kind === 'exact' ? pathname === r.path : pathname.startsWith(r.path))
    if (route) { await route.handler(req, res); return }
    const match = /^\/dsh-startup\/(client\.js)$/.exec(pathname)
    if (match) { res.setHeader('Content-Type', 'application/javascript'); res.end(await fs.readFile(path.join(root, 'lib', match[1]))); return }
    res.writeHead(404); res.end()
  } catch { res.writeHead(500); res.end('fixture error') }
})
server.on('upgrade', (req, socket) => { if (rainyun) rainyun.upgrade(req, socket); else socket.destroy() })
server.listen(41237, '127.0.0.1')
async function stop() { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); dispose?.(); await fs.rm(home, { recursive: true, force: true }); process.exit(0) }
process.on('SIGTERM', stop)
process.on('SIGINT', stop)
