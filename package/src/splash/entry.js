import { getGate } from '../auth/gate.js'
import { createParticles } from './particles.js'
import { DEFAULTS } from '../shared/defaults.js'
import { STEPS as BASE_STEPS } from './steps.js'
import { normalizePresentation, formatCopy, identityRows } from '../shared/presentation.js'
import { el } from './dom.js'
import { typeIn, startDecode, stopDecode } from './decode.js'
import { createView } from './view.js'
import { createField } from './field.js'
import { createAudio } from './audio.js'
import { createBgm } from './bgm.js'
import { createVoice } from './voice.js'

export function startSplash({ verification = null, onComplete = null, onFailure = null, config } = {}) {
  if (window.__DSH_STARTUP_LOADED__) return
  window.__DSH_STARTUP_LOADED__ = true

  var ROOT_ID = 'dsh-startup-root'
  var retired = false

  function cfg(raw) {
    if (!raw || typeof raw !== 'object') raw = {}
    var out = {}
    for (var k in DEFAULTS) if (Object.prototype.hasOwnProperty.call(DEFAULTS, k)) out[k] = DEFAULTS[k]
    for (var k2 in raw) {
      if (Object.prototype.hasOwnProperty.call(raw, k2) && raw[k2] !== undefined && raw[k2] !== null) {
        out[k2] = raw[k2]
      }
    }
    out.speed = Math.min(3, Math.max(0.35, Number(out.speed) || 1))
    out.identity = String(verification ? out.identity : out.identity || DEFAULTS.identity).slice(0, 64)
    /* 代号取身份名称里的字母数字；纯中文名字取不到时退回 OPERATOR */
    out.identityId = String(out.identityId ?? '').trim().slice(0, 64)
    if (!out.identityId) out.identityId = out.identity.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12)
    if (!out.identityId && !verification) out.identityId = 'OPERATOR'
    return { ...out, ...normalizePresentation(out) }
  }

  var C = cfg(config ?? window.__DSH_STARTUP__)
  var gate = getGate(C, verification)
  gate.initialize()

  /* 宿主采来的**真实事实**（批次 3）。取不到就整块空对象，界面显示 "—" ——
     不假装有数据，也不会因为某个服务缺失而报错。 */
  var F = (C.facts && typeof C.facts === 'object') ? C.facts : {}
  function stepCopy(step, index) {
    var copy = {}
    for (var key in C.steps[index]) copy[key] = formatCopy(C.steps[index][key], C, F)
    return { ...step, ...copy }
  }
  function factText(v) {
    return (v === null || v === undefined || v === '') ? '—' : String(v)
  }
  /** 短指纹：宿主给的那个；没有就一串破折号，绝不留空 */
  function factHash() { return F.hash ? String(F.hash) : '--------' }

  /** 重播：把运行时脚本重新挂一次（配置/身份名称改动后 preview 用它）。 */
  function injectSelf() {
    if (retired) return
    retired = true
    finished = true; skipped = true
    window.__DSH_STARTUP_NO_ANIMATION__ = false
    // Authentication belongs to step 2 of the new run, including previews.
    gate.hidePrompt()
    try { cleanupSound(); particles.stop(); releaseAll(); view.dispose(); removeSkipHandlers() } catch {}
    /* 重播（设置页「立即预览」/ 改完配置重放）：先把**这一轮**的声源收掉。
       脚本被重新注入后是一份全新的模块实例，BGM 的 audio 元素挂在旧闭包里，
       不在这里叫停就会和新实例的那一轨叠着放。
       bgm / voice 都是 var 提升的同一作用域变量，这里是运行期调用，不会是 undefined；
       仍然包 try 是因为重播路径绝不允许抛。 */
    try { bgm.stop(0) } catch (e) { /* 重播不许抛 */ }
    try { voice.stop(); audio.stop() } catch (e) { /* 同上 */ }
    try { stopField() } catch (e) { /* 同上 */ }
    try { if (ui.traceTimer) { clearInterval(ui.traceTimer); ui.traceTimer = null } } catch (e) { /* 同上 */ }
    window.__DSH_STARTUP_LOADED__ = false
    var old = document.getElementById(ROOT_ID)
    if (old && old.parentNode) old.parentNode.removeChild(old)
    window.__DSH_STARTUP_SKIP__ = false
    var s = document.createElement('script')
    /* 正式运行时由 Host 路由提供（加时间戳绕开缓存）；
       离线预览页会把相对路径写进 __DSH_STARTUP_SCRIPT_URL__，file:// 下不加查询串。 */
    if (window.__DSH_STARTUP_SCRIPT_URL__) {
      s.src = window.__DSH_STARTUP_SCRIPT_URL__
    } else {
      s.src = (window.__DSH_STARTUP_BASE__ || '/dsh-startup') + '/splash.js?t=' + Date.now()
    }
    document.head.appendChild(s)
  }

  /* Host 侧的首屏兜底脚本已经判定"这次不播"（未启用 / 本会话已播 / 今日已播）：
     这里不再建 DOM，但仍然暴露 API，方便设置页按需重播。 */
  if (window.__DSH_STARTUP_SKIP__ === true) {
    window.__DSH_STARTUP_API__ = {
      replay: injectSelf,
      finish: function () {},
      config: C
    }
    return
  }

  if (window.__DSH_STARTUP_NO_ANIMATION__ === true) {
    var revealOnly = function () {
      if (retired) return Promise.resolve()
      return gate.ensure().then(function () {
        if (retired) return
        document.getElementById(ROOT_ID)?.remove()
        document.documentElement.classList.remove('dsu-lock')
        gate.releasePage()
        window.dispatchEvent(new CustomEvent('dsh-startup:done'))
      })
    }
    window.__DSH_STARTUP_API__ = { replay: injectSelf, finish: revealOnly, config: C }
    revealOnly()
    return
  }

  /* ── 时间线引擎 ───────────────────────────────────────────────────────── */
  var timers = []
  var waiters = []
  var skipped = false
  var finished = false
  var revealed = false
  var hexTimer = null

  function ms(base) { return Math.round(base / C.speed) }

  function wait(base) {
    return new Promise(function (resolve) {
      if (skipped) return resolve()
      var done = false
      function fin() {
        if (done) return
        done = true
        var i = waiters.indexOf(fin)
        if (i >= 0) waiters.splice(i, 1)
        resolve()
      }
      var t = setTimeout(fin, Math.max(0, ms(base)))
      timers.push(t)
      waiters.push(fin)
    })
  }

  function waitAction() {
    return new Promise(function (resolve) {
      if (skipped || !C.requireInteraction) return resolve()
      var done = false
      function fin() {
        if (done) return
        done = true
        cleanup()
        resolve()
      }
      function onKey(e) {
        if (e.isComposing || e.keyCode === 229 || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(e.target?.tagName || '') || document.getElementById('dsh-startup-auth')?.open) return
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') { e.preventDefault(); fin() }
      }
      function onClick(e) { e.preventDefault(); fin() }
      function cleanup() {
        ui.btn.removeEventListener('click', onClick)
        ui.action.removeEventListener('click', onClick)
        document.removeEventListener('keydown', onKey)
        var i = waiters.indexOf(fin)
        if (i >= 0) waiters.splice(i, 1)
      }
      ui.btn.addEventListener('click', onClick)
      ui.action.addEventListener('click', onClick)
      document.addEventListener('keydown', onKey)
      waiters.push(fin)
    })
  }

  function releaseAll() {
    for (var i = 0; i < timers.length; i++) clearTimeout(timers[i])
    timers.length = 0
    stopDecode()   /* 跳过 / 揭幕时把还没锁定的替身字形强制锁成真字 */
    var list = waiters.slice()
    waiters.length = 0
    for (var j = 0; j < list.length; j++) { try { list[j]() } catch (err) { /* noop */ } }
  }

  function setProgress(p) {
    var pct = Math.max(0, Math.min(1, p))
    ui.bar.style.width = Math.round(pct * 100) + '%'
  }

  /** 六格阶段柱：走过的压暗、当前的拉满并点亮主题橙 */
  function setSlats(active) {
    var items = ui.slats.children
    for (var i = 0; i < items.length; i++) {
      var idx = i + 1
      items[i].classList.toggle('dsu-on', idx === active)
      items[i].classList.toggle('dsu-past', idx < active)
    }
  }

  /** 右侧自检清单：第 n 步点亮第 n 项，前面的转成冷色已读态 */
  function setChecks(active) {
    if (!ui.checks) return
    var items = ui.checks.querySelectorAll('.dsu-check')
    for (var i = 0; i < items.length; i++) {
      var idx = i + 1
      items[i].classList.toggle('dsu-on', idx === active)
      items[i].classList.toggle('dsu-past', idx < active)
    }
  }

  /** 扫描线自上而下扫一遍（底板洗白后一次，验准时再一次） */
  function sweep() {
    if (!ui.scanline) return
    ui.scanline.classList.remove('dsu-go')
    void ui.scanline.offsetWidth
    ui.scanline.classList.add('dsu-go')
  }

  function setSubtitle(zh, en) {
    ui.subZh.classList.remove('dsu-in')
    ui.subEn2.classList.remove('dsu-in')
    setTimeout(function () {
      ui.subZh.textContent = zh || ''
      ui.subEn2.textContent = en || ''
      ui.subZh.classList.add('dsu-in')
      if (en) ui.subEn2.classList.add('dsu-in')
    }, ms(140))
  }

  function setStepCount(i, code) {
    root.dataset.stage = String(i)
    var totalSteps = BASE_STEPS.length + 1
    ui.stepcount.textContent = '[ ' + String(i).padStart(2, '0') + ' / ' +
      String(totalSteps).padStart(2, '0') + ' ] ' + code
  }

  function startHex() {
    var lines = 12
    /* 种子来自真实 facts：同一台机器每次启动的"数据流"稳定，
       换 profile / 模型 / bundle 数就会变 —— 读起来像在读这台机器，而不是随机噪声。 */
    var seed = String(F.hash || 'DSHBOOT') + '|' + String(F.model || '') + '|' + String(F.bundleCount || '')
    var h = 2166136261
    for (var k = 0; k < seed.length; k++) {
      h ^= seed.charCodeAt(k)
      h = Math.imul(h, 16777619) >>> 0
    }
    var tick = 0
    function line() {
      var s = ''
      for (var i = 0; i < 26; i++) {
        h = (Math.imul(h, 1664525) + 1013904223 + (tick++)) >>> 0
        s += '0123456789ABCDEF'.charAt(h >>> 28)
        if (i % 2 === 1) s += ' '
      }
      return s
    }
    function paint() {
      var out = []
      for (var i = 0; i < lines; i++) out.push(line())
      ui.hex.innerHTML = out.join('<br>')
    }
    paint()
    ui.hex.hidden = false
    ui.hex.classList.add('dsu-in')
    ui.readout.textContent = ''
    ;[['工作区', factText(F.workspace)], ['会话数', factText(F.sessions)], ['沙箱策略', factText(F.sandbox)]].forEach(function (item) {
      var row = el('div', 'dsu-readout-row')
      row.appendChild(el('span', null, item[0])); row.appendChild(el('b', null, item[1])); ui.readout.appendChild(row)
    })
    audio.tickRun()
    hexTimer = motionOff ? null : setInterval(paint, 110)
  }
  function stopHex() {
    if (hexTimer) { clearInterval(hexTimer); hexTimer = null }
    ui.hex.classList.remove('dsu-in')
    ui.hex.hidden = true
  }

  var view = createView(C, F, BASE_STEPS, factText)
  var root = view.root
  var ui = view.ui
  root.dataset.stage = '0'
  var systemMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')
  var motionOff = !!systemMotion?.matches
  root.classList.toggle('dsu-reduced-motion', motionOff)
  var q = function (s) { return root.querySelector(s) }
  var field = createField(C, F, ui)
  var startField = field.startField, stopField = field.stopField
  var particles = createParticles(root, function () { return motionOff })
  function setMotion(value) {
    motionOff = value || !!systemMotion?.matches
    root.classList.toggle('dsu-reduced-motion', motionOff)
    if (motionOff) {
      particles.stop(); stopField(); stopDecode()
      if (hexTimer) { clearInterval(hexTimer); hexTimer = null }
      if (ui.traceTimer) { clearInterval(ui.traceTimer); ui.traceTimer = null }
    }
    else if (!finished) startField()
  }
  function motionPreference() { setMotion(false) }
  systemMotion?.addEventListener?.('change', motionPreference)
  setMotion(motionOff)
  gate.lockPage()
  var audio = createAudio(C)
  var bgm = createBgm(C, function () { return finished })
  var voice = createVoice(C, audio, bgm, function () { return finished })

  /* 语音/音效接线：声卡要等用户手势才能出声，这里挂一次性解锁 */
  voice.attach(q('.dsu-voice'))
  function preloadVoices() {
    if (C.voiceSource === 'tts' || (verification && !C.voice)) return
    for (var i = 0; i < BASE_STEPS.length; i++) if (BASE_STEPS[i].audio) audio.ensureAsset(BASE_STEPS[i].audio)
    audio.ensureAsset('line-6')   /* 终幕欢迎语 */
  }
  preloadVoices()
  /* 背景音乐：建好元素并**立即起播**，不等任何点击。
     桌面端 Electron 的 autoplayPolicy 默认宽松，所以黑幕一上来就有音乐；
     web profile 的浏览器默认策略会拦下来，start() 会自己复位，退回
     unlock() 的第一次手势 —— 同一份代码，两种宿主都不用特判。 */
  bgm.prepare()
  bgm.start()
  var cleanupSound = (function wireSound() {
    function reloadVoices() { voice.load() }
    voice.load()
    if (voice.supported && typeof window.speechSynthesis.addEventListener === 'function') {
      try { window.speechSynthesis.addEventListener('voiceschanged', reloadVoices) } catch (e) {}
    }
    var unlocked = false
    function unlock() {
      if (unlocked) return
      unlocked = true
      voice.unlock()
      bgm.start()
      document.removeEventListener('pointerdown', unlock, true)
      document.removeEventListener('keydown', unlock, true)
      document.removeEventListener('touchstart', unlock, true)
    }
    document.addEventListener('pointerdown', unlock, true)
    document.addEventListener('keydown', unlock, true)
    document.addEventListener('touchstart', unlock, true)
    return function () {
      document.removeEventListener('pointerdown', unlock, true)
      document.removeEventListener('keydown', unlock, true)
      document.removeEventListener('touchstart', unlock, true)
      try { window.speechSynthesis?.removeEventListener('voiceschanged', reloadVoices) } catch {}
    }
  })()

  /* ── 时间线 ───────────────────────────────────────────────────────────── */
  function run() {
    if (retired) return Promise.resolve()
    return Promise.resolve()
      /* 独立开场：大幅蓝色粒子鲸鱼，成形后保留粒子质感。 */
      .then(function () {
        ui.blackInner.classList.add('dsu-in')
        audio.rise()
        return particles.play(ui.blackInner.querySelector('svg'), ms(4400))
      })
      .then(function () { if (finished) return; ui.blackEn.classList.add('dsu-tighten'); ui.sweep.classList.add('dsu-go'); return wait(760) })
      /* 过场：过曝洗白 */
      .then(function () {
        ui.blackInner.classList.add('dsu-out')
        root.classList.add('dsu-particle-exit')
        audio.sweep()
        ui.wash.style.transition = 'opacity ' + ms(220) + 'ms linear'
        ui.wash.style.opacity = '1'
        return wait(260)
      })
      .then(function () {
        ui.plate.style.transition = 'opacity ' + ms(900) + 'ms ease'
        ui.plate.style.opacity = '1'
        ui.watermark.style.transition = 'opacity ' + ms(1100) + 'ms ease'
        ui.watermark.style.opacity = '1'
        ui.wash.style.transition = 'opacity ' + ms(720) + 'ms cubic-bezier(.2,.9,.2,1)'
        ui.wash.style.opacity = '0'
        ui.black.style.transition = 'opacity ' + ms(720) + 'ms ease'
        ui.black.style.opacity = '0'
        /* 底板正在被"洗"出来的时候，让一道掠光横掠过去 —— 金属面被灯扫过的读法。
           和洗白错的只差一点，观众会把它当成同一次曝光的一部分。 */
        ui.sheen.classList.add('dsu-go')
        return wait(760)
      })
      /* 第二幕：品牌块 / 页脚 / 进度条 */
      .then(function () {
        ui.brand.classList.add('dsu-in')
        ui.foot.classList.add('dsu-in')
        ui.stepcount.classList.add('dsu-in')
        ui.idline.classList.add('dsu-in')
        ui.fact1.classList.add('dsu-in')
        ui.fact2.classList.add('dsu-in')
        ui.frame.classList.add('dsu-in')
        ui.slats.classList.add('dsu-in')
        ui.meta.classList.add('dsu-in')
        ui.vignette.classList.add('dsu-in')
        ui.voice.classList.add('dsu-in')
        ui.atmo.classList.add('dsu-in')
        ui.field.classList.add('dsu-in')
        ui.beams.classList.add('dsu-in')
        ui.floor.classList.add('dsu-in')
        ui.checks.classList.add('dsu-in')
        ui.trace.classList.add('dsu-in')
        root.classList.add('dsu-cam')
        setChecks(0)
        setProgress(0.12)
        setStepCount(0, 'BOOT')
        setSlats(0)
        /* 自检行用真实数字：插件条目数 / 活跃数 / 会话数，全部来自宿主 ctx */
        if (verification) setSubtitle('等待接入验证…', 'AWAITING ACCESS VERIFICATION')
        else setSubtitle(
          '系统自检中… 插件 ' + factText(F.plugins) + ' · 活跃 ' + factText(F.activePlugins) + ' · 会话 ' + factText(F.sessions),
          'SYSTEM SELF-CHECK · ' + factText(F.activePlugins) + '/' + factText(F.plugins) + ' ACTIVE'
        )
        return wait(700)
      })
      .then(function () { ui.black.style.display = 'none'; particles.stop(); root.classList.remove('dsu-particle-exit'); sweep() })
      /* 六个阶段 */
      .then(function () { return stepLoop() })
      /* 终幕 */
      .then(function () { return finale() })
      .catch(function (err) {
        if (onFailure) { onFailure(); return }
        try { console.warn('[dsh-startup-screen] 动画异常，直接揭幕：', err) } catch (e2) {}
        return finish()
      })
  }

  function stepLoop() {
    var chain = Promise.resolve()
    BASE_STEPS.forEach(function (baseStep, i) {
      chain = chain.then(function () {
        if (finished) return
        var step = stepCopy(baseStep, i)
        var n = i + 1
        ui.readout.hidden = !step.hex
        if (!step.assembleLogo) { ui.logo.classList.remove('dsu-in'); ui.dots.hidden = true }
        setStepCount(n, step.badge)
        setSlats(n)
        setChecks(n)
        setProgress(step.progress)
        setSubtitle(step.log, step.logEn)
        audio.step()
        /* 语音在这里起头，但**不阻塞**下面的文字渐显 —— 两者同时发生 */
        var spoke = voice.line(step.say, step.zh, step.audio)

        ui.status.classList.toggle('dsu-zhline', true)
        /* 先摘掉 dsu-in 并强制一次样式计算，新的逐字 span 才会重新走渐显动画 */
        ui.status.classList.remove('dsu-in')
        ui.subEn.classList.remove('dsu-in')
        void ui.status.offsetWidth
        /* 主字与英文字幕都走"解码"：先落同宽的替身字形，再逐位锁定成真字 */
        if (motionOff) { ui.statusZh.textContent = step.zh; ui.subEn.textContent = step.en }
        else {
          var slots = typeIn(ui.statusZh, step.zh, 46, 'decode')
          slots = slots.concat(typeIn(ui.subEn, step.en, 13, 'decode'))
          startDecode(slots)
        }
        ui.caret.classList.toggle('dsu-on', !!step.action && step.action !== 'auto')
        requestAnimationFrame(function () {
          if (finished) return
          ui.status.classList.add('dsu-in')
          ui.subEn.classList.add('dsu-in')
        })
        ui.rule.classList.add('dsu-in')

        var assembled = step.assembleLogo ? assembleLogo() : step.hex ? particles.morph('data', null, ms(2300)) : Promise.resolve()
        if (step.reticle) {
          /* 照原片：准星出现时中央只留状态字，鲸鱼标识和虚线收掉，别挤成一团 */
          ui.logo.classList.remove('dsu-in')
          ui.dots.hidden = true
          ui.reticle.classList.add('dsu-in')
          assembled = particles.morph('ring', ui.reticle, ms(2300))
          /* 咬合：先摘掉再加，强制一次样式计算才能重放动画 */
          ui.reticle.classList.remove('dsu-lock')
          void ui.reticle.offsetWidth
          ui.reticle.classList.add('dsu-lock')
          sweep()
        }
        if (step.hex) startHex()
        if (step.assembleLogo || step.hex || step.reticle) assembled = assembled.then(function () { return wait(420) })

        /* 这一步停多久 = max(视觉基准, 实际播报时长 + 收尾留白) —— 台词长就多停，
           台词短也不会干等。用户点得快时同样等这一句念完，不掐断。 */
        function holdFor(spoken) {
          var target = Math.max(ms(step.hold), (spoken || 0) + ms(240))
          return wait(Math.max(0, target - (spoken || 0)))
        }

        if (step.action === 'confirm' && verification) {
          return wait(520).then(function () { return gate.ensure({ identityStage: true }) }).then(function () {
            ui.caret.classList.remove('dsu-on')
            return showVerifiedIdentity()
          }).then(function () { return spoke })
        }
        if (step.action === 'grant' || step.action === 'confirm') {
          showAction(step)
          var reveal = wait(520)
          var action = step.action === 'confirm' && !gate.isUnlocked()
            ? reveal.then(function () { return gate.isUnlocked() ? waitAction() : gate.ensure({ identityStage: true }) })
            : waitAction()
          return Promise.all([reveal, action]).then(function () {
            hideAction()
            audio.confirm()
            ui.caret.classList.remove('dsu-on')
            return spoke
          }).then(function () { return wait(C.requireInteraction ? 320 : step.hold) })
        }
        if (step.hex) {
          return Promise.all([spoke.then(holdFor), assembled]).then(function () { stopHex() })
        }
        return Promise.all([spoke.then(holdFor), assembled])
      })
    })
    return chain
  }

  function assembleLogo() {
    ui.logo.classList.add('dsu-in')
    ui.dots.hidden = false
    return particles.play(ui.logo.querySelector('svg'), ms(4400))
  }

  function showAction(step) {
    ui.btnZh.textContent = step.btnZh
    ui.btnEn.textContent = step.btnEn
    ui.action.hidden = false
    ui.card.hidden = step.action !== 'confirm'
    if (step.action === 'confirm') showIdentityRows()
    ui.hint.textContent = C.actionHint
    ui.action.classList.add('dsu-in')
    ui.btn.classList.add('dsu-pulse')
  }

  function showIdentityRows() {
    ui.card.textContent = ''
    var rows = identityRows(C)
    ui.card.hidden = rows.length === 0
    rows.forEach(function (r) {
      var row = el('div', 'dsu-card-row')
      row.appendChild(el('span', null, r[0]))
      row.appendChild(el('b', r[2] === 'name' ? 'dsu-zhname' : null, r[1]))
      ui.card.appendChild(row)
    })
  }

  function showVerifiedIdentity() {
    var presentation = verification.getPresentation()
    if (!presentation) return
    Object.assign(C, cfg(presentation.config))
    Object.assign(F, presentation.facts)
    view.updateContent()
    voice.load()
    audio.confirm()
    preloadVoices()
    bgm.prepare()
    bgm.start()
    var step = stepCopy(BASE_STEPS[1], 1)
    ui.statusZh.textContent = step.zh
    ui.subEn.textContent = step.en
    setSubtitle(step.log, step.logEn)
    showIdentityRows()
    if (ui.card.hidden) return
    ui.action.hidden = false
    ui.action.classList.add('dsu-in')
    ui.btn.hidden = ui.hint.hidden = true
    return wait(1500).then(hideAction)
  }

  function hideAction() {
    ui.action.classList.remove('dsu-in')
    ui.action.hidden = true
    ui.btn.classList.remove('dsu-pulse')
  }

  function finale() {
    if (finished) return Promise.resolve()
    setStepCount(6, 'WELCOME')
    setSlats(6)
    setProgress(1)
    /* 底部日志和终幕里的「欢迎 xxx 访问」区分开，避免同一句出现两遍 */
    /* 首尾呼应：这里的短指纹和开机自检读的是同一批事实 —— 换机器就变，同一台机器稳定 */
    setSubtitle(formatCopy(C.steps[5].log, C, F), formatCopy(C.steps[5].logEn, C, F))
    particles.stop()
    audio.chime()
    /* 终幕欢迎语：用从 Video Project 3 截出来的真声素材（line-6）。
       素材缺失 / voiceSource=tts / voice 关闭时自动静音，不会退回 TTS 念白 ——
       因为这条素材是「欢迎访问」整句，和动态身份名称无关。 */
    var welcome = voice.line(null, null, 'line-6')

    ui.status.classList.remove('dsu-in')
    ui.subEn.classList.remove('dsu-in')
    ui.rule.classList.remove('dsu-in')
    ui.reticle.classList.remove('dsu-in')
    stopHex()
    /* 中央区（状态行/分隔线/鲸鱼/虚线）整体退场：不清掉会和 WELCOME 版式叠字 */
    ui.center.classList.add('dsu-off')
    ui.dots.hidden = true

    return wait(360)
      .then(function () {
        ui.welcome.classList.add('dsu-in')
        ui.idline.classList.remove('dsu-in')
        ui.fact1.classList.remove('dsu-in')
        ui.fact2.classList.remove('dsu-in')
        ui.checks.classList.remove('dsu-in')
        ui.trace.classList.remove('dsu-in')
        return wait(420)
      })
      .then(function () {
        if (motionOff) return wait(640)
        /* 结尾色散故障：分片位移 + 0.5px 模糊 + 混合模式，读起来像镜头色散 */
        var targets = [ui.w1, ui.w2, ui.w4]
        targets.forEach(function (t) {
          t.classList.add('dsu-glitch')
          t.setAttribute('data-text', t.textContent)
        })
        ui.w2.classList.add('dsu-glitch-box')   /* 黑底白字那块换加色混合 */
        void ui.welcome.offsetWidth
        targets.forEach(function (t) { t.classList.add('dsu-on') })
        /* 同一下里补一条撕裂带扫过全屏：色散层做"字在抖"，这层做"画面在撕" */
        ui.tear.classList.add('dsu-go')
        return wait(640)
      })
      /* 光晕从中心炸开 + 变形光条横扫 + 文字青色 halation */
      .then(function () {
        if (motionOff) return wait(430)
        root.classList.add('dsu-peak')
        setTimeout(function () { root.classList.remove('dsu-peak') }, Math.max(600, ms(1200)))
        ui.bloom.classList.add('dsu-go')
        ui.streak.classList.add('dsu-go')
        return wait(430)
      })
      /* 光晕最亮那一下补一记极短高光（是"眨一下"，不是长时间糊白） */
      .then(function () {
        if (motionOff) return wait(90)
        ui.flash.style.transition = 'opacity ' + ms(70) + 'ms linear'
        ui.flash.style.opacity = '0.32'
        return wait(90)
      })
      .then(function () {
        ui.flash.style.transition = 'opacity ' + ms(340) + 'ms cubic-bezier(0.4, 0, 0.2, 1)'
        ui.flash.style.opacity = '0'
        return wait(320)
      })
      /* 欢迎语没播完就不揭幕（素材缺失时这个 Promise 立刻 resolve，不影响节奏） */
      .then(function () { return welcome })
      /* 揭幕：整个机位后撤 + 轻微失焦，比单纯淡出更有镜头感 */
      .then(function () {
        root.classList.add('dsu-handoff')
        /* 音乐从"镜头后撤"这一刻就开始退，而不是等 finish()。
           要盖住 780ms 的后撤 + 900ms 的整体移出，1700ms 才收得住；
           只放在 finish() 里就只剩 900ms，且那时画面已经在淡出，听着还是断。 */
        bgm.stop(1700)
        return wait(780)
      })
      .then(function () { return finish() })
  }

  function finish() {
    if (retired || revealed) return
    if (!gate.isUnlocked()) {
      finished = true
      releaseAll()
      voice.stop()
      audio.stop()
      bgm.stop(900)
      cleanupSound()
      stopField()
      particles.stop()
      view.dispose()
      root.classList.add('dsu-verifying')
      return gate.ensure().then(finish)
    }
    revealed = true
    finished = true
    cleanupSound()
    particles.stop()
    removeSkipHandlers()
    gate.releasePage()
    releaseAll()
    stopHex()
    voice.stop()
    audio.stop()
    /* 正常揭幕时前面已经 stop 过，这里兜底 900ms。 */
    bgm.stop(900)
    view.dispose()
    if (ui.traceTimer) { clearInterval(ui.traceTimer); ui.traceTimer = null }
    stopField()
    try {
      if (C.mode === 'session') window.sessionStorage.setItem('dsh-startup-screen:shown', '1')
      if (C.mode === 'daily') {
        window.localStorage.setItem('dsh-startup-screen:day', new Date().toISOString().slice(0, 10))
      }
    } catch (err) { /* 隐私模式下不可写，忽略 */ }
    /* 解锁：Host 注入的关键样式用 html.dsu-lock 锁滚动，这里必须一并摘掉，
       否则揭幕后主界面会永远滚不动。 */
    document.documentElement.classList.remove('dsu-lock')
    document.documentElement.style.overflow = ''
    if (document.body) document.body.style.overflow = ''
    root.classList.remove('dsu-boot')
    root.classList.add('dsu-gone')
    setTimeout(function () {
      if (root && root.parentNode) root.parentNode.removeChild(root)
      if (onComplete) onComplete()
      try { window.dispatchEvent(new CustomEvent('dsh-startup:done')) } catch (err) { /* noop */ }
    }, ms(900))
  }

  function removeSkipHandlers() {
    systemMotion?.removeEventListener?.('change', motionPreference)
  }

  /* 对外 API：settings 面板里的"立即预览"按钮和重播都走它 */
  if (!verification) window.__DSH_STARTUP_API__ = {
    /* 设置页试听与冒烟测试用：直接念一行 */
    speak: function (en, zh) { voice.say(en, zh) },
    speakName: function (n) { return voice.speakName(n) },
    get voice() { return voice.current() },
    replay: injectSelf,
    finish: finish,
    config: C
  }

  /* 锁滚动，动画期间不露出下面的应用 */
  document.documentElement.classList.add('dsu-lock')
  document.documentElement.style.overflow = 'hidden'
  if (document.body) document.body.style.overflow = 'hidden'
  setProgress(0.05)
  root.classList.remove('dsu-boot')

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { run() })
  } else {
    run()
  }
}
