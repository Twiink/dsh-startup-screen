import { el } from './dom.js'

export function typeIn(host, text, stagger, mode) {
  host.textContent = ''
  var frag = document.createDocumentFragment()
  var slots = []
  var n = 0
  for (var i = 0; i < text.length; i++) {
    var ch = text.charAt(i)
    if (ch === ' ') {
      frag.appendChild(document.createTextNode('\u00a0'))
      continue
    }
    var decode = mode === 'decode'
    /* 分隔圆点单独着色：整句有一个强调锚，读起来不再是平均的一排字。 */
    var s = el('span', ch === '·' ? 'dsu-ch dsu-sep' : 'dsu-ch', decode ? glyphFor(ch) : ch)
    s.style.transitionDelay = Math.round(n * stagger) + 'ms'
    if (decode) slots.push({ node: s, text: ch, delay: Math.round(n * stagger) })
    frag.appendChild(s)
    n++
  }
  host.appendChild(frag)
  return slots
}

/* 全角片假名（1em 宽）+ 半角 hex —— 两组都和目标字同宽 */
var GLYPH_WIDE = '\u30a2\u30a4\u30a6\u30a8\u30aa\u30ab\u30ad\u30af\u30b1\u30b3' +
  '\u30b5\u30b7\u30b9\u30bb\u30bd\u30bf\u30c1\u30c4\u30c6\u30c8\u30ca\u30cb\u30cc\u30cd\u30ce'
var GLYPH_NARROW = '0123456789ABCDEF'
/** 目标字是不是全角（CJK / 全角标点）—— 决定用哪一组替身字形 */
function glyphFor(ch) {
  var wide = ch.charCodeAt(0) > 0x2e7f
  var pool = wide ? GLYPH_WIDE : GLYPH_NARROW
  return pool.charAt(Math.floor(Math.random() * pool.length))
}

/* 解码调度：所有字共用一个 55ms 的 interval，而不是每个字一个 timer
   （一句中文 8 个字 + 一行英文字幕 20 多个字符，逐字开 timer 会很难看）。
   每个字在自己的入场延迟之后再多抖 100–280ms 才锁定。 */
var decodeTimer = null
var decodePending = []
var DECODE_TICK = 55

export function startDecode(slots) {
  stopDecode()
  if (!slots || !slots.length) return
  decodePending = []
  for (var i = 0; i < slots.length; i++) {
    var s = slots[i]
    decodePending.push({
      node: s.node, text: s.text,
      lockAt: s.delay + 100 + Math.random() * 180
    })
  }
  var t0 = Date.now()
  decodeTimer = setInterval(function () {
    var now = Date.now() - t0
    var rest = []
    for (var j = 0; j < decodePending.length; j++) {
      var d = decodePending[j]
      if (now >= d.lockAt) d.node.textContent = d.text
      else { d.node.textContent = glyphFor(d.text); rest.push(d) }
    }
    decodePending = rest
    if (!decodePending.length) stopDecode()
  }, DECODE_TICK)
}

/** 停掉解码并把所有还没锁定的字强制锁成真字（跳过 / 揭幕时必须调） */
export function stopDecode() {
  if (decodeTimer) { clearInterval(decodeTimer); decodeTimer = null }
  for (var i = 0; i < decodePending.length; i++) {
    decodePending[i].node.textContent = decodePending[i].text
  }
  decodePending = []
}
