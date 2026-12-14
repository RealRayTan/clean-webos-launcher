# Home 接管与界面恢复原理

第三方 webOS 应用能被安装和启动，但安装本身不会把它变成系统首页。因此，这次改造把桌面渲染与系统按键分开：前端负责界面，root 助手负责 Home 和界面恢复。

```mermaid
flowchart LR
    R[实体遥控器 Home] --> N[lginput2 中的原生模块]
    N -->|本地 socket 与有效租约| H[电视端助手]
    N -->|租约失效或事件未送达| L[LG 原生按键路径]
    H -->|短按| D[中文桌面]
    H -->|长按| L
    P[电源状态与前台应用] --> S[恢复状态模块]
    S -->|关机前是桌面| D
    S -->|关机前是 HDMI| I[由系统保留输入源]
```

## 按键所有权

`service/native-home.js` 提供本地 UNIX socket，并每 400 毫秒更新租约。外部原生模块只在事件完整送达且租约未过期时接管 Home，否则放行 LG 原始路径。租约协议来自固定版本的 HomeBack 适配。

`service/service.js` 用按下和松开的时间区分短按与长按。短按打开 `com.gathin.tvhome`，约 650 毫秒及以上的长按打开原厂首页。现有六秒陈旧按键清理逻辑会让超过六秒的长按没有操作，这是已知限制。

启动脚本的 `flock` 防止重复启动助手。适配器遇到现有 socket 时，先检查是否存在活跃监听者；仅在确认连接失效、且文件身份未变时回收。未拥有连接的进程不能移除另一个监听者的租约。

助手还保留 evdev 回退。回退没有原生拦截能力，不能保证短按 Home 无原厂闪回。无闪回效果依赖原生模块成功加载与新鲜租约。

## 恢复操作的所有权

`service/resume-state.js` 记录前台应用，并每秒查询电源状态。它只主动恢复自己的桌面；HDMI 留给 LG 系统，其他已打开的内容应用不会被主动拉回桌面。

一次恢复操作拥有独立对象和六秒期限。休眠或超时会使该对象失效，旧的前台查询与启动回调不能再改变状态。电源查询也有独立请求身份，四秒超时后的旧回复会被忽略。

每个活动周期最多尝试恢复三次。三次失败后显示 `failed`，下一次非活动电源状态会重置尝试次数。这里没有进程崩溃后的自动重启监督。

## 当前界面与持久化界面

助手分开记录内存里的 `lastScreen` 和成功写入磁盘的 `persistedScreen`。保存先写临时文件，再 rename 替换。写入失败时保留 `persistencePending`，后续轮询重试，总共最多三次。

这避免了内存已经显示“保存成功”，磁盘却仍停在旧 HDMI 的情况。原子替换不等于断电耐久保证；实现没有对状态文件执行显式 fsync。

## 电脑的作用

电脑只用于配对、打包、安装和维护。按键、租约与界面恢复都在电视端运行。1.0.9 的 root 助手通过 listLaunchPoints 获取可启动应用，将本地图标转换为图片数据返回前端。桌面首次加载、再次打开或手动刷新时更新列表，读取失败则保留缓存和打包时清单。隐藏选择和排序分别保存在前端 localStorage 中。

## 1.6.0 架构收敛：回归 Route A（`helper-home` + `lginput2` 原生拦截）

1.5.0–1.5.13 期间引入的 `system-home` bind mount 方案虽然消除了应用退回时的一帧闪回，但因为开机时 `sam` 早于 Homebrew 启动且按硬件保护规则严禁在开机阶段重启 `sam`，导致系统进入长期的状态分裂：磁盘目录被替换为 `type: web` 的自建桌面，而 `sam` 内存缓存的 `com.webos.app.home` 仍为 `type: flutter`。升级到 webOS 26（Rockhopper 11.2.0）后，这一分裂直接引发两点致命冲突：

