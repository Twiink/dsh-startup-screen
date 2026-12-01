(() => {
  // src/auth/verification.html
  var verification_default = '<dialog id="dsh-startup-auth" aria-labelledby="dsu-auth-title" aria-describedby="dsu-auth-description">\n  <form method="post" action="/dsh-startup/auth/verify" class="dsu-auth-form">\n    <h2 id="dsu-auth-title">验证身份</h2>\n    <p id="dsu-auth-description">输入手机验证器中的六位接入授权码。</p>\n    <div class="dsu-auth-identity" hidden></div>\n    <label for="dsu-auth-code">接入授权码</label>\n    <input id="dsu-auth-code" name="code" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" minlength="6" maxlength="6" required spellcheck="false" autocapitalize="none" aria-describedby="dsu-auth-message" enterkeyhint="done">\n    <p id="dsu-auth-message" role="status" aria-live="polite"></p>\n    <button type="submit">验证并继续</button>\n    <button type="button" class="dsu-auth-recovery">使用恢复码</button>\n    <button type="button" class="dsu-auth-retry" hidden>重新连接</button>\n  </form>\n</dialog>\n';

  // src/auth/client.js
  var SESSION_KEY = "dsh-startup-screen:unlock";
  function saveSession(session) {
    try {
      if (session) window.sessionStorage.setItem(SESSION_KEY, session);
      else window.sessionStorage.removeItem(SESSION_KEY);
    } catch {
    }
  }
  function createAuthClient(base = "/dsh-startup") {
    let csrf = "";
    async function request(action, payload) {
      let session = "";
      try {
        session = window.sessionStorage.getItem(SESSION_KEY) || "";
      } catch {
      }
      let response;
      try {
        response = await fetch(base + "/auth/" + action, {
          method: payload === void 0 ? "GET" : "POST",
          credentials: "same-origin",
          cache: "no-store",
          headers: { Accept: "application/json", ...payload === void 0 ? {} : { "Content-Type": "application/json", "X-Startup-CSRF": csrf }, ...session ? { "X-Startup-Session": session } : {} },
          ...payload === void 0 ? {} : { body: JSON.stringify(payload) }
        });
      } catch {
        throw new Error("无法连接启动验证服务，请检查连接后重试。");
      }
      let result;
      try {
        result = await response.json();
      } catch {
        throw new Error("启动验证服务未返回有效响应，请重新连接。");
      }
      if (!response.ok || result.ok !== true) {
        const error = new Error(result.error || "无法完成验证，请重试。");
        error.retryAfter = result.retryAfter;
        throw error;
      }
      if (result.csrf) csrf = result.csrf;
      if (result.session) saveSession(result.session);
      return result;
    }
    return { status: () => request("status"), post: (action, payload) => request(action, payload) };
  }

  // src/shared/presentation.js
  var STEP_COPY = [
    { zh: "需要访问许可", en: "ACCESS PERMISSION REQUIRED", log: "等待用户授权…", logEn: "AWAITING OPERATOR CONSENT", btnZh: "授予访问权限", btnEn: "GRANT ACCESS" },
    { zh: "身份资料确认", en: "IDENTITY VERIFICATION", log: "核对身份资料…", logEn: "MATCHING OPERATOR RECORD", btnZh: "确认身份", btnEn: "CONFIRM IDENTITY" },
    { zh: "接入序列启动", en: "ACCESS SEQUENCE INITIATED", log: "粒子阵列就绪，正在建立会话通道…", logEn: "PARTICLE ARRAY READY" },
    { zh: "开始读取权限", en: "PERMISSION READ STARTED", log: "开始读取权限，索引工作区与会话…", logEn: "READING PERMISSION SET" },
    { zh: "读取完毕 · 核验通过", en: "READ COMPLETE · VERIFIED", log: "读取完毕，核验通过，权限已授予", logEn: "PERMISSION AUTHORIZED" },
    { log: "身份验证完成，会话已建立", logEn: "IDENTITY VERIFIED · SESSION {session}" }
  ];
  var PRESENTATION = {
    welcomeTemplate: "欢迎回来，{name}",
    welcomeEyebrow: "WELCOME BACK",
    welcomeMark: "D E E P S E E K  ·  H A R N E S S",
    identityLine: "· ID CONFIRMED : {id}",
    nameLabel: "身份名称",
    idLabel: "身份编号",
    levelLabel: "权限等级",
    actionHint: "按 Enter / Space，或点击按钮继续",
    otpLabel: "接入授权码",
    otpHint: "通过验证后继续第 3 步",
    otpButton: "验证并继续",
    recoveryLabel: "使用恢复码"
  };
  var DISPLAY = { name: true, id: true, level: true, brand: true, metadata: true, selfCheck: true, english: true, footer: true };
  var object = (value) => value && typeof value === "object" && !Array.isArray(value) ? value : {};
  var text = (value, fallback, limit = 128) => typeof value === "string" || typeof value === "number" ? String(value).slice(0, limit) : fallback;
  var bool = (value) => value === true || value === "true" || value === 1 || value === "1";
  function normalizePresentation(input = {}) {
    const src = object(input), out = {};
    for (const [key, fallback] of Object.entries(PRESENTATION)) out[key] = text(src[key], fallback);
    for (const key of ["otpLabel", "otpButton", "recoveryLabel"]) if (!out[key].trim()) out[key] = PRESENTATION[key];
    const show = object(src.show);
    out.show = Object.fromEntries(Object.entries(DISPLAY).map(([key, fallback]) => [key, show[key] == null ? fallback : bool(show[key])]));
    out.steps = STEP_COPY.map((step, index) => {
      const value = object(src.steps?.[index]);
      return Object.fromEntries(Object.entries(step).map(([key, fallback]) => [key, text(value[key], fallback, key.startsWith("log") ? 256 : 128)]));
    });
    return out;
  }
  function formatCopy(value, config, facts = {}) {
    const values = { name: config.identity, id: config.identityId, level: config.accessLevel, session: facts.hash || "--------" };
    return String(value ?? "").replace(/\{(name|id|level|session)\}/g, (_, key) => String(values[key] ?? ""));
  }
  function identityRows(config) {
    return [
      [config.nameLabel, config.identity, "name"],
      [config.idLabel, config.identityId, "id"],
      [config.levelLabel, config.accessLevel, "level"]
    ].filter((row) => config.show[row[2]]);
  }

  // src/shared/defaults.js
  var DEFAULTS = {
    enabled: true,
    mode: "session",
    // always | session | daily
    theme: "dark",
    // light | dark；默认使用蓝色粒子档案设计
    speed: 1,
    requireInteraction: true,
    sound: true,
    // 界面音效（WebAudio 合成，无音频文件）
    soundVolume: 0.5,
    voice: true,
    // 女声播报（Web Speech API）
    voiceLang: "en",
    // en | zh | both
    voiceName: "",
    // '' = 自动挑（按分数优先神经网络女声）
    voiceRate: 0.88,
    // 电影旁白档：比朗读慢，字与字之间才有重量
    voicePitch: 0.85,
    // 压低音调，深沉的 AI 女声
    voiceVolume: 0.9,
    voiceCue: true,
    // 念台词前的一声轻提示
    sfx: "audio",
    // 音效来源：audio=lib/assets 里的真素材 / synth=现场合成
    voiceSource: "asset",
    // 语音来源：asset=优先用真声素材（拿不到自动回落 TTS）/ tts=全 TTS
    voiceLead: 240,
    // 提示音之后留一小段空白再开口
    bgm: true,
    // 背景音乐（lib/assets/bgm.mp3，HTMLAudio 元素播放）
    bgmVolume: 0.2,
    // 素材已归一到 −18 dBFS 活跃 RMS，0.2 ≈ 混音里 −32 dBFS
    bgmDuck: true,
    // 台词出声时自动闪避（−9 dB），避免盖住播报
    identity: "JOYCE MOORE",
    // ← 设置页里可改的「身份名称」
    identityId: "0087",
    accessLevel: "3",
    brand1: "DEEPSEEK",
    brand2: "SYNTHESIZE INTELLIGENCE",
    brand3a: "HARNESS",
    brand3b: "OS",
    orgZh: "深度求索",
    orgEn: "DEEPSEEK",
    orgSub: "DEEPSEEK HARNESS",
    welcomeBox: "DEEPSEEK HARNESS",
    footer: "POWERED BY DEEPSEEK",
    accent: "#4d6bfe",
    glitchA: "#6a8aff",
    glitchB: "#b0c8ff",
    ...normalizePresentation()
  };

  // src/auth/gate.js
  function getGate(config = {}, external = null) {
    if (window.__DSH_STARTUP_GATE__) {
      window.__DSH_STARTUP_GATE__.configure(config);
      return window.__DSH_STARTUP_GATE__;
    }
    let display = { ...DEFAULTS, ...config, ...normalizePresentation(config) };
    const api = createAuthClient(window.__DSH_STARTUP_BASE__ || "/dsh-startup");
    const preview = window.location?.protocol === "file:" && window.__DSH_STARTUP_PREVIEW__ === true;
    let state = external ? { enabled: true } : config.auth || { enabled: false };
    let unlocked = !state.enabled && !state.error;
    let dialog, form2, input, message, submit, recovery, retry;
    let waiting, resolveWaiting, initializing;
    let recoveryMode = false;
    let busy = false;
    let cooldown = 0;
    let cooldownTimer;
    const inertElements = /* @__PURE__ */ new Map();
    let observer;
    function isUnlocked() {
      return !state.enabled && !state.error || unlocked;
    }
    function lockPage() {
      if (!document.body) return;
      function capture() {
        for (const element of Array.from(document.body.children)) {
          if (preview && element.dataset?.startupControls === "true") continue;
          if (element.id === "dsh-startup-root" || element.id === "dsh-startup-auth" || /^(SCRIPT|LINK|STYLE)$/.test(element.tagName)) continue;
          if (!inertElements.has(element)) {
            inertElements.set(element, element.inert);
            element.inert = true;
          }
        }
      }
      capture();
      if (!observer && typeof MutationObserver !== "undefined") {
        observer = new MutationObserver(capture);
        observer.observe(document.body, { childList: true });
      }
    }
    function releasePage() {
      observer?.disconnect();
      observer = null;
      for (const [element, inert] of inertElements) element.inert = inert;
      inertElements.clear();
    }
    function hidePrompt() {
      if (dialog?.open) {
        if (dialog.close) dialog.close();
        else dialog.removeAttribute("open");
      }
      if (input) input.value = "";
      document.getElementById("dsh-startup-root")?.classList.remove("dsu-auth-stage");
    }
    function close() {
      if (cooldownTimer) clearInterval(cooldownTimer);
      hidePrompt();
      if (resolveWaiting) {
        const done = resolveWaiting;
        resolveWaiting = null;
        waiting = null;
        done();
      }
    }
    function configure(next) {
      display = { ...display, ...next, ...normalizePresentation({ ...display, ...next }) };
      if (dialog) applyCopy();
    }
    function applyCopy() {
      dialog.dataset.theme = display.theme === "dark" ? "dark" : "light";
      const inline = dialog.classList.contains("dsu-auth-inline");
      dialog.querySelector("label").textContent = recoveryMode ? "一次性恢复码" : display.otpLabel;
      dialog.querySelector("#dsu-auth-description").textContent = recoveryMode ? "输入绑定时保存的恢复码，每个只能使用一次。" : inline ? formatCopy(display.otpHint, display) : "输入手机验证器中的六位接入授权码。";
      recovery.textContent = recoveryMode ? "使用接入授权码" : display.recoveryLabel;
      submit.textContent = display.otpButton;
      const card = dialog.querySelector(".dsu-auth-identity");
      card.textContent = "";
      const rows = external ? [["身份状态", "等待验证"]] : identityRows(display);
      card.hidden = !inline || rows.length === 0;
      if (inline) for (const [label, value] of rows) {
        const row = document.createElement("div"), caption = document.createElement("span"), text2 = document.createElement("b");
        caption.textContent = label;
        text2.textContent = value;
        row.appendChild(caption);
        row.appendChild(text2);
        card.appendChild(row);
      }
    }
    function errorText(error) {
      return error?.message || "无法连接验证服务，请重试。";
    }
    async function refresh() {
      if (preview) {
        const enabled = !!window.__DSH_STARTUP__?.auth?.enabled;
        if (enabled && !state.enabled) unlocked = false;
        state = { enabled, supported: true, unlocked };
        if (!state.enabled) unlocked = true;
        return state;
      }
      try {
        state = await api.status();
        unlocked = state.unlocked === true;
        if (isUnlocked()) close();
        return state;
      } catch (error) {
        state = { ...state, enabled: true, error: errorText(error) };
        unlocked = false;
        if (message) {
          message.textContent = state.error;
          retry.hidden = false;
        }
        throw error;
      }
    }
    function mount() {
      if (dialog) return;
      const container = document.createElement("div");
      container.innerHTML = verification_default;
      dialog = container.firstElementChild;
      dialog.dataset.theme = config.theme === "dark" ? "dark" : "light";
      dialog.lang = "zh-CN";
      document.body.appendChild(dialog);
      form2 = dialog.querySelector("form");
      input = dialog.querySelector("input");
      message = dialog.querySelector('[role="status"]');
      submit = dialog.querySelector('[type="submit"]');
      recovery = dialog.querySelector(".dsu-auth-recovery");
      retry = dialog.querySelector(".dsu-auth-retry");
      if (external) {
        form2.action = external.action;
        recovery.hidden = true;
      }
      dialog.addEventListener("cancel", (event) => event.preventDefault());
      input.addEventListener("input", () => {
        input.removeAttribute("aria-invalid");
        if (!busy && !cooldown) message.textContent = "";
      });
      recovery.addEventListener("click", () => {
        recoveryMode = !recoveryMode;
        input.value = "";
        input.name = recoveryMode ? "recoveryCode" : "code";
        input.inputMode = recoveryMode ? "text" : "numeric";
        input.maxLength = recoveryMode ? 64 : 6;
        input.minLength = recoveryMode ? 1 : 6;
        input.pattern = recoveryMode ? "[A-Fa-f0-9\\s-]+" : "[0-9]{6}";
        input.autocomplete = recoveryMode ? "off" : "one-time-code";
        applyCopy();
        message.textContent = "";
        input.removeAttribute("aria-invalid");
        input.focus();
      });
      retry.addEventListener("click", async () => {
        retry.disabled = true;
        try {
          await refresh();
          if (isUnlocked()) close();
          else {
            message.textContent = "连接已恢复，请输入验证码。";
            retry.hidden = true;
          }
        } catch (error) {
          message.textContent = errorText(error);
        } finally {
          retry.disabled = false;
        }
      });
      form2.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (busy || cooldown || !form2.reportValidity()) return;
        busy = true;
        submit.disabled = true;
        message.textContent = "正在验证…";
        try {
          if (external) {
            await external.verify(input.value);
            unlocked = true;
          } else if (preview) {
            if (input.value !== "000000") throw new Error("离线演示请输入 000000。");
            unlocked = true;
          } else {
            if (state.error || !state.csrf) await refresh();
            if (!isUnlocked()) {
              const result = await api.post("verify", { [recoveryMode ? "recoveryCode" : "code"]: input.value });
              unlocked = result.unlocked === true;
            }
          }
          if (isUnlocked()) close();
        } catch (error) {
          input.setAttribute("aria-invalid", "true");
          message.textContent = errorText(error);
          if (error.retryAfter) {
            cooldown = Math.max(1, error.retryAfter);
            cooldownTimer = setInterval(() => {
              cooldown--;
              message.textContent = cooldown ? `请 ${cooldown} 秒后重试。` : "可以重新输入验证码。";
              if (!cooldown) {
                clearInterval(cooldownTimer);
                submit.disabled = false;
              }
            }, 1e3);
          }
          if (state.error) retry.hidden = false;
          input.focus();
        } finally {
          busy = false;
          submit.disabled = cooldown > 0;
        }
      });
      applyCopy();
    }
    function initialize() {
      if (external) return Promise.resolve(state);
      if (!initializing) initializing = state.enabled || state.error ? refresh().catch(() => state) : Promise.resolve(state);
      return initializing;
    }
    async function ensure(options = {}) {
      await initialize();
      if (isUnlocked()) return;
      lockPage();
      mount();
      const root = document.getElementById("dsh-startup-root");
      const inline = options.identityStage === true && root?.dataset.stage === "2";
      dialog.classList.toggle("dsu-auth-inline", inline);
      root?.classList.toggle("dsu-auth-stage", inline);
      applyCopy();
      if (!waiting) waiting = new Promise((resolve) => {
        resolveWaiting = resolve;
      });
      if (!dialog.open) {
        if (dialog.showModal) dialog.showModal();
        else {
          dialog.setAttribute("open", "");
          dialog.setAttribute("role", "dialog");
          dialog.setAttribute("aria-modal", "true");
        }
      }
      if (state.error) {
        message.textContent = state.error;
        retry.hidden = false;
      }
      if (preview) message.textContent = "离线模拟：请输入 000000，不会绑定验证器。";
      input.focus();
      return waiting;
    }
    const gate = { initialize, ensure, hidePrompt, refresh, configure, isUnlocked, lockPage, releasePage, updateSession(session) {
      saveSession(session);
      initializing = null;
      return refresh();
    } };
    window.__DSH_STARTUP_GATE__ = gate;
    return gate;
  }

  // src/shared/whale.js
  var WHALE_PATH = "M48.8354 10.0479C48.3232 9.79199 48.1025 10.2798 47.8032 10.5278C47.7007 10.6079 47.6143 10.7119 47.5273 10.8076C46.7793 11.624 45.9048 12.1597 44.7622 12.0957C43.0923 12 41.666 12.5356 40.4058 13.8398C40.1377 12.2319 39.2476 11.272 37.8926 10.6558C37.1836 10.3359 36.4668 10.0156 35.9702 9.31982C35.6235 8.82373 35.5293 8.27197 35.356 7.72754C35.2456 7.3999 35.1353 7.06396 34.7651 7.00781C34.3633 6.94385 34.2056 7.2876 34.0479 7.57568C33.418 8.75195 33.1733 10.0479 33.1973 11.3599C33.2524 14.312 34.4736 16.6641 36.8999 18.3359C37.1758 18.5278 37.2466 18.7197 37.1597 19C36.9946 19.5757 36.7974 20.1357 36.624 20.7119C36.5137 21.0801 36.3486 21.1597 35.9624 21C34.6309 20.4321 33.481 19.5918 32.4644 18.5757C30.7393 16.8721 29.1792 14.9917 27.2334 13.52C26.7764 13.1758 26.3193 12.856 25.8467 12.5518C23.8618 10.584 26.1069 8.96777 26.627 8.77588C27.1704 8.57568 26.8159 7.8877 25.0591 7.896C23.3022 7.90381 21.6953 8.50391 19.647 9.30371C19.3477 9.42383 19.0322 9.51172 18.7095 9.58398C16.8501 9.22363 14.9199 9.14355 12.9033 9.37598C9.10596 9.80762 6.07275 11.6396 3.84326 14.7681C1.16455 18.5278 0.53418 22.7998 1.30664 27.2559C2.11768 31.9521 4.46582 35.8398 8.07373 38.8799C11.8159 42.0322 16.1255 43.5762 21.041 43.2803C24.0269 43.104 27.3516 42.6963 31.1016 39.4561C32.0469 39.936 33.0396 40.1279 34.686 40.272C35.9546 40.3921 37.1758 40.208 38.1211 40.0078C39.6021 39.688 39.4995 38.2881 38.9639 38.0322C34.623 35.9678 35.5762 36.8081 34.71 36.1279C36.9155 33.4639 40.2402 30.6958 41.54 21.728C41.6426 21.0161 41.5557 20.5679 41.54 19.9917C41.5322 19.6396 41.6108 19.5039 42.0049 19.4639C43.0923 19.3359 44.1479 19.0317 45.1167 18.4878C47.9292 16.9199 49.064 14.3438 49.3315 11.2559C49.3711 10.7837 49.3237 10.2959 48.8354 10.0479ZM24.3262 37.8398C20.1196 34.4639 18.0791 33.3521 17.2358 33.3999C16.4482 33.4482 16.5898 34.3682 16.7632 34.9678C16.9443 35.5601 17.1812 35.9683 17.5117 36.4878C17.7402 36.832 17.8979 37.3442 17.2832 37.728C15.9282 38.584 13.5728 37.4399 13.4624 37.3838C10.7207 35.7358 8.42822 33.5601 6.81348 30.584C5.25342 27.7197 4.34766 24.6479 4.19775 21.3677C4.1582 20.5757 4.38672 20.2959 5.15869 20.1519C6.17529 19.96 7.22314 19.9199 8.23926 20.0718C12.5327 20.7119 16.1885 22.6719 19.2529 25.7759C21.002 27.5439 22.3252 29.6558 23.6885 31.7202C25.1377 33.9121 26.6978 36 28.6831 37.7119C29.3843 38.312 29.9434 38.7681 30.479 39.104C28.8643 39.2881 26.1699 39.3281 24.3262 37.8398ZM26.3433 24.6001C26.3433 24.248 26.6191 23.9678 26.9658 23.9678C27.0444 23.9678 27.1152 23.9839 27.1782 24.0078C27.2651 24.04 27.3438 24.0879 27.4067 24.1602C27.5171 24.272 27.5801 24.4321 27.5801 24.6001C27.5801 24.9521 27.3042 25.2319 26.9575 25.2319C26.6108 25.2319 26.3433 24.9521 26.3433 24.6001ZM32.6064 27.8799C32.2046 28.0479 31.8027 28.1919 31.4165 28.208C30.8179 28.2397 30.1641 27.9922 29.8096 27.688C29.2583 27.2158 28.8643 26.9521 28.6987 26.1279C28.6279 25.7759 28.6675 25.2319 28.7305 24.9199C28.8721 24.248 28.7144 23.8159 28.2495 23.4238C27.8716 23.104 27.3911 23.0161 26.8633 23.0161C26.666 23.0161 26.4849 22.9277 26.3511 22.856C26.1304 22.7441 25.9492 22.4639 26.1226 22.1201C26.1777 22.0078 26.4458 21.7358 26.5088 21.688C27.2256 21.272 28.0527 21.4077 28.8169 21.7197C29.5259 22.0161 30.0615 22.5601 30.834 23.3281C31.6216 24.2559 31.7632 24.5117 32.2124 25.208C32.5669 25.752 32.8901 26.312 33.1104 26.9521C33.2446 27.3521 33.0713 27.6802 32.6064 27.8799Z";

  // src/splash/particles.js
  var clamp = (value) => Math.max(0, Math.min(1, value));
  var ease = (t) => t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
  function random(seed) {
    return () => {
      seed = Math.imul(seed, 1664525) + 1013904223 >>> 0;
      return seed / 4294967296;
    };
  }
  var sampled;
  function sampleWhale() {
    if (sampled) return sampled;
    const mask = document.createElement("canvas");
    mask.width = mask.height = 480;
    const ctx = mask.getContext("2d", { willReadFrequently: true });
    ctx.scale(480 / 50, 480 / 50);
    ctx.fill(new Path2D(WHALE_PATH));
    const pixels = ctx.getImageData(0, 0, 480, 480).data, points = [], rng = random(91);
    for (let y = 2; y < 478; y += 4) for (let x = 2; x < 478; x += 4)
      if (pixels[(y * 480 + x) * 4 + 3] > 150) points.push([x / 480, y / 480]);
    for (let i = points.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [points[i], points[j]] = [points[j], points[i]];
    }
    sampled = points;
    return points;
  }
  function createParticles(root, isReduced = () => false) {
    const palette = ["#3d5ff7", "#4d6bfe", "#6084ff"];
    let canvas, context, sprites, points = [], stars = [], targets = [], bounds, operation, raf = 0, kind = "whale";
    const reduced = () => isReduced() || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    function settle() {
      window.cancelAnimationFrame?.(raf);
      raf = 0;
      const pending = operation;
      operation = null;
      pending?.resolve();
    }
    function stop() {
      settle();
      window.removeEventListener("resize", stop);
      document.removeEventListener("visibilitychange", visibility);
      for (const [target, opacity] of targets) target.style.opacity = opacity;
      targets = [];
      canvas?.remove();
      canvas = context = null;
      points = [];
    }
    function visibility() {
      if (document.hidden && operation) {
        try {
          paint(1);
        } catch {
        }
        settle();
      }
    }
    function setup() {
      if (reduced() || typeof Path2D === "undefined") return false;
      canvas = document.createElement("canvas");
      if (typeof canvas.getContext !== "function") {
        canvas = null;
        return false;
      }
      context = canvas.getContext("2d");
      if (!context) {
        canvas = null;
        return false;
      }
      bounds = root.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return false;
      canvas.className = "dsu-particles";
      canvas.setAttribute("aria-hidden", "true");
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(bounds.width * dpr);
      canvas.height = Math.round(bounds.height * dpr);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      root.appendChild(canvas);
      sprites = palette.map((color) => {
        const sprite = document.createElement("canvas");
        sprite.width = sprite.height = 40;
        const g = sprite.getContext("2d"), gradient = g.createRadialGradient(20, 20, 0, 20, 20, 20);
        gradient.addColorStop(0, color + "ed");
        gradient.addColorStop(0.2, color + "bd");
        gradient.addColorStop(0.4, color + "40");
        gradient.addColorStop(1, color + "00");
        g.fillStyle = gradient;
        g.fillRect(0, 0, 40, 40);
        return sprite;
      });
      const rng = random(731);
      stars = Array.from({ length: 220 }, () => ({ x: rng() * bounds.width, y: rng() * bounds.height, r: 0.35 + rng() * 0.65, a: 0.09 + rng() * 0.18 }));
      window.addEventListener("resize", stop);
      document.addEventListener("visibilitychange", visibility);
      return true;
    }
    function paint(t) {
      const ctx = context;
      ctx.clearRect(0, 0, bounds.width, bounds.height);
      ctx.globalCompositeOperation = "source-over";
      for (const s of stars) {
        ctx.globalAlpha = s.a;
        ctx.fillStyle = palette[2];
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const p of points) {
        const u = kind === "whale" ? clamp((t - p.delay * 0.55) / 0.74) : clamp(t), k = ease(u);
        p.x = (1 - k) ** 2 * p.sx + 2 * (1 - k) * k * p.mx + k ** 2 * p.tx;
        p.y = (1 - k) ** 2 * p.sy + 2 * (1 - k) * k * p.my + k ** 2 * p.ty;
        if (kind === "whale" && u > 0.04 && u < 0.93) {
          const tail = Math.min(1, (1 - k) * 1.8) * 20, angle = Math.atan2(p.ty - p.y, p.tx - p.x);
          ctx.globalAlpha = 0.2 * (1 - k);
          ctx.strokeStyle = palette[p.color];
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(p.x - Math.cos(angle) * tail, p.y - Math.sin(angle) * tail);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
        }
        ctx.globalAlpha = kind === "whale" ? 0.72 + 0.2 * Math.sin(p.shimmer + t * 3) : kind === "data" ? 0.16 : 0.32;
        const glow = p.r * (kind === "whale" ? 7 : 4);
        ctx.drawImage(sprites[p.color], p.x - glow / 2, p.y - glow / 2, glow, glow);
        ctx.fillStyle = palette[p.color];
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const [target] of targets) target.style.opacity = String(kind === "whale" ? 0.07 * clamp((t - 0.66) / 0.34) : 0);
      ctx.globalAlpha = 1;
      if (t === 1) canvas.dataset.state = "ready";
    }
    function animate(duration) {
      settle();
      if (reduced() || !canvas || !points.length) {
        stop();
        return Promise.resolve();
      }
      canvas.dataset.kind = kind;
      canvas.dataset.count = String(points.length);
      canvas.dataset.state = "animating";
      return new Promise((resolve) => {
        const start = performance.now();
        operation = { resolve };
        const frame = (now) => {
          if (!operation) return;
          try {
            const t = Math.min(1, (now - start) / Math.max(1, duration));
            paint(t);
            if (t === 1) settle();
            else raf = window.requestAnimationFrame(frame);
          } catch {
            stop();
          }
        };
        raf = window.requestAnimationFrame(frame);
      });
    }
    function play(target, duration = 4400) {
      stop();
      if (!target) return Promise.resolve();
      try {
        if (!setup()) {
          stop();
          return Promise.resolve();
        }
        const rect = target.getBoundingClientRect(), size = Math.min(rect.width, rect.height);
        if (!size) {
          stop();
          return Promise.resolve();
        }
        targets.push([target, target.style.opacity]);
        target.style.opacity = "0";
        const cx = rect.left - bounds.left + rect.width / 2, cy = rect.top - bounds.top + rect.height / 2;
        const rng = random(731), count = Math.round(Math.min(3800, Math.max(1e3, bounds.width * bounds.height / 350)));
        points = sampleWhale().slice(0, count).map(([x, y], i) => {
          const a = rng() * Math.PI * 2, radius = Math.max(bounds.width, bounds.height) * (0.25 + rng() * 0.38);
          const sx = cx + Math.cos(a) * radius, sy = cy + Math.sin(a) * radius * 0.68;
          const tx = cx + (x - 0.5 + (rng() - 0.5) * 6e-3) * size, ty = cy + (y - 0.5 + (rng() - 0.5) * 6e-3) * size;
          const bend = (rng() - 0.5) * 0.9;
          return {
            x: sx,
            y: sy,
            sx,
            sy,
            tx,
            ty,
            mx: (sx + tx) / 2 - (ty - sy) * bend,
            my: (sy + ty) / 2 + (tx - sx) * bend,
            delay: rng() * 0.28,
            r: 0.75 + rng() * 0.72,
            color: i % 3,
            shimmer: rng() * Math.PI * 2
          };
        });
        kind = "whale";
        return animate(duration);
      } catch {
        stop();
        return Promise.resolve();
      }
    }
    function morph(next, target, duration = 2300) {
      if (!canvas || reduced()) {
        stop();
        return Promise.resolve();
      }
      try {
        const rng = random(173), rect = target?.getBoundingClientRect();
        const cx = rect ? rect.left - bounds.left + rect.width / 2 : bounds.width / 2;
        const cy = rect ? rect.top - bounds.top + rect.height / 2 : bounds.height * 0.45;
        const size = rect ? Math.min(rect.width, rect.height) : Math.min(bounds.width, bounds.height);
        for (let i = 0; i < points.length; i++) {
          const p = points[i], a = rng() * Math.PI * 2, r = size * (0.375 + (rng() - 0.5) * 0.028);
          p.sx = p.x;
          p.sy = p.y;
          p.tx = next === "ring" ? cx + Math.cos(a) * r : bounds.width * ((i % 2 ? 0.675 : 0.19) + i % 55 / 55 * 0.135);
          p.ty = next === "ring" ? cy + Math.sin(a) * r : bounds.height * (0.35 + Math.floor(i / 110) / Math.ceil(points.length / 110) * 0.24);
          p.mx = (p.sx + p.tx) / 2;
          p.my = (p.sy + p.ty) / 2;
        }
        kind = next;
        return animate(duration);
      } catch {
        stop();
        return Promise.resolve();
      }
    }
    return { play, morph, stop };
  }

  // src/splash/steps.js
  var STEPS = [
    {
      zh: "需要访问许可",
      en: "ACCESS PERMISSION REQUIRED",
      say: "Access permission required.",
      audio: "line-1",
      log: "等待用户授权…",
      logEn: "AWAITING OPERATOR CONSENT",
      badge: "AUTHORIZATION",
      action: "grant",
      btnZh: "授予访问权限",
      btnEn: "GRANT ACCESS",
      hold: 900,
      progress: 0.34
    },
    {
      zh: "身份资料确认",
      en: "IDENTITY VERIFICATION",
      say: "Identity verification.",
      audio: "line-2",
      log: "核对身份资料…",
      logEn: "MATCHING OPERATOR RECORD",
      badge: "IDENTITY",
      action: "confirm",
      btnZh: "确认身份",
      btnEn: "CONFIRM IDENTITY",
      hold: 700,
      progress: 0.5
    },
    {
      zh: "接入序列启动",
      en: "ACCESS SEQUENCE INITIATED",
      say: "Access request received.",
      audio: "line-3",
      log: "粒子阵列就绪，正在建立会话通道…",
      logEn: "PARTICLE ARRAY READY",
      badge: "REQUEST",
      action: "auto",
      hold: 1200,
      progress: 0.66,
      assembleLogo: true
    },
    {
      zh: "开始读取权限",
      en: "PERMISSION READ STARTED",
      say: "Beginning permission read.",
      audio: "line-4",
      log: "开始读取权限，索引工作区与会话…",
      logEn: "READING PERMISSION SET",
      badge: "READ",
      action: "auto",
      hold: 1200,
      progress: 0.8,
      hex: true
    },
    {
      zh: "读取完毕 · 核验通过",
      en: "READ COMPLETE · VERIFIED",
      say: "Read complete. Verification passed.",
      audio: "line-5",
      log: "读取完毕，核验通过，权限已授予",
      logEn: "PERMISSION AUTHORIZED",
      badge: "VERIFY",
      action: "auto",
      hold: 1600,
      progress: 0.93,
      reticle: true
    }
  ];

  // src/splash/dom.js
  function el(tag, cls, text2) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text2 != null) n.textContent = text2;
    return n;
  }
  var metalSeq = 0;
  function svgWhale(cls) {
    var ns = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 50 50");
    svg.setAttribute("aria-hidden", "true");
    if (cls) svg.setAttribute("class", cls);
    var gid = "dsu-metal-" + ++metalSeq;
    var defs = document.createElementNS(ns, "defs");
    var lg = document.createElementNS(ns, "linearGradient");
    lg.setAttribute("id", gid);
    lg.setAttribute("x1", "0.10");
    lg.setAttribute("y1", "0");
    lg.setAttribute("x2", "0.62");
    lg.setAttribute("y2", "1");
    var stops = [
      [0, "#ffffff", "0.24"],
      /* 左上打高光（0.4 在浅色主题下太抢，会盖掉剪影） */
      [0.4, "#ffffff", "0"],
      [0.62, "#000000", "0"],
      [1, "#000000", "0.20"]
      /* 右下压阴影 */
    ];
    for (var i = 0; i < stops.length; i++) {
      var st = document.createElementNS(ns, "stop");
      st.setAttribute("offset", String(stops[i][0]));
      st.setAttribute("stop-color", stops[i][1]);
      st.setAttribute("stop-opacity", stops[i][2]);
      lg.appendChild(st);
    }
    defs.appendChild(lg);
    svg.appendChild(defs);
    var p = document.createElementNS(ns, "path");
    p.setAttribute("d", WHALE_PATH);
    p.setAttribute("fill-rule", "nonzero");
    svg.appendChild(p);
    var shine = document.createElementNS(ns, "path");
    shine.setAttribute("d", WHALE_PATH);
    shine.setAttribute("fill-rule", "nonzero");
    shine.style.fill = "url(#" + gid + ")";
    svg.appendChild(shine);
    return svg;
  }

  // src/splash/decode.js
  function typeIn(host, text2, stagger, mode) {
    host.textContent = "";
    var frag = document.createDocumentFragment();
    var slots = [];
    var n = 0;
    for (var i = 0; i < text2.length; i++) {
      var ch = text2.charAt(i);
      if (ch === " ") {
        frag.appendChild(document.createTextNode(" "));
        continue;
      }
      var decode = mode === "decode";
      var s = el("span", ch === "·" ? "dsu-ch dsu-sep" : "dsu-ch", decode ? glyphFor(ch) : ch);
      s.style.transitionDelay = Math.round(n * stagger) + "ms";
      if (decode) slots.push({ node: s, text: ch, delay: Math.round(n * stagger) });
      frag.appendChild(s);
      n++;
    }
    host.appendChild(frag);
    return slots;
  }
  var GLYPH_WIDE = "アイウエオカキクケコサシスセソタチツテトナニヌネノ";
  var GLYPH_NARROW = "0123456789ABCDEF";
  function glyphFor(ch) {
    var wide = ch.charCodeAt(0) > 11903;
    var pool = wide ? GLYPH_WIDE : GLYPH_NARROW;
    return pool.charAt(Math.floor(Math.random() * pool.length));
  }
  var decodeTimer = null;
  var decodePending = [];
  var DECODE_TICK = 55;
  function startDecode(slots) {
    stopDecode();
    if (!slots || !slots.length) return;
    decodePending = [];
    for (var i = 0; i < slots.length; i++) {
      var s = slots[i];
      decodePending.push({
        node: s.node,
        text: s.text,
        lockAt: s.delay + 100 + Math.random() * 180
      });
    }
    var t0 = Date.now();
    decodeTimer = setInterval(function() {
      var now = Date.now() - t0;
      var rest = [];
      for (var j = 0; j < decodePending.length; j++) {
        var d = decodePending[j];
        if (now >= d.lockAt) d.node.textContent = d.text;
        else {
          d.node.textContent = glyphFor(d.text);
          rest.push(d);
        }
      }
      decodePending = rest;
      if (!decodePending.length) stopDecode();
    }, DECODE_TICK);
  }
  function stopDecode() {
    if (decodeTimer) {
      clearInterval(decodeTimer);
      decodeTimer = null;
    }
    for (var i = 0; i < decodePending.length; i++) {
      decodePending[i].node.textContent = decodePending[i].text;
    }
    decodePending = [];
  }

  // src/splash/templates/ambient.html
  var ambient_default = '<div class="dsu-atmo">\n</div>\n<canvas class="dsu-field" aria-hidden="true">\n</canvas>\n<div class="dsu-beams">\n</div>\n<div class="dsu-floor">\n</div>\n<div class="dsu-plate">\n</div>\n<div class="dsu-vignette">\n</div>\n<div class="dsu-watermark">\n</div>\n<div class="dsu-grain">\n</div>\n';

  // src/splash/templates/intro.html
  var intro_default = '<div class="dsu-black">\n<div class="dsu-black-inner">\n</div>\n<div class="dsu-sweep">\n</div>\n</div>\n<div class="dsu-wash">\n</div>\n<div class="dsu-sheen">\n</div>\n';

  // src/splash/templates/archive.html
  var archive_default = '<header class="dsu-brand">\n<div class="dsu-brand-1">\n</div>\n<div class="dsu-brand-2">\n</div>\n<div class="dsu-brand-3">\n<b>\n</b>\n<span>\n</span>\n</div>\n</header>\n<div class="dsu-stepcount">[ 00 / 06 ] INIT</div>\n<div class="dsu-center">\n<div class="dsu-status">\n<span class="dsu-status-zh">\n</span>\n<i class="dsu-caret">\n</i>\n</div>\n<div class="dsu-sub-en">\n</div>\n<div class="dsu-rule">\n</div>\n<div class="dsu-logo">\n</div>\n<div class="dsu-dots" hidden>\n</div>\n</div>\n<div class="dsu-idline">\n</div>\n<div class="dsu-facts dsu-facts-1">\n</div>\n<div class="dsu-facts dsu-facts-2">\n</div>\n<div class="dsu-reticle">\n</div>\n<div class="dsu-hex" aria-hidden="true" hidden>\n</div>\n<div class="dsu-readout" hidden>\n</div>\n<div class="dsu-trace">\n</div>\n';

  // src/splash/templates/welcome.html
  var welcome_default = '<div class="dsu-welcome">\n<div class="dsu-w1">WELCOME BACK</div>\n<div class="dsu-w2">\n</div>\n<div class="dsu-w3">\n</div>\n<div class="dsu-w4">\n</div>\n</div>\n';

  // src/splash/templates/interaction.html
  var interaction_default = '<div class="dsu-action">\n<div class="dsu-card" hidden>\n</div>\n<button class="dsu-btn" type="button">\n<span class="dsu-btn-zh">\n</span>\n<span class="dsu-btn-en">\n</span>\n</button>\n<div class="dsu-hint">\n</div>\n</div>\n';

  // src/splash/templates/chrome.html
  var chrome_default = '<div class="dsu-frame">\n<i class="dsu-corner dsu-c-tl">\n</i>\n<i class="dsu-corner dsu-c-tr">\n</i>\n<i class="dsu-corner dsu-c-bl">\n</i>\n<i class="dsu-corner dsu-c-br">\n</i>\n<div class="dsu-scanline">\n</div>\n</div>\n<div class="dsu-slats">\n</div>\n<div class="dsu-voice">\n<i>\n</i>\n<i>\n</i>\n<i>\n</i>\n<i>\n</i>\n<i>\n</i>\n</div>\n<div class="dsu-meta">\n<span class="dsu-meta-1">\n</span>\n<span class="dsu-meta-2">\n</span>\n</div>\n<div class="dsu-checks">\n</div>\n<footer class="dsu-foot">\n<span>\n</span>\n<i>\n</i>\n</footer>\n<div class="dsu-subtitle">\n<span class="dsu-sub-zh">\n</span>\n<span class="dsu-sub-en2">\n</span>\n</div>\n<div class="dsu-progress">\n<i>\n</i>\n</div>\n<div class="dsu-bloom">\n</div>\n<div class="dsu-streak">\n</div>\n<div class="dsu-tear">\n</div>\n<div class="dsu-flash">\n</div>\n';

  // src/splash/view.js
  function createView(C, F, STEPS2, factText) {
    var ROOT_ID = "dsh-startup-root";
    var root = document.getElementById(ROOT_ID);
    if (!root) {
      root = el("div");
      root.id = ROOT_ID;
      root.className = "dsu-root";
      document.body.appendChild(root);
    }
    root.setAttribute("lang", "zh-CN");
    root.setAttribute("aria-label", "启动界面");
    var ui = {};
    var clockTimer = null;
    var html = ambient_default + intro_default + archive_default + welcome_default + interaction_default + chrome_default;
    root.innerHTML = html;
    function q(sel) {
      return root.querySelector(sel);
    }
    ui.plate = q(".dsu-plate");
    ui.watermark = q(".dsu-watermark");
    ui.black = q(".dsu-black");
    ui.blackInner = q(".dsu-black-inner");
    ui.sweep = q(".dsu-sweep");
    ui.wash = q(".dsu-wash");
    ui.sheen = q(".dsu-sheen");
    ui.flash = q(".dsu-flash");
    ui.bloom = q(".dsu-bloom");
    ui.streak = q(".dsu-streak");
    ui.tear = q(".dsu-tear");
    ui.vignette = q(".dsu-vignette");
    ui.brand = q(".dsu-brand");
    ui.center = q(".dsu-center");
    ui.brand1 = q(".dsu-brand-1");
    ui.brand2 = q(".dsu-brand-2");
    ui.brand3b = q(".dsu-brand-3 b");
    ui.brand3s = q(".dsu-brand-3 span");
    ui.stepcount = q(".dsu-stepcount");
    ui.status = q(".dsu-status");
    ui.statusZh = q(".dsu-status-zh");
    ui.caret = q(".dsu-caret");
    ui.subEn = q(".dsu-sub-en");
    ui.rule = q(".dsu-rule");
    ui.logo = q(".dsu-logo");
    ui.dots = q(".dsu-dots");
    ui.idline = q(".dsu-idline");
    ui.fact1 = q(".dsu-facts-1");
    ui.fact2 = q(".dsu-facts-2");
    ui.reticle = q(".dsu-reticle");
    ui.hex = q(".dsu-hex");
    ui.readout = q(".dsu-readout");
    ui.trace = q(".dsu-trace");
    ui.welcome = q(".dsu-welcome");
    ui.w1 = q(".dsu-w1");
    ui.w2 = q(".dsu-w2");
    ui.w3 = q(".dsu-w3");
    ui.w4 = q(".dsu-w4");
    ui.action = q(".dsu-action");
    ui.card = q(".dsu-card");
    ui.btn = q(".dsu-btn");
    ui.btnZh = q(".dsu-btn-zh");
    ui.btnEn = q(".dsu-btn-en");
    ui.hint = q(".dsu-hint");
    ui.foot = q(".dsu-foot");
    ui.footText = q(".dsu-foot span");
    ui.subZh = q(".dsu-sub-zh");
    ui.subEn2 = q(".dsu-sub-en2");
    ui.progress = q(".dsu-progress");
    ui.bar = q(".dsu-progress i");
    ui.frame = q(".dsu-frame");
    ui.scanline = q(".dsu-scanline");
    ui.slats = q(".dsu-slats");
    ui.voice = q(".dsu-voice");
    ui.meta = q(".dsu-meta");
    ui.meta1 = q(".dsu-meta-1");
    ui.meta2 = q(".dsu-meta-2");
    ui.atmo = q(".dsu-atmo");
    ui.field = q(".dsu-field");
    ui.beams = q(".dsu-beams");
    ui.floor = q(".dsu-floor");
    ui.checks = q(".dsu-checks");
    ui.action.hidden = true;
    (function blackStage() {
      var inner = ui.blackInner;
      var whale = svgWhale("dsu-whale");
      inner.appendChild(whale);
      inner.appendChild(el("div", "dsu-black-zh", C.orgZh));
      var en = el("div", "dsu-black-en", C.orgEn);
      inner.appendChild(en);
      inner.appendChild(el("div", "dsu-black-sub", C.orgSub));
      ui.blackEn = en;
    })();
    (function logoStage() {
      ui.logo.appendChild(svgWhale());
      ui.logo.appendChild(el("div", "dsu-logolabel", "D E E P S E E K"));
    })();
    (function welcomeLogo() {
      ui.w3.appendChild(svgWhale());
      ui.welcomeMark = el("span", "dsu-w3label");
      ui.w3.appendChild(ui.welcomeMark);
    })();
    (function watermark() {
      var boxes = [
        [0.6, 0.02, 0.16, 0.96],
        [0.78, 0.02, 0.16, 0.96],
        [0.96, 0.02, 0.16, 0.96],
        [0.05, 0.02, 0.1, 0.5]
      ];
      for (var i = 0; i < boxes.length; i++) {
        var b = boxes[i];
        var depth = i < 1 ? " dsu-wm-far" : i < 3 ? " dsu-wm-mid" : " dsu-wm-near";
        var n = el("div", "dsu-wm" + depth);
        n.style.left = b[0] * 100 + "%";
        n.style.top = b[1] * 100 + "%";
        n.style.width = b[2] * 100 + "%";
        n.style.height = b[3] * 100 + "%";
        ui.watermark.appendChild(n);
      }
    })();
    (function slatsAndMeta() {
      for (var i = 0; i < STEPS2.length + 1; i++) ui.slats.appendChild(el("i", "dsu-slat"));
      ui.factModel = el("b");
      ui.factSandbox = el("b");
      ui.factBundles = el("b");
      ui.fact1.appendChild(el("span", null, "· MODEL : "));
      ui.fact1.appendChild(ui.factModel);
      ui.fact2.appendChild(el("span", null, "· SANDBOX : "));
      ui.fact2.appendChild(ui.factSandbox);
      ui.fact2.appendChild(el("span", null, " · BUNDLES : "));
      ui.fact2.appendChild(ui.factBundles);
      paintClock();
      clockTimer = setInterval(paintClock, 1e3);
    })();
    (function trace() {
      var ns = "http://www.w3.org/2000/svg";
      var svg = document.createElementNS(ns, "svg");
      svg.setAttribute("viewBox", "0 0 520 46");
      var base = document.createElementNS(ns, "line");
      base.setAttribute("x1", "0");
      base.setAttribute("y1", "23");
      base.setAttribute("x2", "520");
      base.setAttribute("y2", "23");
      base.setAttribute("class", "dsu-trace-base");
      svg.appendChild(base);
      for (var i = 0; i <= 20; i++) {
        var tick = document.createElementNS(ns, "line");
        var tx = i * 26;
        tick.setAttribute("x1", String(tx));
        tick.setAttribute("y1", "19");
        tick.setAttribute("x2", String(tx));
        tick.setAttribute("y2", "27");
        tick.setAttribute("class", "dsu-trace-tick");
        svg.appendChild(tick);
      }
      var phase;
      function tracePathAt(now) {
        var drift = now * 34e-5;
        var d = "M0 23";
        for (var x = 0; x <= 520; x += 8) {
          var env = Math.sin(x / 520 * Math.PI);
          var amp = (Math.sin(x * 0.035 + phase + drift) * 5 + Math.sin(x * 0.011 + phase * 1.7 - drift * 0.62) * 3) * env;
          d += " L" + x + " " + (23 + amp).toFixed(1);
        }
        return d;
      }
      var path = document.createElementNS(ns, "path");
      path.setAttribute("class", "dsu-trace-line");
      svg.appendChild(path);
      var cursor = document.createElementNS(ns, "line");
      cursor.setAttribute("x1", "0");
      cursor.setAttribute("y1", "2");
      cursor.setAttribute("x2", "0");
      cursor.setAttribute("y2", "44");
      cursor.setAttribute("class", "dsu-trace-cursor");
      svg.appendChild(cursor);
      ui.trace.appendChild(svg);
      ui.tracePath = path;
      ui.updateTrace = function() {
        var seed = String(F.hash || "DSHBOOT");
        var hash = 2166136261;
        for (var i2 = 0; i2 < seed.length; i2++) hash = Math.imul(hash ^ seed.charCodeAt(i2), 16777619) >>> 0;
        phase = hash % 628 / 100;
        path.setAttribute("d", tracePathAt(0));
      };
      ui.traceTimer = setInterval(function() {
        path.setAttribute("d", tracePathAt(Date.now()));
      }, 90);
    })();
    (function checks() {
      var rows = { profile: "PROFILE", bundleCount: "BUNDLES", model: "MODEL", sandbox: "SANDBOX", sessions: "SESSIONS" };
      var checksHead = el("div", "dsu-checks-h", "SELF-CHECK / ");
      checksHead.appendChild(el("span", "dsu-live", "LIVE"));
      ui.checks.appendChild(checksHead);
      ui.checkValues = {};
      for (var key in rows) {
        var row = el("div", "dsu-check");
        ui.checkValues[key] = el("span", "dsu-check-v");
        row.appendChild(el("span", "dsu-check-k", rows[key]));
        row.appendChild(ui.checkValues[key]);
        row.appendChild(el("i"));
        ui.checks.appendChild(row);
      }
    })();
    (function reticle() {
      var ns = "http://www.w3.org/2000/svg";
      var svg = document.createElementNS(ns, "svg");
      svg.setAttribute("viewBox", "0 0 400 400");
      function arc(cx, cy, r, a0, a1, cls, cap) {
        var rad2 = function(d2) {
          return (d2 - 90) * Math.PI / 180;
        };
        var x0 = cx + r * Math.cos(rad2(a0)), y0 = cy + r * Math.sin(rad2(a0));
        var x1 = cx + r * Math.cos(rad2(a1)), y1 = cy + r * Math.sin(rad2(a1));
        var large = a1 - a0 > 180 ? 1 : 0;
        var p = document.createElementNS(ns, "path");
        p.setAttribute("d", "M" + x0.toFixed(2) + " " + y0.toFixed(2) + " A" + r + " " + r + " 0 " + large + " 1 " + x1.toFixed(2) + " " + y1.toFixed(2));
        p.setAttribute("class", cls);
        if (cap) p.setAttribute("stroke-linecap", cap);
        return { node: p, x: x1, y: y1, x0, y0 };
      }
      var gA = document.createElementNS(ns, "g");
      gA.setAttribute("class", "dsu-ret-rot-a");
      var a = arc(200, 200, 150, 215, 505, "dsu-ring-a", "round");
      gA.appendChild(a.node);
      var da = document.createElementNS(ns, "circle");
      da.setAttribute("class", "dsu-dot-a");
      da.setAttribute("cx", a.x.toFixed(2));
      da.setAttribute("cy", a.y.toFixed(2));
      da.setAttribute("r", "7");
      gA.appendChild(da);
      svg.appendChild(gA);
      var gB = document.createElementNS(ns, "g");
      gB.setAttribute("class", "dsu-ret-rot-b");
      var b = arc(200, 200, 104, 200, 490, "dsu-ring-b", "round");
      gB.appendChild(b.node);
      var db = document.createElementNS(ns, "circle");
      db.setAttribute("class", "dsu-dot-b");
      db.setAttribute("cx", b.x0.toFixed(2));
      db.setAttribute("cy", b.y0.toFixed(2));
      db.setAttribute("r", "4");
      gB.appendChild(db);
      svg.appendChild(gB);
      var gC = document.createElementNS(ns, "g");
      var bl = arc(200, 200, 62, 118, 242, "dsu-bracket", "round");
      var br = arc(200, 200, 62, 298, 62, "dsu-bracket", "round");
      gC.appendChild(bl.node);
      gC.appendChild(br.node);
      svg.appendChild(gC);
      var pts = [[152, 132], [252, 268], [278, 150]];
      for (var i = 0; i < pts.length; i++) {
        var c = document.createElementNS(ns, "circle");
        c.setAttribute("class", "dsu-dot-o");
        c.setAttribute("cx", pts[i][0]);
        c.setAttribute("cy", pts[i][1]);
        c.setAttribute("r", "2.8");
        svg.appendChild(c);
      }
      var gT = document.createElementNS(ns, "g");
      gT.setAttribute("class", "dsu-ret-ticks");
      var TICKS = 48;
      for (var t = 0; t < TICKS; t++) {
        var deg = t / TICKS * 360 - 90;
        var rad = deg * Math.PI / 180;
        var long = t % 4 === 0;
        var r0 = 133;
        var r1 = long ? 143 : 138;
        var line = document.createElementNS(ns, "line");
        line.setAttribute("class", "dsu-tick" + (long ? " dsu-tick-major" : ""));
        line.setAttribute("x1", (200 + r0 * Math.cos(rad)).toFixed(2));
        line.setAttribute("y1", (200 + r0 * Math.sin(rad)).toFixed(2));
        line.setAttribute("x2", (200 + r1 * Math.cos(rad)).toFixed(2));
        line.setAttribute("y2", (200 + r1 * Math.sin(rad)).toFixed(2));
        line.style.animationDelay = Math.round(t * 32) + "ms";
        gT.appendChild(line);
      }
      svg.appendChild(gT);
      var gD = document.createElementNS(ns, "g");
      gD.setAttribute("class", "dsu-ret-data");
      var DATA_TICKS = 40;
      var ticks = [];
      for (var d = 0; d < DATA_TICKS; d++) {
        var radD = (d / DATA_TICKS * 360 - 90) * Math.PI / 180;
        var x = Math.cos(radD), y = Math.sin(radD);
        var lineD = document.createElementNS(ns, "line");
        lineD.setAttribute("class", "dsu-tick-data");
        lineD.setAttribute("x1", (200 + 112 * x).toFixed(2));
        lineD.setAttribute("y1", (200 + 112 * y).toFixed(2));
        lineD.style.animationDelay = Math.round(d * 26) + "ms";
        gD.appendChild(lineD);
        ticks.push({ line: lineD, x, y });
      }
      ui.updateReticle = function() {
        var lit = Math.max(6, Math.min(DATA_TICKS, Number(F.bundleCount) || 12));
        ticks.forEach(function({ line: line2, x: x2, y: y2 }, i2) {
          var radius = i2 < lit ? 120 : 116;
          line2.classList.toggle("dsu-lit", i2 < lit);
          line2.setAttribute("x2", (200 + radius * x2).toFixed(2));
          line2.setAttribute("y2", (200 + radius * y2).toFixed(2));
        });
      };
      svg.appendChild(gD);
      var comet = document.createElementNS(ns, "circle");
      comet.setAttribute("class", "dsu-ret-comet");
      comet.setAttribute("cx", "200");
      comet.setAttribute("cy", "200");
      comet.setAttribute("r", "150");
      comet.setAttribute("pathLength", "100");
      comet.setAttribute("stroke-dasharray", "8 92");
      svg.appendChild(comet);
      var ping = document.createElementNS(ns, "circle");
      ping.setAttribute("class", "dsu-ping");
      ping.setAttribute("cx", "200");
      ping.setAttribute("cy", "200");
      ping.setAttribute("r", "150");
      svg.appendChild(ping);
      ui.reticle.appendChild(svg);
      ui.reticleScan = el("div", "dsu-ret-scan");
      ui.reticle.appendChild(ui.reticleScan);
    })();
    function paintClock() {
      var d = /* @__PURE__ */ new Date();
      var pad = function(n) {
        return (n < 10 ? "0" : "") + n;
      };
      ui.meta2.textContent = pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds());
    }
    function updateContent() {
      root.classList.toggle("dsu-dark", C.theme === "dark");
      root.style.setProperty("--dsu-speed", String(C.speed));
      root.style.setProperty("--dsu-accent", C.accent);
      root.style.setProperty("--dsu-glitch-a", C.glitchA);
      root.style.setProperty("--dsu-glitch-b", C.glitchB);
      ui.brand1.textContent = C.brand1;
      ui.brand2.textContent = C.brand2;
      ui.brand3b.textContent = C.brand3a;
      ui.brand3s.textContent = C.brand3b;
      ui.footText.textContent = C.footer;
      ui.w2.textContent = C.welcomeBox;
      ui.w1.textContent = formatCopy(C.welcomeEyebrow, C, F);
      ui.welcomeMark.textContent = formatCopy(C.welcomeMark, C, F);
      ui.w4.textContent = formatCopy(C.welcomeTemplate, C, F);
      ui.idline.textContent = formatCopy(C.identityLine, C, F);
      ui.brand.hidden = !C.show.brand;
      ui.idline.hidden = !C.show.id;
      ui.fact1.hidden = ui.fact2.hidden = ui.meta.hidden = !C.show.metadata;
      ui.checks.hidden = !C.show.selfCheck;
      ui.foot.hidden = !C.show.footer;
      ui.subEn.hidden = ui.subEn2.hidden = ui.btnEn.hidden = !C.show.english;
      ui.meta1.textContent = "REV " + factText(F.version) + " · " + factText(F.profile) + " PROFILE";
      ui.factModel.textContent = factText(F.model);
      ui.factSandbox.textContent = factText(F.sandbox);
      ui.factBundles.textContent = factText(F.bundleCount);
      for (var key in ui.checkValues) ui.checkValues[key].textContent = factText(F[key]);
      ui.updateTrace();
      ui.updateReticle();
    }
    updateContent();
    return { root, ui, updateContent, dispose() {
      if (clockTimer) clearInterval(clockTimer);
      if (ui.traceTimer) {
        clearInterval(ui.traceTimer);
        ui.traceTimer = null;
      }
    } };
  }

  // src/splash/field.js
  function createField(C, F, ui) {
    var fieldHandle = null;
    function stopField() {
      if (!fieldHandle) return;
      fieldHandle.stop();
      fieldHandle = null;
    }
    function startField() {
      stopField();
      var cv = ui.field;
      if (!cv || typeof cv.getContext !== "function") return;
      var ctx = null;
      try {
        ctx = cv.getContext("2d");
      } catch (e) {
        return;
      }
      if (!ctx) return;
      var reduced = false;
      try {
        reduced = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
      } catch (e) {
      }
      var dpr = Math.min(1.75, Math.max(1, Number(window.devicePixelRatio) || 1));
      var W = 0;
      var H = 0;
      var raf = 0;
      var frames = 0;
      var startedAt = Date.now();
      function fieldNow() {
        return Math.max(0, Date.now() - startedAt);
      }
      var palette = C.theme === "dark" ? { cool: "96,132,255", warm: "77,107,254", dim: "130,161,246" } : { cool: "61,95,210", warm: "77,107,254", dim: "70,97,148" };
      var state = 2166136261;
      var seed = String(F.hash || "DSHBOOT") + "|" + String(F.profile || "") + "|" + String(F.bundleCount || "");
      for (var k = 0; k < seed.length; k++) {
        state ^= seed.charCodeAt(k);
        state = Math.imul(state, 16777619) >>> 0;
      }
      function rand() {
        state = Math.imul(state, 1664525) + 1013904223 >>> 0;
        return state / 4294967296;
      }
      var motes = [];
      var ribbons = [];
      var columns = [];
      function resize() {
        W = Math.max(1, Number(cv.clientWidth) || Number(cv.parentNode?.clientWidth) || Number(window.innerWidth) || 1600);
        H = Math.max(1, Number(cv.clientHeight) || Number(cv.parentNode?.clientHeight) || Number(window.innerHeight) || 1020);
        cv.width = Math.round(W * dpr);
        cv.height = Math.round(H * dpr);
        if (cv.style) {
          cv.style.width = "100%";
          cv.style.height = "100%";
        }
        if (typeof ctx.setTransform === "function") ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        spawn();
      }
      function spawn() {
        motes.length = 0;
        ribbons.length = 0;
        columns.length = 0;
        var count = Math.round(Math.min(150, Math.max(74, W * H / 13500)));
        for (var i = 0; i < count; i++) {
          motes.push({
            x: rand() * W,
            y: rand() * H,
            z: 0.24 + rand() * 0.76,
            r: 0.35 + rand() * 1.35,
            ax: 10 + rand() * 54,
            ay: 7 + rand() * 38,
            sp: 25e-6 + rand() * 75e-6,
            ph: rand() * Math.PI * 2,
            tw: 28e-5 + rand() * 66e-5,
            warm: rand() < 0.24
          });
        }
        for (var r = 0; r < 4; r++) {
          ribbons.push({
            y: 0.2 + r * 0.18 + rand() * 0.055,
            amp: 0.028 + rand() * 0.042,
            sp: 22e-6 + rand() * 26e-6,
            ph: rand() * Math.PI * 2,
            wide: 5 + rand() * 8,
            warm: r === 1
          });
        }
        for (var c = 0; c < 12; c++) {
          columns.push({
            side: c % 2,
            x: c < 6 ? 0.025 + rand() * 0.12 : 0.855 + rand() * 0.12,
            y: rand(),
            len: 24 + rand() * 86,
            sp: 6e-6 + rand() * 12e-6
          });
        }
      }
      function drawRibbon(r, now) {
        var drift = now * r.sp;
        var x0 = -W * 0.12;
        var x1 = W * 1.12;
        var y0 = H * (r.y + Math.sin(drift + r.ph) * r.amp);
        var y1 = H * (r.y + Math.cos(drift * 0.82 + r.ph) * r.amp * 1.25);
        var c1 = H * (r.y + Math.sin(drift * 0.64 + r.ph) * r.amp * 2.1);
        var c2 = H * (r.y + Math.cos(drift * 0.57 + r.ph * 1.4) * r.amp * 2.4);
        var rgb = r.warm ? palette.warm : palette.cool;
        var grad = ctx.createLinearGradient(0, 0, W, 0);
        grad.addColorStop(0, "rgba(" + rgb + ",0)");
        grad.addColorStop(0.22, "rgba(" + rgb + "," + (C.theme === "dark" ? 0.055 : 0.045) + ")");
        grad.addColorStop(0.5, "rgba(" + rgb + "," + (C.theme === "dark" ? 0.14 : 0.085) + ")");
        grad.addColorStop(0.78, "rgba(" + rgb + "," + (C.theme === "dark" ? 0.05 : 0.04) + ")");
        grad.addColorStop(1, "rgba(" + rgb + ",0)");
        ctx.strokeStyle = grad;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.bezierCurveTo(W * 0.28, c1, W * 0.7, c2, x1, y1);
        ctx.lineWidth = r.wide;
        ctx.globalAlpha = 0.16;
        ctx.stroke();
        ctx.lineWidth = 0.75;
        ctx.globalAlpha = 0.72;
        ctx.stroke();
        var u = ((now * 34e-6 + r.ph / (Math.PI * 2)) % 1 + 1) % 1;
        var v = 1 - u;
        var px = v * v * v * x0 + 3 * v * v * u * (W * 0.28) + 3 * v * u * u * (W * 0.7) + u * u * u * x1;
        var py = v * v * v * y0 + 3 * v * v * u * c1 + 3 * v * u * u * c2 + u * u * u * y1;
        var cdx = (px / W - 0.5) * 2;
        var cdy = (py / H - 0.45) * 2;
        var cometFade = Math.min(1, Math.max(0.16, Math.sqrt(cdx * cdx + cdy * cdy) * 1.4));
        ctx.beginPath();
        var halo = ctx.createRadialGradient(px, py, 0, px, py, r.wide * 2.4);
        halo.addColorStop(0, "rgba(" + rgb + "," + (0.09 * cometFade).toFixed(3) + ")");
        halo.addColorStop(1, "rgba(" + rgb + ",0)");
        ctx.fillStyle = halo;
        ctx.arc(px, py, r.wide * 2.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.fillStyle = "rgba(" + rgb + "," + (0.72 * cometFade).toFixed(3) + ")";
        ctx.arc(px, py, r.warm ? 1.25 : 1.05, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      function draw(now, still) {
        ctx.clearRect(0, 0, W, H);
        ctx.globalCompositeOperation = "source-over";
        var sx = now * 0.012 % (W + 260) - 130;
        var sweep = ctx.createLinearGradient(sx - 150, 0, sx + 150, 0);
        sweep.addColorStop(0, "rgba(" + palette.cool + ",0)");
        sweep.addColorStop(0.5, "rgba(" + palette.cool + "," + (C.theme === "dark" ? 0.028 : 0.018) + ")");
        sweep.addColorStop(1, "rgba(" + palette.cool + ",0)");
        ctx.fillStyle = sweep;
        ctx.fillRect(sx - 150, 0, 300, H);
        for (var r = 0; r < ribbons.length; r++) drawRibbon(ribbons[r], now);
        for (var w = 0; w < 3; w++) {
          ctx.beginPath();
          for (var x = 0; x <= W; x += 26) {
            var wy = H * (0.745 + w * 0.052) + Math.sin(x * 62e-4 + now * 22e-5 + w * 1.7) * (3 + w * 1.4) + Math.sin(x * 0.013 - now * 14e-5 + w) * 1.6;
            if (x === 0) ctx.moveTo(x, wy);
            else ctx.lineTo(x, wy);
          }
          ctx.strokeStyle = "rgba(" + (w === 1 ? palette.warm : palette.cool) + "," + (C.theme === "dark" ? 0.05 : 0.032) + ")";
          ctx.lineWidth = 0.8;
          ctx.stroke();
        }
        for (var c = 0; c < columns.length; c++) {
          var col = columns[c];
          var cy = (col.y + now * col.sp) % 1.2 * H - col.len;
          ctx.fillStyle = "rgba(" + palette.dim + "," + (C.theme === "dark" ? 0.035 : 0.022) + ")";
          ctx.fillRect(Math.round(col.x * W), cy, 1, col.len);
        }
        for (var m = 0; m < motes.length; m++) {
          var dot = motes[m];
          var mx = dot.x + Math.sin(now * dot.sp + dot.ph) * dot.ax;
          var my = dot.y + Math.cos(now * dot.sp * 0.83 + dot.ph) * dot.ay;
          if (still) {
            mx = dot.x;
            my = dot.y;
          }
          var nx = (mx / W - 0.5) * 2;
          var ny = (my / H - 0.45) * 2;
          var dist = Math.sqrt(nx * nx * 1.18 + ny * ny);
          var centerFade = Math.min(1, Math.max(0.18, dist * 1.32));
          var twinkle = 0.62 + 0.38 * Math.sin(now * dot.tw + dot.ph);
          var alpha = (0.045 + dot.z * 0.16) * centerFade * twinkle;
          var rgbDot = dot.warm ? palette.warm : palette.cool;
          ctx.beginPath();
          ctx.fillStyle = "rgba(" + rgbDot + "," + alpha.toFixed(3) + ")";
          ctx.arc(mx, my, dot.r * dot.z, 0, Math.PI * 2);
          ctx.fill();
          if (dot.r > 1.15) {
            ctx.beginPath();
            ctx.fillStyle = "rgba(" + rgbDot + "," + (alpha * 0.12).toFixed(3) + ")";
            ctx.arc(mx, my, dot.r * 4.2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "source-over";
      }
      function frame() {
        if (!fieldHandle) return;
        draw(fieldNow(), false);
        frames++;
        if (fieldHandle) fieldHandle.frames = frames;
        raf = window.requestAnimationFrame(frame);
      }
      function onResize() {
        resize();
        draw(fieldNow(), true);
      }
      function onVisibility() {
        if (document.hidden) {
          if (raf) {
            window.cancelAnimationFrame(raf);
            raf = 0;
          }
        } else if (!reduced && !raf) {
          raf = window.requestAnimationFrame(frame);
        }
      }
      fieldHandle = {
        frames: 0,
        width: function() {
          return W;
        },
        height: function() {
          return H;
        },
        draw: function(ms, still) {
          draw(ms || 0, !!still);
        },
        stop: function() {
          if (raf) {
            window.cancelAnimationFrame(raf);
            raf = 0;
          }
          window.removeEventListener("resize", onResize);
          document.removeEventListener("visibilitychange", onVisibility);
        }
      };
      window.__DSH_STARTUP_FIELD__ = fieldHandle;
      window.addEventListener("resize", onResize);
      document.addEventListener("visibilitychange", onVisibility);
      resize();
      draw(0, true);
      if (!reduced) raf = window.requestAnimationFrame(frame);
    }
    return { startField, stopField };
  }

  // src/splash/audio-utils.js
  function clamp01(v, lo, hi) {
    var n = Number(v);
    return isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo;
  }
  var ASSET_V = String(window.__DSH_STARTUP_VERSION__ || "0");
  function assetUrl(name) {
    return (window.__DSH_STARTUP_ASSET_URL__ || (window.__DSH_STARTUP_BASE__ || "/dsh-startup") + "/asset") + "/" + name + ".mp3?v=" + ASSET_V;
  }

  // src/splash/audio.js
  function createAudio(C) {
    var ctx = null;
    var stopped = false;
    var sources = /* @__PURE__ */ new Set();
    function track(source) {
      sources.add(source);
      source.addEventListener?.("ended", function() {
        sources.delete(source);
      }, { once: true });
      return source;
    }
    function ac(force) {
      if (stopped) return null;
      if (!C.sound && !force) return null;
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        if (!ctx) ctx = new AC();
        if (ctx.state === "suspended" && typeof ctx.resume === "function") {
          const resumed = ctx.resume();
          resumed?.catch?.(() => {
          });
        }
        return ctx;
      } catch (e) {
        return null;
      }
    }
    function vol(gain) {
      return Math.max(2e-4, (gain == null ? 0.05 : gain) * clamp01(C.soundVolume, 0, 1) * 2);
    }
    function tone(freq, dur, type, gain, delay, glideTo) {
      var c = ac();
      if (!c) return;
      try {
        var t0 = c.currentTime + (delay || 0);
        var o = c.createOscillator(), g = c.createGain();
        o.type = type || "sine";
        o.frequency.setValueAtTime(freq, t0);
        if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t0 + dur);
        g.gain.setValueAtTime(1e-4, t0);
        g.gain.exponentialRampToValueAtTime(vol(gain), t0 + Math.min(0.02, dur * 0.3));
        g.gain.exponentialRampToValueAtTime(1e-4, t0 + dur);
        o.connect(g);
        g.connect(c.destination);
        o.start(t0);
        o.stop(t0 + dur + 0.03);
      } catch (e) {
      }
    }
    function noise(dur, gain) {
      var c = ac();
      if (!c) return;
      try {
        var n = Math.floor(c.sampleRate * dur);
        var buf = c.createBuffer(1, n, c.sampleRate);
        var d = buf.getChannelData(0);
        for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
        var src = track(c.createBufferSource());
        src.buffer = buf;
        var f = c.createBiquadFilter();
        f.type = "bandpass";
        f.frequency.value = 1500;
        f.Q.value = 0.6;
        var g = c.createGain();
        g.gain.value = vol(gain);
        src.connect(f);
        f.connect(g);
        g.connect(c.destination);
        src.start();
      } catch (e) {
      }
    }
    var buffers = {};
    var fetching = {};
    function loadAsset(name) {
      if (C.sfx === "synth") return;
      if (buffers[name] || fetching[name]) return;
      fetching[name] = true;
      try {
        fetch(assetUrl(name)).then(function(r) {
          return r.ok ? r.arrayBuffer() : null;
        }).then(function(ab) {
          return ab ? ac().decodeAudioData(ab) : null;
        }).then(function(buf) {
          if (buf) buffers[name] = buf;
        }).catch(function() {
        });
      } catch (e) {
      }
    }
    var pending = {};
    function ensureAsset(name) {
      if (buffers[name]) return Promise.resolve(true);
      if (pending[name]) return pending[name];
      if (C.voiceSource === "tts") return Promise.resolve(false);
      pending[name] = new Promise(function(resolve) {
        try {
          fetch(assetUrl(name)).then(function(r) {
            return r.ok ? r.arrayBuffer() : null;
          }).then(function(ab) {
            if (!ab) return null;
            return ac(true).decodeAudioData(ab);
          }).then(function(buf) {
            if (buf) {
              buffers[name] = buf;
              resolve(true);
            } else {
              resolve(false);
            }
          }).catch(function() {
            resolve(false);
          });
        } catch (e) {
          resolve(false);
        }
      });
      return pending[name];
    }
    function playAssetAndWait(name, gain) {
      return new Promise(function(resolve) {
        var c = ac(true);
        var buf = buffers[name];
        if (!c || !buf) {
          resolve(0);
          return;
        }
        try {
          var src = track(c.createBufferSource());
          src.buffer = buf;
          var g = c.createGain();
          g.gain.value = Math.min(1, (gain == null ? 0.85 : gain) * clamp01(C.voiceVolume, 0, 1) * 1.6);
          src.connect(g);
          g.connect(c.destination);
          src.onended = function() {
            resolve(Math.round(buf.duration * 1e3));
          };
          src.start();
        } catch (e) {
          resolve(0);
        }
      });
    }
    function playAsset(name, gain) {
      var c = ac();
      if (!c) return false;
      var buf = buffers[name];
      if (!buf) {
        loadAsset(name);
        return false;
      }
      try {
        var src = track(c.createBufferSource());
        src.buffer = buf;
        var g = c.createGain();
        g.gain.value = Math.min(1, (gain == null ? 0.55 : gain) * clamp01(C.soundVolume, 0, 1) * 2);
        src.connect(g);
        g.connect(c.destination);
        src.start();
        return true;
      } catch (e) {
        return false;
      }
    }
    return {
      stop: function() {
        stopped = true;
        for (var source of sources) {
          try {
            source.stop();
          } catch {
          }
        }
        sources.clear();
        try {
          ctx?.close()?.catch?.(() => {
          });
        } catch {
        }
        ctx = null;
      },
      resume: function() {
        ac();
        loadAsset("sfx-tick");
        loadAsset("sfx-ticks-run");
      },
      preload: function() {
        loadAsset("sfx-tick");
        loadAsset("sfx-ticks-run");
      },
      ensureAsset,
      playAssetAndWait,
      /* 文字渐显 / 阶段推进 / 按钮确认 —— 优先用真素材 */
      tick: function() {
        if (!playAsset("sfx-tick", 0.45)) tone(1760, 0.035, "square", 0.022);
      },
      confirm: function() {
        if (!playAsset("sfx-tick", 0.85)) {
          tone(660, 0.09, "triangle", 0.07);
          tone(990, 0.17, "triangle", 0.055, 0.085);
        }
      },
      tickRun: function() {
        playAsset("sfx-ticks-run", 0.5);
      },
      step: function() {
        if (!playAsset("sfx-tick", 0.6)) {
          tone(880, 0.05, "sine", 0.05);
          tone(1320, 0.07, "sine", 0.028, 0.045);
        }
      },
      hover: function() {
        tone(2200, 0.02, "sine", 0.018);
      },
      sweep: function() {
        noise(0.75, 0.035);
      },
      /* 念台词之前的两声轻提示：这一笔让 TTS 从"浏览器念字"变成"系统播报" */
      cue: function() {
        tone(1046.5, 0.05, "sine", 0.028);
        tone(1568, 0.06, "sine", 0.02, 0.075);
      },
      rise: function() {
        tone(220, 1.1, "sine", 0.032, 0, 990);
      },
      chime: function() {
        tone(659.25, 0.9, "sine", 0.055);
        tone(830.61, 0.9, "sine", 0.04, 0.09);
        tone(987.77, 1.3, "sine", 0.045, 0.18);
      }
    };
  }

  // src/splash/bgm.js
  function createBgm(C, isFinished) {
    var el2 = null;
    var started = false;
    var failed = false;
    var stopping = false;
    var timer = null;
    var level = 0;
    var want = 0;
    function base() {
      return clamp01(C.bgmVolume, 0, 1);
    }
    function on() {
      return C.bgm !== false && base() > 0;
    }
    function target(ducked) {
      return ducked && C.bgmDuck !== false ? base() * 0.35 : base();
    }
    function ramp(to, ms) {
      want = Math.max(0, Math.min(1, to));
      if (timer || !el2) return;
      var step = Math.max(0.01, Math.abs(want - level) / Math.max(1, ms / 30));
      timer = setInterval(function() {
        if (!el2 || stopping && want > 0) {
          clearInterval(timer);
          timer = null;
          return;
        }
        var d = want - level;
        if (Math.abs(d) <= step) {
          level = want;
          clearInterval(timer);
          timer = null;
        } else level += d > 0 ? step : -step;
        try {
          el2.volume = Math.max(0, Math.min(1, level));
        } catch (e) {
        }
      }, 30);
    }
    function prepare() {
      if (el2 || failed || !on()) return;
      try {
        el2 = document.createElement("audio");
        el2.src = assetUrl("bgm");
        el2.loop = true;
        el2.preload = "auto";
        el2.volume = 0;
      } catch (e) {
        failed = true;
      }
    }
    return {
      /** 提前建元素把文件缓冲起来，用户一点就能出声 */
      prepare,
      start: function() {
        if (started || failed || !on()) return;
        if (!el2) prepare();
        if (!el2) return;
        started = true;
        try {
          var p = el2.play();
          if (p && typeof p.catch === "function") {
            p.catch(function() {
              started = false;
              if (timer) {
                clearInterval(timer);
                timer = null;
              }
              level = 0;
              try {
                el2.volume = 0;
                el2.pause();
              } catch (e) {
              }
            });
          }
          ramp(target(false), 900);
        } catch (e) {
          started = false;
        }
      },
      /** 台词通道开合时调用；把闪避关掉就直接抬回原音量 */
      duck: function(ducked) {
        if (!started || failed || !el2 || isFinished() || stopping) return;
        ramp(target(ducked), ducked ? 220 : 600);
      },
      /** 揭幕：淡出后停掉，避免和主界面抢声。重复调用只认第一次的时长。 */
      stop: function(ms) {
        if (!started || !el2 || stopping) return;
        stopping = true;
        var node = el2;
        var wait = ms == null ? 900 : ms;
        ramp(0, wait);
        setTimeout(function() {
          if (timer) {
            clearInterval(timer);
            timer = null;
          }
          try {
            node.pause();
          } catch (e) {
          }
        }, wait + 160);
      }
    };
  }

  // src/splash/voice.js
  function createVoice(C, audio, bgm, isFinished) {
    var supported = typeof window !== "undefined" && !!window.speechSynthesis && typeof window.SpeechSynthesisUtterance === "function";
    var voices = [];
    var picked = { en: null, zh: null };
    var meter = null;
    var saidOnce = false;
    var pending = { en: "", zh: "" };
    var NATURAL_HINTS = ["natural", "neural", "online", "premium", "enhanced", "siri", "google"];
    var FEMALE_HINTS = [
      "aria",
      "jenny",
      "michelle",
      "emma",
      "ava",
      "libby",
      "sonia",
      "maisie",
      "zira",
      "samantha",
      "karen",
      "moira",
      "tessa",
      "victoria",
      "serena",
      "allison",
      "susan",
      "fiona",
      "hazel",
      "female",
      "woman",
      "xiaoxiao",
      "xiaoyi",
      "xiaomo",
      "huihui",
      "yaoyao",
      "晓晓",
      "晓伊",
      "女声"
    ];
    var MALE_HINTS = [
      "david",
      "mark",
      "guy",
      "ryan",
      "george",
      "daniel",
      "alex",
      "fred",
      "male",
      "yunxi",
      "yunjian",
      "kangkang"
    ];
    function score(v, want) {
      var name = String(v.name || "").toLowerCase();
      var lang = String(v.lang || "").toLowerCase();
      var sc = 0;
      for (var i = 0; i < NATURAL_HINTS.length; i++) {
        if (name.indexOf(NATURAL_HINTS[i]) !== -1) {
          sc += 60;
          break;
        }
      }
      for (var j = 0; j < FEMALE_HINTS.length; j++) {
        if (name.indexOf(FEMALE_HINTS[j]) !== -1) {
          sc += 40;
          break;
        }
      }
      for (var k = 0; k < MALE_HINTS.length; k++) {
        if (name.indexOf(MALE_HINTS[k]) !== -1) {
          sc -= 45;
          break;
        }
      }
      if (lang.indexOf(want) === 0) sc += 25;
      if (v.localService) sc += 4;
      if (v.default) sc += 3;
      return sc;
    }
    function bestFor(want) {
      if (!voices.length) return null;
      if (C.voiceName) {
        for (var i = 0; i < voices.length; i++) {
          var v = voices[i];
          if (v.name === C.voiceName && String(v.lang || "").toLowerCase().indexOf(want) === 0) return v;
        }
      }
      var pool = [];
      for (var j = 0; j < voices.length; j++) {
        if (String(voices[j].lang || "").toLowerCase().indexOf(want) === 0) pool.push(voices[j]);
      }
      if (!pool.length) pool = voices.slice();
      var best = null;
      var bs = -1e9;
      for (var n = 0; n < pool.length; n++) {
        var sc = score(pool[n], want);
        if (sc > bs) {
          bs = sc;
          best = pool[n];
        }
      }
      return best;
    }
    function setMeter(on) {
      if (meter) meter.classList.toggle("dsu-on", !!on);
    }
    function load() {
      if (!supported) return;
      try {
        voices = window.speechSynthesis.getVoices() || [];
      } catch (e) {
        voices = [];
      }
      picked.en = bestFor("en");
      picked.zh = bestFor("zh");
    }
    function spokenName(name) {
      return String(name || "").replace(/\S+/g, function(w) {
        return /^[A-Z0-9.\-]+$/.test(w) && w.length > 1 ? w.charAt(0) + w.slice(1).toLowerCase() : w;
      });
    }
    function utter(text2, lang) {
      try {
        var u = new window.SpeechSynthesisUtterance(text2);
        var v = lang.indexOf("zh") === 0 ? picked.zh : picked.en;
        if (v) {
          u.voice = v;
          u.lang = v.lang || lang;
        } else u.lang = lang;
        u.rate = clamp01(C.voiceRate, 0.5, 2);
        u.pitch = clamp01(C.voicePitch, 0, 2);
        u.volume = clamp01(C.voiceVolume, 0, 1);
        u.onstart = function() {
          setMeter(true);
        };
        u.onend = function() {
          setMeter(false);
        };
        u.onerror = function() {
          setMeter(false);
        };
        window.speechSynthesis.speak(u);
        return true;
      } catch (e) {
        return false;
      }
    }
    function estimateMs(items) {
      var chars = 0;
      var rate = clamp01(C.voiceRate, 0.5, 2) || 1;
      for (var i = 0; i < items.length; i++) {
        var t = String(items[i].t || "");
        chars += /[\u4e00-\u9fa5]/.test(t) ? t.length * 1.7 : t.length;
      }
      return Math.round(chars / 13 * 1e3 / rate) + 460;
    }
    function buildUtter(text2, lang) {
      var u = new window.SpeechSynthesisUtterance(text2);
      var v = lang.indexOf("zh") === 0 ? picked.zh : picked.en;
      if (v) {
        u.voice = v;
        u.lang = v.lang || lang;
      } else u.lang = lang;
      u.rate = clamp01(C.voiceRate, 0.5, 2);
      u.pitch = clamp01(C.voicePitch, 0, 2);
      u.volume = clamp01(C.voiceVolume, 0, 1);
      return u;
    }
    return {
      supported,
      load,
      attach: function(node) {
        meter = node;
      },
      /**
       * 念一行，返回"这一行实际花了多久(ms)"的 Promise。
       *
       * 三个关键决定：
       *  - **不 cancel 上一句**。原来每步都 cancel，用户点快一点、或者
       *    hold 短于台词长度，语音就被硬生生掐断 —— 那正是要避免的。
       *    speechSynthesis 本身是队列，不 cancel 就是顺序播报。
       *  - 提示音响过之后留 `voiceLead` 的空白再开口，这是旁白的呼吸感。
       *  - 等 `onend` 才 resolve，动画据此决定这一步停多久；个别引擎不触发
       *    onend 时按估算兜底，绝不把动画卡死。
       */
      line: function(en, zh, asset) {
        if (asset && C.voice && C.voiceSource !== "tts" && !isFinished()) {
          return audio.ensureAsset(asset).then(function(ok) {
            if (!ok || isFinished()) return 0;
            if (C.voiceCue !== false) audio.cue();
            bgm.duck(true);
            return audio.playAssetAndWait(asset, 0.85).then(function(ms) {
              bgm.duck(false);
              if (ms > 0) setMeter(true);
              return ms;
            });
          }).then(function(ms) {
            if (ms > 0) {
              saidOnce = true;
              return ms;
            }
            bgm.duck(true);
            return ttsLine(en, zh);
          });
        }
        return ttsLine(en, zh);
      },
      /** TTS 路径：素材缺失 / voiceSource=tts / 终幕那条动态名字 */
      tts: function(en, zh) {
        return ttsLine(en, zh);
      },
      /** 不等待的版本：设置页试听 / 任何"念完就行"的场合 */
      say: function(en, zh) {
        return this.line(en, zh);
      },
      /** 浏览器要求"先有用户手势"才放声：第一次点击/按键解锁 + 补播当前行 */
      unlock: function() {
        try {
          if (supported) window.speechSynthesis.resume();
        } catch (e) {
        }
        audio.resume();
        if (supported && !saidOnce) {
          try {
            var w = new window.SpeechSynthesisUtterance(" ");
            w.volume = 0;
            var v = picked.en || picked.zh;
            if (v) {
              w.voice = v;
              w.lang = v.lang;
            }
            window.speechSynthesis.speak(w);
          } catch (e) {
          }
        }
        if (!saidOnce && C.voice && (pending.en || pending.zh)) this.say(pending.en, pending.zh);
      },
      speakName: spokenName,
      current: function() {
        var a = picked.en ? picked.en.name : "";
        var b = picked.zh ? picked.zh.name : "";
        return a === b ? a : a + (b ? "  /  " + b : "");
      },
      listVoices: function() {
        return voices.slice();
      },
      /** 只有这里才真的掐断语音（揭幕） */
      stop: function() {
        try {
          if (supported) window.speechSynthesis.cancel();
        } catch (e) {
        }
        setMeter(false);
      }
    };
    function ttsLine(en, zh) {
      return new Promise(function(resolve) {
        if (!supported || !C.voice || isFinished()) {
          resolve(0);
          return;
        }
        pending = { en: en || "", zh: zh || "" };
        var items = [];
        var mode = C.voiceLang;
        if (mode === "zh") {
          if (zh) items.push({ t: zh, l: "zh-CN" });
        } else if (mode === "both") {
          if (zh) items.push({ t: zh, l: "zh-CN" });
          if (en) items.push({ t: en, l: "en-US" });
        } else if (en) {
          items.push({ t: en, l: "en-US" });
        }
        if (!items.length) {
          resolve(0);
          return;
        }
        saidOnce = true;
        bgm.duck(true);
        if (C.voiceCue !== false) audio.cue();
        var startedAt = Date.now();
        var est = estimateMs(items);
        var lead = clamp01(C.voiceLead, 0, 1200);
        var settled = false;
        var watchdog = null;
        function settle() {
          if (settled) return;
          settled = true;
          if (watchdog) clearTimeout(watchdog);
          bgm.duck(false);
          setMeter(false);
          resolve(Math.max(0, Date.now() - startedAt));
        }
        setTimeout(function() {
          if (isFinished()) {
            settle();
            return;
          }
          var last = items.length - 1;
          for (var i = 0; i <= last; i++) {
            var u = buildUtter(items[i].t, items[i].l);
            if (i === last) {
              u.onstart = function() {
                setMeter(true);
              };
              u.onend = settle;
              u.onerror = settle;
            }
            try {
              window.speechSynthesis.speak(u);
            } catch (e) {
              if (i === last) settle();
            }
          }
          watchdog = setTimeout(settle, est + 900);
        }, lead);
      });
    }
  }

  // src/splash/entry.js
  function startSplash({ verification = null, onComplete = null, onFailure = null, config } = {}) {
    if (window.__DSH_STARTUP_LOADED__) return;
    window.__DSH_STARTUP_LOADED__ = true;
    var ROOT_ID = "dsh-startup-root";
    var retired = false;
    function cfg(raw) {
      if (!raw || typeof raw !== "object") raw = {};
      var out = {};
      for (var k in DEFAULTS) if (Object.prototype.hasOwnProperty.call(DEFAULTS, k)) out[k] = DEFAULTS[k];
      for (var k2 in raw) {
        if (Object.prototype.hasOwnProperty.call(raw, k2) && raw[k2] !== void 0 && raw[k2] !== null) {
          out[k2] = raw[k2];
        }
      }
      out.speed = Math.min(3, Math.max(0.35, Number(out.speed) || 1));
      out.identity = String(verification ? out.identity : out.identity || DEFAULTS.identity).slice(0, 64);
      out.identityId = String(out.identityId ?? "").trim().slice(0, 64);
      if (!out.identityId) out.identityId = out.identity.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
      if (!out.identityId && !verification) out.identityId = "OPERATOR";
      return { ...out, ...normalizePresentation(out) };
    }
    var C = cfg(config ?? window.__DSH_STARTUP__);
    var gate = getGate(C, verification);
    gate.initialize();
    var F = C.facts && typeof C.facts === "object" ? C.facts : {};
    function stepCopy(step, index) {
      var copy = {};
      for (var key in C.steps[index]) copy[key] = formatCopy(C.steps[index][key], C, F);
      return { ...step, ...copy };
    }
    function factText(v) {
      return v === null || v === void 0 || v === "" ? "—" : String(v);
    }
    function factHash() {
      return F.hash ? String(F.hash) : "--------";
    }
    function injectSelf() {
      if (retired) return;
      retired = true;
      finished = true;
      skipped = true;
      window.__DSH_STARTUP_NO_ANIMATION__ = false;
      gate.hidePrompt();
      try {
        cleanupSound();
        particles.stop();
        releaseAll();
        view.dispose();
        removeSkipHandlers();
      } catch {
      }
      try {
        bgm.stop(0);
      } catch (e) {
      }
      try {
        voice.stop();
        audio.stop();
      } catch (e) {
      }
      try {
        stopField();
      } catch (e) {
      }
      try {
        if (ui.traceTimer) {
          clearInterval(ui.traceTimer);
          ui.traceTimer = null;
        }
      } catch (e) {
      }
      window.__DSH_STARTUP_LOADED__ = false;
      var old = document.getElementById(ROOT_ID);
      if (old && old.parentNode) old.parentNode.removeChild(old);
      window.__DSH_STARTUP_SKIP__ = false;
      var s = document.createElement("script");
      if (window.__DSH_STARTUP_SCRIPT_URL__) {
        s.src = window.__DSH_STARTUP_SCRIPT_URL__;
      } else {
        s.src = (window.__DSH_STARTUP_BASE__ || "/dsh-startup") + "/splash.js?t=" + Date.now();
      }
      document.head.appendChild(s);
    }
    if (window.__DSH_STARTUP_SKIP__ === true) {
      window.__DSH_STARTUP_API__ = {
        replay: injectSelf,
        finish: function() {
        },
        config: C
      };
      return;
    }
    if (window.__DSH_STARTUP_NO_ANIMATION__ === true) {
      var revealOnly = function() {
        if (retired) return Promise.resolve();
        return gate.ensure().then(function() {
          if (retired) return;
          document.getElementById(ROOT_ID)?.remove();
          document.documentElement.classList.remove("dsu-lock");
          gate.releasePage();
          window.dispatchEvent(new CustomEvent("dsh-startup:done"));
        });
      };
      window.__DSH_STARTUP_API__ = { replay: injectSelf, finish: revealOnly, config: C };
      revealOnly();
      return;
    }
    var timers = [];
    var waiters = [];
    var skipped = false;
    var finished = false;
    var revealed = false;
    var hexTimer = null;
    function ms(base) {
      return Math.round(base / C.speed);
    }
    function wait(base) {
      return new Promise(function(resolve) {
        if (skipped) return resolve();
        var done = false;
        function fin() {
          if (done) return;
          done = true;
          var i = waiters.indexOf(fin);
          if (i >= 0) waiters.splice(i, 1);
          resolve();
        }
        var t = setTimeout(fin, Math.max(0, ms(base)));
        timers.push(t);
        waiters.push(fin);
      });
    }
    function waitAction() {
      return new Promise(function(resolve) {
        if (skipped || !C.requireInteraction) return resolve();
        var done = false;
        function fin() {
          if (done) return;
          done = true;
          cleanup();
          resolve();
        }
        function onKey(e) {
          if (e.isComposing || e.keyCode === 229 || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(e.target?.tagName || "") || document.getElementById("dsh-startup-auth")?.open) return;
          if (e.key === "Enter" || e.key === " " || e.key === "Spacebar") {
            e.preventDefault();
            fin();
          }
        }
        function onClick(e) {
          e.preventDefault();
          fin();
        }
        function cleanup() {
          ui.btn.removeEventListener("click", onClick);
          ui.action.removeEventListener("click", onClick);
          document.removeEventListener("keydown", onKey);
          var i = waiters.indexOf(fin);
          if (i >= 0) waiters.splice(i, 1);
        }
        ui.btn.addEventListener("click", onClick);
        ui.action.addEventListener("click", onClick);
        document.addEventListener("keydown", onKey);
        waiters.push(fin);
      });
    }
    function releaseAll() {
      for (var i = 0; i < timers.length; i++) clearTimeout(timers[i]);
      timers.length = 0;
      stopDecode();
      var list = waiters.slice();
      waiters.length = 0;
      for (var j = 0; j < list.length; j++) {
        try {
          list[j]();
        } catch (err) {
        }
      }
    }
    function setProgress(p) {
      var pct = Math.max(0, Math.min(1, p));
      ui.bar.style.width = Math.round(pct * 100) + "%";
    }
    function setSlats(active) {
      var items = ui.slats.children;
      for (var i = 0; i < items.length; i++) {
        var idx = i + 1;
        items[i].classList.toggle("dsu-on", idx === active);
        items[i].classList.toggle("dsu-past", idx < active);
      }
    }
    function setChecks(active) {
      if (!ui.checks) return;
      var items = ui.checks.querySelectorAll(".dsu-check");
      for (var i = 0; i < items.length; i++) {
        var idx = i + 1;
        items[i].classList.toggle("dsu-on", idx === active);
        items[i].classList.toggle("dsu-past", idx < active);
      }
    }
    function sweep() {
      if (!ui.scanline) return;
      ui.scanline.classList.remove("dsu-go");
      void ui.scanline.offsetWidth;
      ui.scanline.classList.add("dsu-go");
    }
    function setSubtitle(zh, en) {
      ui.subZh.classList.remove("dsu-in");
      ui.subEn2.classList.remove("dsu-in");
      setTimeout(function() {
        ui.subZh.textContent = zh || "";
        ui.subEn2.textContent = en || "";
        ui.subZh.classList.add("dsu-in");
        if (en) ui.subEn2.classList.add("dsu-in");
      }, ms(140));
    }
    function setStepCount(i, code) {
      root.dataset.stage = String(i);
      var totalSteps = STEPS.length + 1;
      ui.stepcount.textContent = "[ " + String(i).padStart(2, "0") + " / " + String(totalSteps).padStart(2, "0") + " ] " + code;
    }
    function startHex() {
      var lines = 12;
      var seed = String(F.hash || "DSHBOOT") + "|" + String(F.model || "") + "|" + String(F.bundleCount || "");
      var h = 2166136261;
      for (var k = 0; k < seed.length; k++) {
        h ^= seed.charCodeAt(k);
        h = Math.imul(h, 16777619) >>> 0;
      }
      var tick = 0;
      function line() {
        var s = "";
        for (var i = 0; i < 26; i++) {
          h = Math.imul(h, 1664525) + 1013904223 + tick++ >>> 0;
          s += "0123456789ABCDEF".charAt(h >>> 28);
          if (i % 2 === 1) s += " ";
        }
        return s;
      }
      function paint() {
        var out = [];
        for (var i = 0; i < lines; i++) out.push(line());
        ui.hex.innerHTML = out.join("<br>");
      }
      paint();
      ui.hex.hidden = false;
      ui.hex.classList.add("dsu-in");
      ui.readout.textContent = "";
      [["工作区", factText(F.workspace)], ["会话数", factText(F.sessions)], ["沙箱策略", factText(F.sandbox)]].forEach(function(item) {
        var row = el("div", "dsu-readout-row");
        row.appendChild(el("span", null, item[0]));
        row.appendChild(el("b", null, item[1]));
        ui.readout.appendChild(row);
      });
      audio.tickRun();
      hexTimer = motionOff ? null : setInterval(paint, 110);
    }
    function stopHex() {
      if (hexTimer) {
        clearInterval(hexTimer);
        hexTimer = null;
      }
      ui.hex.classList.remove("dsu-in");
      ui.hex.hidden = true;
    }
    var view = createView(C, F, STEPS, factText);
    var root = view.root;
    var ui = view.ui;
    root.dataset.stage = "0";
    var systemMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    var motionOff = !!systemMotion?.matches;
    root.classList.toggle("dsu-reduced-motion", motionOff);
    var q = function(s) {
      return root.querySelector(s);
    };
    var field = createField(C, F, ui);
    var startField = field.startField, stopField = field.stopField;
    var particles = createParticles(root, function() {
      return motionOff;
    });
    function setMotion(value) {
      motionOff = value || !!systemMotion?.matches;
      root.classList.toggle("dsu-reduced-motion", motionOff);
      if (motionOff) {
        particles.stop();
        stopField();
        stopDecode();
        if (hexTimer) {
          clearInterval(hexTimer);
          hexTimer = null;
        }
        if (ui.traceTimer) {
          clearInterval(ui.traceTimer);
          ui.traceTimer = null;
        }
      } else if (!finished) startField();
    }
    function motionPreference() {
      setMotion(false);
    }
    systemMotion?.addEventListener?.("change", motionPreference);
    setMotion(motionOff);
    gate.lockPage();
    var audio = createAudio(C);
    var bgm = createBgm(C, function() {
      return finished;
    });
    var voice = createVoice(C, audio, bgm, function() {
      return finished;
    });
    voice.attach(q(".dsu-voice"));
    function preloadVoices() {
      if (C.voiceSource === "tts" || verification && !C.voice) return;
      for (var i = 0; i < STEPS.length; i++) if (STEPS[i].audio) audio.ensureAsset(STEPS[i].audio);
      audio.ensureAsset("line-6");
    }
    preloadVoices();
    bgm.prepare();
    bgm.start();
    var cleanupSound = (function wireSound() {
      function reloadVoices() {
        voice.load();
      }
      voice.load();
      if (voice.supported && typeof window.speechSynthesis.addEventListener === "function") {
        try {
          window.speechSynthesis.addEventListener("voiceschanged", reloadVoices);
        } catch (e) {
        }
      }
      var unlocked = false;
      function unlock() {
        if (unlocked) return;
        unlocked = true;
        voice.unlock();
        bgm.start();
        document.removeEventListener("pointerdown", unlock, true);
        document.removeEventListener("keydown", unlock, true);
        document.removeEventListener("touchstart", unlock, true);
      }
      document.addEventListener("pointerdown", unlock, true);
      document.addEventListener("keydown", unlock, true);
      document.addEventListener("touchstart", unlock, true);
      return function() {
        document.removeEventListener("pointerdown", unlock, true);
        document.removeEventListener("keydown", unlock, true);
        document.removeEventListener("touchstart", unlock, true);
        try {
          window.speechSynthesis?.removeEventListener("voiceschanged", reloadVoices);
        } catch {
        }
      };
    })();
    function run() {
      if (retired) return Promise.resolve();
      return Promise.resolve().then(function() {
        ui.blackInner.classList.add("dsu-in");
        audio.rise();
        return particles.play(ui.blackInner.querySelector("svg"), ms(4400));
      }).then(function() {
        if (finished) return;
        ui.blackEn.classList.add("dsu-tighten");
        ui.sweep.classList.add("dsu-go");
        return wait(760);
      }).then(function() {
        ui.blackInner.classList.add("dsu-out");
        root.classList.add("dsu-particle-exit");
        audio.sweep();
        ui.wash.style.transition = "opacity " + ms(220) + "ms linear";
        ui.wash.style.opacity = "1";
        return wait(260);
      }).then(function() {
        ui.plate.style.transition = "opacity " + ms(900) + "ms ease";
        ui.plate.style.opacity = "1";
        ui.watermark.style.transition = "opacity " + ms(1100) + "ms ease";
        ui.watermark.style.opacity = "1";
        ui.wash.style.transition = "opacity " + ms(720) + "ms cubic-bezier(.2,.9,.2,1)";
        ui.wash.style.opacity = "0";
        ui.black.style.transition = "opacity " + ms(720) + "ms ease";
        ui.black.style.opacity = "0";
        ui.sheen.classList.add("dsu-go");
        return wait(760);
      }).then(function() {
        ui.brand.classList.add("dsu-in");
        ui.foot.classList.add("dsu-in");
        ui.stepcount.classList.add("dsu-in");
        ui.idline.classList.add("dsu-in");
        ui.fact1.classList.add("dsu-in");
        ui.fact2.classList.add("dsu-in");
        ui.frame.classList.add("dsu-in");
        ui.slats.classList.add("dsu-in");
        ui.meta.classList.add("dsu-in");
        ui.vignette.classList.add("dsu-in");
        ui.voice.classList.add("dsu-in");
        ui.atmo.classList.add("dsu-in");
        ui.field.classList.add("dsu-in");
        ui.beams.classList.add("dsu-in");
        ui.floor.classList.add("dsu-in");
        ui.checks.classList.add("dsu-in");
        ui.trace.classList.add("dsu-in");
        root.classList.add("dsu-cam");
        setChecks(0);
        setProgress(0.12);
        setStepCount(0, "BOOT");
        setSlats(0);
        if (verification) setSubtitle("等待接入验证…", "AWAITING ACCESS VERIFICATION");
        else setSubtitle(
          "系统自检中… 插件 " + factText(F.plugins) + " · 活跃 " + factText(F.activePlugins) + " · 会话 " + factText(F.sessions),
          "SYSTEM SELF-CHECK · " + factText(F.activePlugins) + "/" + factText(F.plugins) + " ACTIVE"
        );
        return wait(700);
      }).then(function() {
        ui.black.style.display = "none";
        particles.stop();
        root.classList.remove("dsu-particle-exit");
        sweep();
      }).then(function() {
        return stepLoop();
      }).then(function() {
        return finale();
      }).catch(function(err) {
        if (onFailure) {
          onFailure();
          return;
        }
        try {
          console.warn("[dsh-startup-screen] 动画异常，直接揭幕：", err);
        } catch (e2) {
        }
        return finish();
      });
    }
    function stepLoop() {
      var chain = Promise.resolve();
      STEPS.forEach(function(baseStep, i) {
        chain = chain.then(function() {
          if (finished) return;
          var step = stepCopy(baseStep, i);
          var n = i + 1;
          ui.readout.hidden = !step.hex;
          if (!step.assembleLogo) {
            ui.logo.classList.remove("dsu-in");
            ui.dots.hidden = true;
          }
          setStepCount(n, step.badge);
          setSlats(n);
          setChecks(n);
          setProgress(step.progress);
          setSubtitle(step.log, step.logEn);
          audio.step();
          var spoke = voice.line(step.say, step.zh, step.audio);
          ui.status.classList.toggle("dsu-zhline", true);
          ui.status.classList.remove("dsu-in");
          ui.subEn.classList.remove("dsu-in");
          void ui.status.offsetWidth;
          if (motionOff) {
            ui.statusZh.textContent = step.zh;
            ui.subEn.textContent = step.en;
          } else {
            var slots = typeIn(ui.statusZh, step.zh, 46, "decode");
            slots = slots.concat(typeIn(ui.subEn, step.en, 13, "decode"));
            startDecode(slots);
          }
          ui.caret.classList.toggle("dsu-on", !!step.action && step.action !== "auto");
          requestAnimationFrame(function() {
            if (finished) return;
            ui.status.classList.add("dsu-in");
            ui.subEn.classList.add("dsu-in");
          });
          ui.rule.classList.add("dsu-in");
          var assembled = step.assembleLogo ? assembleLogo() : step.hex ? particles.morph("data", null, ms(2300)) : Promise.resolve();
          if (step.reticle) {
            ui.logo.classList.remove("dsu-in");
            ui.dots.hidden = true;
            ui.reticle.classList.add("dsu-in");
            assembled = particles.morph("ring", ui.reticle, ms(2300));
            ui.reticle.classList.remove("dsu-lock");
            void ui.reticle.offsetWidth;
            ui.reticle.classList.add("dsu-lock");
            sweep();
          }
          if (step.hex) startHex();
          if (step.assembleLogo || step.hex || step.reticle) assembled = assembled.then(function() {
            return wait(420);
          });
          function holdFor(spoken) {
            var target = Math.max(ms(step.hold), (spoken || 0) + ms(240));
            return wait(Math.max(0, target - (spoken || 0)));
          }
          if (step.action === "confirm" && verification) {
            return wait(520).then(function() {
              return gate.ensure({ identityStage: true });
            }).then(function() {
              ui.caret.classList.remove("dsu-on");
              return showVerifiedIdentity();
            }).then(function() {
              return spoke;
            });
          }
          if (step.action === "grant" || step.action === "confirm") {
            showAction(step);
            var reveal = wait(520);
            var action = step.action === "confirm" && !gate.isUnlocked() ? reveal.then(function() {
              return gate.isUnlocked() ? waitAction() : gate.ensure({ identityStage: true });
            }) : waitAction();
            return Promise.all([reveal, action]).then(function() {
              hideAction();
              audio.confirm();
              ui.caret.classList.remove("dsu-on");
              return spoke;
            }).then(function() {
              return wait(C.requireInteraction ? 320 : step.hold);
            });
          }
          if (step.hex) {
            return Promise.all([spoke.then(holdFor), assembled]).then(function() {
              stopHex();
            });
          }
          return Promise.all([spoke.then(holdFor), assembled]);
        });
      });
      return chain;
    }
    function assembleLogo() {
      ui.logo.classList.add("dsu-in");
      ui.dots.hidden = false;
      return particles.play(ui.logo.querySelector("svg"), ms(4400));
    }
    function showAction(step) {
      ui.btnZh.textContent = step.btnZh;
      ui.btnEn.textContent = step.btnEn;
      ui.action.hidden = false;
      ui.card.hidden = step.action !== "confirm";
      if (step.action === "confirm") showIdentityRows();
      ui.hint.textContent = C.actionHint;
      ui.action.classList.add("dsu-in");
      ui.btn.classList.add("dsu-pulse");
    }
    function showIdentityRows() {
      ui.card.textContent = "";
      var rows = identityRows(C);
      ui.card.hidden = rows.length === 0;
      rows.forEach(function(r) {
        var row = el("div", "dsu-card-row");
        row.appendChild(el("span", null, r[0]));
        row.appendChild(el("b", r[2] === "name" ? "dsu-zhname" : null, r[1]));
        ui.card.appendChild(row);
      });
    }
    function showVerifiedIdentity() {
      var presentation2 = verification.getPresentation();
      if (!presentation2) return;
      Object.assign(C, cfg(presentation2.config));
      Object.assign(F, presentation2.facts);
      view.updateContent();
      voice.load();
      audio.confirm();
      preloadVoices();
      bgm.prepare();
      bgm.start();
      var step = stepCopy(STEPS[1], 1);
      ui.statusZh.textContent = step.zh;
      ui.subEn.textContent = step.en;
      setSubtitle(step.log, step.logEn);
      showIdentityRows();
      if (ui.card.hidden) return;
      ui.action.hidden = false;
      ui.action.classList.add("dsu-in");
      ui.btn.hidden = ui.hint.hidden = true;
      return wait(1500).then(hideAction);
    }
    function hideAction() {
      ui.action.classList.remove("dsu-in");
      ui.action.hidden = true;
      ui.btn.classList.remove("dsu-pulse");
    }
    function finale() {
      if (finished) return Promise.resolve();
      setStepCount(6, "WELCOME");
      setSlats(6);
      setProgress(1);
      setSubtitle(formatCopy(C.steps[5].log, C, F), formatCopy(C.steps[5].logEn, C, F));
      particles.stop();
      audio.chime();
      var welcome = voice.line(null, null, "line-6");
      ui.status.classList.remove("dsu-in");
      ui.subEn.classList.remove("dsu-in");
      ui.rule.classList.remove("dsu-in");
      ui.reticle.classList.remove("dsu-in");
      stopHex();
      ui.center.classList.add("dsu-off");
      ui.dots.hidden = true;
      return wait(360).then(function() {
        ui.welcome.classList.add("dsu-in");
        ui.idline.classList.remove("dsu-in");
        ui.fact1.classList.remove("dsu-in");
        ui.fact2.classList.remove("dsu-in");
        ui.checks.classList.remove("dsu-in");
        ui.trace.classList.remove("dsu-in");
        return wait(420);
      }).then(function() {
        if (motionOff) return wait(640);
        var targets = [ui.w1, ui.w2, ui.w4];
        targets.forEach(function(t) {
          t.classList.add("dsu-glitch");
          t.setAttribute("data-text", t.textContent);
        });
        ui.w2.classList.add("dsu-glitch-box");
        void ui.welcome.offsetWidth;
        targets.forEach(function(t) {
          t.classList.add("dsu-on");
        });
        ui.tear.classList.add("dsu-go");
        return wait(640);
      }).then(function() {
        if (motionOff) return wait(430);
        root.classList.add("dsu-peak");
        setTimeout(function() {
          root.classList.remove("dsu-peak");
        }, Math.max(600, ms(1200)));
        ui.bloom.classList.add("dsu-go");
        ui.streak.classList.add("dsu-go");
        return wait(430);
      }).then(function() {
        if (motionOff) return wait(90);
        ui.flash.style.transition = "opacity " + ms(70) + "ms linear";
        ui.flash.style.opacity = "0.32";
        return wait(90);
      }).then(function() {
        ui.flash.style.transition = "opacity " + ms(340) + "ms cubic-bezier(0.4, 0, 0.2, 1)";
        ui.flash.style.opacity = "0";
        return wait(320);
      }).then(function() {
        return welcome;
      }).then(function() {
        root.classList.add("dsu-handoff");
        bgm.stop(1700);
        return wait(780);
      }).then(function() {
        return finish();
      });
    }
    function finish() {
      if (retired || revealed) return;
      if (!gate.isUnlocked()) {
        finished = true;
        releaseAll();
        voice.stop();
        audio.stop();
        bgm.stop(900);
        cleanupSound();
        stopField();
        particles.stop();
        view.dispose();
        root.classList.add("dsu-verifying");
        return gate.ensure().then(finish);
      }
      revealed = true;
      finished = true;
      cleanupSound();
      particles.stop();
      removeSkipHandlers();
      gate.releasePage();
      releaseAll();
      stopHex();
      voice.stop();
      audio.stop();
      bgm.stop(900);
      view.dispose();
      if (ui.traceTimer) {
        clearInterval(ui.traceTimer);
        ui.traceTimer = null;
      }
      stopField();
      try {
        if (C.mode === "session") window.sessionStorage.setItem("dsh-startup-screen:shown", "1");
        if (C.mode === "daily") {
          window.localStorage.setItem("dsh-startup-screen:day", (/* @__PURE__ */ new Date()).toISOString().slice(0, 10));
        }
      } catch (err) {
      }
      document.documentElement.classList.remove("dsu-lock");
      document.documentElement.style.overflow = "";
      if (document.body) document.body.style.overflow = "";
      root.classList.remove("dsu-boot");
      root.classList.add("dsu-gone");
      setTimeout(function() {
        if (root && root.parentNode) root.parentNode.removeChild(root);
        if (onComplete) onComplete();
        try {
          window.dispatchEvent(new CustomEvent("dsh-startup:done"));
        } catch (err) {
        }
      }, ms(900));
    }
    function removeSkipHandlers() {
      systemMotion?.removeEventListener?.("change", motionPreference);
    }
    if (!verification) window.__DSH_STARTUP_API__ = {
      /* 设置页试听与冒烟测试用：直接念一行 */
      speak: function(en, zh) {
        voice.say(en, zh);
      },
      speakName: function(n) {
        return voice.speakName(n);
      },
      get voice() {
        return voice.current();
      },
      replay: injectSelf,
      finish,
      config: C
    };
    document.documentElement.classList.add("dsu-lock");
    document.documentElement.style.overflow = "hidden";
    if (document.body) document.body.style.overflow = "hidden";
    setProgress(0.05);
    root.classList.remove("dsu-boot");
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", function() {
        run();
      });
    } else {
      run();
    }
  }

  // src/gateway/contract.js
  var ASSET_BASE = "/__gate/startup";
  var VERIFY_PATH = "/access/verify";
  var PRESENTATION_PATH = "/dsh-startup/launch";
  var JSON_HEADER = "x-dsh-startup";

  // src/gateway/client.js
  var entry = document.querySelector(".gate-access");
  var form = entry.querySelector("form");
  var returnPath = form.elements.namedItem("return").value;
  var destination;
  var presentation;
  async function requestJson(path, options, timeout) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const response = await fetch(path, {
        credentials: "same-origin",
        cache: "no-store",
        redirect: "error",
        referrerPolicy: "strict-origin",
        signal: controller.signal,
        ...options,
        headers: { Accept: "application/json", ...options.headers }
      });
      return { response, data: await response.json() };
    } finally {
      clearTimeout(timer);
    }
  }
  async function readPresentation() {
    try {
      const { response, data } = await requestJson(PRESENTATION_PATH, {}, 2500);
      return response.ok && data?.ok === true && data.config && data.facts ? data : null;
    } catch {
      return null;
    }
  }
  async function verify(code) {
    let result;
    try {
      result = await requestJson(VERIFY_PATH, {
        method: "POST",
        headers: { [JSON_HEADER]: "1" },
        body: new URLSearchParams({ code, return: returnPath })
      }, 1e4);
    } catch {
      throw new Error("无法连接验证服务，请重试。");
    }
    const { response, data } = result;
    if (!response.ok || data?.ok !== true) {
      const message = response.status === 401 ? "接入授权码无效或已过期，请重试。" : response.status === 429 ? "尝试次数过多，请稍后再试。" : "验证暂时不可用，请重试。";
      throw new Error(message);
    }
    const target = data.redirectTo;
    if (typeof target !== "string" || !target.startsWith("/") || target.startsWith("//")) {
      throw new Error("无法进入 Harness，请重试。");
    }
    const url = new URL(target, location.origin);
    if (url.origin !== location.origin) throw new Error("无法进入 Harness，请重试。");
    destination = url;
    presentation = await readPresentation();
  }
  function handoff() {
    if (!destination) {
      location.replace("/access?" + new URLSearchParams({ basic: "1", return: returnPath }));
      return;
    }
    if (destination.pathname === location.pathname && destination.search === location.search) {
      history.replaceState(null, "", destination);
      location.reload();
    } else {
      location.replace(destination);
    }
  }
  function hasSplashStyles() {
    try {
      return document.getElementById("startup-splash-style")?.sheet?.cssRules.length > 0;
    } catch {
      return false;
    }
  }
  if (hasSplashStyles()) {
    try {
      entry.hidden = true;
      window.__DSH_STARTUP_ASSET_URL__ = ASSET_BASE + "/asset";
      startSplash({
        config: {
          identity: "",
          identityId: "",
          accessLevel: "",
          identityLine: "",
          welcomeTemplate: "欢迎回来",
          sound: false,
          voice: false,
          bgm: false,
          show: { name: false, id: false, level: false, metadata: false, selfCheck: false }
        },
        verification: { action: VERIFY_PATH, verify, getPresentation: () => presentation },
        onComplete: handoff,
        onFailure: handoff
      });
    } catch {
      handoff();
    }
  }
})();
