# 开发与维护

## 源码与产物

源码位于 `package/src/`。`package/lib/`、`package/preview/*.js` 和
`package/preview/*.css` 由 `package/build.mjs` 生成，不要直接修改。

| 目录 | 职责 |
|---|---|
| `src/host` | 宿主注入、配置、自检事实、TOTP 与受保护凭据 |
| `src/gateway` | 雨云登录 HTML、静态资源、验证客户端和网关适配 |
| `src/splash` | HTML 模板、六步时间线、粒子、光场、音频与欢迎终幕 |
| `src/auth` | 第二步授权码表单及浏览器会话客户端 |
| `src/settings` | 使用宿主 React 的设置组件与桌面自举 |
| `src/styles` | 基础、主题、档案组件、粒子及验证码样式 |
| `src/preview` | 直接复用正式运行时的离线预览控制台 |
| `src/shared` | 动画默认值、文案规则与鲸鱼矢量路径 |
| `src/assets/fonts` | A 方案字体、来源与完整 OFL 许可 |
| `test` | 冒烟、单元与真实 Chromium 回归 |

```bash
npm --prefix package ci
npm --prefix package test
npm --prefix package run test:browser
npm --prefix package run build
npm pack ./package --pack-destination releases
```

`npm test` 会先构建，再运行 4 套冒烟测试和 Node 单元测试。浏览器回归使用临时
HTTP 宿主和临时 `DSH_HOME`，截图写入被 Git 忽略的 `work/`，不会安装、重启或
修改本机 DSH。首次运行前执行 `npx playwright install chromium`，也可以设置
`PLAYWRIGHT_CHROMIUM_EXECUTABLE` 指向已有 Chromium。

## 六步与可配置文案

开场独立于六步。第一步访问许可，第二步身份资料与可选授权码，第三步重新汇聚
粒子鲸鱼，第四步分流为数据轨迹，第五步衔接核验环，第六步显示欢迎终幕。

`src/splash/steps.js` 维护步骤动作、顺序和时间线。`src/shared/presentation.js`
维护可编辑文案与显示字段的白名单。配置中的 `steps` 只能修改文字，不能改变步骤
数量、验证或播放动作；局部补丁保留其他步骤的文案与显隐设置。

欢迎语默认 `欢迎回来，{name}`。身份行、步骤文字和欢迎语支持 `{name}`、`{id}`、
`{level}`，终幕日志还支持真实会话指纹 `{session}`。自定义文字以纯文本渲染；
身份编号按配置原样显示，留空时才从姓名派生代号。

改文字不会修改内置语音素材。语音、BGM 和音效继续使用各自设置。系统要求减少
动态效果时，关闭粒子、背景运动、文字解码和持续扫描，完整标识与六步仍可使用。

## 字体与视觉

`src/styles/typography.css` 维护站酷庆科黄油体和 Orbitron 的声明、字阶、字距和
窄屏适配，在蓝色档案样式之后加载。中文主标题、开场中文和欢迎语使用 400 字重的
黄油体；英文展示文字使用 Orbitron 的 600 字重。说明、身份资料、授权码和系统
数据继续使用系统字体。

两个字体通过 esbuild 的 WOFF2 `dataurl` loader 嵌入 `lib/splash.css`，Host、
Desktop 和离线预览均无需外部字体请求。字体来源、SHA-256、转换参数与完整 OFL
许可位于 `src/assets/fonts/`。

粒子采用正常透明混合，保持 DeepSeek 蓝色；运动结束后保留静态粒子形状。重播、
窗口尺寸变化和结束均释放旧渲染任务。视觉改动需要核对深蓝、浅蓝、窄屏和
长文案布局；系统动态偏好要求减少运动时仍需保留完整静态鲸鱼。

## 雨云入口

`src/gateway/client.js` 与独立插件使用同一份六步运行时。雨云登录页开场为通用
粒子鲸鱼版，验证前使用通用文案、隐藏资料和真实自检并保持静音。第 2 步通过
现有网关校验后，运行时从受保护的 `GET /dsh-startup/launch` 载入配置和自检，
更新身份卡和剩余步骤，再把浏览器交还给 Harness。

Host 启用 `DSH_STARTUP_MODE=rainyun` 后提供设置和手动预览。主页面只标记播放来源，
由网关负责自动播放和验证。浏览器回归的雨云模式使用合成授权码、模拟会话和单独的
夹具配置，不调用雨云现网。网关接入、原表单降级和回滚见 [雨云部署说明](rainyun.md)。

## 独立启动解锁

启动解锁默认关闭，界面将验证码称为“接入授权码”，标签可通过 `otpLabel` 自定义，
验证方式为 TOTP。

正常播放、立即预览和离线重播都先播放开场与第一步，再在第二步“身份资料确认”
等待验证，成功后继续第 3–6 步。已验证会话继续复用；关闭动画以及加载失败
时仍保留验证，避免绕过进入控制。重播只收起验证框并清空输入，保留未完成的验证
状态和冷却时间；旧运行时的异步回调不能结束新运行时或提前恢复主页面交互。