1. `preload-manager` 周期性拉起 `com.webos.app.home`（CRIU 预加载）导致 `flutter-client` 每 3–4 秒崩溃重拉，推高系统负载并阻塞关机 `Prepare Active Standby`；
2. 非独占 `/dev/input` 轮询下的 500ms 长按抢跑无法阻止 `surface-manager` 接收长按 HOME，触发 webOS 26 新增的 `com.webos.app.screenzoom` 放大窗口。

因此 **1.6.0 起彻底废除 `system-home` 覆盖模式（移除 `service/as-home.sh`）**，全面收敛到单一路线 **Route A**：

- **零系统目录覆盖**：`/usr/palm/applications/com.webos.app.home` 与原厂 Flutter 桌面保持原样，`sam`、`preload-manager`、`bootd` 与 HDMI 输入会话始终状态一致。
- **单一输入拦截点**：`service/native-home.js` 通过 `ezinject` 将 `libinputhookpp.so` 注入 `lginput2`（内置开机重试），以 400ms `lease` 控制 `773: timed_ignore`：
  - 短按 HOME（`< 650ms`）：`lginput2` 拦截事件不写 `/dev/uinput`，经 `events.sock` 直接拉起 `com.gathin.tvhome`；
  - 长按 HOME（`>= 650ms`）：同样不放行原始按键给 `surface-manager`（阻断 `screenzoom` 放大窗口），松手时由 `service/service.js` 取消 `return-origin` 并经 Luna 拉起原厂 `com.webos.app.home`；
  - 长按 Back（`> 650ms`）：保留为全局应急逃生门（短按 Back 完全交还应用与系统）。
- **职责单一的辅助模块**：`service/return-origin.js` 仅追踪从 `com.gathin.tvhome` 启动的内容应用会话；`service/resume-state.js` 仅恢复 `com.gathin.tvhome` 并对物理 HDMI 输入保持单向保护；`service/optimize.sh` 保留 `com.webos.app.home` 原生预加载，且不再停用 `alwaysready.service`。

---

## 历史记录：1.5.0 系统 Home（已于 1.6.0 废除）

系统 Home 模式把已安装的桌面复制到内存，修改副本的 `appid` 为 `com.webos.app.home`，再用 bind mount 覆盖 LG 原厂 Home 目录，重启应用管理器 `sam`。这样 webOS 原本要打开原厂 Home 的所有路径都会打开桌面，应用退出不再需要事后拉回，也不会先显示原厂 Home。

`service/as-home.sh` 只在 `/media/developer/apps/.../com.gathin.tvhome` 存在时工作；它同时隐藏普通桌面入口、恢复原 Home 键位、删除旧的原生 Home 标记、创建 `/var/lib/lg-c5-home/system-home`、重启 `sam`、启动桌面服务，并设置启动输入。所有改动都在内存挂载和 `/var/lib/lg-c5-home` 中，LG 原厂 Home 文件不变。

系统 Home 副本和普通应用使用同一个内容缓存目录，并允许两者调用 `publicContent`、`vpnStatus` 和 `app-state`。`service/app-state.js` 保存首页应用、顺序、主题、背景和最后焦点；安装时普通应用先启动一次把旧 localStorage 写入状态文件，Home 副本首次启动读取它。

`service/service.js` 在系统 Home 模式下让 Home 键走 webOS 原生路径，不再启动旧助手。返回键事件仍被非阻塞读取：短按不处理，长按约 650 毫秒且前台是内容应用时，启动系统 Home。`return-origin` 在该模式下负责从桌面启动的内容应用退出时的拉回兜底，通过显式启动已挂载的 `com.webos.app.home` 避免回落到非法输入源或后台挂起导致黑屏；`resume-state` 的桌面目标改为 `com.webos.app.home`。

`tools/desktop_mode.py off` 卸载系统 Home 和屏保的 bind mount、移除启动钩子、恢复键位并重启 `sam`，然后打开原厂 Home；`on` 重新执行两个挂载脚本。

## 1.5.3 系统屏保

1.5.2 的屏保是 launcher 内的覆盖层，和 LG 系统屏保都以 3 分钟为阈值；系统屏保窗口在 launcher 之上，所以用户实际看到的是原厂时钟。1.5.3 改为和系统 Home 相同的替换方式，但对象是 `com.webos.app.screensaver`。

