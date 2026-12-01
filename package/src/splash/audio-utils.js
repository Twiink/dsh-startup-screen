export function clamp01(v, lo, hi) {
  var n = Number(v)
  return isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo
}

/* 素材由 Host 路由下发，并带 24h 强缓存（见 lib/index.js 的 Cache-Control）。
   换过素材文件后浏览器仍会拿旧的那份，所以 URL 必须挂版本串破缓存；
   查询串在 Host 侧「取 basename 之前」就被剥掉，不影响白名单校验。
   audio（音效 / 台词素材）与下面的 bgm 共用这一个构造器。 */
var ASSET_V = String(window.__DSH_STARTUP_VERSION__ || '0')
export function assetUrl(name) { return (window.__DSH_STARTUP_ASSET_URL__ || (window.__DSH_STARTUP_BASE__ || '/dsh-startup') + '/asset') + '/' + name + '.mp3?v=' + ASSET_V }
