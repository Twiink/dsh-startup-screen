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
    let dialog, form, input, message, submit, recovery, retry;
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
      form = dialog.querySelector("form");
      input = dialog.querySelector("input");
      message = dialog.querySelector('[role="status"]');
      submit = dialog.querySelector('[type="submit"]');
      recovery = dialog.querySelector(".dsu-auth-recovery");
      retry = dialog.querySelector(".dsu-auth-retry");
      if (external) {
        form.action = external.action;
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
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (busy || cooldown || !form.reportValidity()) return;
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

  // src/bootstrap.js
  var data = document.getElementById("dsh-startup-data");
  if (data) {
    try {
      let release = function() {
        if (!gate.isUnlocked()) return;
        root?.remove();
        document.documentElement.classList.remove("dsu-lock");
        gate.releasePage();
      };
      const payload = JSON.parse(data.textContent);
      window.__DSH_STARTUP__ = payload.config;
      window.__DSH_STARTUP_VERSION__ = payload.version;
      window.__DSH_STARTUP_BOOT__ = "index";
      window.__DSH_STARTUP_BASE__ = payload.base;
      const config = payload.config;
      const gate = getGate(config);
      const root = document.getElementById("dsh-startup-root");
      let shown = !config.enabled;
      try {
        if (config.mode === "session" && sessionStorage.getItem("dsh-startup-screen:shown") === "1") shown = true;
        if (config.mode === "daily" && localStorage.getItem("dsh-startup-screen:day") === (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)) shown = true;
      } catch {
      }
      window.__DSH_STARTUP_NO_ANIMATION__ = shown;
      if (shown && gate.isUnlocked()) {
        window.__DSH_STARTUP_SKIP__ = true;
        release();
      } else {
        document.documentElement.classList.add("dsu-lock");
        gate.lockPage();
        gate.initialize();
        setTimeout(() => {
          if (!document.getElementById("dsh-startup-root")?.classList.contains("dsu-boot")) return;
          window.__DSH_STARTUP_FAILED__ = true;
          if (gate.isUnlocked()) release();
          else gate.ensure().then(release);
        }, 9e3);
      }
    } catch {
    }
  }
})();
