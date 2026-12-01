import { el, svgWhale } from './dom.js'
import ambientTemplate from './templates/ambient.html'
import introTemplate from './templates/intro.html'
import archiveTemplate from './templates/archive.html'
import welcomeTemplate from './templates/welcome.html'
import interactionTemplate from './templates/interaction.html'
import chromeTemplate from './templates/chrome.html'
import { formatCopy } from '../shared/presentation.js'

export function createView(C, F, STEPS, factText) {
  /* ── DOM 搭建 ─────────────────────────────────────────────────────────── */
  var ROOT_ID = 'dsh-startup-root'
  var root = document.getElementById(ROOT_ID)
  if (!root) {
    root = el('div')
    root.id = ROOT_ID
    root.className = 'dsu-root'
    document.body.appendChild(root)
  }
  root.setAttribute('lang', 'zh-CN')
  root.setAttribute('aria-label', '启动界面')

  var ui = {}
  var clockTimer = null
  var html = ambientTemplate + introTemplate + archiveTemplate + welcomeTemplate + interactionTemplate + chromeTemplate

  root.innerHTML = html

  function q(sel) { return root.querySelector(sel) }
  ui.plate = q('.dsu-plate')
  ui.watermark = q('.dsu-watermark')
  ui.black = q('.dsu-black')
  ui.blackInner = q('.dsu-black-inner')
  ui.sweep = q('.dsu-sweep')
  ui.wash = q('.dsu-wash')
  ui.sheen = q('.dsu-sheen')
  ui.flash = q('.dsu-flash')
  ui.bloom = q('.dsu-bloom')
  ui.streak = q('.dsu-streak')
  ui.tear = q('.dsu-tear')
  ui.vignette = q('.dsu-vignette')
  ui.brand = q('.dsu-brand')
  ui.center = q('.dsu-center')
  ui.brand1 = q('.dsu-brand-1')
  ui.brand2 = q('.dsu-brand-2')
  ui.brand3b = q('.dsu-brand-3 b')
  ui.brand3s = q('.dsu-brand-3 span')
  ui.stepcount = q('.dsu-stepcount')
  ui.status = q('.dsu-status')
  ui.statusZh = q('.dsu-status-zh')
  ui.caret = q('.dsu-caret')
  ui.subEn = q('.dsu-sub-en')
  ui.rule = q('.dsu-rule')
  ui.logo = q('.dsu-logo')
  ui.dots = q('.dsu-dots')
  ui.idline = q('.dsu-idline')
  ui.fact1 = q('.dsu-facts-1')
  ui.fact2 = q('.dsu-facts-2')
  ui.reticle = q('.dsu-reticle')
  ui.hex = q('.dsu-hex')
  ui.readout = q('.dsu-readout')
  ui.trace = q('.dsu-trace')
  ui.welcome = q('.dsu-welcome')
  ui.w1 = q('.dsu-w1')
  ui.w2 = q('.dsu-w2')
  ui.w3 = q('.dsu-w3')
  ui.w4 = q('.dsu-w4')
  ui.action = q('.dsu-action')
  ui.card = q('.dsu-card')
  ui.btn = q('.dsu-btn')
  ui.btnZh = q('.dsu-btn-zh')
  ui.btnEn = q('.dsu-btn-en')
  ui.hint = q('.dsu-hint')
  ui.foot = q('.dsu-foot')
  ui.footText = q('.dsu-foot span')
  ui.subZh = q('.dsu-sub-zh')
  ui.subEn2 = q('.dsu-sub-en2')
  ui.progress = q('.dsu-progress')
  ui.bar = q('.dsu-progress i')
  ui.frame = q('.dsu-frame')
  ui.scanline = q('.dsu-scanline')
  ui.slats = q('.dsu-slats')
  ui.voice = q('.dsu-voice')
  ui.meta = q('.dsu-meta')
  ui.meta1 = q('.dsu-meta-1')
  ui.meta2 = q('.dsu-meta-2')
  ui.atmo = q('.dsu-atmo')
  ui.field = q('.dsu-field')
  ui.beams = q('.dsu-beams')
  ui.floor = q('.dsu-floor')
  ui.checks = q('.dsu-checks')

  ui.action.hidden = true

  ;(function blackStage() {
    var inner = ui.blackInner
    var whale = svgWhale('dsu-whale')
    inner.appendChild(whale)
    inner.appendChild(el('div', 'dsu-black-zh', C.orgZh))
    var en = el('div', 'dsu-black-en', C.orgEn)
    inner.appendChild(en)
    inner.appendChild(el('div', 'dsu-black-sub', C.orgSub))
    ui.blackEn = en
  })()

  ;(function logoStage() {
    ui.logo.appendChild(svgWhale())
    ui.logo.appendChild(el('div', 'dsu-logolabel', 'D E E P S E E K'))
  })()

  ;(function welcomeLogo() {
    ui.w3.appendChild(svgWhale())
    ui.welcomeMark = el('span', 'dsu-w3label')
    ui.w3.appendChild(ui.welcomeMark)
  })()

  ;(function watermark() {
    var boxes = [
      [0.60, 0.02, 0.16, 0.96], [0.78, 0.02, 0.16, 0.96], [0.96, 0.02, 0.16, 0.96],
      [0.05, 0.02, 0.10, 0.5]
    ]
    for (var i = 0; i < boxes.length; i++) {
      var b = boxes[i]
      var depth = i < 1 ? ' dsu-wm-far' : i < 3 ? ' dsu-wm-mid' : ' dsu-wm-near'
      var n = el('div', 'dsu-wm' + depth)
      n.style.left = (b[0] * 100) + '%'
      n.style.top = (b[1] * 100) + '%'
      n.style.width = (b[2] * 100) + '%'
      n.style.height = (b[3] * 100) + '%'
      ui.watermark.appendChild(n)
    }
  })()

  /* 左侧六格阶段柱 + 品牌块下方的小字数据行 + 实时时钟 */
  ;(function slatsAndMeta() {
    for (var i = 0; i < STEPS.length + 1; i++) ui.slats.appendChild(el('i', 'dsu-slat'))
    ui.factModel = el('b')
    ui.factSandbox = el('b')
    ui.factBundles = el('b')
    ui.fact1.appendChild(el('span', null, '· MODEL : '))
    ui.fact1.appendChild(ui.factModel)
    ui.fact2.appendChild(el('span', null, '· SANDBOX : '))
    ui.fact2.appendChild(ui.factSandbox)
    ui.fact2.appendChild(el('span', null, ' · BUNDLES : '))
    ui.fact2.appendChild(ui.factBundles)
    paintClock()
    clockTimer = setInterval(paintClock, 1000)
  })()

  /* 右侧自检清单：五项全部来自 collectFacts() 的真事实。
     取不到的项由 factText() 写成 "—"，不补假值。 */
  /* 底部信号轨迹：一条由 facts.hash 决定相位的低频波形 + 一条循环扫描游标。
     它不是装饰，换机器/换 profile 波形会变，读起来像这台机器自己的信号。 */
  ;(function trace() {
    var ns = 'http://www.w3.org/2000/svg'
    var svg = document.createElementNS(ns, 'svg')
    svg.setAttribute('viewBox', '0 0 520 46')
    var base = document.createElementNS(ns, 'line')
    base.setAttribute('x1', '0'); base.setAttribute('y1', '23')
    base.setAttribute('x2', '520'); base.setAttribute('y2', '23')
    base.setAttribute('class', 'dsu-trace-base')
    svg.appendChild(base)
    for (var i = 0; i <= 20; i++) {
      var tick = document.createElementNS(ns, 'line')
      var tx = i * 26
      tick.setAttribute('x1', String(tx)); tick.setAttribute('y1', '19')
      tick.setAttribute('x2', String(tx)); tick.setAttribute('y2', '27')
      tick.setAttribute('class', 'dsu-trace-tick')
      svg.appendChild(tick)
    }
    var phase
    /* 1.6.0：波形不再是冻结的装饰，按相位缓慢推进。
       90ms 一跳足够顺，且比逐帧重算路径省得多；低频漂移不会抢中央读数。 */
    function tracePathAt(now) {
      var drift = now * 0.00034
      var d = 'M0 23'
      for (var x = 0; x <= 520; x += 8) {
        var env = Math.sin((x / 520) * Math.PI)
        var amp = (Math.sin(x * 0.035 + phase + drift) * 5 +
          Math.sin(x * 0.011 + phase * 1.7 - drift * 0.62) * 3) * env
        d += ' L' + x + ' ' + (23 + amp).toFixed(1)
      }
      return d
    }
    var path = document.createElementNS(ns, 'path')
    path.setAttribute('class', 'dsu-trace-line')
    svg.appendChild(path)
    var cursor = document.createElementNS(ns, 'line')
    cursor.setAttribute('x1', '0'); cursor.setAttribute('y1', '2')
    cursor.setAttribute('x2', '0'); cursor.setAttribute('y2', '44')
    cursor.setAttribute('class', 'dsu-trace-cursor')
    svg.appendChild(cursor)
    ui.trace.appendChild(svg)
    ui.tracePath = path
    ui.updateTrace = function () {
      var seed = String(F.hash || 'DSHBOOT')
      var hash = 2166136261
      for (var i = 0; i < seed.length; i++) hash = Math.imul(hash ^ seed.charCodeAt(i), 16777619) >>> 0
      phase = (hash % 628) / 100
      path.setAttribute('d', tracePathAt(0))
    }
    ui.traceTimer = setInterval(function () { path.setAttribute('d', tracePathAt(Date.now())) }, 90)
  })()

  ;(function checks() {
    var rows = { profile: 'PROFILE', bundleCount: 'BUNDLES', model: 'MODEL', sandbox: 'SANDBOX', sessions: 'SESSIONS' }
    var checksHead = el('div', 'dsu-checks-h', 'SELF-CHECK / ')
    checksHead.appendChild(el('span', 'dsu-live', 'LIVE'))
    ui.checks.appendChild(checksHead)
    ui.checkValues = {}
    for (var key in rows) {
      var row = el('div', 'dsu-check')
      ui.checkValues[key] = el('span', 'dsu-check-v')
      row.appendChild(el('span', 'dsu-check-k', rows[key]))
      row.appendChild(ui.checkValues[key])
      row.appendChild(el('i'))
      ui.checks.appendChild(row)
    }
  })()

  ;(function reticle() {
    var ns = 'http://www.w3.org/2000/svg'
    var svg = document.createElementNS(ns, 'svg')
    svg.setAttribute('viewBox', '0 0 400 400')
    function arc(cx, cy, r, a0, a1, cls, cap) {
      var rad = function (d) { return (d - 90) * Math.PI / 180 }
      var x0 = cx + r * Math.cos(rad(a0)), y0 = cy + r * Math.sin(rad(a0))
      var x1 = cx + r * Math.cos(rad(a1)), y1 = cy + r * Math.sin(rad(a1))
      var large = (a1 - a0) > 180 ? 1 : 0
      var p = document.createElementNS(ns, 'path')
      p.setAttribute('d', 'M' + x0.toFixed(2) + ' ' + y0.toFixed(2) +
        ' A' + r + ' ' + r + ' 0 ' + large + ' 1 ' + x1.toFixed(2) + ' ' + y1.toFixed(2))
      p.setAttribute('class', cls)
      if (cap) p.setAttribute('stroke-linecap', cap)
      return { node: p, x: x1, y: y1, x0: x0, y0: y0 }
    }
    var gA = document.createElementNS(ns, 'g')
    gA.setAttribute('class', 'dsu-ret-rot-a')
    /* 300° 弧，缺口留在正下方 6 点钟方向：底部字幕永远不会被压到，
       弧末端圆点落在 5 点钟位置，和原片一致。 */
    var a = arc(200, 200, 150, 215, 505, 'dsu-ring-a', 'round')
    gA.appendChild(a.node)
    var da = document.createElementNS(ns, 'circle')
    da.setAttribute('class', 'dsu-dot-a')
    da.setAttribute('cx', a.x.toFixed(2)); da.setAttribute('cy', a.y.toFixed(2)); da.setAttribute('r', '7')
    gA.appendChild(da)
    svg.appendChild(gA)

    var gB = document.createElementNS(ns, 'g')
    gB.setAttribute('class', 'dsu-ret-rot-b')
    var b = arc(200, 200, 104, 200, 490, 'dsu-ring-b', 'round')
    gB.appendChild(b.node)
    var db = document.createElementNS(ns, 'circle')
    db.setAttribute('class', 'dsu-dot-b')
    db.setAttribute('cx', b.x0.toFixed(2)); db.setAttribute('cy', b.y0.toFixed(2)); db.setAttribute('r', '4')
    gB.appendChild(db)
    svg.appendChild(gB)

    var gC = document.createElementNS(ns, 'g')
    var bl = arc(200, 200, 62, 118, 242, 'dsu-bracket', 'round')
    var br = arc(200, 200, 62, 298, 62, 'dsu-bracket', 'round')
    gC.appendChild(bl.node); gC.appendChild(br.node)
    svg.appendChild(gC)

    var pts = [[152, 132], [252, 268], [278, 150]]
    for (var i = 0; i < pts.length; i++) {
      var c = document.createElementNS(ns, 'circle')
      c.setAttribute('class', 'dsu-dot-o')
      c.setAttribute('cx', pts[i][0]); c.setAttribute('cy', pts[i][1]); c.setAttribute('r', '2.8')
      svg.appendChild(c)
    }

    /* 刻度环：48 格，落在外环内侧（r 132→141）。
       每格带一个递增的 animation-delay —— 准星出现时像仪表自检一样沿环逐格点亮，
       一圈约 1.5 秒，读完就停在暗态，不会一直闪。 */
    var gT = document.createElementNS(ns, 'g')
    gT.setAttribute('class', 'dsu-ret-ticks')
    var TICKS = 48
    for (var t = 0; t < TICKS; t++) {
      var deg = (t / TICKS) * 360 - 90
      var rad = deg * Math.PI / 180
      var long = t % 4 === 0
      var r0 = 133
      var r1 = long ? 143 : 138
      var line = document.createElementNS(ns, 'line')
      line.setAttribute('class', 'dsu-tick' + (long ? ' dsu-tick-major' : ''))
      line.setAttribute('x1', (200 + r0 * Math.cos(rad)).toFixed(2))
      line.setAttribute('y1', (200 + r0 * Math.sin(rad)).toFixed(2))
      line.setAttribute('x2', (200 + r1 * Math.cos(rad)).toFixed(2))
      line.setAttribute('y2', (200 + r1 * Math.sin(rad)).toFixed(2))
      line.style.animationDelay = Math.round(t * 32) + 'ms'
      gT.appendChild(line)
    }
    svg.appendChild(gT)

    /* 数据环：按 bundleCount 点亮对应格数（取不到就 12 格）。
       这一圈不是装饰，而是把"宿主真实装了哪些 bundle"变成可读刻度。 */
    var gD = document.createElementNS(ns, 'g')
    gD.setAttribute('class', 'dsu-ret-data')
    var DATA_TICKS = 40
    var ticks = []
    for (var d = 0; d < DATA_TICKS; d++) {
      var radD = ((d / DATA_TICKS) * 360 - 90) * Math.PI / 180
      var x = Math.cos(radD), y = Math.sin(radD)
      var lineD = document.createElementNS(ns, 'line')
      lineD.setAttribute('class', 'dsu-tick-data')
      lineD.setAttribute('x1', (200 + 112 * x).toFixed(2))
      lineD.setAttribute('y1', (200 + 112 * y).toFixed(2))
      lineD.style.animationDelay = Math.round(d * 26) + 'ms'
      gD.appendChild(lineD)
      ticks.push({ line: lineD, x, y })
    }
    ui.updateReticle = function () {
      var lit = Math.max(6, Math.min(DATA_TICKS, Number(F.bundleCount) || 12))
      ticks.forEach(function ({ line, x, y }, i) {
        var radius = i < lit ? 120 : 116
        line.classList.toggle('dsu-lit', i < lit)
        line.setAttribute('x2', (200 + radius * x).toFixed(2))
        line.setAttribute('y2', (200 + radius * y).toFixed(2))
      })
    }
    svg.appendChild(gD)

    /* 彗星弧：8% 周长的一段弧，绕环匀速扫过，给静态刻度一个"读取头" */
    var comet = document.createElementNS(ns, 'circle')
    comet.setAttribute('class', 'dsu-ret-comet')
    comet.setAttribute('cx', '200')
    comet.setAttribute('cy', '200')
    comet.setAttribute('r', '150')
    comet.setAttribute('pathLength', '100')
    comet.setAttribute('stroke-dasharray', '8 92')
    svg.appendChild(comet)

    /* 锁定冲击波：只在外环外扩，不穿过中央文字 */
    var ping = document.createElementNS(ns, 'circle')
    ping.setAttribute('class', 'dsu-ping')
    ping.setAttribute('cx', '200')
    ping.setAttribute('cy', '200')
    ping.setAttribute('r', '150')
    svg.appendChild(ping)

    ui.reticle.appendChild(svg)

    /* 雷达扫描扇区：conic 渐变 + 环形遮罩，只在中环那一圈扫。
       用 DOM 叠加层而不是 SVG 渐变 —— 角度渐变在 SVG 里要写 <foreignObject> 或大量小扇面，
       性价比太低。 */
    ui.reticleScan = el('div', 'dsu-ret-scan')
    ui.reticle.appendChild(ui.reticleScan)
  })()

  function paintClock() {
    var d = new Date()
    var pad = function (n) { return (n < 10 ? '0' : '') + n }
    ui.meta2.textContent = pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds())
  }


  function updateContent() {
    root.classList.toggle('dsu-dark', C.theme === 'dark')
    root.style.setProperty('--dsu-speed', String(C.speed))
    root.style.setProperty('--dsu-accent', C.accent)
    root.style.setProperty('--dsu-glitch-a', C.glitchA)
    root.style.setProperty('--dsu-glitch-b', C.glitchB)
    ui.brand1.textContent = C.brand1
    ui.brand2.textContent = C.brand2
    ui.brand3b.textContent = C.brand3a
    ui.brand3s.textContent = C.brand3b
    ui.footText.textContent = C.footer
    ui.w2.textContent = C.welcomeBox
    ui.w1.textContent = formatCopy(C.welcomeEyebrow, C, F)
    ui.welcomeMark.textContent = formatCopy(C.welcomeMark, C, F)
    ui.w4.textContent = formatCopy(C.welcomeTemplate, C, F)
    ui.idline.textContent = formatCopy(C.identityLine, C, F)
    ui.brand.hidden = !C.show.brand
    ui.idline.hidden = !C.show.id
    ui.fact1.hidden = ui.fact2.hidden = ui.meta.hidden = !C.show.metadata
    ui.checks.hidden = !C.show.selfCheck
    ui.foot.hidden = !C.show.footer
    ui.subEn.hidden = ui.subEn2.hidden = ui.btnEn.hidden = !C.show.english

    ui.meta1.textContent = 'REV ' + factText(F.version) + ' · ' + factText(F.profile) + ' PROFILE'
    ui.factModel.textContent = factText(F.model)
    ui.factSandbox.textContent = factText(F.sandbox)
    ui.factBundles.textContent = factText(F.bundleCount)
    for (var key in ui.checkValues) ui.checkValues[key].textContent = factText(F[key])
    ui.updateTrace()
    ui.updateReticle()
  }

  updateContent()
  return { root, ui, updateContent, dispose() {
    if (clockTimer) clearInterval(clockTimer)
    if (ui.traceTimer) { clearInterval(ui.traceTimer); ui.traceTimer = null }
  } }
}
