# 第三方声明与授权边界

## 一、代码

`dsh-startup-screen` 的代码、文案与样式以 **MIT** 发布，可商用、可修改、可再分发，
保留版权声明即可。MIT **只覆盖作者原创部分**，不覆盖任何第三方素材、字体或商标。

本仓库是上游 `dsh-startup-screen` 的修改版（derivative work）。原始版本由 **沈宏宏**
以 MIT 发布；本仓库在其 1.1.0 基础上继续修改，保留原始版权声明（见 `LICENSE`）。

## 二、声画素材（随仓库与官方 Release 发布）

`package/lib/assets/` 下的 9 段音频随仓库与 GitHub Release 完整发布：

| 文件 | 用途 | 来源 |
|---|---|---|
| `line-1.mp3` ~ `line-5.mp3` | 五步访问授权的真声台词 | 从 DeepSeek 官方宣传片截取 |
| `line-6.mp3` | 终幕欢迎语 | 维护者提供 |
| `sfx-tick.mp3`、`sfx-ticks-run.mp3` | 界面「哒」声与连击音效 | 从同一段官方宣传片截取 |
| `bgm.mp3` | 循环 BGM *In Cyberpunk*（Alex Chernykh） | 商业曲目 |

这些素材的权利归各自权利人所有：代码的 MIT 授权**不覆盖**它们，本仓库不主张对素材
本身的任何权利。再分发、商用或公开演示前，请自行确认你有权使用，并自行承担再分发
责任；若你是权利人并认为随附发布不当，请开 Issue 联系维护者，核实后会立即移除。

素材缺失或解码失败时插件仍会完整降级运行（台词回落浏览器 TTS、界面音效回落
WebAudio 合成、BGM 静音），不会因素材问题中断启动。

## 三、不随仓库分发的开发期材料

以下文件是维护者的制作中间产物，仅在本地保留，不进仓库、不进 npm 包：

| 文件 | 内容 | 处理 |
|---|---|---|
| `package/tools/final-voice/` | 原始录音与降噪工程文件（含个人声音素材） | 不入库 |
| `package/tools/reference/`、`package/tools/_bgm/` | 开发期参照截图与母带 | 不入库 |

## 四、README 截图

`docs/screenshots/*.webp` 是界面演示截图，画面中包含第三方素材与商标。它们随仓库
仅用于说明本项目界面，**不在 MIT 范围内**。若你是权利人并认为使用不当，请开 Issue，
核实后会立即移除。

## 五、字体

展示文字随包附带两种 SIL Open Font License 1.1 字体：

- **站酷庆科黄油体 / ZCOOL QingKe HuangYou**：Copyright 2018 The ZCOOL QingKe
  HuangYou Project Authors；用于中文标题和欢迎语。
- **Orbitron**：Copyright 2018 The Orbitron Project Authors，Reserved Font Name:
  "Orbitron"；用于英文标题、副标题及品牌展示文字。

来源、字体文件与完整许可位于 `package/src/assets/fonts/`（npm 包内为
`src/assets/fonts/`）；中文字体仅转换为 WOFF2，保留完整字形。构建后字体嵌入样式，
无需访问外部字体服务。说明、身份资料、验证码和系统数据继续使用系统字体。

## 六、商标与从属

“DeepSeek”“深度求索”及鲸鱼标识是深度求索公司的商标/标识，本项目中仅用于界面还原
与学习交流，不代表官方，也未获得官方背书。本项目是社区插件，与 DeepSeek / DeepSeek
Harness 官方无隶属关系。

## 七、使用者责任

自行准备、使用、分发素材所产生的授权与法律责任，由使用者自行承担。如用于公开演示
或商业场景，请替换为已获授权的素材；插件按同名文件读取，缺失时会自动降级，不会因
素材问题中断启动。如果你再分发本项目，请保留本文件与该声明。

## 八、粒子动画代码

粒子采样、弧线汇聚与实体化参考并改写自
[gaojiahao419/dsh-boot-animation](https://github.com/gaojiahao419/dsh-boot-animation)，
基于提交 `afea5766b78f9e0d178e9f93364599d01855784d`。保留原作者版权：
Copyright (c) 2026 gaojiahao419。该部分采用 MIT，适用同本仓库 LICENSE 中的
许可条件与免责条款；原版权声明和许可须随副本保留。

本次移植不包含对方的 WebGL 官网背景、语音素材或全屏控制。鲸鱼标识权利仍归 DeepSeek。

宿主使用 OTPAuth（MIT）和 Node QRCode（MIT）生成、验证配对信息。构建工具 esbuild
仅用于开发。依赖的版权与完整许可保留在各自发行包中。
