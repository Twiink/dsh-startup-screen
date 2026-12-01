# 开发与启动解锁

源码维护在 `package/src/`，`package/lib/` 和预览页的 JS/CSS 是构建产物。不要直接编辑产物。

| 目录 | 职责 |
|---|---|
| `src/host` | 宿主注入、动画配置、自检事实、TOTP 和受保护凭据 |
| `src/splash` | HTML 模板、时间线、粒子、音频、背景光场与 DOM 构建 |
| `src/auth` | 验证表单及浏览器会话客户端；独立于动画生命周期 |
| `src/settings` | 使用宿主 React 的设置组件和桌面自举 |
| `src/styles` | 基础、主题、档案组件、粒子及验证码样式 |
| `src/preview` | 直接复用正式运行时的离线预览控制台 |
| `src/shared` | 动画默认值、可配置文案/显示规则与鲸鱼矢量路径 |

```bash
npm --prefix package ci
npm --prefix package test
npm --prefix package run build
cd package
npx playwright install chromium
npm run test:browser
npm pack --pack-destination ../releases
```

浏览器测试只启动临时 HTTP 宿主夹具，使用临时 `DSH_HOME`，退出时清理。它不会安装、
启动或修改本机 DSH。需要复用已安装的 Chrome 时，可设置
`PLAYWRIGHT_CHROMIUM_EXECUTABLE=/浏览器绝对路径`。Windows 构建与验收脚本使用同一套 npm 入口。

直接打开 `package/preview/index.html` 可离线预览。控制台支持双主题、速度、身份名称/编号/
权限、欢迎语、字段显隐、声音、人工确认和验证码模拟。模拟验证码为 `000000`，仅在
`file://` 预览中启用，不创建真实密钥。

## 蓝色粒子与完整六步

开场独立于六步。第一步访问许可，第二步身份资料与可选验证，第三步大幅蓝色粒子鲸鱼
再次汇聚，第四步将同一批粒子分流至数据轨迹，第五步衔接核验环，第六步保留原有
WELCOME / 产品名称 / 鲸鱼 / 欢迎语层级。默认深蓝，保留浅蓝主题。
终幕以柔和蓝色光效衔接揭幕，去掉旧的文字错位重影与屏幕撕裂。

`src/shared/presentation.js` 维护可编辑文案与显示字段的白名单；`src/splash/steps.js`
保留步骤动作、顺序和时间线。配置中的 `steps` 仅能修改文字，不能改变步骤数量、验证
或播放动作。局部配置补丁保留其他步骤文案与显示设置；旧配置缺少新字段时自动补默认值。

设置页增加欢迎语、显示项目、六步文案和公共文案分组：

- `welcomeTemplate` 默认 `欢迎回来，{name}`，与 `identityLine`、步骤文案一起支持
  `{name}` / `{id}` / `{level}`；终幕日志还支持真实会话指纹 `{session}`。
- `welcomeEyebrow` / `welcomeBox` / `welcomeMark` 配置终幕各层文字。
- `show` 配置名称、编号、权限、品牌、元信息、自检、英文副标题与页脚的显隐。
- `nameLabel` / `idLabel` / `levelLabel` 配置身份标签；`otpLabel` / `otpButton` /
  `recoveryLabel` / `otpHint` 配置第二步验证文案。

自定义文字以纯文本渲染。身份编号按配置原样显示；留空时才从姓名派生代号。
改文字不会修改内置语音素材，语音、背景音乐和音效仍沿用原设置。

粒子采用正常透明混合，保持 DeepSeek 蓝色；运动结束后保留静态粒子形状。跳过、重播、
窗口尺寸变化和结束均释放旧渲染任务。系统减少动态效果或界面上的同名按钮启用时，
关闭粒子、背景运动、文字解码和持续扫描，完整标识和六步仍可使用。

视觉与交互浏览器回归位于 `test/browser/design.spec.mjs` 和 `startup.spec.mjs`，截图
输出到 `outputs/blue-six-step-implementation/`，不操作本机已安装插件。

## 启动解锁

在“设置 → 启动动画 → 启动解锁”中启用，初始状态关闭。

1. 用支持 TOTP 的手机验证器扫描二维码，或手动输入配对密钥。
2. 输入验证器的六位验证码，显示 10 个一次性恢复码。
3. 保存恢复码，点击“已保存恢复码，启用解锁”；此前不会启用，也不会替换旧绑定。

参数为 SHA-1、六位数字、30 秒更新，允许前后一个时间步。一次成功使用的时间步不可
再次使用；刚完成绑定后进行新的管理操作时，需等下一枚验证码，或使用恢复码。
连续 5 次验证失败会冷却 60 秒。新配对在 10 分钟后失效。

验证码成功后，当前标签页通过 `sessionStorage` 保存随机会话凭证，宿主验证其有效性。
刷新无需重输；正常关闭标签页、重开应用或宿主重启后需再次验证。恢复浏览器关闭前的
标签页是否保留 `sessionStorage` 由浏览器的会话恢复机制决定。无法使用浏览器存储时，
当前页面仍可进入，刷新会重新验证。

密钥按 profile 分开保存在 `DSH_HOME/credentials/dsh-startup-screen/` 的受保护文件中，
POSIX 下目录权限 `0700`、文件权限 `0600`；文件名为 profile 名称的摘要。普通动画配置
仍使用原有 `dsh-startup.json`，不保存密钥、恢复码或会话凭证。

丢失验证器时，在启动验证界面选择“使用恢复码”，进入设置后换绑。恢复码每个只能使用
一次；重新生成会立即使旧恢复码失效。关闭验证、换绑及重新生成恢复码都需要新验证码
或未使用的恢复码。“恢复默认”只恢复动画配置，不解除绑定。

动画开关、播放频率和解锁开关彼此独立：关闭或跳过动画仍需完成已启用的验证。
Esc、跳过按钮和运行时的 `skip/finish` 都受同一验证状态约束；动画脚本失败后，9 秒
兜底会显示简化验证界面。验证服务异常时保留界面并允许重连。

这是启动界面的进入控制，不改变 DSH 的 HTTP/WebSocket 登录认证。真实验证需要可用
的 Host HTTP 接口；无此接口的桌面形态不能配置验证，离线预览仅作模拟。

## 接口

既有 `/dsh-startup/config` 保持兼容，公开配置增加文案、显示设置与不含凭据的 `auth` 状态。
普通配置补丁无法更改解锁绑定。新增接口位于 `/dsh-startup/auth/`：

| 方法与接口 | 用途 |
|---|---|
| `GET status` | 获取状态、剩余恢复码数量、会话有效性和请求 nonce |
| `POST setup` | 开始绑定；已有绑定时要求当前验证码或恢复码 |
| `POST confirm` | 验证新绑定并展示恢复码；`saved: true` 确认保存后启用 |
| `POST verify` | 用验证码或恢复码换取当前标签页会话凭证 |
| `POST disable` | 证明身份后关闭并移除绑定 |
| `POST recovery` | 证明身份后重新生成恢复码 |

所有接口经过宿主连接信任检查。写请求使用 JSON 和 `X-Startup-CSRF`，会话凭证使用
`X-Startup-Session`，不放入 URL。响应 `no-store`，服务端串行消费验证码并原子写盘。
二维码在本地生成，配对密钥和恢复码不会发送给第三方服务。
