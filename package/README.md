# dsh-startup-screen

DeepSeek Harness 启动界面插件：蓝色粒子鲸鱼、完整六步档案流程和欢迎终幕。
主要用于雨云 Web 入口，默认深蓝主题，保留浅蓝主题。

## 六步流程

| 步骤 | 默认文案 | 操作 |
|---|---|---|
| 1 | 需要访问许可 | 按钮、Enter 或 Space |
| 2 | 身份资料确认 | 输入接入授权码，网关验证通过后显示可配置的身份资料 |
| 3 | 接入序列启动 | 自动 |
| 4 | 开始读取权限 | 自动 |
| 5 | 读取完毕 · 核验通过 | 自动 |
| 6 | 欢迎回来，`{name}` | 自动 |

中文标题和欢迎语使用站酷庆科黄油体，英文展示文字使用 Orbitron，字体已随包嵌入。
身份名称、编号、权限等级、欢迎语、品牌、页脚和六步文案均可配置。

## 雨云 Web

雨云网关负责第 2 步验证和登录会话。通过验证后动画留在原页继续播放，欢迎终幕
结束才打开 Harness。校验继续使用雨云已绑定的验证器。动画资源无法加载时可用
普通验证表单。

在 Harness 服务中设置 `DSH_STARTUP_MODE=rainyun`，由网关统一播放。设置页继续
提供文案编辑与手动预览。包的 `dsh-startup-screen/gateway` 导出提供网关页面、
静态资源和验证响应。网关补丁和验收步骤见 [仓库的雨云部署说明](../docs/rainyun.md)。

## 独立启动解锁

“设置 → 启动动画 → 启动解锁”使用手机验证器 TOTP，默认关闭。启用后在第二步
输入“接入授权码”，通过后继续第 3–6 步；同一标签页刷新无需重输。支持一次性
恢复码、防重放、失败冷却和换绑。

密钥与恢复码按 profile 隔离，保存在 `DSH_HOME/credentials/dsh-startup-screen/`
的受保护文件中；普通配置位于 `DSH_HOME/dsh-startup.json`。启动界面不提供
跳转入口，关闭动画和“恢复默认”均不会绕过已启用的解锁。

## 独立安装

```bash
dsh plugin --profile web add ./dsh-startup-screen-1.7.0.tgz
```

安装 desktop profile 时先完全退出 DeepSeek Harness，再把 profile 改为
`desktop`。安装后重启对应应用。运行时依赖 OTPAuth 与 QRCode 由 DSH 插件包管理器
安装。

## 离线预览

直接打开 `preview/index.html`，或运行 `open-preview.sh`。预览使用模拟授权码
`000000`，不会连接本机 DSH 或创建真实密钥。

## 开发

```bash
npm ci
npm test
npm run test:browser
npm run build
```

`src/` 是源码，`lib/` 与 `preview/` 的 JS/CSS 由 `build.mjs` 生成。测试使用隔离
夹具，不操作本机安装。第三方素材、字体与商标边界见
`THIRD-PARTY-NOTICES.md`；完整项目说明见仓库根目录 `README.md`。

## License

MIT © 2026 沈宏宏（原始版本）与 dsh-startup-screen contributors（修改）