独立页位于 `service/screensaver-app`，是一个 `type: web`、`defaultWindowType: screenSaver` 的 appinfo 和纯黑时钟页。`service/screensaver-as-system.sh` 把它复制到 `/var/lib/lg-c5-home/screensaver`，bind mount 到原厂屏保目录，重启 `sam`，并在 `/var/lib/webosbrew/init.d/41-gathin-screensaver` 注册启动钩子。原厂 Flutter 文件不写入、不删除；卸载挂载即恢复。

屏保页的时钟每秒更新，整组时钟每 25 秒随机位移。它不再把按键完全交给系统：收到任意按键、鼠标按下或滚轮后，先调用电视端服务的受限 `closeApp` 关闭 `com.webos.app.screensaver`；如果服务不可用，再尝试 `window.close()`。`closeApp` 接受屏保、普通桌面、系统 Home 三个 sender，以及没有 sender 的 root 维护工具，避免成为任意第三方应用的通用关闭接口。

安装器在停止助手前先请求关闭正在运行的屏保，避免 `as-home.sh` 的 `systemctl restart sam` 被屏保前台阻塞；安装完成后再关闭一次并重新挂载屏保。`screensaver_mode.py off/on` 单独恢复或重新启用屏保，`desktop_mode.py off` 同时处理 Home 和屏保。

公开封面服务仍然每 5 分钟检查。YouTube RSS、Netflix Tudum 和 TMDB 在受限网络下会超时或 403，服务保留上次封面并将错误写入内容来源状态；B 站和 Apple TV 通常可直连。1.5.3 读取 `/var/lib/alcyone-singbox/core-config.json` 中的 loopback SOCKS 入站端口，对 YouTube（含 `ytimg.com` 缩略图）、Netflix、TMDB 使用 SOCKS5 代理，其他公开源直连；服务不读取 Alcyone 的出站节点或凭据。代理不可用时请求失败，缓存保留。

## 旧版 Home 接管与返回来源

1.4.x 及以前的模式使用 `service/return-origin.js`：在新桌面直接切入内容应用时记录来源，应用退出到 LG 首页后再打开新桌面。来源由前台转换推断，不改第三方应用；无关应用切换会取消记录。该机制只能修正最终目标，不能保证退出过渡没有原厂首页画面；系统 Home 模式不再使用它。

主动长按 Home 会在打开原厂首页前取消记录，因此不会被新桌面立即拉回。原厂首页进入的应用没有新桌面来源，仍由系统处理退出。电源确认只在需要返回时请求，有 1.5 秒期限；失效回复不再启动桌面。此机制修正最终返回目标，不保证应用退出过渡没有原厂首页画面。

## 磁贴前端与设备接口

1.1.0 使用本地 HTML、CSS 和 JavaScript 渲染磁贴。`app/device.js` 管理 PalmServiceBridge 的请求、超时和回收。浏览器预览不执行设备操作。

`app/theme.js` 根据模式和本地小时计算主题，每十秒以及桌面恢复时刷新。手动模式不会被时钟覆盖。前端在 `tvhome.tiles.v1` 中保存首页应用、顺序、主题、壁纸和焦点，写入成功后才更新内存设置。旧版隐藏与排序键仅用于首次迁移。

应用列表来自 root 助手的 `listApps`，失败时保留本地缓存。VPN 状态通过助手的 `vpnStatus` 读取，此接口只允许桌面应用调用，固定查询 Alcyone 后只返回连接布尔值，不向前端提供节点或认证信息。没有安装 Alcyone 时，网络入口打开 LG 网络设置。

这版没有改动 `native-home.js`、`resume-state.js` 或 `return-origin.js`。

## 动态内容与自动配色

1.2.0 的 `app/palette.js` 把图标缩小到 32×32 像素后统计彩色像素，忽略透明、近黑与近白像素。主色用于生成深浅两套低饱和底色与文字色，主题切换无需重新读取图标。无有效主色时使用应用声明色，无法读取时回退中性色。取色在内存中缓存，不保存图标到外部服务。

