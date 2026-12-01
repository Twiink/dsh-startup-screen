# 雨云网关接入

浏览器先载入网关的启动页。蓝色粒子鲸鱼开场后进入六步流程，第 2 步“身份资料确认”
提交“接入授权码”。雨云网关校验当前 TOTP，按原规则建立网关与 Harness 会话。随后
加载已保存的身份资料和真实自检，播放到第 6 步，再跳转到网关指定的站内地址。

## 部署准备

```bash
npm --prefix package ci
npm --prefix package test
npm --prefix package run test:browser
npm pack ./package --pack-destination releases
```

部署需要同时准备 Harness 插件包和
[`deepseek-harness-gate.patch`](../deploy/rainyun/deepseek-harness-gate.patch)。
补丁基于雨云现有 `deepseek-harness-gate.mjs`。如干跑失败，应核对当前网关源码后再部署。

1. 安装插件包到 `deepseek-harness.service` 实际使用的 profile。给该服务添加
   systemd drop-in，设置 `Environment=DSH_STARTUP_MODE=rainyun`。这个模式保留设置页
   和手动预览，由网关负责自动播放与验证。
2. 在 `/usr/local/lib/deepseek-harness/startup-screen/` 部署同一个包里的
   `package.json` 和 `lib/`，保持包内目录结构。让 `deepseek-harness-gate.service`
   的服务用户有读权限。网关从这个目录导入适配器并提供登录页资源。
3. 备份运行中的网关脚本与受影响的服务配置。在网关工作目录用
   `patch --dry-run --fuzz=0 -p1 < /path/to/deepseek-harness-gate.patch` 预检，然后
   应用补丁。用网关当前使用的 Node 对脚本执行 `--check`。网关校验会比较浏览器
   的 Origin 与 HTTPS 域名。默认使用反向代理转发的 Host，也可给网关服务显式设置
   `DSH_GATE_STARTUP_ORIGIN` 为站点的 HTTPS origin。
4. 通过现有 systemd 单元重启 Harness 和网关，先检查服务在线，再从浏览器验证入口。
   沿用现有 Nginx 转发、验证器、限流与会话配置。网关公开的动画资源仅来自固定清单。

## 设置与降级

从 **设置 → 启动动画** 配置身份名称、编号、权限等级、欢迎语和各步文案。验证前
为通用文案和静音。验证后使用已保存的文案、速度、主题、声音与显隐设置。已经登录时，
“立即预览”可播放完整的已保存配置。

脚本或主样式表加载不成功时，页面上的普通表单仍会提交给现有网关。可直接打开
`/access?basic=1` 使用原网关页面。动画运行失败时，未验证的浏览器打开原网关页面，
已经通过验证的浏览器按原会话规则进入 Harness。恢复旧网关时，使用部署前备份
恢复网关脚本与服务配置，再通过原 systemd 单元重启并检查登录。

## 验收

- 新浏览器会话看到鲸鱼开场并停在第 2 步。错误或过期的授权码应停在该步，限流沿用网关。
- 当前有效的授权码只需提交一次。正确码后显示配置的身份资料和欢迎语，完整播过
  第 3 至第 6 步再进入 Harness。
- 同一标签页刷新沿用登录，主页面不会自动重播。新标签页按现有雨云网关规则验证。
- 未验证时，应用页面只返回登录内容，应用 API、WebSocket 和启动资料接口仍需认证。
- 禁用脚本或让启动样式加载失败，普通验证表单仍可完成同一网关登录。
