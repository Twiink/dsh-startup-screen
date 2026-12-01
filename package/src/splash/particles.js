import { WHALE_PATH } from '../shared/whale.js'

// Curved convergence adapted from gaojiahao419/dsh-boot-animation (MIT), afea576.
// One particle field persists from the whale through data streams and the verification ring.
const clamp = value => Math.max(0, Math.min(1, value))
const ease = t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2
function random(seed) { return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 } }
let sampled
function sampleWhale() {
  if (sampled) return sampled
  const mask = document.createElement('canvas'); mask.width = mask.height = 480
  const ctx = mask.getContext('2d', { willReadFrequently: true })
  ctx.scale(480 / 50, 480 / 50); ctx.fill(new Path2D(WHALE_PATH))
  const pixels = ctx.getImageData(0, 0, 480, 480).data, points = [], rng = random(91)
  for (let y = 2; y < 478; y += 4) for (let x = 2; x < 478; x += 4)
    if (pixels[(y * 480 + x) * 4 + 3] > 150) points.push([x / 480, y / 480])
  for (let i = points.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [points[i], points[j]] = [points[j], points[i]] }
  sampled = points
  return points
}

export function createParticles(root, isReduced = () => false) {
  const palette = ['#3d5ff7', '#4d6bfe', '#6084ff']
  let canvas, context, sprites, points = [], stars = [], targets = [], bounds, operation, raf = 0, kind = 'whale'
  const reduced = () => isReduced() || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  function settle() {
    window.cancelAnimationFrame?.(raf); raf = 0
    const pending = operation; operation = null; pending?.resolve()
  }
  function stop() {
    settle()
    window.removeEventListener('resize', stop)
    document.removeEventListener('visibilitychange', visibility)
    for (const [target, opacity] of targets) target.style.opacity = opacity
    targets = []; canvas?.remove(); canvas = context = null; points = []
  }
  function visibility() {
    if (document.hidden && operation) { try { paint(1) } catch {} settle() }
  }
  function setup() {
    if (reduced() || typeof Path2D === 'undefined') return false
    canvas = document.createElement('canvas')
    if (typeof canvas.getContext !== 'function') { canvas = null; return false }
    context = canvas.getContext('2d')
    if (!context) { canvas = null; return false }
    bounds = root.getBoundingClientRect()
    if (!bounds.width || !bounds.height) return false
    canvas.className = 'dsu-particles'; canvas.setAttribute('aria-hidden', 'true')
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
    canvas.width = Math.round(bounds.width * dpr); canvas.height = Math.round(bounds.height * dpr)
    context.setTransform(dpr, 0, 0, dpr, 0, 0)
    root.appendChild(canvas)
    sprites = palette.map(color => {
      const sprite = document.createElement('canvas'); sprite.width = sprite.height = 40
      const g = sprite.getContext('2d'), gradient = g.createRadialGradient(20, 20, 0, 20, 20, 20)
      gradient.addColorStop(0, color + 'ed'); gradient.addColorStop(.2, color + 'bd')
      gradient.addColorStop(.4, color + '40'); gradient.addColorStop(1, color + '00')
      g.fillStyle = gradient; g.fillRect(0, 0, 40, 40)
      return sprite
    })
    const rng = random(731)
    stars = Array.from({ length: 220 }, () => ({ x: rng() * bounds.width, y: rng() * bounds.height, r: .35 + rng() * .65, a: .09 + rng() * .18 }))
    window.addEventListener('resize', stop)
    document.addEventListener('visibilitychange', visibility)
    return true
  }
  function paint(t) {
    const ctx = context
    ctx.clearRect(0, 0, bounds.width, bounds.height)
    // Normal compositing preserves blue instead of bleaching overlapping glows white.
    ctx.globalCompositeOperation = 'source-over'
    for (const s of stars) { ctx.globalAlpha = s.a; ctx.fillStyle = palette[2]; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill() }
    for (const p of points) {
      const u = kind === 'whale' ? clamp((t - p.delay * .55) / .74) : clamp(t), k = ease(u)
      p.x = (1 - k) ** 2 * p.sx + 2 * (1 - k) * k * p.mx + k ** 2 * p.tx
      p.y = (1 - k) ** 2 * p.sy + 2 * (1 - k) * k * p.my + k ** 2 * p.ty
      if (kind === 'whale' && u > .04 && u < .93) {
        const tail = Math.min(1, (1 - k) * 1.8) * 20, angle = Math.atan2(p.ty - p.y, p.tx - p.x)
        ctx.globalAlpha = .2 * (1 - k); ctx.strokeStyle = palette[p.color]; ctx.lineWidth = .8
        ctx.beginPath(); ctx.moveTo(p.x - Math.cos(angle) * tail, p.y - Math.sin(angle) * tail); ctx.lineTo(p.x, p.y); ctx.stroke()
      }
      ctx.globalAlpha = kind === 'whale' ? .72 + .2 * Math.sin(p.shimmer + t * 3) : kind === 'data' ? .16 : .32
      const glow = p.r * (kind === 'whale' ? 7 : 4)
      ctx.drawImage(sprites[p.color], p.x - glow / 2, p.y - glow / 2, glow, glow)
      ctx.fillStyle = palette[p.color]; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * .7, 0, Math.PI * 2); ctx.fill()
    }
    for (const [target] of targets) target.style.opacity = String(kind === 'whale' ? .07 * clamp((t - .66) / .34) : 0)
    ctx.globalAlpha = 1
    if (t === 1) canvas.dataset.state = 'ready'
  }
  function animate(duration) {
    settle()
    if (reduced() || !canvas || !points.length) { stop(); return Promise.resolve() }
    canvas.dataset.kind = kind; canvas.dataset.count = String(points.length); canvas.dataset.state = 'animating'
    return new Promise(resolve => {
      const start = performance.now()
      operation = { resolve }
      const frame = now => {
        if (!operation) return
        try {
          const t = Math.min(1, (now - start) / Math.max(1, duration)); paint(t)
          if (t === 1) settle(); else raf = window.requestAnimationFrame(frame)
        } catch { stop() }
      }
      raf = window.requestAnimationFrame(frame)
    })
  }
  function play(target, duration = 4400) {
    stop()
    if (!target) return Promise.resolve()
    try {
      if (!setup()) { stop(); return Promise.resolve() }
      const rect = target.getBoundingClientRect(), size = Math.min(rect.width, rect.height)
      if (!size) { stop(); return Promise.resolve() }
      targets.push([target, target.style.opacity]); target.style.opacity = '0'
      const cx = rect.left - bounds.left + rect.width / 2, cy = rect.top - bounds.top + rect.height / 2
      const rng = random(731), count = Math.round(Math.min(3800, Math.max(1000, bounds.width * bounds.height / 350)))
      points = sampleWhale().slice(0, count).map(([x, y], i) => {
        const a = rng() * Math.PI * 2, radius = Math.max(bounds.width, bounds.height) * (.25 + rng() * .38)
        const sx = cx + Math.cos(a) * radius, sy = cy + Math.sin(a) * radius * .68
        const tx = cx + (x - .5 + (rng() - .5) * .006) * size, ty = cy + (y - .5 + (rng() - .5) * .006) * size
        const bend = (rng() - .5) * .9
        return { x: sx, y: sy, sx, sy, tx, ty, mx: (sx + tx) / 2 - (ty - sy) * bend, my: (sy + ty) / 2 + (tx - sx) * bend,
          delay: rng() * .28, r: .75 + rng() * .72, color: i % 3, shimmer: rng() * Math.PI * 2 }
      })
      kind = 'whale'
      return animate(duration)
    } catch { stop(); return Promise.resolve() }
  }
  function morph(next, target, duration = 2300) {
    if (!canvas || reduced()) { stop(); return Promise.resolve() }
    try {
      const rng = random(173), rect = target?.getBoundingClientRect()
      const cx = rect ? rect.left - bounds.left + rect.width / 2 : bounds.width / 2
      const cy = rect ? rect.top - bounds.top + rect.height / 2 : bounds.height * .45
      const size = rect ? Math.min(rect.width, rect.height) : Math.min(bounds.width, bounds.height)
      for (let i = 0; i < points.length; i++) {
        const p = points[i], a = rng() * Math.PI * 2, r = size * (.375 + (rng() - .5) * .028)
        p.sx = p.x; p.sy = p.y
        p.tx = next === 'ring' ? cx + Math.cos(a) * r : bounds.width * ((i % 2 ? .675 : .19) + (i % 55) / 55 * .135)
        p.ty = next === 'ring' ? cy + Math.sin(a) * r : bounds.height * (.35 + Math.floor(i / 110) / Math.ceil(points.length / 110) * .24)
        p.mx = (p.sx + p.tx) / 2; p.my = (p.sy + p.ty) / 2
      }
      kind = next
      return animate(duration)
    } catch { stop(); return Promise.resolve() }
  }
  return { play, morph, stop }
}
