import { StartupAuth, AuthError } from './auth.js'
import { DEFAULTS } from '../shared/defaults.js'
import { mergePresentation } from '../shared/presentation.js'
import { DSH_HOME, CONFIG_FILE, readConfig, writeConfig } from './config.js'
import { factsCache, collectFacts } from './facts.js'
import { PRESENTATION_PATH } from '../gateway/contract.js'
/* ============================================================================
 * dsh-startup-screen — Host 半侧
 * ----------------------------------------------------------------------------
 * 做三件事：
 *   1) 在 index.html 里注入「启动界面」：首屏兜底黑幕 + 关键 CSS + 配置 + 运行时
 *   2) 提供静态资源、动画配置和独立的启动验证接口
 *   3) 把配置持久化到 ~/.dsh/dsh-startup.json（设置页经 /dsh-startup/config 读写）
 *
 * 说明：配置刻意不走 settings 命名空间，而是自带一份 JSON + 自带设置面板
 * （与 dsh-meme 同款做法），这样不受 dsh-settings 版本变更影响。
 * ========================================================================== */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const NS = 'dsh-startup-screen'
const ROUTE_BASE = '/dsh-startup'

/** 插件版本：读自己的 package.json，避免源码与版本号两处各写一份。
    读不到就退回占位符（设置页会显示它，不会显示 undefined）。 */
const PLUGIN_VERSION = (() => {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(PACKAGE_ROOT, 'package.json'), 'utf8'))
    const v = String(pkg.version || '').trim()
    return v || '0.0.0'
  } catch (err) {
    return '0.0.0'
  }
})()

/** 静态文件按 mtime 缓存，改完插件刷新页面即生效。 */
function makeReader(rel) {
  let cache = null
  return function read() {
    const file = path.join(PACKAGE_ROOT, rel)
    try {
      const st = fs.statSync(file)
      if (!cache || cache.mtimeMs !== st.mtimeMs) {
        cache = { mtimeMs: st.mtimeMs, text: fs.readFileSync(file, 'utf8') }
      }
      return cache.text
    } catch (err) {
      return ''
    }
  }
}

const readSplashCss = makeReader('lib/splash.css')
const readSplashJs = makeReader('lib/splash.js')
const readBootstrapJs = makeReader('lib/bootstrap.js')
const readCriticalCss = makeReader('lib/critical.css')
const readSettingsCss = makeReader('lib/settings.css')

/** 内联脚本里绝对不能出现 `</script>`。 */
function safeJson(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, '')
}

const name = NS
const inject = ['webServer', 'connection']

/**
 * 取得 HTTP 载体服务。
 *
 * web profile 与桌面端（DeepSeek Harness Desktop）都会挂 `@deepseek-ai/dsh-web-app`，
 * 其中 `webserver` 这一行提供 `webServer`；但 Electron 也可能改成 `file://` + IPC
 * 直接下发前端（`dsh-host-webserver` 的文档注释就写着 "Electron uses file:// plus
 * IPC instead"）。那种情况下没有 webServer，本插件不该把一颗 fiber 炸掉 ——
 * 交给客户端半侧自举（`lib/client.js` 的 selfBoot）。
 */
function resolveWebServer(ctx) {
  try {
    const viaGet = typeof ctx.get === 'function' ? ctx.get('webServer') : undefined
    if (viaGet) return viaGet
  } catch (err) { /* 取不到就当没有 */ }
  return ctx.webServer
}

function hasRoutes(server) {
  return !!server && typeof server.register === 'function' && typeof server.tapIndex === 'function'
}

