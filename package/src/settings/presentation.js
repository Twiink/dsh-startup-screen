import { createControls } from './controls.js'
import { STEP_COPY, COPY_FIELDS, formatCopy, normalizePresentation } from '../shared/presentation.js'

export function createPresentationControls(react) {
  const h = react.createElement, { Field, TextInput, Check } = createControls(react)
  return function PresentationControls({ draft, set }) {
    const config = { ...draft, ...normalizePresentation(draft) }
    const field = (key, label, hint) => h(Field, { key, label, hint }, h(TextInput, {
      value: config[key], maxLength: 128, onChange: value => set(key, value)
    }))
    const visibility = [
      ['name', '身份卡显示名称'], ['id', '显示身份编号与左上身份行'], ['level', '身份卡显示权限等级'],
      ['brand', '显示品牌块'], ['metadata', '显示版本、时钟与模型信息'], ['selfCheck', '显示右侧自检面板'],
      ['english', '显示英文副标题'], ['footer', '显示页脚']
    ]
    return h(react.Fragment, null,
      h('section', { className: '__ss_group', 'aria-label': '欢迎语设置' },
        h('h3', { className: '__ss_groupTitle' }, '欢迎语'),
        field('welcomeTemplate', '欢迎语模板', '支持 {name}、{id}、{level}，分别代表身份名称、编号和权限等级。'),
        h('p', { className: '__ss_welcomeSample', role: 'status' }, formatCopy(config.welcomeTemplate, config)),
        field('welcomeEyebrow', '欢迎页英文标题'), field('welcomeMark', '欢迎页标识小字'),
        field('identityLine', '左上身份行模板', '同样支持 {name}、{id}、{level}。')
      ),
      h('section', { className: '__ss_group', 'aria-label': '显示项目' },
        h('h3', { className: '__ss_groupTitle' }, '显示项目'),
        ...visibility.map(([key, label]) => h(Check, { key, label, checked: config.show[key], onChange: value => set('show', { ...config.show, [key]: value }) }))
      ),
      h('section', { className: '__ss_group', 'aria-label': '六步流程文案' },
        h('h3', { className: '__ss_groupTitle' }, '六步流程文案'),
        h('p', { className: '__ss_hint' }, '修改标题、按钮与说明，流程仍按原来的六步运行。支持身份变量；终幕英文说明也支持会话指纹 {session}。'),
        ...STEP_COPY.map((step, index) => h('details', { key: index, className: '__ss_stepCopy' },
          h('summary', null, `${String(index + 1).padStart(2, '0')} / 06 · ${index === 5 ? '欢迎访问' : step.zh}`),
          ...Object.keys(step).map(key => h(Field, { key, label: `第 ${index + 1} 步 · ${COPY_FIELDS[key]}` }, h(TextInput, {
            value: config.steps[index][key], maxLength: key.startsWith('log') ? 256 : 128,
            onChange: value => set('steps', config.steps.map((copy, i) => i === index ? { ...copy, [key]: value } : copy))
          })))
        ))
      ),
      h('section', { className: '__ss_group', 'aria-label': '公共文案' },
        h('h3', { className: '__ss_groupTitle' }, '公共文案'),
        field('nameLabel', '身份名称标签'), field('idLabel', '身份编号标签'), field('levelLabel', '权限等级标签'),
        field('actionHint', '交互提示'),
        draft.entryMode !== 'rainyun' && [
          field('otpLabel', '授权码标签'), field('otpButton', '验证按钮文案'),
          field('recoveryLabel', '恢复码入口文案'), field('otpHint', '授权码提示')
        ]
      )
    )
  }
}
