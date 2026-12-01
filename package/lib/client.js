window.__ModuleLoader__.load({ id: 'dsh-startup-screen', factory: (require) => {
var StartupSettings = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // src/settings/entry.js
  var entry_exports = {};
  __export(entry_exports, {
    createPlugin: () => createPlugin
  });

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

  // src/settings/auth-panel.js
  function createAuthPanel(react) {
    const h = react.createElement;
    return function AuthPanel() {
      const [api] = react.useState(() => createAuthClient(window.__DSH_STARTUP_BASE__ || "/dsh-startup"));
      const [status, setStatus] = react.useState(null);
      const [setup, setSetup] = react.useState(null);
      const [codes, setCodes] = react.useState(null);
      const [proof, setProof] = react.useState("");
      const [recovery, setRecovery] = react.useState(false);
      const [busy, setBusy] = react.useState(false);
      const [error, setError] = react.useState("");
      const [notice, setNotice] = react.useState("");
      async function load() {
        const result = await api.status();
        if (result.supported !== true) throw new Error("此环境没有可用的启动验证接口。");
        setStatus(result);
        return result;
      }
      react.useEffect(() => {
        load().catch(() => setError("Host 验证接口不可用，当前环境无法配置启动解锁。"));
      }, []);
      const payload = () => ({ [recovery ? "recoveryCode" : "code"]: proof });
      async function run(operation) {
        if (busy) return;
        setBusy(true);
        setError("");
        setNotice("");
        try {
          await operation();
        } catch (e) {
          setError((e.message || "操作失败，请重试。") + (e.retryAfter ? `（${e.retryAfter} 秒后重试）` : ""));
        } finally {
          setBusy(false);
        }
      }
      const clear = () => {
        setSetup(null);
        setCodes(null);
        setProof("");
        setRecovery(false);
      };
      const begin = () => run(async () => {
        await load();
        const result = await api.post("setup", payload());
        setSetup(result);
        setCodes(null);
        setProof("");
        setRecovery(false);
      });
      const confirm = (event) => {
        event.preventDefault();
        run(async () => {
          const result = await api.post("confirm", { setupId: setup.setupId, code: proof });
          setCodes(result.recoveryCodes);
          setProof("");
        });
      };
      const activate = () => run(async () => {
        const result = await api.post("confirm", { setupId: setup.setupId, saved: true });
        await window.__DSH_STARTUP_GATE__?.updateSession(result.session);
        clear();
        await load();
        setNotice("启动解锁已启用。当前标签页会话已验证。");
      });
      const disable = () => run(async () => {
        await api.post("disable", payload());
        clear();
        await load();
        await window.__DSH_STARTUP_GATE__?.refresh();
        setNotice("启动解锁已关闭，验证器绑定及恢复码已移除。");
      });
      const regenerate = () => run(async () => {
        const result = await api.post("recovery", payload());
        setCodes(result.recoveryCodes);
        setProof("");
        await load();
        setNotice("旧恢复码已失效，请保存下方的新恢复码。");
      });
      const codeList = codes ? h(
        "div",
        { className: "__ss_recovery", role: "group", "aria-label": "一次性恢复码" },
        h("p", null, "这些恢复码仅展示这一次，每个只能使用一次。请保存到你的密码管理器。"),
        h("div", { className: "__ss_recoveryCodes" }, ...codes.map((code) => h("code", { key: code }, code))),
        h("button", { className: "__ss_btn __ss_btnPrimary", type: "button", disabled: busy, onClick: setup ? activate : () => setCodes(null) }, setup ? "已保存恢复码，启用解锁" : "已保存恢复码")
      ) : null;
      const proofInput = h(
        "div",
        { className: "__ss_field" },
        h("label", { htmlFor: "startup-settings-auth-code", className: "__ss_label" }, recovery && !setup ? "一次性恢复码" : "接入授权码"),
        h("input", { id: "startup-settings-auth-code", className: "__ss_input __ss_inputMono", type: "text", name: recovery && !setup ? "recoveryCode" : "code", inputMode: recovery && !setup ? "text" : "numeric", autoComplete: recovery && !setup ? "off" : "one-time-code", required: true, pattern: recovery && !setup ? "[A-Fa-f0-9\\s-]+" : "[0-9]{6}", maxLength: recovery && !setup ? 64 : 6, minLength: recovery && !setup ? 1 : 6, value: proof, spellCheck: false, autoCapitalize: "none", onChange: (e) => setProof(e.target.value) }),
        !setup ? h("button", { className: "__ss_btn", type: "button", disabled: busy, onClick: () => {
          setProof("");
          setRecovery(!recovery);
        } }, recovery ? "使用接入授权码" : "使用恢复码") : null
      );
      return h(
        "section",
        { className: "__ss_group", "aria-labelledby": "startup-auth-heading" },
        h("h3", { id: "startup-auth-heading", className: "__ss_groupTitle" }, "启动解锁"),
        h("p", { className: "__ss_hint" }, "默认关闭。启用后在第 2 步身份资料确认中输入手机验证器的接入授权码，通过后继续其余步骤；同一标签页刷新无需重新验证。"),
        status ? h("p", { className: "__ss_status" }, status.enabled ? `已启用 · 剩余恢复码 ${status.recoveryRemaining} 个` : "未启用") : null,
        setup && !codes ? h(
          "div",
          { className: "__ss_pairing" },
          h("p", null, "用手机验证器扫描二维码，或手动添加下方密钥。"),
          h("img", { className: "__ss_qr", src: "data:image/svg+xml;charset=utf-8," + encodeURIComponent(setup.qr), alt: "用于绑定手机验证器的二维码" }),
          h("label", { htmlFor: "startup-setup-secret" }, "手动配对密钥"),
          h("input", { id: "startup-setup-secret", className: "__ss_input __ss_inputMono", value: setup.secret, readOnly: true, autoComplete: "off", spellCheck: false }),
          h("p", { className: "__ss_hint" }, "绑定在 10 分钟后过期。旧绑定会保持有效，直到新绑定完成。"),
          h(
            "form",
            { onSubmit: confirm },
            proofInput,
            h("button", { className: "__ss_btn __ss_btnPrimary", type: "submit", disabled: busy }, "确认验证码"),
            h("button", { className: "__ss_btn", type: "button", disabled: busy, onClick: clear }, "取消绑定")
          )
        ) : null,
        codeList,
        !setup && !codes && status ? status.enabled ? h(
          "div",
          null,
          h("p", { className: "__ss_hint" }, "关闭、换绑及更新恢复码前，请输入一个尚未使用的验证码或恢复码。"),
          proofInput,
          h(
            "div",
            { className: "__ss_actions" },
            h("button", { className: "__ss_btn", type: "button", disabled: busy || !proof, onClick: disable }, "关闭并解除绑定"),
            h("button", { className: "__ss_btn", type: "button", disabled: busy || !proof, onClick: begin }, "更换验证器"),
            h("button", { className: "__ss_btn", type: "button", disabled: busy || !proof, onClick: regenerate }, "重新生成恢复码")
          )
        ) : h("button", { className: "__ss_btn __ss_btnPrimary", type: "button", disabled: busy, onClick: begin }, "启用接入授权码") : null,
        error ? h("p", { className: "__ss_err", role: "alert" }, error) : null,
        notice ? h("p", { className: "__ss_ok", role: "status" }, notice) : null
      );
    };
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
  var COPY_FIELDS = { zh: "中文标题", en: "英文副标题", log: "底部中文说明", logEn: "底部英文说明", btnZh: "确认按钮中文", btnEn: "确认按钮英文" };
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

  // src/settings/controls.js
  function createControls(react) {
    const h = react.createElement;
    function Field(props) {
      const id = react.useId();
      let count = 0;
      function labelControl(child) {
        if (Array.isArray(child)) return child.map(labelControl);
        if (!child || typeof child !== "object" || !child.type) return child;
        const control = [TextInput, Select, ColorInput, Range, "input", "textarea", "select"].includes(child.type);
        const next = { ...child.props };
        if (control) {
          next.id = count++ ? id + "-" + count : id;
          next.name || (next.name = next.id);
          next["aria-labelledby"] = id + "-label";
          if (props.hint) next["aria-describedby"] = id + "-hint";
        } else if (next.children) next.children = labelControl(next.children);
        if (child.key != null) next.key = child.key;
        const children = next.children;
        delete next.children;
        return Array.isArray(children) ? h(child.type, next, ...children) : h(child.type, next, children);
      }
      return h(
        "div",
        { className: "__ss_field" },
        h("label", { className: "__ss_label", id: id + "-label", htmlFor: id }, props.label),
        labelControl(props.children),
        props.hint ? h("div", { className: "__ss_hint", id: id + "-hint" }, props.hint) : null
      );
    }
    function TextInput(props) {
      return h("input", {
        className: "__ss_input" + (props.mono ? " __ss_inputMono" : ""),
        type: "text",
        id: props.id,
        name: props.name,
        "aria-labelledby": props["aria-labelledby"],
        "aria-describedby": props["aria-describedby"],
        value: props.value == null ? "" : String(props.value),
        placeholder: props.placeholder || "",
        maxLength: props.maxLength || 64,
        spellCheck: false,
        onChange: (e) => props.onChange(e.target.value)
      });
    }
    function Select(props) {
      return h("select", {
        className: "__ss_select",
        id: props.id,
        name: props.name,
        "aria-labelledby": props["aria-labelledby"],
        "aria-describedby": props["aria-describedby"],
        value: props.value,
        onChange: (e) => props.onChange(e.target.value)
      }, props.options.map((o) => h("option", { key: o[0], value: o[0] }, o[1])));
    }
    function Check(props) {
      const id = react.useId();
      return h(
        "label",
        { className: "__ss_check" },
        h("input", {
          type: "checkbox",
          id,
          name: props.name || id,
          "aria-labelledby": id + "-label",
          "aria-describedby": props.hint ? id + "-hint" : void 0,
          checked: !!props.checked,
          onChange: (e) => props.onChange(e.target.checked)
        }),
        h(
          "span",
          { className: "__ss_checkText" },
          h("span", { id: id + "-label" }, props.label),
          props.hint ? h("span", { className: "__ss_hint", id: id + "-hint" }, props.hint) : null
        )
      );
    }
    function ColorInput(props) {
      return h("input", {
        className: "__ss_swatch",
        type: "color",
        id: props.id,
        name: props.name,
        "aria-labelledby": props["aria-labelledby"],
        "aria-describedby": props["aria-describedby"],
        value: props.value,
        onChange: (e) => props.onChange(e.target.value)
      });
    }
    function Range(props) {
      return h(
        "div",
        { className: "__ss_row" },
        h("input", {
          type: "range",
          id: props.id,
          name: props.name,
          "aria-labelledby": props["aria-labelledby"],
          "aria-describedby": props["aria-describedby"],
          min: props.min,
          max: props.max,
          step: props.step || 0.05,
          value: props.value,
          style: { flex: "1 1 200px" },
          onChange: (e) => props.onChange(Number(e.target.value))
        }),
        h("span", { className: "__ss_status" }, props.display)
      );
    }
    return { Field, TextInput, Select, Check, ColorInput, Range };
  }

  // src/settings/voices.js
  function createVoiceControls(react, Select) {
    const h = react.createElement;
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
    function hits(name, list) {
      for (var i = 0; i < list.length; i++) if (name.indexOf(list[i]) !== -1) return true;
      return false;
    }
    function scoreVoice(name, lang, want) {
      var sc = 0;
      if (hits(name, NATURAL_HINTS)) sc += 60;
      if (hits(name, FEMALE_HINTS)) sc += 40;
      if (hits(name, MALE_HINTS)) sc -= 45;
      if (String(lang || "").indexOf(want) === 0) sc += 25;
      return sc;
    }
    function readVoices() {
      try {
        var s = window.speechSynthesis;
        if (!s || typeof s.getVoices !== "function") return [];
        var list = s.getVoices() || [];
        var want = "en";
        var scored = list.map(function(v, i) {
          var name = String(v.name || "").toLowerCase();
          return {
            v,
            natural: hits(name, NATURAL_HINTS),
            female: hits(name, FEMALE_HINTS),
            sc: scoreVoice(name, String(v.lang || "").toLowerCase(), want),
            i
          };
        });
        scored.sort(function(a, b) {
          if (a.sc !== b.sc) return b.sc - a.sc;
          return a.i - b.i;
        });
        return scored.map(function(x) {
          return x.v;
        });
      } catch (e) {
        return [];
      }
    }
    function speakSample(text2, draft) {
      try {
        var s = window.speechSynthesis;
        if (!s) return false;
        s.cancel();
        var u = new window.SpeechSynthesisUtterance(text2 || "Access permission required.");
        var list = readVoices();
        var target = null;
        for (var i = 0; i < list.length; i++) if (list[i].name === draft.voiceName) target = list[i];
        if (target) {
          u.voice = target;
          u.lang = target.lang;
        }
        u.rate = Math.min(2, Math.max(0.5, Number(draft.voiceRate) || 1));
        u.pitch = Math.min(2, Math.max(0, Number(draft.voicePitch) || 1));
        u.volume = Math.min(1, Math.max(0, Number(draft.voiceVolume) || 0.9));
        if (draft.voiceLang === "zh") {
          u.text = "需要访问许可，验证通过。";
          u.lang = "zh-CN";
        }
        s.speak(u);
        return true;
      } catch (e) {
        return false;
      }
    }
    function VoicePicker(props) {
      var [list, setList] = react.useState(readVoices);
      react.useEffect(function() {
        var s = window.speechSynthesis;
        if (!s) return;
        var on = function() {
          setList(readVoices());
        };
        try {
          s.addEventListener("voiceschanged", on);
        } catch (e) {
        }
        var t = setTimeout(on, 400);
        return function() {
          try {
            s.removeEventListener("voiceschanged", on);
          } catch (e) {
          }
          clearTimeout(t);
        };
      }, []);
      var auto = window.__DSH_STARTUP_API__ && window.__DSH_STARTUP_API__.voice;
      var opts = [["", "自动（优先神经网络女声）" + (auto ? " → " + auto : "")]].concat(
        list.map(function(v) {
          var name = String(v.name || "").toLowerCase();
          var mark = hits(name, NATURAL_HINTS) ? "★ " : hits(name, FEMALE_HINTS) ? "♀ " : "";
          return [v.name, mark + v.name + " · " + (v.lang || "")];
        })
      );
      return h(
        "div",
        { className: "__ss_field" },
        h("label", { className: "__ss_label" }, "音色"),
        h(
          "div",
          { className: "__ss_row" },
          h(Select, { value: props.value || "", options: opts, onChange: props.onChange }),
          h("button", {
            className: "__ss_btn",
            type: "button",
            onClick: props.onPreview
          }, "试听")
        ),
        h(
          "div",
          { className: "__ss_hint" },
          list.length ? "★ = 神经网络音色（念长句自然，推荐）；♀ = 女声但多为老式拼接合成，念长句会发塑料。共 " + list.length + ' 个，已按"神经网络 → 女声 → 排除男声"排好序。' : "这台机器暂时读不到系统音色（浏览器可能要等 voiceschanged，或系统没装英语语音包）。"
        )
      );
    }
    return { VoicePicker, speakSample };
  }

  // src/settings/presentation.js
  function createPresentationControls(react) {
    const h = react.createElement, { Field, TextInput, Check } = createControls(react);
    return function PresentationControls({ draft, set }) {
      const config = { ...draft, ...normalizePresentation(draft) };
      const field = (key, label, hint) => h(Field, { key, label, hint }, h(TextInput, {
        value: config[key],
        maxLength: 128,
        onChange: (value) => set(key, value)
      }));
      const visibility = [
        ["name", "身份卡显示名称"],
        ["id", "显示身份编号与左上身份行"],
        ["level", "身份卡显示权限等级"],
        ["brand", "显示品牌块"],
        ["metadata", "显示版本、时钟与模型信息"],
        ["selfCheck", "显示右侧自检面板"],
        ["english", "显示英文副标题"],
        ["footer", "显示页脚"]
      ];
      return h(
        react.Fragment,
        null,
        h(
          "section",
          { className: "__ss_group", "aria-label": "欢迎语设置" },
          h("h3", { className: "__ss_groupTitle" }, "欢迎语"),
          field("welcomeTemplate", "欢迎语模板", "支持 {name}、{id}、{level}，分别代表身份名称、编号和权限等级。"),
          h("p", { className: "__ss_welcomeSample", role: "status" }, formatCopy(config.welcomeTemplate, config)),
          field("welcomeEyebrow", "欢迎页英文标题"),
          field("welcomeMark", "欢迎页标识小字"),
          field("identityLine", "左上身份行模板", "同样支持 {name}、{id}、{level}。")
        ),
        h(
          "section",
          { className: "__ss_group", "aria-label": "显示项目" },
          h("h3", { className: "__ss_groupTitle" }, "显示项目"),
          ...visibility.map(([key, label]) => h(Check, { key, label, checked: config.show[key], onChange: (value) => set("show", { ...config.show, [key]: value }) }))
        ),
        h(
          "section",
          { className: "__ss_group", "aria-label": "六步流程文案" },
          h("h3", { className: "__ss_groupTitle" }, "六步流程文案"),
          h("p", { className: "__ss_hint" }, "修改标题、按钮与说明，流程仍按原来的六步运行。支持身份变量；终幕英文说明也支持会话指纹 {session}。"),
          ...STEP_COPY.map((step, index) => h(
            "details",
            { key: index, className: "__ss_stepCopy" },
            h("summary", null, `${String(index + 1).padStart(2, "0")} / 06 · ${index === 5 ? "欢迎访问" : step.zh}`),
            ...Object.keys(step).map((key) => h(Field, { key, label: `第 ${index + 1} 步 · ${COPY_FIELDS[key]}` }, h(TextInput, {
              value: config.steps[index][key],
              maxLength: key.startsWith("log") ? 256 : 128,
              onChange: (value) => set("steps", config.steps.map((copy, i) => i === index ? { ...copy, [key]: value } : copy))
            })))
          ))
        ),
        h(
          "section",
          { className: "__ss_group", "aria-label": "公共文案" },
          h("h3", { className: "__ss_groupTitle" }, "公共文案"),
          field("nameLabel", "身份名称标签"),
          field("idLabel", "身份编号标签"),
          field("levelLabel", "权限等级标签"),
          field("actionHint", "交互提示"),
          draft.entryMode !== "rainyun" && [
            field("otpLabel", "授权码标签"),
            field("otpButton", "验证按钮文案"),
            field("recoveryLabel", "恢复码入口文案"),
            field("otpHint", "授权码提示")
          ]
        )
      );
    };
  }

  // src/settings/panel.js
  function createPanel(react, API, startPreview) {
    const AuthPanel = createAuthPanel(react);
    const PresentationControls = createPresentationControls(react);
    const h = react.createElement;
    const { Field, TextInput, Select, Check, ColorInput, Range } = createControls(react);
    const { VoicePicker, speakSample } = createVoiceControls(react, Select);
    var FALLBACK = DEFAULTS;
    function num(v, d) {
      var n = Number(v);
      return isFinite(n) ? n : d;
    }
    var FALLBACK_VERSION = "1.7.0";
    function readInjectedVersion() {
      try {
        var v = window.__DSH_STARTUP_VERSION__;
        return v ? String(v) : "";
      } catch (e) {
        return "";
      }
    }
    function Panel() {
      var [draft, setDraft] = react.useState(null);
      var [defaults, setDefaults] = react.useState(null);
      var [file, setFile] = react.useState("");
      var [version, setVersion] = react.useState(readInjectedVersion);
      var [error, setError] = react.useState(null);
      var [notice, setNotice] = react.useState(null);
      var [busy, setBusy] = react.useState(false);
      function load() {
        setError(null);
        return fetch(API, { headers: { Accept: "application/json" } }).then((r) => r.json()).then((j) => {
          if (!j || j.ok !== true) throw new Error(j && j.error || "load failed");
          setDraft(Object.assign({}, FALLBACK, j.config));
          setDefaults(Object.assign({}, FALLBACK, j.defaults));
          setFile(j.file || "");
          if (j.version) setVersion(String(j.version));
        }).catch((e) => setError("读取配置失败：" + String(e && e.message ? e.message : e)));
      }
      react.useEffect(() => {
        load();
      }, []);
      function set(key, value) {
        setNotice(null);
        setDraft((d) => Object.assign({}, d, { [key]: value }));
      }
      function save() {
        if (!draft) return;
        setBusy(true);
        setNotice(null);
        setError(null);
        fetch(API, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ patch: draft })
        }).then((r) => r.json()).then((j) => {
          if (!j || j.ok !== true) throw new Error(j && j.error || "save failed");
          window.__DSH_STARTUP__ = Object.assign({}, window.__DSH_STARTUP__ || {}, j.config);
          setDraft(j.config);
          setNotice(draft.entryMode === "rainyun" ? "已保存。下次通过雨云入口验证时生效。" : "已保存。下次打开 DSH 生效；点「立即预览」可以先看效果。");
        }).catch((e) => setError("保存失败：" + String(e && e.message ? e.message : e))).then(() => setBusy(false));
      }
      function reset() {
        setBusy(true);
        setNotice(null);
        setError(null);
        fetch(API, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "reset" })
        }).then((r) => r.json()).then((j) => {
          if (!j || j.ok !== true) throw new Error(j && j.error || "reset failed");
          window.__DSH_STARTUP__ = Object.assign({}, window.__DSH_STARTUP__ || {}, j.config);
          setDraft(j.config);
          setNotice("已恢复默认。");
        }).catch((e) => setError("恢复默认失败：" + String(e && e.message ? e.message : e))).then(() => setBusy(false));
      }
      function preview() {
        var api = window.__DSH_STARTUP_API__;
        if (api && typeof api.replay === "function") {
          api.replay();
          return;
        }
        if (draft.entryMode === "rainyun") {
          setBusy(true);
          setError(null);
          startPreview().catch(() => setError("无法加载预览，请重试。")).finally(() => setBusy(false));
          return;
        }
        window.location.reload();
      }
      var versionLine = h("div", { className: "__ss_version" }, "版本 v" + (version || FALLBACK_VERSION));
      if (!draft) {
        return h(
          "div",
          { className: "__ss_root" },
          versionLine,
          h("div", { className: "__ss_status" }, error ? error : "读取配置中…"),
          error ? h(
            "div",
            { className: "__ss_actions" },
            h("button", { className: "__ss_btn", onClick: load }, "重试")
          ) : null
        );
      }
      var rainyun = draft.entryMode === "rainyun";
      var modeOptions = [
        ["session", "每个浏览器会话一次"],
        ["daily", "每天一次"],
        ["always", "每次打开都播放"]
      ];
      return h(
        "div",
        { className: "__ss_root" },
        versionLine,
        /* 开关 */
        h(
          "div",
          { className: "__ss_group" },
          h("div", { className: "__ss_groupTitle" }, "播放"),
          rainyun ? h("p", { className: "__ss_hint" }, "首次通过雨云入口时播放。验证后显示已保存的文案与身份资料。") : h(Check, {
            label: "启用启动动画",
            hint: "关闭后直接进主界面，不再显示启动界面。",
            checked: draft.enabled,
            onChange: (v) => set("enabled", v)
          }),
          !rainyun && h(
            Field,
            { label: "播放时机" },
            h(Select, { value: draft.mode, options: modeOptions, onChange: (v) => set("mode", v) })
          ),
          h(
            Field,
            { label: "速度倍率", hint: "0.35 慢放 · 1 原速 · 3 快放；参考片时长约 27 秒，默认整套约 16 秒。" },
            h(
              "div",
              { className: "__ss_row" },
              h("input", {
                type: "range",
                min: 0.35,
                max: 3,
                step: 0.05,
                value: draft.speed,
                style: { flex: "1 1 240px" },
                onChange: (e) => set("speed", Number(e.target.value))
              }),
              h("span", { className: "__ss_status" }, Number(draft.speed).toFixed(2) + "×")
            )
          )
        ),
        /* 身份 */
        h(
          "div",
          { className: "__ss_group" },
          h("div", { className: "__ss_groupTitle" }, "身份资料"),
          h(Field, {
            label: "身份名称",
            hint: rainyun ? "验证通过后显示，并用于欢迎语中的 {name}。" : "显示在第二步身份卡上，并用于欢迎语中的 {name}。"
          }, h(TextInput, { value: draft.identity, placeholder: "例如：JOYCE MOORE", onChange: (v) => set("identity", v) })),
          h(
            "div",
            { className: "__ss_two" },
            h(
              Field,
              { label: "身份编号", hint: "显示在第二步身份卡上，建议用数字（如 0087）。" },
              h(TextInput, { value: draft.identityId, mono: true, onChange: (v) => set("identityId", v) })
            ),
            h(
              Field,
              { label: "权限等级" },
              h(TextInput, { value: draft.accessLevel, mono: true, onChange: (v) => set("accessLevel", v) })
            )
          )
        ),
        h(PresentationControls, { draft, set }),
        /* 交互 */
        h(
          "div",
          { className: "__ss_group" },
          h("div", { className: "__ss_groupTitle" }, "交互"),
          !rainyun && h(Check, {
            label: "需要人工确认",
            hint: "第 1、2 步停下来等按钮 / Enter / 空格；关闭则整段自动播放。",
            checked: draft.requireInteraction,
            onChange: (v) => set("requireInteraction", v)
          }),
          h(Check, {
            label: "音效",
            hint: "默认关闭；开启后在交互确认时有轻微电子音（浏览器需先有一次用户操作）。",
            checked: draft.sound,
            onChange: (v) => set("sound", v)
          })
        ),
        /* 语音与音效 */
        h(
          "div",
          { className: "__ss_group" },
          h("div", { className: "__ss_groupTitle" }, "语音与音效"),
          h(Check, {
            label: "女声播报（念每一行的英文）",
            hint: "照参考片里那位女声的节奏：文字出现的同一时刻念出来。动画会等这句话念完再走下一步，不会把语音掐断；浏览器要求先有一次点击才准出声，所以第一次点按钮/按 Enter 时会把当前这行补念一次。",
            checked: draft.voice,
            onChange: (v) => set("voice", v)
          }),
          h(
            Field,
            {
              label: "语音来源",
              hint: "素材 = 插件内置的真声（来自你给的音频，5 句）；TTS = 用系统语音合成。素材缺失时无论选哪个都会自动回落到 TTS；终幕那句嵌了可配置的身份名称，始终走 TTS。"
            },
            h(Select, {
              value: draft.voiceSource || "asset",
              options: [["asset", "真声素材（推荐）"], ["tts", "系统 TTS 合成"]],
              onChange: (v) => set("voiceSource", v)
            })
          ),
          h(
            Field,
            { label: "播报语言" },
            h(Select, {
              value: draft.voiceLang,
              options: [["en", "英语（照参考片）"], ["zh", "中文"], ["both", "中英各念一遍"]],
              onChange: (v) => set("voiceLang", v)
            })
          ),
          draft.voice ? h(VoicePicker, {
            value: draft.voiceName,
            onChange: (v) => set("voiceName", v),
            onPreview: () => speakSample(null, draft)
          }) : null,
          draft.voice ? h(
            "div",
            { className: "__ss_row" },
            h("button", {
              className: "__ss_btn",
              type: "button",
              onClick: () => {
                set("voiceRate", 0.88);
                set("voicePitch", 0.85);
                set("voiceName", "");
                set("voiceCue", true);
                set("voiceLead", 240);
              }
            }, "↺ 套用「电影旁白」档"),
            h("span", { className: "__ss_hint" }, "语速 0.88 · 音调 0.85（压抑、深沉）· 自动挑神经网络女声 · 提示音 + 开口留白")
          ) : null,
          draft.voice ? h(
            "div",
            { className: "__ss_two" },
            h(
              Field,
              { label: "语速" },
              h(Range, { value: num(draft.voiceRate, 1), min: 0.5, max: 2, display: num(draft.voiceRate, 1).toFixed(2) + "×", onChange: (v) => set("voiceRate", v) })
            ),
            h(
              Field,
              { label: "音调" },
              h(Range, { value: num(draft.voicePitch, 1), min: 0, max: 2, display: num(draft.voicePitch, 1).toFixed(2), onChange: (v) => set("voicePitch", v) })
            )
          ) : null,
          draft.voice ? h(
            Field,
            { label: "开口前留白", hint: '提示音响过之后停多久再开口。电影旁白/机场广播都有这一拍，240ms 起最像"系统在播报"。' },
            h(Range, {
              value: num(draft.voiceLead, 240),
              min: 0,
              max: 800,
              step: 20,
              display: Math.round(num(draft.voiceLead, 240)) + " ms",
              onChange: (v) => set("voiceLead", v)
            })
          ) : null,
          draft.voice ? h(
            Field,
            { label: "音量" },
            h(Range, { value: num(draft.voiceVolume, 0.9), min: 0, max: 1, display: Math.round(num(draft.voiceVolume, 0.9) * 100) + "%", onChange: (v) => set("voiceVolume", v) })
          ) : null,
          draft.voice ? h(Check, {
            label: "播报前提示音",
            hint: "念台词之前先响两声轻提示 —— 这一笔让 TTS 从「浏览器念字」变成「系统播报」，是 AI 感的关键。",
            checked: draft.voiceCue,
            onChange: (v) => set("voiceCue", v)
          }) : null,
          h(Check, {
            label: "界面音效",
            hint: "咔哒 / 双音确认 / 过场噪声扫频 / 结尾和声钟，全部 WebAudio 现场合成，不含音频文件。",
            checked: draft.sound,
            onChange: (v) => set("sound", v)
          }),
          draft.sound ? h(
            Field,
            { label: "音效音量" },
            h(Range, { value: num(draft.soundVolume, 0.5), min: 0, max: 1, display: Math.round(num(draft.soundVolume, 0.5) * 100) + "%", onChange: (v) => set("soundVolume", v) })
          ) : null
        ),
        /* 背景音乐 */
        h(
          "div",
          { className: "__ss_group" },
          h("div", { className: "__ss_groupTitle" }, "背景音乐"),
          h(Check, {
            label: "背景音乐",
            hint: "lib/assets/bgm.mp3，约 2 分 30 秒，循环播放、揭幕时淡出。素材已归一到 −18 dBFS 活跃 RMS（原母带顶在 0 dBFS，比台词响 13 dB），所以下面那个百分比看着小、实际正好 —— 20% 落在混音里约 −32 dBFS。桌面端 Electron 默认允许自动播放，动画一开场（黑幕阶段）就有音乐；若宿主按浏览器默认策略拦下，会自动退回「第一次点击时起播」。",
            checked: draft.bgm,
            onChange: (v) => set("bgm", v)
          }),
          draft.bgm ? h(
            Field,
            { label: "音乐音量", hint: "别指望拉到 100% 还好听；那比台词还响。" },
            h(Range, {
              value: num(draft.bgmVolume, 0.2),
              min: 0,
              max: 1,
              step: 0.01,
              display: Math.round(num(draft.bgmVolume, 0.2) * 100) + "%",
              onChange: (v) => set("bgmVolume", v)
            })
          ) : null,
          draft.bgm ? h(Check, {
            label: "台词时自动闪避",
            hint: "每句播报出声时音乐退到 35%（约 −9 dB），说完再抬回来。关掉的话五句台词会被盖住。",
            checked: draft.bgmDuck,
            onChange: (v) => set("bgmDuck", v)
          }) : null,
          draft.bgm ? h(
            "div",
            { className: "__ss_row" },
            h(
              "button",
              { className: "__ss_btn", type: "button", onClick: () => set("bgmVolume", 0.2) },
              "↺ 回到推荐值 20%"
            ),
            h("span", { className: "__ss_hint" }, "20% ≈ 混音 −32 dBFS，比台词低约 9 dB；开着闪避时降到 −41 dBFS")
          ) : null
        ),
        /* 视觉 */
        h(
          "div",
          { className: "__ss_group" },
          h("div", { className: "__ss_groupTitle" }, "视觉"),
          h(
            Field,
            { label: "主题" },
            h(Select, {
              value: draft.theme,
              options: [["dark", "深蓝 · 粒子档案（默认）"], ["light", "浅蓝 · 明亮档案"]],
              onChange: (v) => set("theme", v)
            })
          ),
          h(
            "div",
            { className: "__ss_two" },
            h(
              Field,
              { label: "强调色" },
              h(
                "div",
                { className: "__ss_row" },
                h(ColorInput, { value: draft.accent, onChange: (v) => set("accent", v) }),
                h("span", { className: "__ss_status" }, draft.accent)
              )
            ),
            h(
              Field,
              { label: "高光色" },
              h(
                "div",
                { className: "__ss_row" },
                h(ColorInput, { value: draft.glitchB, onChange: (v) => set("glitchB", v) }),
                h("span", { className: "__ss_status" }, draft.glitchB)
              )
            )
          )
        ),
        /* 文案 */
        h(
          "div",
          { className: "__ss_group" },
          h("div", { className: "__ss_groupTitle" }, "文案"),
          h(
            "div",
            { className: "__ss_two" },
            h(Field, { label: "左上 · 主标题" }, h(TextInput, { value: draft.brand1, onChange: (v) => set("brand1", v) })),
            h(
              Field,
              { label: "左上 · 产品行" },
              h(
                "div",
                { className: "__ss_row" },
                h(TextInput, { value: draft.brand3a, onChange: (v) => set("brand3a", v) }),
                h("span", { className: "__ss_status" }, "+"),
                h(TextInput, { value: draft.brand3b, onChange: (v) => set("brand3b", v) })
              )
            )
          ),
          h(Field, { label: "左上 · 副标题" }, h(TextInput, { value: draft.brand2, maxLength: 40, onChange: (v) => set("brand2", v) })),
          h(
            "div",
            { className: "__ss_two" },
            h(Field, { label: "黑幕 · 中文" }, h(TextInput, { value: draft.orgZh, onChange: (v) => set("orgZh", v) })),
            h(Field, { label: "黑幕 · 英文" }, h(TextInput, { value: draft.orgEn, mono: true, onChange: (v) => set("orgEn", v) }))
          ),
          h(
            "div",
            { className: "__ss_two" },
            h(Field, { label: "黑幕 · 小字" }, h(TextInput, { value: draft.orgSub, mono: true, onChange: (v) => set("orgSub", v) })),
            h(Field, { label: "欢迎页产品名称" }, h(TextInput, { value: draft.welcomeBox, onChange: (v) => set("welcomeBox", v) }))
          ),
          h(Field, { label: "右下 · 页脚" }, h(TextInput, { value: draft.footer, mono: true, onChange: (v) => set("footer", v) }))
        ),
        /* 预览 + 操作 */
        h(
          "div",
          { className: "__ss_preview" },
          h(
            "div",
            { className: "__ss_previewText" },
            "预览会按当前「已保存」的配置重播一次。想先看新配置，先点保存再预览。",
            file ? h("div", { style: { marginTop: "4px", opacity: 0.75 } }, "配置文件：" + file) : null
          ),
          h("button", { className: "__ss_btn", disabled: busy, onClick: preview }, "立即预览")
        ),
        !rainyun && h(AuthPanel, {}),
        h(
          "div",
          { className: "__ss_actions" },
          h("button", {
            className: "__ss_btn __ss_btnPrimary",
            disabled: busy,
            onClick: save
          }, busy ? "处理中…" : "保存"),
          h("button", { className: "__ss_btn", disabled: busy, onClick: reset }, "恢复默认"),
          h("button", { className: "__ss_btn", disabled: busy, onClick: load }, "放弃修改"),
          notice ? h("span", { className: "__ss_ok" }, notice) : null,
          error ? h("span", { className: "__ss_err" }, error) : null
        )
      );
    }
    return Panel;
  }

  // src/auth/verification.html
  var verification_default = '<dialog id="dsh-startup-auth" aria-labelledby="dsu-auth-title" aria-describedby="dsu-auth-description">\n  <form method="post" action="/dsh-startup/auth/verify" class="dsu-auth-form">\n    <h2 id="dsu-auth-title">验证身份</h2>\n    <p id="dsu-auth-description">输入手机验证器中的六位接入授权码。</p>\n    <div class="dsu-auth-identity" hidden></div>\n    <label for="dsu-auth-code">接入授权码</label>\n    <input id="dsu-auth-code" name="code" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" minlength="6" maxlength="6" required spellcheck="false" autocapitalize="none" aria-describedby="dsu-auth-message" enterkeyhint="done">\n    <p id="dsu-auth-message" role="status" aria-live="polite"></p>\n    <button type="submit">验证并继续</button>\n    <button type="button" class="dsu-auth-recovery">使用恢复码</button>\n    <button type="button" class="dsu-auth-retry" hidden>重新连接</button>\n  </form>\n</dialog>\n';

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

  // src/settings/self-boot.js
  function selfBootEntry(API, { manual = false } = {}) {
    var BOOT_ROUTE = window.__DSH_STARTUP_BASE__ || "/dsh-startup";
    function readFlag(store, key) {
      try {
        var s = window[store];
        return s ? s.getItem(key) : null;
      } catch (e) {
        return null;
      }
    }
    function writeFlag(store, key, value) {
      try {
        var s = window[store];
        if (s) s.setItem(key, value);
      } catch (e) {
      }
    }
    function markBooted() {
      try {
        window.__DSH_STARTUP_BOOT__ = "client";
      } catch (e) {
      }
    }
    function loadScript(src, fail) {
      var s = document.createElement("script");
      s.src = src;
      s.async = false;
      if (typeof fail === "function") {
        s.addEventListener("load", function() {
          fail(null);
        });
        s.addEventListener("error", function() {
          fail(new Error("script load failed: " + src));
        });
      }
      ;
      (document.head || document.documentElement).appendChild(s);
    }
    function loadCss(href, fail) {
      var link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = href;
      if (typeof fail === "function") {
        link.addEventListener("load", function() {
          fail(null);
        });
        link.addEventListener("error", function() {
          fail(new Error("css load failed: " + href));
        });
      }
      ;
      (document.head || document.documentElement).appendChild(link);
    }
    function release(ok) {
      if (ok) return;
      var gate = getGate(window.__DSH_STARTUP__ || { auth: { enabled: true, error: "无法读取验证状态。" } });
      if (!gate.isUnlocked()) {
        gate.ensure().then(function() {
          release(false);
        });
        return;
      }
      gate.releasePage();
      try {
        var r = document.getElementById("dsh-startup-root");
        if (r && r.parentNode) r.parentNode.removeChild(r);
        if (document.documentElement.classList) document.documentElement.classList.remove("dsu-lock");
        if (document.body && document.body.style) document.body.style.overflow = "";
        window.__DSH_STARTUP_FAILED__ = true;
      } catch (e) {
      }
    }
    function injectRoot(cfg) {
      var root = document.getElementById("dsh-startup-root");
      if (!root) {
        root = document.createElement("div");
        root.id = "dsh-startup-root";
        document.body.appendChild(root);
      }
      root.className = "dsu-root dsu-boot";
      getGate(cfg).lockPage();
      getGate(cfg).initialize();
      if (document.documentElement.classList) document.documentElement.classList.add("dsu-lock");
      if (document.body && document.body.style) document.body.style.overflow = "hidden";
      var failed = false;
      var cssReady = false;
      var scriptReady = false;
      function guard(err) {
        if (err) {
          if (!failed && typeof console !== "undefined" && console.warn) {
            console.warn("[dsh-startup-screen] 启动界面自举失败，已放开页面：", err.message);
          }
          failed = true;
          release(false);
          return;
        }
        if (cssReady && scriptReady) release(true);
      }
      loadCss(BOOT_ROUTE + "/critical.css", function() {
      });
      loadCss(BOOT_ROUTE + "/splash.css", function(err) {
        if (err) {
          guard(err);
          return;
        }
        cssReady = true;
        guard(null);
      });
      window.__DSH_STARTUP__ = cfg || {};
      try {
        delete window.__DSH_STARTUP_LOADED__;
      } catch (e) {
        window.__DSH_STARTUP_LOADED__ = void 0;
      }
      loadScript(BOOT_ROUTE + "/splash.js?t=" + Date.now(), function(err) {
        if (err) {
          guard(err);
          return;
        }
        scriptReady = true;
        guard(null);
      });
      setTimeout(function() {
        try {
          var r = document.getElementById("dsh-startup-root");
          if (r && r.className && r.className.indexOf("dsu-boot") !== -1) release(false);
        } catch (e) {
        }
      }, 9e3);
    }
    function selfBoot() {
      try {
        if (typeof window === "undefined" || typeof document === "undefined") return;
        if (!document.body) return;
        if (document.querySelector('meta[name="dsh-startup-mode"][content="rainyun"]')) return;
        if (window.__DSH_STARTUP_BOOT__) return;
        if (window.__DSH_STARTUP__) return;
        if (document.getElementById("dsh-startup-root")) return;
        if (window.__DSH_STARTUP_FAILED__ === true) return;
        markBooted();
        fetch(API, { headers: { Accept: "application/json" } }).then(function(r) {
          return r.json();
        }).then(function(j) {
          return j && j.ok === true ? j.config : null;
        }).catch(function() {
          return null;
        }).then(function(cfg) {
          if (cfg?.entryMode === "rainyun") return;
          cfg = cfg || { enabled: false, auth: { enabled: true, error: "无法读取启动验证状态，请重新连接。" } };
          var today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
          var shown = cfg.enabled === false || cfg.mode === "session" && readFlag("sessionStorage", "dsh-startup-screen:shown") === "1" || cfg.mode === "daily" && readFlag("localStorage", "dsh-startup-screen:day") === today;
          window.__DSH_STARTUP_NO_ANIMATION__ = shown;
          if (shown && !cfg.auth?.enabled && !cfg.auth?.error) return;
          return injectRoot(cfg);
        }).catch(function() {
        });
      } catch (e) {
      }
    }
    if (manual) {
      return fetch(BOOT_ROUTE + "/launch", { headers: { Accept: "application/json" }, cache: "no-store", redirect: "error" }).then(async function(response) {
        const data = await response.json();
        if (!response.ok || data.ok !== true) throw new Error("无法读取动画配置。");
        window.__DSH_STARTUP_NO_ANIMATION__ = false;
        window.__DSH_STARTUP_SKIP__ = false;
        injectRoot({ ...data.config, facts: data.facts, enabled: true, mode: "always" });
      });
    }
    selfBoot();
  }

  // src/settings/entry.js
  function createPlugin(react) {
    const base = window.__DSH_STARTUP_BASE__ || "/dsh-startup";
    const API = base + "/config";
    if (!document.querySelector('link[data-plugin-css="dsh-startup-screen"]')) {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = base + "/settings.css";
      link.dataset.pluginCss = "dsh-startup-screen";
      document.head.appendChild(link);
    }
    const Panel = createPanel(react, API, () => selfBootEntry(API, { manual: true }));
    const h = react.createElement;
    const inject = ["slots"];
    function apply(ctx) {
      selfBootEntry(API);
      ctx.slots.inject("settings.section", function() {
        return ctx.slots.register(
          { name: "settings.section", id: "startup-screen", order: 26, label: "启动动画" },
          function() {
            return h(Panel, {});
          }
        );
      });
    }
    return { apply, inject };
  }
  return __toCommonJS(entry_exports);
})();

return StartupSettings.createPlugin(require('react'))
} });