`service/public-content.js` 通过 `publicContent` 提供内容，只接受桌面应用调用。来源与图片域名固定在代码中，HTTPS 请求有超时和大小限制，不接受前端指定任意 URL。1.5.1 起服务端每 5 分钟检查一次，公开来源缓存 15 分钟，TMDB 片库缓存 30 分钟；应用每 60 秒读取结果。前端获得的图片是应用目录内的缓存相对路径。1.5.1 起公开来源按 15 分钟、TMDB 片库按 30 分钟缓存，服务每 5 分钟检查；失败保留原内容与原时间，重试至少间隔五分钟；未被当前内容引用的旧图片在一天后清理。

B站使用公开热门接口，YouTube 使用 NASA RSS，Netflix 使用官方周榜并匹配 TVmaze 封面，Apple TV 使用官方公开片单。这些公开目录不代表个人推荐、播放历史或本地区完整片库。网页端点可能变化，首次获取失败时保留应用图标。TVmaze 归属入口位于内容来源面板，素材权利见 `app/ASSETS.md`。

## 1.5.4 内容来源重构、海报轮播与滚动性能

“内容来源”由 `app/content.js` 和 `app/sources.css` 组成。按 Impeccable Operate 模式重构，服务提供各来源的状态、条数、更新时间和失败原因，前端映射为已更新、缓存、刷新失败、未配置四种状态。列表项采用高对比度来源卡片，配置专属品牌图标，并集中第三方法律署名。

海报列表支持停顿时每 10 秒平滑轮播下一部作品（Carousel Auto-advance），标题、标签与简介同步联动；光标移动立即重置轮播。左侧菜单采用 120ms 海报防抖与 DOM 缓存，消除快速连按时的大图并发解码和强制 Reflow，列表平移时间缩短为 200ms。

系统 Home 模式下，`service/return-origin.js` 持续监听前台转换并具备断线重连机制，在应用退出后自动拉起稳定桌面；`as-home.sh` 保留底层合法物理输入源，不再污染 `lastInputApp`。

## 1.5.5 二级影视探索大厅与周榜趋势雷达

为了在保持主桌面极致秒开与冷岩留白的前提下满足探索新片新剧的诉求，桌面增加了独立全屏二级大厅（`#cinemaView`）。

- **视口与焦点分层**：探索大厅从左下角菜单中的“探索热门”唤出。进入大厅后，全屏 1080p 舞台展示大幅全景背景、中文译名、英文原名与年代、TMDB 评分与参评人数、类型标签与剧情简介；底栏为横向滑动的卡片架，提供“本周电影”与“本周剧集”分类。
- **面向本地播放流的探索模型**：大厅不设置流媒体伪跳转按键，专注于提供精准的影视档案。左右键移动焦点时，整屏背景大图与上方详情无缝交叉淡入；按遥控器返回键（`461` 或 `Escape`）瞬间退出大厅并平滑切回桌面原位置。
- **离线缓存与双图落地**：后台服务扩展了 TMDB 周榜接口（`service/tmdb.js`），支持自动走本地 SOCKS5 代理。每次刷新将 2:3 纵向海报与 16:9 全景背景图下载保存至 `content-cache/`，未配置凭据时显示离线精选片单，避免网络异常阻断冷启动。

## 1.5.6 系统瘦身、渲染管线降负与量化基准工具

针对主菜单快速下翻掉帧与探索大厅（Trending 页面）卡顿，进行端到端的系统与渲染优化：

