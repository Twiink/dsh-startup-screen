import { randomUUID } from 'node:crypto'
import { createGatewayStartup, startupReturnPath } from '../lib/gateway.js'

// Synthetic gate sessions and a fixture-only authorization code.
export const fixtureCode = '835271'
const origin = 'http://127.0.0.1:41237'
const boot = '__dsh_gate_boot'
export const tabScript = `(() => {
  if (location.hash === '#${boot}') {
    sessionStorage.setItem('fixture-tab', '1')
    history.replaceState(null, '', location.pathname + location.search)
  } else if (!sessionStorage.getItem('fixture-tab')) {
    location.replace('/access')
  }
})()`

export function createRainyunFixture() {
  const startup = createGatewayStartup({ origin })
  const sessions = new Map()
  let failures = 0

  function authorized(req) {
    const cookies = Object.fromEntries((req.headers.cookie || '').split('; ').map(cookie => cookie.split('=')))
    return !!cookies.fixture_gate && sessions.get(cookies.fixture_gate) === cookies.fixture_dsh
  }

  async function verify(req, res) {
    const animated = startup.wantsJson(req)
    if (animated && !startup.acceptsJson(req)) { startup.sendResult(res, 403, { ok: false }); return }
    const chunks = []
    for await (const chunk of req) chunks.push(chunk)
    const params = new URLSearchParams(Buffer.concat(chunks).toString())
    if (failures >= 3 || params.get('code') !== fixtureCode) {
      const status = ++failures >= 3 ? 429 : 401
      if (animated) startup.sendResult(res, status, { ok: false })
      else { res.writeHead(status); res.end('Fixture code rejected') }
      return
    }
    const gateId = randomUUID()
    const dshId = randomUUID()
    sessions.set(gateId, dshId)
    const cookies = [`fixture_gate=${gateId}; HttpOnly; SameSite=Lax; Path=/`, `fixture_dsh=${dshId}; HttpOnly; SameSite=Lax; Path=/`]
    const redirectTo = startupReturnPath(params.get('return')) + '#' + boot
    if (animated) startup.sendResult(res, 200, { ok: true, redirectTo }, cookies)
    else { res.writeHead(303, { 'Set-Cookie': cookies, Location: redirectTo }); res.end() }
  }

  async function handle(req, res, url) {
    if (await startup.serveAsset(req, res, url.pathname)) return true
    if (url.pathname === '/access/verify' && req.method === 'POST') {
      await verify(req, res)
      return true
    }
    if (url.pathname === '/access' && req.method === 'GET') {
      if (url.searchParams.get('basic') === '1') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
        res.end('<form method="post" action="/access/verify"><label>接入授权码<input name="code"></label><button>验证并继续</button></form>')
      } else startup.sendPage(res, url.searchParams.get('return'))
      return true
    }
    if (authorized(req)) return false
    if (req.method === 'GET' && (url.pathname === '/' || req.headers.accept?.includes('text/html')) && !req.headers.accept?.includes('application/json')) {
      startup.sendPage(res, url.pathname + url.search)
    } else { res.writeHead(401); res.end('Authentication required') }
    return true
  }

  function upgrade(req, socket) {
    socket.end(authorized(req) ? 'HTTP/1.1 501 Not Implemented\r\nConnection: close\r\n\r\n'
      : 'HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n')
  }
  return { handle, upgrade }
}
