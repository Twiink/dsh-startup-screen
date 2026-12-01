# dsh-startup-screen

[![smoke](https://github.com/QIFANAI/dsh-startup-screen/actions/workflows/test.yml/badge.svg)](https://github.com/QIFANAI/dsh-startup-screen/actions/workflows/test.yml)

DeepSeek Harness 的开机启动动画插件：**蓝色粒子鲸鱼 → 六步档案授权 → 欢迎终幕**。

当前版本 **1.7.0**：融合粒子鲸鱼，源码按 HTML 模板、CSS 和 JS 模块拆分；
新增**默认关闭**的手机验证器 TOTP 解锁与一次性恢复码。默认采用深蓝档案设计，保留双主题、语音和音效。

| 深蓝 · 粒子鲸鱼 | 浅蓝 · 档案 |
|---|---|
| ![深蓝粒子鲸鱼](docs/screenshots/blue-whale.png) | ![浅蓝档案](docs/screenshots/light-blue.png) |

## 特性

- **独立开场与完整六步**：蓝色粒子开场后，依次为访问许可、身份资料、接收需求、读取权限、核验通过、欢迎终幕。
- **粒子贯穿流程**：第三步重新汇聚鲸鱼，第四步分流为数据轨迹，第五步衔接原有核验环；保留品牌、自检、进度和日志布局。
- **A 方案科幻字体**：站酷庆科黄油体用于中文标题和欢迎语，Orbitron 用于英文展示文字；字体随包提供，离线预览可用，说明与身份数据保持易读。
- **可交互**：前两步要点按钮或按 Enter；启用解锁时必须通过验证码，Esc 只跳过动画。
- **活体背景**：Canvas 星尘与流光常驻，中心区域自动降亮，不压标题。
- **真声 + 合成双轨**：有素材用素材，缺素材自动回落 TTS / WebAudio 合成音。
- **可配置欢迎语与身份资料**：名称、编号、权限等级、欢迎语模板、各步标题/按钮/说明和字段显隐均可配置，保存后可立即预览。
- **减少动态效果**：遵循系统设置，也可在画面右上角关闭动态效果；完整鲸鱼与六步内容仍会显示。
- **真数据自检**：右侧 `SELF-CHECK` 五项从宿主上下文读取，不是装饰。

## 可选启动解锁

在 **设置 → 启动动画 → 启动解锁** 中绑定手机验证器，输入验证码并保存恢复码后启用。
默认关闭；启用后，同一标签页刷新无需重输，关闭标签页或重启后重新验证。
播放、立即预览和重播均先进入开场及第一步，在第二步“身份资料确认”中验证，成功后继续第三至六步。
跳过动画、关闭动画及“恢复默认”都不会解除已启用的验证。

源码结构、绑定与恢复流程、接口和验证命令见 [开发说明](docs/development.md)。
直接打开 [仓库离线预览](package/preview/index.html) 可查看当前源码的效果，无需安装插件。

## 安装

### 方式零：一键安装包（推荐给 DSH / 非技术用户）

`releases/dsh-startup-screen-<版本>-installer.zip` 内含插件 tgz 与安装器。
解压后双击 `安装.cmd`，或把整个文件夹交给 DSH 说“装一下”，DSH 会读 `AGENTS.md`
自动完成：备份 profile → 关闭 DSH → 安装 → 校验 → 重新打开 DSH。

构建：`python scripts/build-installer.py`

### 方式一：手动安装 tgz

1. 从 [Releases](https://github.com/QIFANAI/dsh-startup-screen/releases) 下载 `dsh-startup-screen-<版本>.tgz`。
2. **完全退出** DeepSeek Harness 桌面端（profile 由 Electron 独占）。
3. 安装并重启：

```bash
dsh plugin --profile desktop add ./dsh-startup-screen-1.7.0.tgz
dsh plugin --profile desktop list
```

### 方式二：从源码

```bash
git clone https://github.com/QIFANAI/dsh-startup-screen.git
cd dsh-startup-screen
npm --prefix package ci
npm --prefix package test     # 原有 352 项冒烟断言 + TOTP 单元测试
scripts/build.cmd             # 产出 releases/*.tgz
```

> 仓库与 Release **完整包含** `package/lib/assets/` 下的 9 段音频素材（5 句台词、
> 终幕欢迎语、2 段界面音效与循环 BGM）。权利归各自权利人，代码的 MIT 授权不覆盖素材；
> 再分发前请自行确认授权，权利人如有异议可开 Issue。素材规格与替换方法见
> [package/lib/assets/README.md](package/lib/assets/README.md)，权利边界见
> [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)。

## 目录结构

```text
├─ package/              插件源码（可编辑、可 npm pack）
│  ├─ src/               Host / 启动运行时 / HTML 模板 / CSS / 设置 / 验证模块
│  ├─ lib/               构建后的插件入口、脚本、样式与音频素材
│  ├─ test/              4 套冒烟测试 + TOTP 单元测试 + 浏览器测试
│  ├─ preview/           离线预览页（双击 index.html 即可看）
│  ├─ build.mjs          esbuild 构建入口
│  └─ tools/             开发期工具（不参与打包）
├─ installer/            一键安装包素材（安装/验收/卸载脚本 + 给 DSH 的 AGENTS.md）
├─ docs/                 截图与工程记录
├─ scripts/              build / verify / 重装 / build-installer.py
└─ THIRD-PARTY-NOTICES.md
```

## 开发

```bash
npm --prefix package test                 # 全绿才算可交付
node package/test/smoke-splash.mjs        # 单跑某一套
```

改视觉必须用无头截图核对**暗色和浅色两套**；改断言要做反向验证
（先喂一个已知缺陷，确认断言会红），防止恒真绿灯。

源码改动后先 `npm --prefix package run build`；打包会自动构建。浏览器测试命令见开发说明。

更多硬约束（窗口按钮归属、autoplay 策略、profile 独占）见
[docs/findings.md](docs/findings.md)。

## 兼容性

- DeepSeek Harness 桌面端（`desktop` profile）与 web profile 通用。
- 目前只在 Windows 11 + Edge/Electron 上实测；macOS/Linux 未验证。
- 中文优先 `Noto Sans SC`，回退 `PingFang SC` / `Microsoft YaHei`。

## 素材、商标与致谢

- 代码 MIT。影音素材随仓库与 Release 完整发布，权利归各自权利人，代码的 MIT
  授权**不覆盖**素材；再分发前请自行确认授权并自行承担再分发责任，权利人如有异议
  可开 Issue。权利边界见 [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)。
- 本项目是社区作品，与 DeepSeek / 深度求索无隶属关系，未获官方背书。
- 上游插件 `dsh-startup-screen` 由 **沈宏宏** 以 MIT 发布，本仓库在其 1.1.0
  基础上持续修改，保留原始版权声明。

## License

[MIT](LICENSE) © 2026 沈宏宏（原始版本）与 dsh-startup-screen contributors（修改）