- **剥离 1080p 实时高斯模糊**：移除 `app/poster.css` 中竖版海报的 `filter: blur(28px)` 与 `transform: scale(1.08)`，改用静态预调暗层（`brightness(0.28)`），消除 ARM GPU 填充率击穿导致的连续下翻帧率卡顿。
- **弹窗 Overdraw 抑制**：弹窗开启时通过 `.scene[data-dialog-open="true"] .cover` 将底层海报层置为 `visibility: hidden`，停止背景渲染管线并避免双重半透明合成。
- **动画与解码减负**：移除 `app/sources.css` 中 `@keyframes source-pulse` 的复合变换与小圆点阴影模糊；`app/app.js` 预加载由每次光标移动全量触发改为停顿 800ms 后仅对临近 2–3 项做延时后台预加载。
- **量化性能工具**：
  - `tools/profile.py`：只读远程监控工具，采集 `MemAvailable`、桌面 PSS、运行中应用、预加载状态与 ACR 遥测开关。
  - `tools/debloat.py`：可逆系统级瘦身管理工具，支持 `plan`、`status`、`apply`、`restore`。停用 `lgchannels` 与内置浏览器的驻留预加载（释放约 150 MiB 内存），关闭 `livePlus`（ACR 屏幕指纹识别）与主页推广；通过 `/var/lib/webosbrew/init.d/50-debloat` 实现开机持久化与出厂无损复原。
  - `app/benchmark.js`：前端内置连续按键与帧耗时测量探针，统计平均 FPS、1% Low FPS、严重卡顿帧数与最长单帧耗时。

## 1.5.7 内核内存闲置守护与一键清理

借鉴并原生落地 Linux 内核缓存回收机制：
- **`service/ram-manager.js`**：以 root 权限管理 `/proc/sys/vm/drop_caches`（释放 PageCache、dentries、inodes）与 `/proc/sys/vm/compact_memory`（内存碎片紧缩）。实测单次回收可释放 140+ MiB 物理缓存。
- **智能闲置守护（Idle Daemon）**：监听遥控器输入时间戳与系统前台应用。仅在连续 5 分钟无遥控器按键输入、且前台处于桌面或系统屏保时静默执行回收（至少间隔 15 分钟），正在播放流媒体或处于 HDMI 游戏时自动挂起，绝不影响观影与低延迟交互。
- **桌面菜单入口**：菜单栏增加“清理内存”选项，点击后调用 Luna 总线立即回收，并在桌面底部弹出 Toast 汇报可用内存与净释放量。

## 1.5.8 探索大厅动效精简、有界显存池与串行预加载

针对电视端持续运行的内存边界与图片并发解码压力，借鉴 `lightning-js/renderer` 核心管线重构前端图片调度：
- **有界 LRU 显存池（`app/pool.js`）**：淘汰原有无界的 `preloads` 字典，引入通用 `ImagePool`。主页海报限制容量为 8，探索大厅限制为 10。超出容量时采用 LRU 淘汰最久未访问项，显式置空 `img.src = ''` 解除 GPU 纹理引用；切项淡出完成后主动调用 `pruneNonVisible` 清理非活动视口大图。
- **串行异步预加载队列（`PreloadQueue`）**：单例 FIFO 调度器，限制同一时间仅执行单个 `img.decode()` 任务，在任务完成后经 `requestAnimationFrame` 步进下一项。进入探索大厅时对 12 部作品采用串行步进解码，消除了并发解码风暴；在遥控器连续切换焦点期间自动挂起队列，静止 200ms 后自动恢复。
- **移除冗余缩放与位移**：移除海报卡片的 `scale(1.12)` 与 `translateY(-10px)` 样式。消除电视端 Chromium 引擎在横向位移时反复触犯的重新栅格化与抗锯齿重绘开销。
- **解耦 JS 内联样式与 CSS 规则**：移除 GSAP 在页面入场与切换分类时写入卡片 DOM 的内联 `scale(1.05)`。卡片选中反馈完全交由 CSS 的 2px 白色外边框与 `opacity: 1` 驱动。
- **背景防抖与平移提速**：将卡片切项后背景大图与详细元数据的刷新防抖从 110ms 提升至 200ms。横向滑动轨道过渡缩短至 160ms。连续按键切项时不再中途并发解码 1080p 全景背景，确保轨道滑动保持 60 FPS 满帧响应。

## 1.5.9 系统优化与常驻内存减负

1.5.9 吸收 webOS 逆向加固先验经验，将性能优化从前端渲染流水线延伸至操作系统底层环境：

