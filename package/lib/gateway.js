// src/gateway/server.js
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";

// src/gateway/contract.js
var ASSET_BASE = "/__gate/startup";
var JSON_HEADER = "x-dsh-startup";

// src/gateway/server.js
var page = new URL("./gateway.html", import.meta.url);
var assets = /* @__PURE__ */ new Map();
function asset(route, file, type) {
  assets.set(ASSET_BASE + "/" + route, { file: new URL(file, import.meta.url), type });
}
asset("start.js", "./gateway-client.js", "application/javascript; charset=utf-8");
asset("access.css", "./gateway.css", "text/css; charset=utf-8");
asset("splash.css", "./splash.css", "text/css; charset=utf-8");
for (const name of ["line-1", "line-2", "line-3", "line-4", "line-5", "line-6", "sfx-tick", "sfx-ticks-run", "bgm"]) {
  asset("asset/" + name + ".mp3", "./assets/" + name + ".mp3", "audio/mpeg");
}
var contentPolicy = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "font-src data:",
  "img-src 'self' data:",
  "media-src 'self'",
  "connect-src 'self'",
  "form-action 'self'",
  "base-uri 'none'",
  "frame-ancestors 'none'"
].join("; ");
var securityHeaders = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer"
};
var htmlEntities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
function startupReturnPath(value) {
  if (typeof value !== "string" || value.length > 2048 || !value.startsWith("/") || value.startsWith("//") || /[\\\u0000-\u001f\u007f]/.test(value)) return "/";
  try {
    const url = new URL(value, "https://gateway.invalid");
    const pathname = decodeURIComponent(url.pathname);
    if (pathname.startsWith("//") || /[\\\u0000-\u001f\u007f]/.test(pathname) || /^\/(?:access|__gate)(?:\/|$)/.test(pathname)) return "/";
    for (const key of [...url.searchParams.keys()]) {
      if (/^(?:token|__dsh_gate_boot)$/i.test(key)) url.searchParams.delete(key);
    }
    return url.pathname + url.search;
  } catch {
    return "/";
  }
}
function createGatewayStartup({ origin } = {}) {
  function wantsJson(req) {
    return req.headers[JSON_HEADER] === "1";
  }
  function acceptsJson(req) {
    const expectedOrigin = origin || req.headers.host && "https://" + req.headers.host;
    const site = req.headers["sec-fetch-site"];
    return !!expectedOrigin && req.headers.origin === expectedOrigin && (!site || site === "same-origin") && /^application\/x-www-form-urlencoded(?:\s*;|$)/i.test(req.headers["content-type"] || "");
  }
  function sendResult(res, status, result, cookies) {
    res.writeHead(status, {
      ...securityHeaders,
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...cookies ? { "Set-Cookie": cookies } : {}
    });
    res.end(JSON.stringify(result));
  }
  function sendPage(res, target) {
    let template;
    try {
      template = readFileSync(page, "utf8");
    } catch {
      return false;
    }
    const safeTarget = startupReturnPath(target).replace(/[&<>"']/g, (char) => htmlEntities[char]);
    const body = template.replace("__STARTUP_RETURN_PATH__", () => safeTarget);
    res.writeHead(200, {
      ...securityHeaders,
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": contentPolicy,
      "Cache-Control": "no-store"
    });
    res.end(body);
    return true;
  }
  async function serveAsset(req, res, pathname) {
    if (!pathname.startsWith(ASSET_BASE + "/")) return false;
    const entry = assets.get(pathname);
    if (!entry) {
      res.writeHead(404, securityHeaders);
      res.end();
      return true;
    }
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405, { ...securityHeaders, Allow: "GET, HEAD" });
      res.end();
      return true;
    }
    let bytes;
    try {
      bytes = await readFile(entry.file);
    } catch {
      res.writeHead(404, securityHeaders);
      res.end();
      return true;
    }
    res.writeHead(200, {
      ...securityHeaders,
      "Content-Type": entry.type,
      "Content-Length": bytes.length,
      "Cache-Control": "no-cache"
    });
    res.end(req.method === "HEAD" ? void 0 : bytes);
    return true;
  }
  return { wantsJson, acceptsJson, sendResult, sendPage, serveAsset };
}
export {
  createGatewayStartup,
  startupReturnPath
};