/* ============================================================================
 * 真实事实采集（批次 3）
 * ----------------------------------------------------------------------------
 * 启动动画里那些"读出来"的内容，原来全是装饰。这里从宿主 ctx 采真实事实，
 * 交给浏览器半侧显示：profile 名、DSH 版本、模型、插件数、沙箱模式、工作区、
 * 会话数，外加一个由这些算出来的短指纹（首尾呼应用）。
 *
 * 服务可达性已在隔离实例中实测：
 *   profileContext.name / .cwd / .startedBundles
 *   sandboxPolicy.defaultMode
 *   agentDefaultModel.currentSelection() -> { provider, model }
 *   pluginManager.listBundles()          -> [{ name, version, ... }]
 *   pluginInventory.list()               -> { entries: [{ fiberPhase, enabled }] }
 *   sessions.list()                      -> 会话数组
 * ⚠ approval.effectivePolicy() 在 apply() 阶段会抛（读 .seq 时上下文未就绪），
 *   所以不用它；权限展示走 sandboxPolicy。
 * 取不到的项一律留 null，浏览器半侧显示 "—"，绝不抛给宿主。
 * ========================================================================== */

function apply(ctx) {
  try { collectFacts(ctx) } catch (e) { /* 采事实失败绝不影响插件 */ }
  const disposers = []
  const webServer = resolveWebServer(ctx)

  /** 没有可注册路由的 HTTP 载体：桌面端若走 IPC 下发前端就是这种形态。
      什么都不注册（plugin 仍然 APPLIED，不报错），页面由客户端半侧自举。 */
  if (!hasRoutes(webServer)) {
    try {
      ctx.logger?.warn?.(
        '[' + NS + '] 当前 profile 没有可用的 webServer（桌面端可能用 file:// + IPC 下发前端）；' +
        'Host 半侧跳过路由与首屏注入，改由浏览器半侧自举启动界面。'
      )
    } catch (err) { /* 日志失败不影响加载 */ }
    return
  }

  const rainyun = process.env.DSH_STARTUP_MODE === 'rainyun'
  let profile = 'default'
  try { profile = ctx.get?.('profileContext')?.name || ctx.profileContext?.name || profile } catch {}
  const auth = rainyun ? null : new StartupAuth({ home: DSH_HOME, profile })
  let authSummary = { supported: true, enabled: true, error: '正在读取解锁设置。' }
  if (auth) auth.summary().then((value) => { authSummary = value })
  const publicConfig = async (config = readConfig()) => auth
    ? { ...config, auth: authSummary = await auth.summary() }
    : { ...config, entryMode: 'rainyun' }

  /** 浏览器信任栅栏：自定义路由必须过一遍，否则可被任意网页读写。 */
  function rejected(req, res, strict = false) {
    try {
      const conn = (typeof ctx.get === 'function' ? ctx.get('connection') : undefined) || ctx.connection
      if (!conn || typeof conn.requestRejection !== 'function') {
        if (strict) { res.statusCode = 503; res.end(); return true }
        return false
      }
      const code = conn.requestRejection(req)
      if (code === undefined || code === null || code === false) return false
      res.statusCode = typeof code === 'number' ? code : 403
      res.end()
      return true
    } catch (err) {
      if (strict) { res.statusCode = 503; res.end(); return true }
      return false
    }
  }

  function registerRoute(route, strict = false) {
    const inner = route && route.handler
    const wrapped = Object.assign({}, route, {
      handler: async (req, res) => {
        if (rejected(req, res, strict)) return
        return inner(req, res)
      }
    })
    return webServer.register(wrapped)
  }

  function sendJson(res, code, payload) {
    const body = Buffer.from(JSON.stringify(payload), 'utf8')
    res.writeHead(code, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Length': String(body.length)
    })
    res.end(body)
  }

  function readBody(req, limit = 64 * 1024) {
    return new Promise((resolve) => {
      let size = 0
      const chunks = []
      req.on('data', (c) => {
        size += c.length
        if (size > limit) {
          req.destroy()
          resolve('')
          return
        }
        chunks.push(c)
      })
      req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
      req.on('error', () => resolve(''))
    })
  }

  function sendText(res, type, text) {
    const body = Buffer.from(text, 'utf8')
    res.writeHead(200, {
      'Content-Type': type,
      'Cache-Control': 'no-store',
      'Content-Length': String(body.length)
    })
    res.end(body)
  }

  disposers.push(registerRoute({
    kind: 'exact',
    path: ROUTE_BASE + '/splash.css',
    handler: (req, res) => sendText(res, 'text/css; charset=utf-8', readSplashCss())
  }))

  disposers.push(registerRoute({
    kind: 'exact',
    path: ROUTE_BASE + '/splash.js',
    handler: (req, res) => sendText(res, 'application/javascript; charset=utf-8', readSplashJs())
  }))

  for (const [name, type, reader] of [
    ['bootstrap.js', 'application/javascript; charset=utf-8', readBootstrapJs],
    ['critical.css', 'text/css; charset=utf-8', readCriticalCss],
    ['settings.css', 'text/css; charset=utf-8', readSettingsCss]
  ]) disposers.push(registerRoute({ kind: 'exact', path: ROUTE_BASE + '/' + name, handler: (req, res) => sendText(res, type, reader()) }))

  if (auth) disposers.push(registerRoute({
    kind: 'prefix', path: ROUTE_BASE + '/auth/',
    handler: async (req, res) => {
      const action = (req.url || '').split('?')[0].split('/').pop()
      try {
        if (action === 'status' && req.method === 'GET') {
          sendJson(res, 200, { ok: true, ...await auth.status(req.headers?.['x-startup-session']) }); return
        }
        if (!['setup', 'confirm', 'verify', 'disable', 'recovery'].includes(action)) throw new AuthError(404, '接口不存在。')
        if (req.method !== 'POST') throw new AuthError(405, '请使用 POST 请求。')
        const conn = (typeof ctx.get === 'function' ? ctx.get('connection') : undefined) || ctx.connection
        if (!conn || typeof conn.requestRejection !== 'function') throw new AuthError(503, '宿主连接信任服务不可用。')
        if (req.headers?.['x-startup-csrf'] !== auth.csrf || !/^application\/json(?:;|$)/i.test(req.headers?.['content-type'] || '')) throw new AuthError(403, '请求来源校验失败，请刷新后重试。')
        let payload
        try { payload = JSON.parse(await readBody(req, 8192)) } catch { throw new AuthError(400, '请求格式无效。') }
        if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new AuthError(400, '请求格式无效。')
        const result = await auth.operate(action, payload)
        authSummary = await auth.summary()
        sendJson(res, 200, { ok: true, ...result })
      } catch (error) {
        if (error.retryAfter) res.setHeader?.('Retry-After', String(error.retryAfter))
        sendJson(res, error.status || 500, { ok: false, error: error instanceof AuthError ? error.message : '启动验证服务异常，请重试。', ...(error.retryAfter ? { retryAfter: error.retryAfter } : {}) })
      }
    }
  }, true))

  /* 音频素材：从用户提供的音轨里抠出来的音效（选项/确认音）。
     只读、白名单、不含子路径 —— 杜绝目录穿越。素材缺失时浏览器会自动回落到合成音。 */
  disposers.push(registerRoute({
    kind: 'prefix',
    path: ROUTE_BASE + '/asset',
    handler: (req, res) => {
      const name = path.basename(decodeURIComponent((req.url || '').split('?')[0]))
      if (!/^[a-z0-9._-]+\.mp3$/i.test(name) || name.includes('..')) {
        res.writeHead(404); res.end(); return
      }
      const file = path.join(PACKAGE_ROOT, 'lib', 'assets', name)
      let bytes
      try { bytes = fs.readFileSync(file) } catch (err) {
        res.writeHead(404); res.end(); return
      }
      res.writeHead(200, {
        'Content-Type': 'audio/mpeg',
        'Cache-Control': 'public, max-age=86400',
        'Content-Length': String(bytes.length)
      })
      res.end(bytes)
    }
  }))

  disposers.push(registerRoute({
    kind: 'exact',
    path: ROUTE_BASE + '/config',
    handler: async (req, res) => {
      const method = (req.method || 'GET').toUpperCase()
      if (method === 'GET') {
        sendJson(res, 200, { ok: true, version: PLUGIN_VERSION, config: await publicConfig(), defaults: DEFAULTS, file: CONFIG_FILE })
        return
      }
      if (method !== 'POST') {
        sendJson(res, 405, { ok: false, error: 'method not allowed' })
        return
      }
      const text = await readBody(req)
      let payload = {}
      try {
        payload = text ? JSON.parse(text) : {}
      } catch (err) {
        sendJson(res, 400, { ok: false, error: 'invalid json' })
        return
      }
      try {
        if (payload && payload.action === 'reset') {
          const cfgNow = writeConfig(DEFAULTS)
          sendJson(res, 200, { ok: true, version: PLUGIN_VERSION, config: await publicConfig(cfgNow), defaults: DEFAULTS })
          return
        }
        const current = readConfig()
        const patch = payload && typeof payload.patch === 'object' && payload.patch ? payload.patch : payload
        const cfgNow = writeConfig(mergePresentation(current, patch))
        sendJson(res, 200, { ok: true, version: PLUGIN_VERSION, config: await publicConfig(cfgNow), defaults: DEFAULTS })
      } catch (err) {
        sendJson(res, 500, { ok: false, error: String((err && err.message) || err) })
      }
    }
  }, rainyun))

  if (rainyun) disposers.push(registerRoute({
    kind: 'exact',
    path: PRESENTATION_PATH,
    handler(req, res) {
      if (req.method !== 'GET') { sendJson(res, 405, { ok: false }); return }
      sendJson(res, 200, { ok: true, config: readConfig(), facts: factsCache.value || {} })
    }
  }, true))

  disposers.push(webServer.tapIndex((html) => {
    if (rainyun) {
      const marker = '<meta name="dsh-startup-mode" content="rainyun">'
      if (!html || html.includes(marker)) return html
      return html.includes('</head>') ? html.replace('</head>', marker + '</head>') : marker + html
    }
    if (!html || html.includes('id="dsh-startup-data"')) return html
    /* 用户配置 + 真实事实。facts 挂在同一个载荷下（浏览器半侧读 C.facts），
       但**不**进用户配置文件：index.js 的 normalize() 只遍历 DEFAULTS 的键，
       写盘时会被自然丢弃，所以不会污染 ~/.dsh/dsh-startup.json。 */
    const cfg = { ...readConfig(), auth: authSummary, facts: factsCache.value || { ready: false } }
    const head =
      '<link id="dsh-startup-critical" rel="stylesheet" href="dsh-startup/critical.css">' +
      '<link rel="stylesheet" href="dsh-startup/splash.css">'
    const body =
      '<div id="dsh-startup-root" class="dsu-root dsu-boot"><form class="dsu-emergency" method="get"><p>正在加载启动界面。若长时间未响应，请重新加载。</p><button type="submit">重新加载</button></form></div>' +
      '<script id="dsh-startup-data" type="application/json">' + safeJson({ config: cfg, version: PLUGIN_VERSION, base: 'dsh-startup' }) + '</script>' +
      '<script src="dsh-startup/bootstrap.js"></script>' +
      '<script defer src="dsh-startup/splash.js"></script>'
    let out = html
    if (out.includes('</head>')) out = out.replace('</head>', head + '</head>')
    else out = head + out
    if (/<body\b[^>]*>/i.test(out)) out = out.replace(/<body\b[^>]*>/i, (tag) => tag + body)
    else if (out.includes('</body>')) out = out.replace('</body>', body + '</body>')
    else out += body
    return out
  }))

  ctx.effect(() => () => {
    auth?.dispose()
    for (const dispose of disposers) {
      try { dispose() } catch (err) { /* noop */ }
    }
  })
}

/* 导出形状对齐 DSH 内部插件（如 dsh-host-open-in-app）：
   只给具名 name / inject / apply。
   两点刻意不做：
   1) 不导出 default —— cordis-plugin-loader 的 unwrapExports 是
      `exports.default ?? exports`，一旦有 default 就只认 default，
      两边都写反而多一个"改一处忘一处"的坑；
   2) 不导出 Config —— Cordis 约定 Config 是 schemastery schema，
      我这份只是普通默认值对象，当 schema 用会炸。本插件也不吃 profile 配置。 */
export { apply, inject, name }
