export function createField(C, F, ui) {
  var fieldHandle = null

  function stopField() {
    if (!fieldHandle) return
    fieldHandle.stop()
    fieldHandle = null
  }

  function startField() {
    stopField()
    var cv = ui.field
    if (!cv || typeof cv.getContext !== 'function') return
    var ctx = null
    try { ctx = cv.getContext('2d') } catch (e) { return }
    if (!ctx) return

    var reduced = false
    try {
      reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    } catch (e) { /* 老 WebView 没有 matchMedia，按正常动效处理 */ }

    var dpr = Math.min(1.75, Math.max(1, Number(window.devicePixelRatio) || 1))
    var W = 0
    var H = 0
    var raf = 0
    var frames = 0
    var startedAt = Date.now()
    function fieldNow() { return Math.max(0, Date.now() - startedAt) }
    var palette = C.theme === 'dark'
      ? { cool: '96,132,255', warm: '77,107,254', dim: '130,161,246' }
      : { cool: '61,95,210', warm: '77,107,254', dim: '70,97,148' }

    /* 同一台机器、同一份 facts，光场构图一致 —— 不是每次刷新都换一张随机壁纸。 */
    var state = 2166136261
    var seed = String(F.hash || 'DSHBOOT') + '|' + String(F.profile || '') + '|' + String(F.bundleCount || '')
    for (var k = 0; k < seed.length; k++) {
      state ^= seed.charCodeAt(k)
      state = Math.imul(state, 16777619) >>> 0
    }
    function rand() {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0
      return state / 4294967296
    }

    var motes = []
    var ribbons = []
    var columns = []

    function resize() {
      W = Math.max(1, Number(cv.clientWidth) || Number(cv.parentNode?.clientWidth) || Number(window.innerWidth) || 1600)
      H = Math.max(1, Number(cv.clientHeight) || Number(cv.parentNode?.clientHeight) || Number(window.innerHeight) || 1020)
      cv.width = Math.round(W * dpr)
      cv.height = Math.round(H * dpr)
      if (cv.style) {
        cv.style.width = '100%'
        cv.style.height = '100%'
      }
      if (typeof ctx.setTransform === 'function') ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      spawn()
    }

    function spawn() {
      motes.length = 0
      ribbons.length = 0
      columns.length = 0
      var count = Math.round(Math.min(150, Math.max(74, (W * H) / 13500)))
      for (var i = 0; i < count; i++) {
        motes.push({
          x: rand() * W,
          y: rand() * H,
          z: 0.24 + rand() * 0.76,
          r: 0.35 + rand() * 1.35,
          ax: 10 + rand() * 54,
          ay: 7 + rand() * 38,
          sp: 0.000025 + rand() * 0.000075,
          ph: rand() * Math.PI * 2,
          tw: 0.00028 + rand() * 0.00066,
          warm: rand() < 0.24
        })
      }
      for (var r = 0; r < 4; r++) {
        ribbons.push({
          y: 0.20 + r * 0.18 + rand() * 0.055,
          amp: 0.028 + rand() * 0.042,
          sp: 0.000022 + rand() * 0.000026,
          ph: rand() * Math.PI * 2,
          wide: 5 + rand() * 8,
          warm: r === 1
        })
      }
      for (var c = 0; c < 12; c++) {
        columns.push({
          side: c % 2,
          x: c < 6 ? (0.025 + rand() * 0.12) : (0.855 + rand() * 0.12),
          y: rand(),
          len: 24 + rand() * 86,
          sp: 0.000006 + rand() * 0.000012
        })
      }
    }

    function drawRibbon(r, now) {
      var drift = now * r.sp
      var x0 = -W * 0.12
      var x1 = W * 1.12
      var y0 = H * (r.y + Math.sin(drift + r.ph) * r.amp)
      var y1 = H * (r.y + Math.cos(drift * 0.82 + r.ph) * r.amp * 1.25)
      var c1 = H * (r.y + Math.sin(drift * 0.64 + r.ph) * r.amp * 2.1)
      var c2 = H * (r.y + Math.cos(drift * 0.57 + r.ph * 1.4) * r.amp * 2.4)
      var rgb = r.warm ? palette.warm : palette.cool
      var grad = ctx.createLinearGradient(0, 0, W, 0)
      grad.addColorStop(0, 'rgba(' + rgb + ',0)')
      grad.addColorStop(0.22, 'rgba(' + rgb + ',' + (C.theme === 'dark' ? 0.055 : 0.045) + ')')
      grad.addColorStop(0.50, 'rgba(' + rgb + ',' + (C.theme === 'dark' ? 0.14 : 0.085) + ')')
      grad.addColorStop(0.78, 'rgba(' + rgb + ',' + (C.theme === 'dark' ? 0.050 : 0.040) + ')')
      grad.addColorStop(1, 'rgba(' + rgb + ',0)')
      ctx.strokeStyle = grad
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(x0, y0)
      ctx.bezierCurveTo(W * 0.28, c1, W * 0.70, c2, x1, y1)
      ctx.lineWidth = r.wide
      ctx.globalAlpha = 0.16
      ctx.stroke()
      ctx.lineWidth = 0.75
      ctx.globalAlpha = 0.72
      ctx.stroke()

      /* 光带上的读取头：沿同一条贝塞尔曲线移动的小光点。
         这是背景"活着"最直接的证据 —— 静止截图里仍能看到它留下的亮部。 */
      var u = ((now * 0.000034 + r.ph / (Math.PI * 2)) % 1 + 1) % 1
      var v = 1 - u
      var px = v * v * v * x0 + 3 * v * v * u * (W * 0.28) +
        3 * v * u * u * (W * 0.70) + u * u * u * x1
      var py = v * v * v * y0 + 3 * v * v * u * c1 +
        3 * v * u * u * c2 + u * u * u * y1
      var cdx = (px / W - 0.5) * 2
      var cdy = (py / H - 0.45) * 2
      var cometFade = Math.min(1, Math.max(0.16, Math.sqrt(cdx * cdx + cdy * cdy) * 1.4))
      ctx.beginPath()
      var halo = ctx.createRadialGradient(px, py, 0, px, py, r.wide * 2.4)
      halo.addColorStop(0, 'rgba(' + rgb + ',' + (0.09 * cometFade).toFixed(3) + ')')
      halo.addColorStop(1, 'rgba(' + rgb + ',0)')
      ctx.fillStyle = halo
      ctx.arc(px, py, r.wide * 2.4, 0, Math.PI * 2)
      ctx.fill()
      ctx.beginPath()
      ctx.fillStyle = 'rgba(' + rgb + ',' + (0.72 * cometFade).toFixed(3) + ')'
      ctx.arc(px, py, r.warm ? 1.25 : 1.05, 0, Math.PI * 2)
      ctx.fill()
      ctx.globalAlpha = 1
    }

    function draw(now, still) {
      ctx.clearRect(0, 0, W, H)
      ctx.globalCompositeOperation = 'source-over'

      /* 一条极慢的垂直光带，像扫描仪走过整张底板。 */
      var sx = ((now * 0.012) % (W + 260)) - 130
      var sweep = ctx.createLinearGradient(sx - 150, 0, sx + 150, 0)
      sweep.addColorStop(0, 'rgba(' + palette.cool + ',0)')
      sweep.addColorStop(0.5, 'rgba(' + palette.cool + ',' + (C.theme === 'dark' ? 0.028 : 0.018) + ')')
      sweep.addColorStop(1, 'rgba(' + palette.cool + ',0)')
      ctx.fillStyle = sweep
      ctx.fillRect(sx - 150, 0, 300, H)

      for (var r = 0; r < ribbons.length; r++) drawRibbon(ribbons[r], now)

      /* 底部三条低频水线：把画面下半部从"空"变成"深"。 */
      for (var w = 0; w < 3; w++) {
        ctx.beginPath()
        for (var x = 0; x <= W; x += 26) {
          var wy = H * (0.745 + w * 0.052) +
            Math.sin(x * 0.0062 + now * 0.00022 + w * 1.7) * (3 + w * 1.4) +
            Math.sin(x * 0.013 - now * 0.00014 + w) * 1.6
          if (x === 0) ctx.moveTo(x, wy)
          else ctx.lineTo(x, wy)
        }
        ctx.strokeStyle = 'rgba(' + (w === 1 ? palette.warm : palette.cool) + ',' +
          (C.theme === 'dark' ? 0.050 : 0.032) + ')'
        ctx.lineWidth = 0.8
        ctx.stroke()
      }

      /* 边缘数据雨：只在左右留白里，中心永远干净。 */
      for (var c = 0; c < columns.length; c++) {
        var col = columns[c]
        var cy = ((col.y + now * col.sp) % 1.2) * H - col.len
        ctx.fillStyle = 'rgba(' + palette.dim + ',' + (C.theme === 'dark' ? 0.035 : 0.022) + ')'
        ctx.fillRect(Math.round(col.x * W), cy, 1, col.len)
      }

      /* 星尘：近层大而亮、远层小而暗；中心 30% 半径内降亮到 18%。 */
      for (var m = 0; m < motes.length; m++) {
        var dot = motes[m]
        var mx = dot.x + Math.sin(now * dot.sp + dot.ph) * dot.ax
        var my = dot.y + Math.cos(now * dot.sp * 0.83 + dot.ph) * dot.ay
        if (still) { mx = dot.x; my = dot.y }
        var nx = (mx / W - 0.5) * 2
        var ny = (my / H - 0.45) * 2
        var dist = Math.sqrt(nx * nx * 1.18 + ny * ny)
        var centerFade = Math.min(1, Math.max(0.18, dist * 1.32))
        var twinkle = 0.62 + 0.38 * Math.sin(now * dot.tw + dot.ph)
        var alpha = (0.045 + dot.z * 0.16) * centerFade * twinkle
        var rgbDot = dot.warm ? palette.warm : palette.cool
        ctx.beginPath()
        ctx.fillStyle = 'rgba(' + rgbDot + ',' + alpha.toFixed(3) + ')'
        ctx.arc(mx, my, dot.r * dot.z, 0, Math.PI * 2)
        ctx.fill()
        if (dot.r > 1.15) {
          ctx.beginPath()
          ctx.fillStyle = 'rgba(' + rgbDot + ',' + (alpha * 0.12).toFixed(3) + ')'
          ctx.arc(mx, my, dot.r * 4.2, 0, Math.PI * 2)
          ctx.fill()
        }
      }
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'
    }

    function frame() {
      if (!fieldHandle) return
      draw(fieldNow(), false)
      frames++
      if (fieldHandle) fieldHandle.frames = frames
      raf = window.requestAnimationFrame(frame)
    }

    function onResize() {
      resize()
      draw(fieldNow(), true)
    }
    function onVisibility() {
      if (document.hidden) {
        if (raf) { window.cancelAnimationFrame(raf); raf = 0 }
      } else if (!reduced && !raf) {
        raf = window.requestAnimationFrame(frame)
      }
    }

    fieldHandle = {
      frames: 0,
      width: function () { return W },
      height: function () { return H },
      draw: function (ms, still) { draw(ms || 0, !!still) },
      stop: function () {
        if (raf) { window.cancelAnimationFrame(raf); raf = 0 }
        window.removeEventListener('resize', onResize)
        document.removeEventListener('visibilitychange', onVisibility)
      }
    }
    window.__DSH_STARTUP_FIELD__ = fieldHandle
    window.addEventListener('resize', onResize)
    document.addEventListener('visibilitychange', onVisibility)
    resize()
    draw(0, true)
    if (!reduced) raf = window.requestAnimationFrame(frame)
  }


  return { startField, stopField }
}
