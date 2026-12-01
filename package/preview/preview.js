(() => {
  // src/preview/controls.js
  var field = (id) => document.getElementById(id);
  var status = field("preview-status");
  field("preview-replay").addEventListener("click", async () => {
    const config = window.__DSH_STARTUP__;
    Object.assign(config, {
      identity: field("preview-identity").value || "JOYCE MOORE",
      identityId: field("preview-id").value,
      accessLevel: field("preview-level").value,
      welcomeTemplate: field("preview-welcome").value,
      show: { ...config.show, name: field("preview-show-name").checked, id: field("preview-show-id").checked, level: field("preview-show-level").checked },
      theme: field("preview-theme").value,
      speed: Number(field("preview-speed").value),
      requireInteraction: field("preview-interaction").checked,
      sound: field("preview-sound").checked,
      voice: field("preview-sound").checked,
      bgm: field("preview-sound").checked,
      auth: { enabled: field("preview-auth").checked }
    });
    await window.__DSH_STARTUP_GATE__?.refresh();
    window.__DSH_STARTUP_API__?.replay();
    status.textContent = config.auth.enabled ? "将在第 2 步身份确认中模拟验证，演示码为 000000，不会生成或保存真实凭据。" : "已应用预览参数。";
  });
  field("preview-skip").addEventListener("click", () => window.__DSH_STARTUP_API__?.skip());
  field("preview-collapse").addEventListener("click", () => {
    const collapsed = field("preview-fields").hidden = !field("preview-fields").hidden;
    field("preview-collapse").textContent = collapsed ? "展开" : "收起";
    field("preview-collapse").setAttribute("aria-expanded", String(!collapsed));
  });
  window.addEventListener("dsh-startup:done", () => {
    status.textContent = "预览结束，可调整参数并重新播放。";
  });
})();
