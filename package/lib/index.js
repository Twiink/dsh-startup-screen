// src/host/auth.js
import fs from "node:fs/promises";
import path from "node:path";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { TOTP, Secret } from "otpauth";
import QRCode from "qrcode";
var digest = (value) => createHash("sha256").update(value).digest("hex");
var fresh = () => ({ version: 1, enabled: false });
var equal = (a, b) => typeof a === "string" && typeof b === "string" && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
var AuthError = class extends Error {
  constructor(status, message, retryAfter) {
    super(message);
    this.status = status;
    this.retryAfter = retryAfter;
  }
};
var StartupAuth = class {
  constructor({ home, profile = "default", now = Date.now }) {
    this.directory = path.join(home, "credentials", "dsh-startup-screen");
    this.file = path.join(this.directory, digest(String(profile)) + ".json");
    this.label = String(profile).slice(0, 80);
    this.now = now;
    this.sessions = /* @__PURE__ */ new Set();
    this.pending = /* @__PURE__ */ new Map();
    this.csrf = randomBytes(32).toString("hex");
    this.failures = 0;
    this.blockedUntil = 0;
    this.queue = Promise.resolve();
  }
  async read() {
    try {
      const state = JSON.parse(await fs.readFile(this.file, "utf8"));
      if (state.version !== 1 || typeof state.enabled !== "boolean") throw new Error();
      if (state.enabled && (!/^[A-Z2-7]{32}$/.test(state.secret || "") || !Array.isArray(state.recoveryHashes) || state.recoveryHashes.some((h) => !/^[a-f0-9]{64}$/.test(h)) || !Number.isSafeInteger(state.lastCounter))) throw new Error();
      return state;
    } catch (error) {
      if (error.code === "ENOENT") return fresh();
      throw new AuthError(503, "无法读取启动解锁凭据，请检查凭据文件后重试。");
    }
  }
  async write(state) {
    const temp = this.file + "." + randomBytes(8).toString("hex") + ".tmp";
    try {
      await fs.mkdir(this.directory, { recursive: true, mode: 448 });
      await fs.chmod(this.directory, 448);
      await fs.writeFile(temp, JSON.stringify(state), { mode: 384, flag: "wx" });
      await fs.rename(temp, this.file);
    } catch {
      await fs.unlink(temp).catch(() => {
      });
      throw new AuthError(503, "无法保存启动解锁凭据，设置没有生效。");
    }
  }
  serial(fn) {
    const operation = this.queue.then(fn);
    this.queue = operation.catch(() => {
    });
    return operation;
  }
  totp(secret) {
    return new TOTP({ issuer: "DSH Startup", label: this.label, algorithm: "SHA1", digits: 6, period: 30, secret });
  }
  async status(session) {
    const state = await this.read();
    return { supported: true, enabled: state.enabled, bound: state.enabled, unlocked: !state.enabled || this.sessions.has(digest(session || "")), recoveryRemaining: state.recoveryHashes?.length || 0, csrf: this.csrf };
  }
  async summary() {
    try {
      const { csrf, unlocked, ...summary } = await this.status();
      return summary;
    } catch {
      return { supported: true, enabled: true, bound: true, error: "启动解锁凭据不可用。" };
    }
  }
  throttle() {
    const seconds = Math.ceil((this.blockedUntil - this.now()) / 1e3);
    if (seconds > 0) throw new AuthError(429, "尝试次数过多，请稍后再试。", seconds);
  }
  failed() {
    this.failures++;
    if (this.failures >= 5) {
      this.failures = 0;
      this.blockedUntil = this.now() + 6e4;
      throw new AuthError(429, "尝试次数过多，请 60 秒后重试。", 60);
    }
    throw new AuthError(401, "验证码无效、已使用或已过期，请重新输入。");
  }
  /** Called only inside serial(): consuming a code and persisting it is one operation. */
  async prove(state, payload) {
    this.throttle();
    if (payload.recoveryCode) {
      const normalized = String(payload.recoveryCode).replace(/[\s-]/g, "").toUpperCase();
      const index = state.recoveryHashes.findIndex((h) => equal(h, digest(normalized)));
      if (index < 0) this.failed();
      state.recoveryHashes.splice(index, 1);
    } else {
      const code = String(payload.code || "").trim();
      if (!/^\d{6}$/.test(code)) this.failed();
      const timestamp = this.now();
      const delta = this.totp(state.secret).validate({ token: code, timestamp, window: 1, afterCounter: state.lastCounter });
      if (delta === null) this.failed();
      state.lastCounter = Math.floor(timestamp / 3e4) + delta;
    }
    await this.write(state);
    this.failures = 0;
  }
  recoveryCodes() {
    return Array.from({ length: 10 }, () => randomBytes(16).toString("hex").toUpperCase().match(/.{4}/g).join("-"));
  }
  issueSession() {
    const session = randomBytes(32).toString("hex");
    this.sessions.add(digest(session));
    return session;
  }
  async operate(action, payload = {}) {
    return this.serial(async () => {
      const state = await this.read();
      if (action === "setup") {
        if (state.enabled) await this.prove(state, payload);
        for (const [id, p] of this.pending) if (p.expires <= this.now()) this.pending.delete(id);
        if (this.pending.size >= 8) throw new AuthError(429, "待完成的绑定过多，请稍后重试。", 60);
        const secret = new Secret({ size: 20 }).base32;
        const setupId = randomBytes(32).toString("hex");
        const pending = { secret, expires: this.now() + 6e5, generation: digest(String(state.enabled) + (state.secret || "")) };
        const uri = this.totp(secret).toString();
        const qr = await QRCode.toString(uri, { type: "svg", margin: 4, errorCorrectionLevel: "M" });
        this.pending.set(setupId, pending);
        return { setupId, secret, uri, qr };
      }
      if (action === "confirm") {
        this.throttle();
        const pending = this.pending.get(payload.setupId);
        if (!pending || pending.expires <= this.now()) {
          this.pending.delete(payload.setupId);
          throw new AuthError(410, "绑定已过期，请重新开始。");
        }
        if (pending.generation !== digest(String(state.enabled) + (state.secret || ""))) throw new AuthError(409, "解锁设置已变更，请重新开始绑定。");
        if (payload.saved === true) {
          if (!pending.codes) throw new AuthError(400, "请先验证新绑定并保存恢复码。");
          await this.write({ version: 1, enabled: true, secret: pending.secret, lastCounter: pending.lastCounter, recoveryHashes: pending.codes.map((c) => digest(c.replaceAll("-", ""))) });
          this.sessions.clear();
          this.pending.clear();
          this.failures = 0;
          return { ...await this.status(), session: this.issueSession(), unlocked: true };
        }
        if (pending.codes) throw new AuthError(409, "恢复码已展示，请确认保存或重新开始绑定。");
        const code = String(payload.code || "").trim();
        const timestamp = this.now();
        const delta = /^\d{6}$/.test(code) ? this.totp(pending.secret).validate({ token: code, timestamp, window: 1 }) : null;
        if (delta === null) this.failed();
        pending.lastCounter = Math.floor(timestamp / 3e4) + delta;
        pending.codes = this.recoveryCodes();
        this.failures = 0;
        return { recoveryCodes: pending.codes };
      }
      if (!state.enabled) throw new AuthError(409, "尚未启用启动解锁。");
      if (!["verify", "disable", "recovery"].includes(action)) throw new AuthError(404, "接口不存在。");
      await this.prove(state, payload);
      if (action === "verify") return { unlocked: true, session: this.issueSession() };
      if (action === "disable") {
        await this.write(fresh());
        this.sessions.clear();
        this.pending.clear();
        return { ...await this.status() };
      }
      const codes = this.recoveryCodes();
      state.recoveryHashes = codes.map((c) => digest(c.replaceAll("-", "")));
      await this.write(state);
      return { recoveryCodes: codes };
    });
  }
  dispose() {
    this.sessions.clear();
    this.pending.clear();
  }
};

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
function mergePresentation(current, patch = {}) {
  const src = object(patch);
  return {
    ...current,
    ...src,
    show: { ...current.show, ...object(src.show) },
    steps: STEP_COPY.map((_, index) => ({ ...current.steps?.[index], ...object(src.steps?.[index]) }))
  };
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

// src/host/config.js
import fs2 from "node:fs";
import path2 from "node:path";
import os from "node:os";
var DSH_HOME = process.env.DSH_HOME || path2.join(os.homedir(), ".dsh");
var CONFIG_FILE = path2.join(DSH_HOME, "dsh-startup.json");
var TEXT_KEYS = [
  "identity",
  "identityId",
  "accessLevel",
  "brand1",
  "brand2",
  "brand3a",
  "brand3b",
  "orgZh",
  "orgEn",
  "orgSub",
  "welcomeBox",
  "footer",
  "voiceName"
];
var COLOR_KEYS = ["accent", "glitchA", "glitchB"];
var ENUMS = {
  mode: ["always", "session", "daily"],
  theme: ["light", "dark"],
  voiceLang: ["en", "zh", "both"],
  sfx: ["audio", "synth"],
  voiceSource: ["asset", "tts"]
};
var BOOL_KEYS = ["enabled", "requireInteraction", "sound", "voice", "voiceCue", "bgm", "bgmDuck"];
var RANGES = {
  speed: [0.35, 3],
  soundVolume: [0, 1],
  voiceRate: [0.5, 2],
  voiceLead: [0, 1200],
  voicePitch: [0, 2],
  voiceVolume: [0, 1],
  bgmVolume: [0, 1]
};
function normalize(input) {
  const out = { ...DEFAULTS };
  const src = input && typeof input === "object" ? input : {};
  for (const key of Object.keys(DEFAULTS)) {
    if (!(key in src) || src[key] === void 0 || src[key] === null) continue;
    const value = src[key];
    if (BOOL_KEYS.includes(key)) {
      out[key] = value === true || value === "true" || value === 1 || value === "1";
    } else if (ENUMS[key]) {
      out[key] = ENUMS[key].includes(value) ? value : DEFAULTS[key];
    } else if (key === "speed" || RANGES[key]) {
      const [lo, hi] = RANGES[key] || RANGES.speed;
      const n = Number(value);
      out[key] = Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : DEFAULTS[key];
    } else if (COLOR_KEYS.includes(key)) {
      const s = String(value).trim();
      out[key] = /^#[0-9a-fA-F]{3,8}$/.test(s) ? s : DEFAULTS[key];
    } else if (TEXT_KEYS.includes(key)) {
      out[key] = String(value).slice(0, 64);
    }
  }
  if (!String(out.identity).trim()) out.identity = DEFAULTS.identity;
  if (!String(out.identityId).trim()) {
    out.identityId = String(out.identity).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
  }
  if (!String(out.identityId).trim()) out.identityId = "OPERATOR";
  return { ...out, ...normalizePresentation(src) };
}
function readConfig() {
  try {
    const raw = fs2.readFileSync(CONFIG_FILE, "utf8");
    return normalize(JSON.parse(raw));
  } catch (err) {
    return normalize({});
  }
}
function writeConfig(next) {
  const cfg = normalize(next);
  fs2.mkdirSync(path2.dirname(CONFIG_FILE), { recursive: true });
  const tmp = CONFIG_FILE + ".tmp";
  fs2.writeFileSync(tmp, JSON.stringify(cfg, null, 2), "utf8");
  fs2.renameSync(tmp, CONFIG_FILE);
  return cfg;
}

// src/host/facts.js
function shortHash(text2) {
  let h = 2166136261;
  for (let i = 0; i < text2.length; i++) {
    h ^= text2.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h.toString(16).toUpperCase().padStart(8, "0");
}
var factsCache = { value: null, started: false };
function collectFacts(ctx) {
  if (factsCache.started) return factsCache.value;
  factsCache.started = true;
  const facts = { ready: false };
  factsCache.value = facts;
  const get = (n) => {
    try {
      return typeof ctx.get === "function" ? ctx.get(n) : void 0;
    } catch (e) {
      return void 0;
    }
  };
  (async () => {
    try {
      const pc = get("profileContext") || {};
      facts.profile = pc.name ? String(pc.name).toUpperCase() : null;
      facts.workspace = pc.cwd ? String(pc.cwd).split(/[\\/]/).filter(Boolean).pop() : null;
      facts.bundleCount = Array.isArray(pc.startedBundles) ? pc.startedBundles.length : null;
    } catch (e) {
    }
    try {
      const sp = get("sandboxPolicy");
      let mode = sp && sp.defaultMode;
      if (!mode && sp && typeof sp.resolve === "function") {
        const r = sp.resolve();
        mode = r && r.mode;
      }
      facts.sandbox = mode ? String(mode) : null;
    } catch (e) {
    }
    try {
      const md = get("agentDefaultModel");
      if (md && typeof md.currentSelection === "function") {
        const sel = await md.currentSelection();
        facts.model = sel && sel.model ? String(sel.model) : null;
      }
    } catch (e) {
    }
    try {
      const pm = get("pluginManager");
      if (pm && typeof pm.listBundles === "function") {
        const list = await pm.listBundles();
        if (Array.isArray(list) && list.length) {
          facts.bundleCount = list.length;
          const base = list.find((b) => b && /dsh-base$/.test(String(b.name || "")));
          const core = base || list[0];
          if (core && core.version) facts.version = String(core.version).replace(/^v/, "");
        }
      }
    } catch (e) {
    }
    try {
      const inv = get("pluginInventory");
      if (inv && typeof inv.list === "function") {
        const r = await inv.list();
        const entries = r && Array.isArray(r.entries) ? r.entries : Array.isArray(r) ? r : [];
        if (entries.length) {
          facts.plugins = entries.length;
          facts.activePlugins = entries.filter((e) => e && e.fiberPhase === "active").length;
        }
      }
    } catch (e) {
    }
    try {
      const s = get("sessions");
      if (s && typeof s.list === "function") {
        const r = await s.list();
        if (Array.isArray(r)) facts.sessions = r.length;
      }
    } catch (e) {
    }
    facts.hash = shortHash([
      facts.profile,
      facts.version,
      facts.model,
      facts.sandbox,
      facts.plugins,
      facts.bundleCount,
      facts.workspace
    ].map((x) => x === null || x === void 0 ? "-" : String(x)).join("|"));
    facts.ready = true;
  })().catch(() => {
    facts.ready = true;
  });
  return facts;
}

// src/gateway/contract.js
var PRESENTATION_PATH = "/dsh-startup/launch";

// src/host/index.js
import fs3 from "node:fs";
import path3 from "node:path";
import { fileURLToPath } from "node:url";
var PACKAGE_ROOT = path3.resolve(path3.dirname(fileURLToPath(import.meta.url)), "..");
var NS = "dsh-startup-screen";
var ROUTE_BASE = "/dsh-startup";
var PLUGIN_VERSION = (() => {
  try {
    const pkg = JSON.parse(fs3.readFileSync(path3.join(PACKAGE_ROOT, "package.json"), "utf8"));
    const v = String(pkg.version || "").trim();
    return v || "0.0.0";
  } catch (err) {
    return "0.0.0";
  }
})();
function makeReader(rel) {
  let cache = null;
  return function read() {
    const file = path3.join(PACKAGE_ROOT, rel);
    try {
      const st = fs3.statSync(file);
      if (!cache || cache.mtimeMs !== st.mtimeMs) {
        cache = { mtimeMs: st.mtimeMs, text: fs3.readFileSync(file, "utf8") };
      }
      return cache.text;
    } catch (err) {
      return "";
    }
  };
}
var readSplashCss = makeReader("lib/splash.css");
var readSplashJs = makeReader("lib/splash.js");
var readBootstrapJs = makeReader("lib/bootstrap.js");
var readCriticalCss = makeReader("lib/critical.css");
var readSettingsCss = makeReader("lib/settings.css");
function safeJson(value) {
  return JSON.stringify(value).replace(/</g, "\\u003c").replace(/\u2028|\u2029/g, "");
}
var name = NS;
var inject = ["webServer", "connection"];
function resolveWebServer(ctx) {
  try {
    const viaGet = typeof ctx.get === "function" ? ctx.get("webServer") : void 0;
    if (viaGet) return viaGet;
  } catch (err) {
  }
  return ctx.webServer;
}
function hasRoutes(server) {
  return !!server && typeof server.register === "function" && typeof server.tapIndex === "function";
}
function apply(ctx) {
  try {
    collectFacts(ctx);
  } catch (e) {
  }
  const disposers = [];
  const webServer = resolveWebServer(ctx);
  if (!hasRoutes(webServer)) {
    try {
      ctx.logger?.warn?.(
        "[" + NS + "] 当前 profile 没有可用的 webServer（桌面端可能用 file:// + IPC 下发前端）；Host 半侧跳过路由与首屏注入，改由浏览器半侧自举启动界面。"
      );
    } catch (err) {
    }
    return;
  }
  const rainyun = process.env.DSH_STARTUP_MODE === "rainyun";
  let profile = "default";
  try {
    profile = ctx.get?.("profileContext")?.name || ctx.profileContext?.name || profile;
  } catch {
  }
  const auth = rainyun ? null : new StartupAuth({ home: DSH_HOME, profile });
  let authSummary = { supported: true, enabled: true, error: "正在读取解锁设置。" };
  if (auth) auth.summary().then((value) => {
    authSummary = value;
  });
  const publicConfig = async (config = readConfig()) => auth ? { ...config, auth: authSummary = await auth.summary() } : { ...config, entryMode: "rainyun" };
  function rejected(req, res, strict = false) {
    try {
      const conn = (typeof ctx.get === "function" ? ctx.get("connection") : void 0) || ctx.connection;
      if (!conn || typeof conn.requestRejection !== "function") {
        if (strict) {
          res.statusCode = 503;
          res.end();
          return true;
        }
        return false;
      }
      const code = conn.requestRejection(req);
      if (code === void 0 || code === null || code === false) return false;
      res.statusCode = typeof code === "number" ? code : 403;
      res.end();
      return true;
    } catch (err) {
      if (strict) {
        res.statusCode = 503;
        res.end();
        return true;
      }
      return false;
    }
  }
  function registerRoute(route, strict = false) {
    const inner = route && route.handler;
    const wrapped = Object.assign({}, route, {
      handler: async (req, res) => {
        if (rejected(req, res, strict)) return;
        return inner(req, res);
      }
    });
    return webServer.register(wrapped);
  }
  function sendJson(res, code, payload) {
    const body = Buffer.from(JSON.stringify(payload), "utf8");
    res.writeHead(code, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "Content-Length": String(body.length)
    });
    res.end(body);
  }
  function readBody(req, limit = 64 * 1024) {
    return new Promise((resolve) => {
      let size = 0;
      const chunks = [];
      req.on("data", (c) => {
        size += c.length;
        if (size > limit) {
          req.destroy();
          resolve("");
          return;
        }
        chunks.push(c);
      });
      req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
      req.on("error", () => resolve(""));
    });
  }
  function sendText(res, type, text2) {
    const body = Buffer.from(text2, "utf8");
    res.writeHead(200, {
      "Content-Type": type,
      "Cache-Control": "no-store",
      "Content-Length": String(body.length)
    });
    res.end(body);
  }
  disposers.push(registerRoute({
    kind: "exact",
    path: ROUTE_BASE + "/splash.css",
    handler: (req, res) => sendText(res, "text/css; charset=utf-8", readSplashCss())
  }));
  disposers.push(registerRoute({
    kind: "exact",
    path: ROUTE_BASE + "/splash.js",
    handler: (req, res) => sendText(res, "application/javascript; charset=utf-8", readSplashJs())
  }));
  for (const [name2, type, reader] of [
    ["bootstrap.js", "application/javascript; charset=utf-8", readBootstrapJs],
    ["critical.css", "text/css; charset=utf-8", readCriticalCss],
    ["settings.css", "text/css; charset=utf-8", readSettingsCss]
  ]) disposers.push(registerRoute({ kind: "exact", path: ROUTE_BASE + "/" + name2, handler: (req, res) => sendText(res, type, reader()) }));
  if (auth) disposers.push(registerRoute({
    kind: "prefix",
    path: ROUTE_BASE + "/auth/",
    handler: async (req, res) => {
      const action = (req.url || "").split("?")[0].split("/").pop();
      try {
        if (action === "status" && req.method === "GET") {
          sendJson(res, 200, { ok: true, ...await auth.status(req.headers?.["x-startup-session"]) });
          return;
        }
        if (!["setup", "confirm", "verify", "disable", "recovery"].includes(action)) throw new AuthError(404, "接口不存在。");
        if (req.method !== "POST") throw new AuthError(405, "请使用 POST 请求。");
        const conn = (typeof ctx.get === "function" ? ctx.get("connection") : void 0) || ctx.connection;
        if (!conn || typeof conn.requestRejection !== "function") throw new AuthError(503, "宿主连接信任服务不可用。");
        if (req.headers?.["x-startup-csrf"] !== auth.csrf || !/^application\/json(?:;|$)/i.test(req.headers?.["content-type"] || "")) throw new AuthError(403, "请求来源校验失败，请刷新后重试。");
        let payload;
        try {
          payload = JSON.parse(await readBody(req, 8192));
        } catch {
          throw new AuthError(400, "请求格式无效。");
        }
        if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new AuthError(400, "请求格式无效。");
        const result = await auth.operate(action, payload);
        authSummary = await auth.summary();
        sendJson(res, 200, { ok: true, ...result });
      } catch (error) {
        if (error.retryAfter) res.setHeader?.("Retry-After", String(error.retryAfter));
        sendJson(res, error.status || 500, { ok: false, error: error instanceof AuthError ? error.message : "启动验证服务异常，请重试。", ...error.retryAfter ? { retryAfter: error.retryAfter } : {} });
      }
    }
  }, true));
  disposers.push(registerRoute({
    kind: "prefix",
    path: ROUTE_BASE + "/asset",
    handler: (req, res) => {
      const name2 = path3.basename(decodeURIComponent((req.url || "").split("?")[0]));
      if (!/^[a-z0-9._-]+\.mp3$/i.test(name2) || name2.includes("..")) {
        res.writeHead(404);
        res.end();
        return;
      }
      const file = path3.join(PACKAGE_ROOT, "lib", "assets", name2);
      let bytes;
      try {
        bytes = fs3.readFileSync(file);
      } catch (err) {
        res.writeHead(404);
        res.end();
        return;
      }
      res.writeHead(200, {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "public, max-age=86400",
        "Content-Length": String(bytes.length)
      });
      res.end(bytes);
    }
  }));
  disposers.push(registerRoute({
    kind: "exact",
    path: ROUTE_BASE + "/config",
    handler: async (req, res) => {
      const method = (req.method || "GET").toUpperCase();
      if (method === "GET") {
        sendJson(res, 200, { ok: true, version: PLUGIN_VERSION, config: await publicConfig(), defaults: DEFAULTS, file: CONFIG_FILE });
        return;
      }
      if (method !== "POST") {
        sendJson(res, 405, { ok: false, error: "method not allowed" });
        return;
      }
      const text2 = await readBody(req);
      let payload = {};
      try {
        payload = text2 ? JSON.parse(text2) : {};
      } catch (err) {
        sendJson(res, 400, { ok: false, error: "invalid json" });
        return;
      }
      try {
        if (payload && payload.action === "reset") {
          const cfgNow2 = writeConfig(DEFAULTS);
          sendJson(res, 200, { ok: true, version: PLUGIN_VERSION, config: await publicConfig(cfgNow2), defaults: DEFAULTS });
          return;
        }
        const current = readConfig();
        const patch = payload && typeof payload.patch === "object" && payload.patch ? payload.patch : payload;
        const cfgNow = writeConfig(mergePresentation(current, patch));
        sendJson(res, 200, { ok: true, version: PLUGIN_VERSION, config: await publicConfig(cfgNow), defaults: DEFAULTS });
      } catch (err) {
        sendJson(res, 500, { ok: false, error: String(err && err.message || err) });
      }
    }
  }, rainyun));
  if (rainyun) disposers.push(registerRoute({
    kind: "exact",
    path: PRESENTATION_PATH,
    handler(req, res) {
      if (req.method !== "GET") {
        sendJson(res, 405, { ok: false });
        return;
      }
      sendJson(res, 200, { ok: true, config: readConfig(), facts: factsCache.value || {} });
    }
  }, true));
  disposers.push(webServer.tapIndex((html) => {
    if (rainyun) {
      const marker = '<meta name="dsh-startup-mode" content="rainyun">';
      if (!html || html.includes(marker)) return html;
      return html.includes("</head>") ? html.replace("</head>", marker + "</head>") : marker + html;
    }
    if (!html || html.includes('id="dsh-startup-data"')) return html;
    const cfg = { ...readConfig(), auth: authSummary, facts: factsCache.value || { ready: false } };
    const head = '<link id="dsh-startup-critical" rel="stylesheet" href="dsh-startup/critical.css"><link rel="stylesheet" href="dsh-startup/splash.css">';
    const body = '<div id="dsh-startup-root" class="dsu-root dsu-boot"><form class="dsu-emergency" method="get"><p>正在加载启动界面。若长时间未响应，请重新加载。</p><button type="submit">重新加载</button></form></div><script id="dsh-startup-data" type="application/json">' + safeJson({ config: cfg, version: PLUGIN_VERSION, base: "dsh-startup" }) + '</script><script src="dsh-startup/bootstrap.js"></script><script defer src="dsh-startup/splash.js"></script>';
    let out = html;
    if (out.includes("</head>")) out = out.replace("</head>", head + "</head>");
    else out = head + out;
    if (/<body\b[^>]*>/i.test(out)) out = out.replace(/<body\b[^>]*>/i, (tag) => tag + body);
    else if (out.includes("</body>")) out = out.replace("</body>", body + "</body>");
    else out += body;
    return out;
  }));
  ctx.effect(() => () => {
    auth?.dispose();
    for (const dispose of disposers) {
      try {
        dispose();
      } catch (err) {
      }
    }
  });
}
export {
  apply,
  inject,
  name
};
