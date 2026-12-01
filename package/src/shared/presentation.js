/** Editable copy only. Playback order, actions and verification never come from user copy. */
export const STEP_COPY = [
  { zh: '需要访问许可', en: 'ACCESS PERMISSION REQUIRED', log: '等待用户授权…', logEn: 'AWAITING OPERATOR CONSENT', btnZh: '授予访问权限', btnEn: 'GRANT ACCESS' },
  { zh: '身份资料确认', en: 'IDENTITY VERIFICATION', log: '核对身份资料…', logEn: 'MATCHING OPERATOR RECORD', btnZh: '确认身份', btnEn: 'CONFIRM IDENTITY' },
  { zh: '接入序列启动', en: 'ACCESS SEQUENCE INITIATED', log: '粒子阵列就绪，正在建立会话通道…', logEn: 'PARTICLE ARRAY READY' },
  { zh: '开始读取权限', en: 'PERMISSION READ STARTED', log: '开始读取权限，索引工作区与会话…', logEn: 'READING PERMISSION SET' },
  { zh: '读取完毕 · 核验通过', en: 'READ COMPLETE · VERIFIED', log: '读取完毕，核验通过，权限已授予', logEn: 'PERMISSION AUTHORIZED' },
  { log: '身份验证完成，会话已建立', logEn: 'IDENTITY VERIFIED · SESSION {session}' }
]

export const PRESENTATION = {
  welcomeTemplate: '欢迎回来，{name}',
  welcomeEyebrow: 'WELCOME BACK',
  welcomeMark: 'D E E P S E E K  ·  H A R N E S S',
  identityLine: '· ID CONFIRMED : {id}',
  nameLabel: '身份名称', idLabel: '身份编号', levelLabel: '权限等级',
  skipLabel: '跳过动画 ▸', actionHint: '按 Enter / Space，或点击按钮继续',
  otpLabel: '接入授权码', otpHint: '通过验证后继续第 3 步；跳过动画不会跳过验证',
  otpButton: '验证并继续', recoveryLabel: '使用恢复码'
}
export const DISPLAY = { name: true, id: true, level: true, brand: true, metadata: true, selfCheck: true, english: true, footer: true }
export const COPY_FIELDS = { zh: '中文标题', en: '英文副标题', log: '底部中文说明', logEn: '底部英文说明', btnZh: '确认按钮中文', btnEn: '确认按钮英文' }
const object = value => value && typeof value === 'object' && !Array.isArray(value) ? value : {}
const text = (value, fallback, limit = 128) => typeof value === 'string' || typeof value === 'number' ? String(value).slice(0, limit) : fallback
const bool = value => value === true || value === 'true' || value === 1 || value === '1'

export function normalizePresentation(input = {}) {
  const src = object(input), out = {}
  for (const [key, fallback] of Object.entries(PRESENTATION)) out[key] = text(src[key], fallback)
  for (const key of ['skipLabel', 'otpLabel', 'otpButton', 'recoveryLabel']) if (!out[key].trim()) out[key] = PRESENTATION[key]
  const show = object(src.show)
  out.show = Object.fromEntries(Object.entries(DISPLAY).map(([key, fallback]) => [key, show[key] == null ? fallback : bool(show[key])]))
  out.steps = STEP_COPY.map((step, index) => {
    const value = object(src.steps?.[index])
    return Object.fromEntries(Object.entries(step).map(([key, fallback]) => [key, text(value[key], fallback, key.startsWith('log') ? 256 : 128)]))
  })
  return out
}

export function formatCopy(value, config, facts = {}) {
  const values = { name: config.identity, id: config.identityId, level: config.accessLevel, session: facts.hash || '--------' }
  return String(value ?? '').replace(/\{(name|id|level|session)\}/g, (_, key) => String(values[key] ?? ''))
}

export function identityRows(config) {
  return [
    [config.nameLabel, config.identity, 'name'],
    [config.idLabel, config.identityId, 'id'],
    [config.levelLabel, config.accessLevel, 'level']
  ].filter(row => config.show[row[2]])
}

export function mergePresentation(current, patch = {}) {
  const src = object(patch)
  return { ...current, ...src, show: { ...current.show, ...object(src.show) },
    steps: STEP_COPY.map((_, index) => ({ ...current.steps?.[index], ...object(src.steps?.[index]) })) }
}
