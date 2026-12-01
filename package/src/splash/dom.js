import { WHALE_PATH } from '../shared/whale.js'

export function el(tag, cls, text) {
  var n = document.createElement(tag)
  if (cls) n.className = cls
  if (text != null) n.textContent = text
  return n
}

/* 每个 svgWhale 实例都要一个独立的渐变 id，否则同页多个 SVG 会互相引用错 */
var metalSeq = 0

export function svgWhale(cls) {
  var ns = 'http://www.w3.org/2000/svg'
  var svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('viewBox', '0 0 50 50')
  svg.setAttribute('aria-hidden', 'true')
  if (cls) svg.setAttribute('class', cls)

  /* 金属感靠「实心底 + 一层白/黑渐变高光」叠出来，**不能**把整个形状调半透明。
     第一版用 stop-opacity 给 currentColor 做深浅，实机截图证明那是"图标褪色"：
     浅色主题下深色形状被调淡就是发灰、无神，完全不像金属。
     所以：本体路径保持 currentColor 实心，再叠一条同形状的渐变层做镜面反光。 */
  var gid = 'dsu-metal-' + (++metalSeq)
  var defs = document.createElementNS(ns, 'defs')
  var lg = document.createElementNS(ns, 'linearGradient')
  lg.setAttribute('id', gid)
  lg.setAttribute('x1', '0.10'); lg.setAttribute('y1', '0')
  lg.setAttribute('x2', '0.62'); lg.setAttribute('y2', '1')
  var stops = [
    [0, '#ffffff', '0.24'],      /* 左上打高光（0.4 在浅色主题下太抢，会盖掉剪影） */
    [0.40, '#ffffff', '0'],
    [0.62, '#000000', '0'],
    [1, '#000000', '0.20']       /* 右下压阴影 */
  ]
  for (var i = 0; i < stops.length; i++) {
    var st = document.createElementNS(ns, 'stop')
    st.setAttribute('offset', String(stops[i][0]))
    st.setAttribute('stop-color', stops[i][1])
    st.setAttribute('stop-opacity', stops[i][2])
    lg.appendChild(st)
  }
  defs.appendChild(lg)
  svg.appendChild(defs)

  var p = document.createElementNS(ns, 'path')
  p.setAttribute('d', WHALE_PATH)
  p.setAttribute('fill-rule', 'nonzero')
  svg.appendChild(p)   /* 实心底：颜色由 CSS 的 fill: currentColor 继承 */

  var shine = document.createElementNS(ns, 'path')
  shine.setAttribute('d', WHALE_PATH)
  shine.setAttribute('fill-rule', 'nonzero')
  shine.style.fill = 'url(#' + gid + ')'
  svg.appendChild(shine)
  return svg
}

/** 逐字写入。两种模式：
 *   'fade'   —— 逐字淡入 + 上移（原行为，给底部小字日志用）
 *   'decode' —— 逐字"解码"：先落一个随机字形，再跳几帧锁定成真字。
 *               终端/AI 题材的经典语汇，也是"机械感"最省的来源。
 *  两种模式都靠 CSS 过渡收尾，解码结束后不需要再补动画。
 *
 *  替身字形**必须和目标字等宽**：作者当初刻意用不透明度而非截断，
 *  就是为了居中排版不左右抖动；用半角 hex 去替全角汉字会把这个优点丢掉。
 *  所以中文走全角片假名、拉丁走半角 hex。
 *  @returns 解码槽位数组（'fade' 模式返回空数组） */
