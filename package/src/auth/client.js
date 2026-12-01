export const SESSION_KEY = 'dsh-startup-screen:unlock'

export function saveSession(session) {
  try { if (session) window.sessionStorage.setItem(SESSION_KEY, session); else window.sessionStorage.removeItem(SESSION_KEY) } catch { /* This page can still be unlocked when storage is unavailable. */ }
}

export function createAuthClient(base = '/dsh-startup') {
  let csrf = ''
  async function request(action, payload) {
    let session = ''
    try { session = window.sessionStorage.getItem(SESSION_KEY) || '' } catch { /* No persisted session. */ }
    let response
    try { response = await fetch(base + '/auth/' + action, {
      method: payload === undefined ? 'GET' : 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { Accept: 'application/json', ...(payload === undefined ? {} : { 'Content-Type': 'application/json', 'X-Startup-CSRF': csrf }), ...(session ? { 'X-Startup-Session': session } : {}) },
      ...(payload === undefined ? {} : { body: JSON.stringify(payload) })
    }) } catch { throw new Error('无法连接启动验证服务，请检查连接后重试。') }
    let result
    try { result = await response.json() } catch { throw new Error('启动验证服务未返回有效响应，请重新连接。') }
    if (!response.ok || result.ok !== true) {
      const error = new Error(result.error || '无法完成验证，请重试。')
      error.retryAfter = result.retryAfter
      throw error
    }
    if (result.csrf) csrf = result.csrf
    if (result.session) saveSession(result.session)
    return result
  }
  return { status: () => request('status'), post: (action, payload) => request(action, payload) }
}
