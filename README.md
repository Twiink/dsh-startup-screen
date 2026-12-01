# dsh-startup-screen

[![smoke](https://github.com/QIFANAI/dsh-startup-screen/actions/workflows/test.yml/badge.svg)](https://github.com/QIFANAI/dsh-startup-screen/actions/workflows/test.yml)

DeepSeek Harness 的启动界面插件：**蓝色粒子鲸鱼 → 六步档案流程 → 欢迎终幕**。
支持 web 与 desktop profile，默认使用深蓝主题，同时保留浅蓝主题。

| 深蓝 · 粒子鲸鱼 | 浅蓝 · 档案 |
|---|---|
| ![深蓝粒子鲸鱼](docs/screenshots/blue-whale.png) | ![浅蓝档案](docs/screenshots/light-blue.png) |

## 功能

- **完整六步流程**：访问许可、身份资料确认、接入序列启动、读取权限、
  核验通过、欢迎终幕。前两步按 Enter、Space 或按钮继续，后续步骤自动播放。
- **蓝色粒子鲸鱼**：独立开场由粒子汇聚成蓝色鲸鱼；第三步重新汇聚，第四步转为
  数据轨迹，第五步衔接到核验环，欢迎终幕使用同一套深蓝视觉。
- **A 方案科幻字体**：站酷庆科黄油体用于中文标题和欢迎语，Orbitron 用于英文
  展示文字。字体随包离线提供；说明、身份资料和授权码继续使用易读的系统字体。
- **可配置内容**：欢迎语模板、身份名称、身份编号、权限等级、品牌、页脚、
  六步文案和各字段显隐都能在设置中修改。欢迎语支持 `{name}`、`{id}`、
  `{level}`，终幕日志还支持真实会话指纹 `{session}`。
- **可选启动解锁**：手机验证器 TOTP，默认关闭。启用后在第二步“身份资料确认”
  输入“接入授权码”，验证成功才继续第 3–6 步；支持一次性恢复码、防重放、
  失败冷却和当前标签页会话记忆。
- **声音与降级**：内置真声台词、界面音效和 BGM；素材缺失或解码失败时自动回落
  到浏览器 TTS、WebAudio 合成音或静音，不中断启动。
- **系统动态偏好**：遵循系统的 `prefers-reduced-motion`；开启时保留完整鲸鱼标识
  和六步内容，不额外显示画面控制。
- **真实自检信息**：右侧 `SELF-CHECK` 的 profile、模型、沙箱、bundle 和会话数
  来自 Host 上下文；无法读取时显示 `—`。

## 六步流程

| 步骤 | 默认文案 | 操作 |
|---|---|---|
| 1 | 需要访问许可 · `ACCESS PERMISSION REQUIRED` | 按钮、Enter 或 Space |
| 2 | 身份资料确认 · `IDENTITY VERIFICATION` | 确认身份；启用启动解锁时输入接入授权码 |
| 3 | 接入序列启动 · `ACCESS SEQUENCE INITIATED` | 自动 |
| 4 | 开始读取权限 · `PERMISSION READ STARTED` | 自动 |
| 5 | 读取完毕 · 核验通过 · `READ COMPLETE · VERIFIED` | 自动 |
| 6 | 欢迎回来，`{name}` · `WELCOME BACK` | 自动 |

步骤数量、顺序和动作固定；设置只能修改文字和显隐。启动界面不提供跳转入口，
已启用的启动解锁必须在第二步完成。

## 安装

### 一键安装包

从 [Releases](https://github.com/QIFANAI/dsh-startup-screen/releases) 下载
`dsh-startup-screen-<版本>-installer.zip`，完整解压后双击 `安装.cmd`。
安装器会备份 profile、关闭 DSH、安装插件、校验并重新打开 DSH。

构建安装包：

```bash
python scripts/build-installer.py
```

### 手动安装

从源码构建：

```bash
git clone https://github.com/QIFANAI/dsh-startup-screen.git
cd dsh-startup-screen
npm --prefix package ci
npm --prefix package test
npm --prefix package run build
```

打包并安装到目标 profile：

```bash
npm --prefix package pack --pack-destination releases
dsh plugin --profile web add ./releases/dsh-startup-screen-1.7.0.tgz
```

把 `web` 换成 `desktop` 可安装到桌面端。安装 desktop profile 前必须完全退出
DeepSeek Harness；安装后重新启动对应应用。插件的运行时依赖由 DSH 插件包管理器
安装。

### 离线预览

直接用浏览器打开 [`package/preview/index.html`](package/preview/index.html)，
或运行 `package/open-preview.sh`。预览不安装插件，也不访问本机 DSH 配置。
其中“模拟接入授权码”的演示码为 `000000`，仅用于 `file://` 预览。

## 设置

在 **DSH 设置 → 启动动画** 中配置：

- **播放**：总开关、每次会话/每天/每次打开、速度、人工确认。
- **身份资料**：身份名称、身份编号、权限等级。
- **欢迎与文案**：欢迎语模板、身份标签、品牌、页脚、六步标题、按钮、说明和
  各字段显隐。
- **视觉**：深蓝或浅蓝主题、强调色、高光色。
- **语音与音效**：真声素材或系统 TTS、音色、语速、音调、音量、提示音、
  界面音效和 BGM。
- **启动解锁**：启用、换绑、关闭及重新生成恢复码。

普通动画配置保存在 `DSH_HOME/dsh-startup.json`。验证器密钥、恢复码哈希和会话
凭证按 profile 隔离，保存在 `DSH_HOME/credentials/dsh-startup-screen/` 的受保护
文件中，不会进入普通配置或公开状态接口。

启动解锁属于启动界面的进入控制，不改变 DSH 自身的 HTTP/WebSocket 登录认证。
“恢复默认”只恢复动画配置，不解除验证器绑定。

## 源码结构

```text
package/
├─ src/
│  ├─ host/        注入、配置、自检事实与验证接口
│  ├─ splash/      时间线、HTML 模板、粒子、光场、音频与欢迎终幕
│  ├─ auth/        第二步授权码表单与会话客户端
│  ├─ settings/    设置页 React 组件与桌面自举
│  ├─ styles/      主题、档案组件、粒子和验证码样式
│  ├─ preview/     离线预览
│  ├─ shared/      默认值、文案规则和鲸鱼路径
│  └─ assets/fonts 字体、来源与 OFL 许可
├─ test/           冒烟、单元和浏览器回归
├─ preview/        构建后的离线预览
├─ lib/            构建产物
└─ build.mjs       esbuild 构建入口
docs/
├─ development.md  维护与验证说明
└─ screenshots/    README 展示截图
installer/         Windows 一键安装、验收与卸载脚本
scripts/           构建、验证与安装包脚本
```

`package/src/` 是源码，`package/lib/` 与预览页的 JS/CSS 是构建产物。修改后运行
构建，不要直接编辑产物。详细模块职责、验证接口与排查约束见
[开发说明](docs/development.md)。

## 开发与验证

```bash
npm --prefix package ci
npm --prefix package test
npm --prefix package run test:browser
```

`npm test` 会先构建，再运行 4 套冒烟测试和 Node 单元测试。浏览器回归使用隔离的
临时 HTTP 宿主与临时 `DSH_HOME`，截图写入已忽略的 `work/`，不会安装、重启或
修改本机 DSH。首次运行浏览器测试前执行：

```bash
cd package
npx playwright install chromium
```

只验证，不生成发布包：

```cmd
scripts\verify.cmd
```

## 兼容性与素材

- Node.js 20 或更高版本。
- 插件本体同时适用于 DSH web 与 desktop profile。
- 代码在 Windows 11 + Edge/Electron 上实测；浏览器回归也在 Linux CI 中运行。
- 仓库与 Release 包含 `package/lib/assets/` 的 9 段音频。素材权利归各自权利人，
  代码的 MIT 授权不覆盖素材；替换或再分发前请确认授权。
- 字体采用 SIL Open Font License 1.1；粒子动画部分保留上游 MIT 版权。

完整的第三方来源、素材权利和商标边界见
[THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)。本项目是社区作品，与
DeepSeek / 深度求索无隶属关系，未获官方背书。

## License

[MIT](LICENSE) © 2026 沈宏宏（原始版本）与 dsh-startup-screen contributors（修改）
