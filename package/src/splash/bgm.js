import { clamp01, assetUrl } from './audio-utils.js'

export function createBgm(C, isFinished) {
    var el = null
    var started = false
    var failed = false
    var stopping = false
    var timer = null
    var level = 0        /* 当前音量 0..1 */
    var want = 0         /* 目标音量 */

    function base() { return clamp01(C.bgmVolume, 0, 1) }
    function on() { return C.bgm !== false && base() > 0 }
    /** 台词一响退到 35%（约 −9 dB），说完再抬回来 */
    function target(ducked) { return ducked && C.bgmDuck !== false ? base() * 0.35 : base() }

    /* 这里的守卫**不能用全局 isFinished()**：finish() 会先把 isFinished() 置真，
       斜坡会被自己的标志当场掐断，揭幕的淡出就变成硬切 —— 1.2.1 实机就是这个
       症状（音乐秒断）。所以用 bgm 自己的 stopping：只有"要往上抬"才拒绝。 */
    function ramp(to, ms) {
      want = Math.max(0, Math.min(1, to))
      if (timer || !el) return
      var step = Math.max(0.01, Math.abs(want - level) / Math.max(1, ms / 30))
      timer = setInterval(function () {
        if (!el || (stopping && want > 0)) { clearInterval(timer); timer = null; return }
        var d = want - level
        if (Math.abs(d) <= step) { level = want; clearInterval(timer); timer = null }
        else level += d > 0 ? step : -step
        try { el.volume = Math.max(0, Math.min(1, level)) } catch (e) {}
      }, 30)
    }

    function prepare() {
      if (el || failed || !on()) return
      try {
        el = document.createElement('audio')
        el.src = assetUrl('bgm')
        el.loop = true
        el.preload = 'auto'
        el.volume = 0
      } catch (e) { failed = true }
    }

    return {
      /** 提前建元素把文件缓冲起来，用户一点就能出声 */
      prepare: prepare,
      start: function () {
        if (started || failed || !on()) return
        if (!el) prepare()
        if (!el) return
        started = true
        try {
          var p = el.play()
          /* 被自动播放策略拦下（web profile 的浏览器默认）：复位，等 unlock() 再起。
             桌面端 Electron 默认宽松，这句通常不会执行。 */
          if (p && typeof p.catch === 'function') {
            p.catch(function () {
              started = false
              if (timer) { clearInterval(timer); timer = null }
              level = 0
              try { el.volume = 0; el.pause() } catch (e) {}
            })
          }
          ramp(target(false), 900)
        } catch (e) { started = false }
      },
      /** 台词通道开合时调用；把闪避关掉就直接抬回原音量 */
      duck: function (ducked) {
        if (!started || failed || !el || isFinished() || stopping) return
        ramp(target(ducked), ducked ? 220 : 600)
      },
      /** 揭幕：淡出后停掉，避免和主界面抢声。重复调用只认第一次的时长。 */
      stop: function (ms) {
        if (!started || !el || stopping) return
        stopping = true
        var node = el
        var wait = ms == null ? 900 : ms
        ramp(0, wait)
        setTimeout(function () {
          if (timer) { clearInterval(timer); timer = null }
          try { node.pause() } catch (e) {}
        }, wait + 160)
      }
    }
}