- **挂载源持久化**：`service/as-home.sh` 停止向 `/tmp`（tmpfs 内存文件系统）复制桌面文件，改为直接在闪存目录 `/var/lib/lg-c5-home/system-home` 暂存与维护系统 Home 副本，消除桌面资源对可用物理内存的挤占。
- **后台预载策略优化**：在 `service/optimize.sh` 中调用 `com.webos.service.preloadmanager/setPreloadPolicy`，将 YouTube（`youtube.leanback.v4`）与 LG Channels（`com.webos.app.lgchannels`）等后台常驻预载关闭，应用保持按需秒开，退出后不再霸占物理内存。
- **安全级 Debloat 与广告压制**：停止 `service-logger`、`ai-inference-manager`、`alwaysready` 等 8 个与本地显示无关的后台遥测守护进程；调用 `setSystemSettings` 将 `homePromotion`、`screenSaverAd`、`adCookie`、`aiNudge` 和 `livePromotion` 全部关闭，开启 `lmt`（限制广告跟踪），减轻系统后台轮询开销。
- **安全防线守则**：严格排除 `com.webos.service.sdx` 与 `ss.gateway`，确保遥控器齿轮设置面板与手机投屏发现链路完全正常。在 `tools/desktop_mode.py off` 时支持一键还原预载策略与启动项。

## 1.6.1 增量 IPC、显存池闭环与后台整机降噪

针对 2 GB 共享内存与低功耗 ARM 电视硬件上的隐性资源争抢（同步磁盘 I/O、全量 IPC、缓存命中率归零及隐形 GPU Overdraw），1.6.1 实施端到端全链路优化，同时降低桌面驻留对前台第三方应用的干扰：

- **增量协议与后台零阻塞**：
  - `service/app-catalog.js` 对已安装应用图标建立有界内存缓存（60s stat TTL）并采用 `fs.promises` 异步读盘，避免冷启动或返回桌面时阻塞 400ms Home 租约；通过 `catalogHash`（`ifNoneMatch`）实现未变更增量返回（~107 B `unchanged: true`），前端仅在列表真实变化时写入 `localStorage`。
  - `service/tmdb.js` 预建 `O(1)` 平台索引并按 `stat` 缓存配置；`service/public-content.js` 引入单调 `revision` 支持 `ifRevision` 增量返回，并对未变更应用清单短路 `syncApps`；`app/content.js` 仅在数据变化时通知订阅者。
  - `service/service.js` 采用异步缓冲日志与 256 KB 轮转上限（保护 `/tmp` tmpfs 内存），并依据 `/sys/class/input/*/device/capabilities/ev` 过滤非 `EV_KEY` 输入设备；前端移除 20s 后台 VPN 轮询（改为菜单打开与恢复节流时查询），`app/weather.js` 增加 15 分钟 TTL 与经纬度缓存。
- **显存池闭环与 GPU 隐形开销消除**：
  - `app/pool.js` 切换为 `Map` 支撑的 `O(1)` LRU 并提供并发合并 `decode(url)`；修复 `finishFade()` 清空邻近预加载封面的缺陷，前台保留 `[frontImage, -1, +1, +2]`，`document.hidden` 切入后台时自动收缩至单图并清空探索大厅纹理，将内存与显存让渡给前台内容应用。
  - 禁用 `style.css` 遗留的隐形 1080p `.scene:before` 背景层；探索大厅开启时设置 `data-cinema-open="true"` 隐藏底层主页；移除 `.cinema-bg` 全屏 `filter` / `scale(1.02)` 与 `.row` 冗余 `will-change` 图层；横版 `hero` 封面仅绑定 `bg` 不重复解码隐藏的 `card`。
- **主线程 O(1) 更新与原地弹窗修改**：
  - 建立 `O(1)` `catalogMap` 索引与静态 DOM 引用缓存；列表/探索大厅焦点切换改为 `O(1)` 脏节点更新与 `translate3d`；10s 时钟/主题轮询增加脏检查；编辑桌面、顺序调整、设置与输入源标签弹窗改为原地增量 DOM 更新，避免整页 `innerHTML` 重建。