1. 用支持 TOTP 的手机验证器扫描二维码，或手动输入配对密钥。
2. 输入验证器中的六位授权码，显示 10 个一次性恢复码。
3. 保存恢复码并确认，绑定才会启用；此前不会启用，也不会替换旧绑定。

参数为 SHA-1、六位数字、30 秒更新，允许前后一个时间步。成功使用的时间步不可
重放；刚完成绑定后进行新的管理操作时，需要等待下一枚验证码或使用恢复码。连续
5 次失败会冷却 60 秒，新配对在 10 分钟后失效。

验证成功后，当前标签页通过 `sessionStorage` 保存随机会话凭证，宿主验证其有效性。
刷新无需重输；正常关闭标签页、重开应用或宿主重启后需再次验证。恢复浏览器关闭前
的标签页是否保留 `sessionStorage`，由浏览器的会话恢复机制决定。无法使用浏览器
存储时，当前页面仍可进入，刷新会重新验证。

密钥按 profile 分开保存在 `DSH_HOME/credentials/dsh-startup-screen/` 的受保护
文件中；POSIX 下目录权限 `0700`、文件权限 `0600`，文件名为 profile 名称的摘要。
普通动画配置仍使用 `dsh-startup.json`，不保存密钥、恢复码或会话凭证。

丢失验证器时，在启动验证界面选择“使用恢复码”，进入设置后换绑。恢复码每个只能
使用一次；重新生成会立即使旧恢复码失效。关闭验证、换绑及重新生成恢复码都需要
尚未使用的验证码或恢复码。“恢复默认”只恢复动画配置，不解除绑定。

动画开关、播放频率和解锁开关彼此独立：关闭动画仍需完成已启用的验证。
运行时的 `finish` 受同一验证状态约束；动画脚本失败后，
9 秒兜底会显示简化验证界面。验证服务异常时保留界面并允许重连。

这是启动界面的进入控制，不改变 DSH 的 HTTP/WebSocket 登录认证。真实验证需要
可用的 Host HTTP 接口；无此接口的桌面形态不能配置验证，离线预览仅作模拟。

## 验证接口

既有 `/dsh-startup/config` 保持兼容，公开配置包含文案、显示设置和不含凭据的
`auth` 状态。普通配置补丁无法更改解锁绑定。新增接口位于 `/dsh-startup/auth/`：

| 方法与接口 | 用途 |
|---|---|
| `GET status` | 获取状态、剩余恢复码数量、会话有效性和请求 nonce |
| `POST setup` | 开始绑定；已有绑定时要求当前验证码或恢复码 |
| `POST confirm` | 验证新绑定并展示恢复码；`saved: true` 确认保存后启用 |
| `POST verify` | 用验证码或恢复码换取当前标签页会话凭证 |
| `POST disable` | 证明身份后关闭并移除绑定 |
| `POST recovery` | 证明身份后重新生成恢复码 |

所有接口经过宿主连接信任检查。写请求使用 JSON 和 `X-Startup-CSRF`，会话凭证使用
`X-Startup-Session`，不放入 URL。响应 `no-store`，服务端串行消费验证码并原子
写盘。二维码在本地生成，配对密钥和恢复码不会发送给第三方服务。

## 宿主与服务

web profile 和桌面端通常都提供 `webServer`，插件通过 `tapIndex` 在应用挂载前注入
首屏并注册资源、配置与验证路由。没有可用 `webServer` 时，Host 半侧不注册路由，
由浏览器半侧自举；样式或脚本加载失败时，自举代码恢复黑幕节点和页面滚动。

右侧自检从 `profileContext`、`agentDefaultModel`、`sandboxPolicy`、
`pluginManager`、`pluginInventory` 和 `sessions` 等宿主服务读取数据。取不到的项
显示 `—`，采集失败不会阻断插件。`approval.effectivePolicy()` 在 `apply()` 阶段
可能因上下文未就绪而抛错，权限展示使用 `sandboxPolicy`。

插件测试与验证只使用隔离 profile。不要为了验证而修改用户正在运行的 DSH
profile；安装、升级、卸载或服务重启遵守当前任务授权和本机服务托管方式。

## 声音与素材

`lib/assets/` 包含 5 段步骤台词、1 段终幕欢迎语、2 段界面音效与 1 段循环 BGM。
台词素材取不到或解码失败时回落 TTS；界面音效回落 WebAudio 合成；BGM 缺失时
静音。素材规格与替换方式见 `lib/assets/README.md`。

音频素材的权利归各自权利人，代码的 MIT 授权不覆盖素材。修改或再分发素材前须
确认授权，完整边界见仓库根目录 `THIRD-PARTY-NOTICES.md`。
