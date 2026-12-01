import { createAuthClient } from '../auth/client.js'

export function createAuthPanel(react) {
  const h = react.createElement
  return function AuthPanel() {
    const [api] = react.useState(() => createAuthClient(window.__DSH_STARTUP_BASE__ || '/dsh-startup'))
    const [status, setStatus] = react.useState(null)
    const [setup, setSetup] = react.useState(null)
    const [codes, setCodes] = react.useState(null)
    const [proof, setProof] = react.useState('')
    const [recovery, setRecovery] = react.useState(false)
    const [busy, setBusy] = react.useState(false)
    const [error, setError] = react.useState('')
    const [notice, setNotice] = react.useState('')
    async function load() {
      const result = await api.status()
      if (result.supported !== true) throw new Error('此环境没有可用的启动验证接口。')
      setStatus(result)
      return result
    }
    react.useEffect(() => { load().catch(() => setError('Host 验证接口不可用，当前环境无法配置启动解锁。')) }, [])
    const payload = () => ({ [recovery ? 'recoveryCode' : 'code']: proof })
    async function run(operation) {
      if (busy) return
      setBusy(true); setError(''); setNotice('')
      try { await operation() }
      catch (e) { setError((e.message || '操作失败，请重试。') + (e.retryAfter ? `（${e.retryAfter} 秒后重试）` : '')) }
      finally { setBusy(false) }
    }
    const clear = () => { setSetup(null); setCodes(null); setProof(''); setRecovery(false) }
    const begin = () => run(async () => { await load(); const result = await api.post('setup', payload()); setSetup(result); setCodes(null); setProof(''); setRecovery(false) })
    const confirm = (event) => {
      event.preventDefault()
      run(async () => {
        const result = await api.post('confirm', { setupId: setup.setupId, code: proof })
        setCodes(result.recoveryCodes); setProof('')
      })
    }
    const activate = () => run(async () => {
      const result = await api.post('confirm', { setupId: setup.setupId, saved: true })
      await window.__DSH_STARTUP_GATE__?.updateSession(result.session)
      clear(); await load(); setNotice('启动解锁已启用。当前标签页会话已验证。')
    })
    const disable = () => run(async () => {
      await api.post('disable', payload())
      clear(); await load(); await window.__DSH_STARTUP_GATE__?.refresh()
      setNotice('启动解锁已关闭，验证器绑定及恢复码已移除。')
    })
    const regenerate = () => run(async () => {
      const result = await api.post('recovery', payload())
      setCodes(result.recoveryCodes); setProof(''); await load()
      setNotice('旧恢复码已失效，请保存下方的新恢复码。')
    })
    const codeList = codes ? h('div', { className: '__ss_recovery', role: 'group', 'aria-label': '一次性恢复码' },
      h('p', null, '这些恢复码仅展示这一次，每个只能使用一次。请保存到你的密码管理器。'),
      h('div', { className: '__ss_recoveryCodes' }, ...codes.map((code) => h('code', { key: code }, code))),
      h('button', { className: '__ss_btn __ss_btnPrimary', type: 'button', disabled: busy, onClick: setup ? activate : () => setCodes(null) }, setup ? '已保存恢复码，启用解锁' : '已保存恢复码')
    ) : null
    const proofInput = h('div', { className: '__ss_field' },
      h('label', { htmlFor: 'startup-settings-auth-code', className: '__ss_label' }, recovery && !setup ? '一次性恢复码' : '接入授权码'),
      h('input', { id: 'startup-settings-auth-code', className: '__ss_input __ss_inputMono', type: 'text', name: recovery && !setup ? 'recoveryCode' : 'code', inputMode: recovery && !setup ? 'text' : 'numeric', autoComplete: recovery && !setup ? 'off' : 'one-time-code', required: true, pattern: recovery && !setup ? '[A-Fa-f0-9\\s-]+' : '[0-9]{6}', maxLength: recovery && !setup ? 64 : 6, minLength: recovery && !setup ? 1 : 6, value: proof, spellCheck: false, autoCapitalize: 'none', onChange: (e) => setProof(e.target.value) }),
      !setup ? h('button', { className: '__ss_btn', type: 'button', disabled: busy, onClick: () => { setProof(''); setRecovery(!recovery) } }, recovery ? '使用接入授权码' : '使用恢复码') : null
    )
    return h('section', { className: '__ss_group', 'aria-labelledby': 'startup-auth-heading' },
      h('h3', { id: 'startup-auth-heading', className: '__ss_groupTitle' }, '启动解锁'),
      h('p', { className: '__ss_hint' }, '默认关闭。启用后在第 2 步身份资料确认中输入手机验证器的接入授权码，通过后继续其余步骤；同一标签页刷新无需重新验证。'),
      status ? h('p', { className: '__ss_status' }, status.enabled ? `已启用 · 剩余恢复码 ${status.recoveryRemaining} 个` : '未启用') : null,
      setup && !codes ? h('div', { className: '__ss_pairing' },
        h('p', null, '用手机验证器扫描二维码，或手动添加下方密钥。'),
        h('img', { className: '__ss_qr', src: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(setup.qr), alt: '用于绑定手机验证器的二维码' }),
        h('label', { htmlFor: 'startup-setup-secret' }, '手动配对密钥'),
        h('input', { id: 'startup-setup-secret', className: '__ss_input __ss_inputMono', value: setup.secret, readOnly: true, autoComplete: 'off', spellCheck: false }),
        h('p', { className: '__ss_hint' }, '绑定在 10 分钟后过期。旧绑定会保持有效，直到新绑定完成。'),
        h('form', { onSubmit: confirm }, proofInput,
          h('button', { className: '__ss_btn __ss_btnPrimary', type: 'submit', disabled: busy }, '确认验证码'),
          h('button', { className: '__ss_btn', type: 'button', disabled: busy, onClick: clear }, '取消绑定'))
      ) : null,
      codeList,
      !setup && !codes && status ? status.enabled ? h('div', null,
        h('p', { className: '__ss_hint' }, '关闭、换绑及更新恢复码前，请输入一个尚未使用的验证码或恢复码。'),
        proofInput,
        h('div', { className: '__ss_actions' },
          h('button', { className: '__ss_btn', type: 'button', disabled: busy || !proof, onClick: disable }, '关闭并解除绑定'),
          h('button', { className: '__ss_btn', type: 'button', disabled: busy || !proof, onClick: begin }, '更换验证器'),
          h('button', { className: '__ss_btn', type: 'button', disabled: busy || !proof, onClick: regenerate }, '重新生成恢复码'))
      ) : h('button', { className: '__ss_btn __ss_btnPrimary', type: 'button', disabled: busy, onClick: begin }, '启用接入授权码') : null,
      error ? h('p', { className: '__ss_err', role: 'alert' }, error) : null,
      notice ? h('p', { className: '__ss_ok', role: 'status' }, notice) : null
    )
  }
}
