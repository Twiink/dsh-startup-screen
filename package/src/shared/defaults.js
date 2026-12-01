import { normalizePresentation } from './presentation.js'
/** Animation defaults only. Authentication defaults off in the protected host store. */
export const DEFAULTS = {
  enabled: true,
  mode: 'session',            // always | session | daily
  theme: 'dark',              // light | dark；默认使用蓝色粒子档案设计
  reducedMotion: false,       // 同时尊重系统的减少动态效果偏好
  speed: 1,
  requireInteraction: true,
  allowSkip: true,
  sound: true,                // 界面音效（WebAudio 合成，无音频文件）
  soundVolume: 0.5,
  voice: true,                // 女声播报（Web Speech API）
  voiceLang: 'en',            // en | zh | both
  voiceName: '',              // '' = 自动挑（按分数优先神经网络女声）
  voiceRate: 0.88,            // 电影旁白档：比朗读慢，字与字之间才有重量
  voicePitch: 0.85,           // 压低音调，深沉的 AI 女声
  voiceVolume: 0.9,
  voiceCue: true,             // 念台词前的一声轻提示
  sfx: 'audio',               // 音效来源：audio=lib/assets 里的真素材 / synth=现场合成
  voiceSource: 'asset',       // 语音来源：asset=优先用真声素材（拿不到自动回落 TTS）/ tts=全 TTS
  voiceLead: 240,             // 提示音之后留一小段空白再开口
  bgm: true,                  // 背景音乐（lib/assets/bgm.mp3，HTMLAudio 元素播放）
  bgmVolume: 0.2,             // 素材已归一到 −18 dBFS 活跃 RMS，0.2 ≈ 混音里 −32 dBFS
  bgmDuck: true,              // 台词出声时自动闪避（−9 dB），避免盖住播报
  identity: 'JOYCE MOORE',    // ← 设置页里可改的「身份名称」
  identityId: '0087',
  accessLevel: '3',
  brand1: 'DEEPSEEK',
  brand2: 'SYNTHESIZE INTELLIGENCE',
  brand3a: 'HARNESS',
  brand3b: 'OS',
  orgZh: '深度求索',
  orgEn: 'DEEPSEEK',
  orgSub: 'DEEPSEEK HARNESS',
  welcomeBox: 'DEEPSEEK HARNESS',
  footer: 'POWERED BY DEEPSEEK',
  accent: '#4d6bfe',
  glitchA: '#6a8aff',
  glitchB: '#b0c8ff',
  ...normalizePresentation()
}
