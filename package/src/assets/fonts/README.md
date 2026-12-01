# A 方案展示字体

中文标题和欢迎语使用站酷庆科黄油体，英文展示文字使用 Orbitron。字体随包提供，
不依赖用户安装字体或访问 Google Fonts；说明、身份资料和验证码仍使用系统字体。

| 文件 | 上游 | 字重 | 许可 |
|---|---|---|---|
| `zcool-qingke-huangyou.woff2` | [Google Fonts / ZCOOL QingKe HuangYou](https://github.com/google/fonts/tree/main/ofl/zcoolqingkehuangyou) | 400 | `ZCOOL-QingKe-HuangYou-OFL.txt` |
| `orbitron.woff2` | [Google Fonts / Orbitron](https://github.com/google/fonts/tree/main/ofl/orbitron) | 可变 400–900 | `Orbitron-OFL.txt` |

中文 WOFF2 由上游完整 `ZCOOLQingKeHuangYou-Regular.ttf` 压缩转换，保留全部字形，
没有按演示文案裁剪字符。已核对转换前后字形顺序和全部 9,429 个 Unicode 映射一致。
字体自身未覆盖的字符会回退到系统字体，用户配置仍以纯文本渲染。

Orbitron WOFF2 来自 Google Fonts CSS API 的拉丁字符版本（400–900 可变字重）：
https://fonts.gstatic.com/s/orbitron/v35/yMJRMIlzdpvBhQQL_Qq7dy0.woff2 。

构建时 esbuild 将两个字体嵌入 `lib/splash.css`；Host、Desktop 和 `file://` 离线预览
共用这一份样式，不需要增加字体下载接口。OFL 完整许可随本目录进入 npm 包。

字体文件 SHA-256：

```text
8111c973a9c0077b47aeda0f26af4bd2972dd39930c7a51fb3c327a6526aa2f4  zcool-qingke-huangyou.woff2
c25a9f9da5d9f3db1bf2a01474722dc9b377675b7bbab6d0dfda6902794fd1ed  orbitron.woff2
```

中文转换工具为 FontTools 4.69.1（Brotli 支持），命令：

```bash
fonttools ttLib.woff2 compress -o zcool-qingke-huangyou.woff2 ZCOOLQingKeHuangYou-Regular.ttf
```

输入 TTF 的 SHA-256 为
`54f0c0df4308cd74cd0f2fd3494ae054dbc4a1fd6fa7d71f4807eb4cdd8b4136`。
