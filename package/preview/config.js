(() => {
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
    skipLabel: "跳过动画 ▸",
    actionHint: "按 Enter / Space，或点击按钮继续",
    otpLabel: "接入授权码",
    otpHint: "通过验证后继续第 3 步；跳过动画不会跳过验证",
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
    for (const key of ["skipLabel", "otpLabel", "otpButton", "recoveryLabel"]) if (!out[key].trim()) out[key] = PRESENTATION[key];
    const show = object(src.show);
    out.show = Object.fromEntries(Object.entries(DISPLAY).map(([key, fallback]) => [key, show[key] == null ? fallback : bool(show[key])]));
    out.steps = STEP_COPY.map((step, index) => {
      const value = object(src.steps?.[index]);
      return Object.fromEntries(Object.entries(step).map(([key, fallback]) => [key, text(value[key], fallback, key.startsWith("log") ? 256 : 128)]));
    });
    return out;
  }

  // src/shared/defaults.js
  var DEFAULTS = {
    enabled: true,
    mode: "session",
    // always | session | daily
    theme: "dark",
    // light | dark；默认使用蓝色粒子档案设计
    reducedMotion: false,
    // 同时尊重系统的减少动态效果偏好
    speed: 1,
    requireInteraction: true,
    allowSkip: true,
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

  // src/preview/config.js
  window.__DSH_STARTUP_PREVIEW__ = true;
  window.__DSH_STARTUP_SCRIPT_URL__ = "../lib/splash.js";
  window.__DSH_STARTUP_ASSET_URL__ = "../lib/assets";
  window.__DSH_STARTUP__ = { ...DEFAULTS, mode: "always", sound: false, voice: false, bgm: false };
  document.documentElement.classList.add("dsu-lock");
})();
