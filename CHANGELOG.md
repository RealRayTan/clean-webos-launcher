# 版本变化

## 1.8.1 — 2026-12-26

- **右置 16:9 悬浮画框布局与多层静态弥散/电影胶片渐变（零模糊、零左菜单遮挡）**：
  - `app/index.html`、`app/poster.css`、`app/app.js`：重构桌面主视觉为「左侧紧凑应用轨（`440px`、每行 `88px`、同屏 8 项与溢出动态渐隐）+ 右侧 16:9 无遮挡悬浮画框（`1264×711`）」，竖版 2:3 海报居中展陈，天气/时钟与底栏片名彻底脱离海报区域；同步对齐极简舞台与 Spotify 3×2 专辑墙。
  - 新增静态三层 CSS 弥散背景层（`.atmo-canvas`，带 `oklab` 渐进插值回退，零 `filter: blur()` 与 `backdrop-filter`）：深色采用「东方暮色（Kyoto Dusk）」暗夜弥散，浅色采用「银盐胶片（Silver Gelatin）」中性纸白过渡，OLED 纯黑保留真黑底与边缘东方暮色微光；弹窗开启时同步隐藏底层画布与字幕消除 overdraw。
- **全量界面文案精简**：
  - `app/index.html`、`app/app.js`、`app/content.js`：统一精简主界面、极简舞台、菜单、设置、首页编辑/排序、网络与 VPN、天气、输入源标签、内容来源及 Toast 提示文案，去除冗余操作提示与占位符简介（保留 TMDB 必选署名）。

## 1.8.0 — 2026-12-25

- **内置 64 位 Mihomo VPN 集成（零独立 WebApp / 零额外 Node 进程）**：
  - `service/vpn-manager.js` & `service/vpn-launch.py`：直接并入现有 `com.gathin.tvhome.service`，使用官方 64 位静态 `mihomo-linux-arm64`（`v1.19.36`，按 `service/native/MIHOMO-SOURCE-LOCK.txt` 双重 SHA256 锁定并独立部署至 `/media/developer/tvhome-vpn/bin/mihomo`，不打包进 IPK）。通过 `tun.file-descriptor: 3` + 零常驻 Python `execvpe` 绕过 LG webOS 6.12 内核缺失策略路由（`ip rule`）限制，显式 `tun.inet6-address: []` 与 `mtu: 1280` 对齐 `WARP-AWG`，支持原子路由事务/崩溃自愈回滚、内核 `inotify` 零轮询 `resolv.conf` 守护、休眠唤醒联动重连与 Unix Socket 毫秒级热切节点/延迟测速。
  - `service/app-catalog.js`、`service/public-content.js`、`service/resume-state.js`、`service/service.js`：内置 VPN 就绪时无缝接管 `vpnStatus`/`vpnSetAutostart` 并新增 `vpnToggle`/`vpnSwitchNode`/`vpnDelay`/`vpnReload`；海报抓取优先复用内置 `127.0.0.1:10801` SOCKS5 入站；未部署内置核心时保持对 Alcyone 的向后兼容回退。
  - `app/device.js` & `app/app.js`：左下角「网络连接」升级为桌面内原生「网络与 VPN」弹窗（开关、节点热切 `WARP-AWG`/`CF-MEDIA`/`DIRECT`、延迟测速、开机自启、状态与内存展示、LG 系统网络设置入口），零模糊、零内联几何样式。
  - `tools/setup-vpn.py`：支持笔记本一键校验部署 Mihomo 二进制并从 `edge-routing` 推送精简 TV 配置（远端 `mihomo -t` 校验后原子覆盖并热重载，电视不存订阅 URL）。
  - `tests/test-vpn-manager.cjs`：补充路由事务、FD 启动、热切、测速、崩溃恢复与 `app-catalog` 委派单元测试。

## 1.7.4 — 2026-12-14

- **新增 Spotify 全球热门 3×2 OLED 专辑墙，并修复 YouTube 长期停留在 NASA 固定直播封面的问题**：
  - `service/public-content.js`：接入 Deezer 公开全球热门专辑榜（`api.deezer.com/chart/0/albums`，免登录零密钥、`500×500` 高清正方形封面，6 张合计仅约 6 MB 显存），注册至 `spotify-beehive`；同时将 YouTube 数据源由单一 NASA 频道（前排常年被 24/7 国际空间站直播占满）升级为 6 个高频精选频道（MKBHD / Linus Tech Tips / Veritasium / Kurzgesagt / Netflix / National Geographic）并行拉取并按最新发布时间错峰排序、自动过滤长驻直播。
  - `app/index.html`、`app/poster.css`、`app/app.js`、`app/content.js`：新增 `.album-wall` 3×2 六宫格高清专辑墙（纯 CSS 静态 Spotify 翡翠绿径向微光晕、零模糊、每 10 秒轮流高亮主推专辑与歌手信息，断网自动回落至 OLED 品牌舞台）。

## 1.7.3 — 2026-12-14

- **精简界面：移除独立的「探索热门」入口与影院大厅视图**：
  - `app/index.html`、`app/app.js`、`app/poster.css`：移除右上角「探索」按钮、菜单栏「探索热门」项、全屏 `#cinemaView` 视图及未使用的 `app/trending.css` 与 10 槽 `cinemaMediaPool`，进一步降低 DOM 节点与内存占用；右上角焦点导航收敛为「天气 ↔ 主题切换」两项。
  - 完整保留 `service/public-content.js` 与 `app/content.js` 中的 TMDB 热门电影数据链路，供首页 `Kodi` / `PlxNative` 剧照轮播继续复用。

## 1.7.2 — 2026-12-14

- **根治滑动至 Kodi 时偶发卡顿（TMDB 4K 巨图显存上传尖峰与 `.cover` 图层重建）**：
  - `service/tmdb.js` & `service/plex.js`：将剧照拉取优先级从 4K `original`（实测 `3840×2160`、`1.8 MB` JPEG / 解码后 `31 MB` RGBA 原始显存）调整为 `w1280`（`1280×720`、`~150 KB` / `3.5 MB` 显存，单图显存开销下降 **9×**），同步将局域网 Plex 转码剧照尺寸调整为 `1280×720`。
  - `app/poster.css` & `app/app.js`：移除 `.scene[data-stage="ambient"] .cover` 上的 `visibility: hidden`（改为纯 `opacity: 0` 保持 GPU 合成层常驻不销毁），并将 `delete scene.dataset.stage` 推迟至离屏 `loadMedia()` 解码完成后的 `requestAnimationFrame` 内，彻底消除从「电脑 HDMI 4」滑向「Kodi」时的图层重建与同步上传掉帧。

## 1.7.1 — 2026-12-14

- **VPN 开机/唤醒自动连接开关与快速滑动防卡顿优化**：
  - `service/app-catalog.js` & `app/device.js` & `app/app.js`：`vpnStatus` 同步返回 Alcyone 的 `autostart` 状态；新增 `vpnSetAutostart` 接口并在桌面「设置 → 系统」提供「开机自动连接 VPN（开启/关闭）」开关，直接联动 Alcyone 原生开机 `init.d` 与休眠唤醒自动重连守护（不读取任何节点或凭据）。
  - `app/app.js` & `app/poster.css`：针对电视低内存与遥控器连按间隔（~160ms）引发的偶发掉帧，将封面防抖阈值由 `120ms` 提升至 `240ms`、离屏预加载恢复延迟分离至 `650ms`，并对 `renderAmbientStage()` 增加脏键跳过与 `.ambient-stage` `contain: layout style paint` 图层隔离，避免快速上下滑动期间误触发 1080p 图像解码与 DOM 重建。

## 1.7.0 — 2026-12-14

- **桌面默认空态与影音剧照三合一升级（A + B + C 无缝递进降级）**：
  - **方案 A（OLED 极简专属舞台）**：`app/index.html`、`app/poster.css` 与 `app/app.js` 新增 `.ambient-stage`（纯 CSS 静态径向品牌光晕 + 专属徽标/标题/状态胶囊，零高斯模糊、零几何内联样式），选中「电脑 HDMI 4 / Homebrew / Spotify / Apps / 桌面」等无片单应用时彻底告别突兀的风景壁纸；外观设置新增「极简舞台」背景项（`service/app-state.js` 同步兼容 `ambient` 状态），OLED 主题下开箱自动生效。
  - **方案 B（TMDB 影院剧照复用）**：焦点停在 `Kodi` / `PlxNative` / `Plyn` 时，默认自动轮播后台已缓存的 TMDB 本周热门电影 1080p 剧照（零新增请求、零额外显存）。
  - **方案 C（Windows 局域网 Plex 私人片库直连）**：新增 `service/plex.js`、`tools/configure-plex.py` 并接入 `service/public-content.js`——支持通过局域网私密配置（`/var/lib/lg-c5-home/plex.json`，0600 权限，Token 仅经 `X-Plex-Token` 请求头发送、绝不泄露或入库）拉取 Windows Plex 的「继续观看 / 最近添加」1080p 剧照；电脑离线时自动降级回方案 B → 方案 A。
  - 新增 `tests/test-plex-and-stage.cjs` 验证局域网安全校验、剧照缓存不泄露 Token 与零模糊规范。

## 1.6.2 — 2026-12-14

- **修复「编辑桌面」应用列表不全、弹窗无法滚动与已卸载应用残留问题**：
  - `service/app-catalog.js`：`listApps` 同时查询 `luna://com.webos.applicationManager/listLaunchPoints` 与 `luna://com.webos.applicationManager/listApps` 并做交叉校验——自动剔除已卸载或 `type: "stub"` 的预装流媒体占位卡片（如已卸载的 Apple TV / Netflix / Prime Video），同时补全 `listLaunchPoints` 遗漏的可见已安装第三方/自制应用（如 Kodi），并支持结合 `folderPath` 解析相对图标路径。
  - `app/app.js`：修正 `keepPanelFocusVisible()` 滚动目标为实际溢出的 `.dialog` 容器（`panel.scrollTop`）并在打开弹窗时重置滚动位置，解决应用较多时遥控器下翻看不到后续应用的问题；从设置/菜单/快捷键进入「编辑桌面」时自动刷新应用列表；刷新成功后自动清理 `state.apps` 中已卸载的残留应用 ID，并不再在「编辑桌面」和「调整首页顺序」中重新塞入已卸载条目。
  - `tests/test-app-catalog.cjs`：新增已卸载占位剔除、第三方已安装应用补全及前端弹窗滚动/清理回归测试。

## 1.6.1 — 2026-12-13

- **后端 I/O、缓存与增量 IPC 重构（消除后台整机资源争抢）**：
  - `service/app-catalog.js`：引入有界图标缓存（60s stat TTL，手动刷新时绕过）与 `fs.promises` 异步读盘，避免阻塞事件循环与 400ms Home 租约；新增基于 SHA-1 `catalogHash` 的 `ifNoneMatch` 增量协商，未变更时仅返回 ~107 字节 `unchanged: true`（实机 IPC 载荷由 `59,830 B` 缩减 **559×**）；`vpnStatus` 新增 10s 结果缓存与并发请求合并。
  - `service/tmdb.js` & `service/public-content.js`：模块加载期预建 `O(1)` 平台索引，配置文件按 `stat` 缓存并整批复用，消除每轮 50× 同步读盘与 NFKC 正则扫描（本地 50 应用解析由 `0.6942 ms` 降至 `0.0167 ms`，提速 **41.6×**）；`publicContent` 引入单调 `revision` 支持 `ifRevision` 增量返回，并对未变更应用清单在 `syncApps` 中 `O(1)` 短路。
  - `service/service.js`：日志写入由同步 `appendFileSync` 改为异步缓冲并设置 256 KB 轮转上限（防止 `/tmp` tmpfs 无限增长）；按 `/sys/class/input/*/device/capabilities/ev` 过滤非 `EV_KEY` 设备，减少 50ms 轮询下的无效 `EAGAIN` 异常分配。
  - `app/content.js` & `app/weather.js`：前端仅在内容真实变更时通知订阅者（消除 60s/4s 轮询触发探索大厅重建 DOM）；天气新增 15 分钟 TTL 缓存与经纬度复用，消除每次返回桌面的重复外部请求；移除 20s 后台 VPN 定时器，改为菜单打开及恢复节流时按需查询。
- **前端显存池闭环与 GPU Overdraw / Filter 清理**：
  - `app/pool.js`：升级为 `Map` 支撑的 `O(1)` LRU 池并新增并发合并 `decode(url)`，队列去重改为 `O(1)` 哈希表与游标出队。
  - `app/app.js`：修复 `finishFade()` 将显存池截断为仅 `[frontImage]` 导致邻近预加载命中率归零的缺陷，改为保留当前与邻近项 `[-1, +1, +2]`（仅在 `document.hidden` 后台挂起时收缩至单图，释放其他应用可用显存）；`loadMedia()` 与 `setCinemaBackdrop()` 统一经显存池离屏 `decode()` 后再淡入，横版 `hero` 模式下移除隐藏 `card` 的重复图片绑定，探索大厅补齐 `cinemaRequestId` 竞态取消与关闭释放。
  - `app/poster.css` & `app/trending.css`：禁用继承自 `style.css` 的隐形 1080p `.scene:before` 背景层；探索大厅开启时通过 `data-cinema-open="true"` 隐藏底层主页消除双重 1080p Overdraw；移除 `.cinema-bg` 全屏 CSS `filter` 与 `scale(1.02)`、移除 `.row` / 顶栏 / `.cinema-card` 冗余 `will-change` 与 `translateZ(0)`，并修复 `trending.css` 样式块括号错误。
- **主线程 O(1) 焦点、时钟脏检查与弹窗原地增量更新**：
  - `app/app.js`：建立 `O(1)` `catalogMap` 索引并缓存静态 DOM 引用；主列表与探索大厅切换改为 `O(1)` 脏节点增量切换并统一使用 `translate3d`；10s `clock()` / `appearance()` 增加脏检查实现空转 0 DOM 写入；全部列表使用 `DocumentFragment` 挂载；编辑桌面勾选、顺序上下移动、设置切换与输入源标签循环全部改为原地增量 DOM 更新；`moveFocus()` 合并为单次批量 `getBoundingClientRect()` 读取。
  - `tests/test-perf-optimization.cjs`：新增 5 组性能与回归测试，全套 14 组测试套件（71 项测试）全部通过。

## 1.6.0 — 2026-12-02

- **架构重构为 Route A（`helper-home` + `lginput2` 原生拦截），彻底适配 webOS 26**：
  - 废除 `system-home` 延迟 bind-mount 覆盖 `/usr/palm/applications/com.webos.app.home` 的分裂机制（移除 `service/as-home.sh` 及 `40-gathin-as-home` / `41-gathin-screensaver` 开机覆盖挂载），消除 `sam` 缓存与磁盘类型不一致导致的 `preload-manager` 死循环重启、`load average` 飙升及 `Prepare Active Standby` 关机卡死风险。
  - 统一启用 `service/native-home.js` + `/home/root/.config/lginputhook/keybinds.json`（`773: timed_ignore`），为 `lginput2` 注入增加开机就绪重试；短按 HOME 零闪回打开 `com.gathin.tvhome`，长按 HOME 阻断 `surface-manager` 误触发 webOS 26 `screenzoom` 放大窗口并正常呼出原厂 `com.webos.app.home`。
  - 精简 `service/service.js`、`service/return-origin.js`、`service/resume-state.js`、`tools/install.py` 与 `tools/desktop_mode.py`，移除 `isSystemHome()` 竞态抢跑分支与 HDMI 下短按 Back 劫持。
  - 调整 `service/optimize.sh`，移除对 `alwaysready.service` 的停用，保留 `com.webos.app.home` 原生预加载。

## 1.5.13 — 2026-11-08

- 彻底根除长按 HOME 键黑屏死锁与按键失灵：在系统 Home 挂载模式下，对 HOME 键增加 500ms 抢占式桌面拉起机制，在 LSM 合成器触发原生最近任务之前完成接管，彻底杜绝调用已被遮蔽的 Flutter 原厂桌面导致黑屏与焦点假死；在 `as-home.sh` 中强制从 `keybinds.json` 中移除 773 键的 `timed_ignore`，杜绝历史残留配置引发的事件穿透；消除前台卡死引发遥控器关机键无响应问题。

## 1.5.12 — 2026-11-08

- 彻底修复开机抢切桌面与下电持久化状态污染：在 `service/resume-state.js` 中接入 `tvpower/getPowerState` 实时订阅，消除 1 秒轮询延迟导致的下电瞬态撕裂；在输入源为物理 HDMI 时严格拦截系统下电/信号中断触发的 `com.webos.app.home` 兜底回退事件，仅响应用户显式按键导航；移除 `as-home.sh` 与 `screensaver-as-system.sh` 中的开机 `pkill -9` 强杀逻辑，避免 SAM 误判崩溃并重拉桌面；移除屏保退出事件向服务硬编码派发的 `open` 唤起，确保 HDMI 信号无缝保持。

## 1.5.11 — 2026-11-06

- 彻底根除开机 30 秒自动抢切桌面缺陷：排查确认系统启动约 38 秒时，Homebrew Channel 触发的 `as-home.sh` 与 `screensaver-as-system.sh` 重启了 `sam`（系统应用管理器）。`sam` 重启导致正在运行的电脑 HDMI 4 会话丢失，`bootd` 因前台变为空而自动重拉 `com.webos.app.home`。现移除自启挂载脚本中的 `systemctl restart sam`，由于 `appinfo.json` 具备 `checkUpdateOnLaunch: true`，bind mount 无需重启 SAM 即可正常由 WebAppMgr 接管，开机电脑信号彻底不受干扰。

## 1.5.10 — 2026-11-06

- 修复电脑输入源关机开机自动抢切桌面缺陷：修正 `service/resume-state.js` 中下电瞬时空应用 ID（`""`）及屏保误被判定为桌面（`com.webos.app.home`）的缺陷，确保 HDMI 电脑关机开机后稳定保持在电脑输入源，不再异常跳转桌面。
- 排除应用列表混入 VPN 干扰：在 `service/app-catalog.js` 与前端中过滤 Alcyone VPN 包名，统一收敛至左下角菜单“网络连接”专属卡片，彻底避免媒体海报列表和全部应用列表出现 VPN 图标及连线后列表瞬时变动问题。
- 恢复探索大厅（Trending）抽屉菜单双向入口：在左下角菜单中恢复“探索热门”按钮（`action: trending`），与屏幕右上角独立微件共同形成双通道入口。

## 1.5.9 — 2026-10-29

- 挂载源持久化（消除 tmpfs 内存浪费）：将系统 Home 挂载源从 `/tmp` 内存文件系统迁移到闪存持久化目录 `/var/lib/lg-c5-home/system-home`，彻底消除桌面代码与资源对 tmpfs 物理内存的挤占。
- 后台预加载策略优化：新增 `service/optimize.sh`，通过 `com.webos.service.preloadmanager/setPreloadPolicy` 关闭 YouTube 与 LG Channels 的后台常驻预载策略，应用按需秒开，退出后不再霸占百兆物理内存。
- 安全级 Debloat 与广告压制：安全停止 `service-logger`、`ai-inference-manager`、`alwaysready` 等 8 个无用后台守护进程；关闭系统级推广横幅、屏保广告与智能提示设置，开启限制广告跟踪（LMT）。
- 严格安全红线与一键回滚：严格保留 `com.webos.service.sdx` 与 `ss.gateway`，确保系统齿轮设置与局域网投屏绝对不受影响；在 `tools/desktop_mode.py off` 时支持一键恢复预载和启动项。
- 引导钩子注册：开机自启自动注册 `42-gathin-optimize` 引导钩子，保持系统各优化项的幂等自愈。

## 1.5.8 — 2026-10-25

- 引入有界 LRU 图片显存池（`app/pool.js`）：提供通用 `ImagePool` 机制，替代原有无界累积的 `preloads` 字典；主页封面限制容量为 8，探索大厅限制容量为 10；超出容量时主动淘汰最久未使用项并执行 `src = ''` 解除 GPU 纹理引用，并在切项淡出完成与唤醒恢复时主动释放非视口纹理。
- 引入串行异步预加载队列（`PreloadQueue`）：单任务排队执行 `img.decode()`，避免进入探索大厅时并发发起 12 张图片的密集解码；支持在遥控器操作切项时自动挂起（pause），静止后恢复执行（resume）。
- 精简探索热门（Trending）大厅海报动效：彻底移除海报卡片的 `scale(1.12)` 与 `translateY(-10px)` 浮动缩放动效，改用 2px 高对比度实心白框与不透明度作为焦点标识。
- 修复海报焦点移开后无法缩小的缺陷：移除 GSAP 在入场与切页时写入卡片元素的内联 `scale(1.05)` 样式，将焦点样式完全收敛至 CSS 单一数据源。
- 消除卡片大阴影过渡重绘：剔除卡片 50px 软阴影动画，消除嵌入式 GPU 针对模糊阴影的每帧重绘。
- 提升货架平移流畅度与防抖性能：将海报切换与背景刷新防抖由 110ms 提高至 200ms，轨道滑动时间缩短至 160ms，解决横向快速浏览时的掉帧与解码拥塞。

## 1.5.7 — 2026-10-24

- 新增内核内存闲置守护与一键清理（`service/ram-manager.js`）：以 root 权限执行 `sync && echo 3 > /proc/sys/vm/drop_caches` 与 `compact_memory`。实机单次回收可释放 140+ MiB 物理缓存。
- 智能闲置静默回收：连续 5 分钟无遥控器输入且前台为桌面或屏保时自动静默清理（冷却时间 15 分钟）；观影或 HDMI 模式下自动避让。
- 菜单栏集成“清理内存”：抽屉菜单新增“清理内存”按钮，点击后通过 Luna 总线执行回收，并以 Toast 提示当前可用内存与净释放量。

## 1.5.6 — 2026-10-24

- 调整探索大厅入口至右上角顶栏独立微件（`trendingBtn`），移出左下角抽屉菜单，主菜单按右键直达。
- 探索大厅动画降负：剔除全屏 1080p 背景实时 scale 补间与文字阶梯动画，剔除卡片模糊滤镜，保持满帧滑动。

## 1.5.5 — 2026-10-24

- 剥离海报实时高斯模糊：移除 `poster.css` 中竖版海报的 `filter: blur(28px)` 与 `transform: scale(1.08)`，改用静态预调暗层（`brightness(0.28)`），彻底解决连续向下滚动触发竖版封面时的掉帧卡顿。
- 消除内容弹窗 Overdraw：弹窗打开时给底层海报层标记 `visibility: hidden`，停止背景渲染管线并避免双重半透明合成；移除 `sources.css` 中 `@keyframes source-pulse` 缩放变换与小圆点阴影模糊。
- 优化封面异步预加载：移除每次光标移动全量触发的大图并发解码，改为停止滚动 800ms 后仅对邻近 2–3 项按需后台预加载。
- 新增量化基准工具 `tools/profile.py`：远程读取并输出电视的物理可用内存（`MemAvailable`）、桌面 PSS 占用、运行中应用列表、预加载策略以及 ACR/推广设置。
- 新增系统级可逆瘦身工具 `tools/debloat.py`：支持 `status`、`plan`、`apply`、`restore`。停用 `lgchannels` 和内置浏览器驻留预加载，关闭 `livePlus`（ACR 屏幕指纹识别）与主页推广；通过 `/var/lib/webosbrew/init.d/50-debloat` 实现开机持久化与出厂无损复原。
- 前端集成性能测试探针 `app/benchmark.js`：提供滑动性能自动化测试函数 `window.runScrollBenchmark()`，精确测量总帧数、平均 FPS、1% Low FPS、慢帧数与最长单帧耗时。

## 1.5.4 — 2026-10-23

- 彻底修复应用退出黑屏问题：移除对系统 `lastInputApp` 的篡改，恢复合法物理输入源状态；移除系统 Home appinfo 中的 `class.hidden`；系统 Home 模式下恢复前台退出接管与断线自动重连，正确处理 OLED 电视无信号时的 `Screen Saver` 状态。
- 修复遥控器短按 HOME 键响应：在应用、HDMI 或黑屏前台短按 HOME 均能稳定秒级唤起中文海报桌面；保留 HDMI 输入下的短按返回桌面。
- 消除前台与屏保死锁：解除系统 Home 模式下短按 HOME 键因前台报告 `com.webos.app.home` 而被直接忽略的死锁；长按返回键（> 650ms）作为紧急逃生通道，在前台黑屏、卡死或屏保下强行拉回桌面；屏保页不再吞噬按键事件，支持关闭超时重试。
- 动态海报自动轮播：当光标停留在多作品应用（如哔哩哔哩、Apple TV 等）上时，每 10 秒自动平滑淡入切换到下一部热门作品，标题与简介同步联动；光标移动立即响应并重置轮播。
- 优化左侧菜单快速滚动性能：引入 120ms 海报切换防抖，快速连按时列表 0 延迟极速响应；移除主线程强制 Layout Reflow（`offsetWidth`）；缓存 DOM 列表节点；将轨道平移时间缩短为 200ms 并优化复合图层。
- 重构“内容来源”面板（Impeccable 设计规范）：顶部来源数量统计徽章与带加载动效的刷新按钮，中部按卡片账本展示各来源图标、名称、详情、实时状态指示灯（Live/Cached/Error）与更新时间，底部集中第三方合规署名区。

## 1.5.3 — 2026-10-23

- 屏保改为系统级替换：独立纯黑浮动时钟页 bind mount 覆盖 LG `com.webos.app.screensaver`，不再使用会被原厂屏保盖住的 launcher 内覆盖层。
- 屏保页支持任意按键退出；服务增加受限的 `closeApp` 方法，屏保页通过它关闭自身。
- 新增 `screensaver_mode.py off/on`，可单独恢复或重新启用原厂屏保；`desktop_mode.py off` 同时恢复原厂 Home 和屏保。
- 安装器在升级前关闭正在运行的屏保，安装后重新挂载并注册 `41-gathin-screensaver` 启动钩子。
- 内容服务读取 Alcyone 的本地 loopback SOCKS 端口，对 YouTube（含 `ytimg.com` 缩略图）、Netflix、TMDB 使用代理；B 站和 Apple TV 仍直连，代理不可用时保留旧封面。
- 保留 OLED 纯黑主题、HDMI 输入源标签和公开封面刷新；受限网络下失败时保留上次封面，并在内容来源面板显示状态。

## 1.5.2 — 2026-10-23

- 新增 OLED 安全待机屏保：无操作 3 分钟后纯黑浮动时钟，约每 25 秒位移，任意按键退出。
- 新增 HDMI 1–4 输入源标签：默认、电脑、PS5、PS4、Xbox、Switch、媒体中心；首页电脑入口和输入源面板同步显示。
- 新增 Pure OLED Black 主题，使用纯黑背景、深色面板和低亮度文字。
- 状态服务增加 `devices` 与 `oled` 校验；普通应用和系统 Home 副本共享 HDMI 标签和主题。
- 设置面板增加“输入源标签”和第四个主题选项。
- 参考 FreeMyTV (MIT) 的屏保、HDMI 标签和纯黑主题功能设计，按 D13 布局、中文 UI 和本仓库状态服务重写。

## 1.5.1 — 2026-10-23

- 公开封面服务增加服务端定时刷新：每 5 分钟检查，公开来源缓存 15 分钟，TMDB 片库缓存 30 分钟；桌面仍每 60 秒读取结果，手动刷新保留。
- 明亮主题左侧从偏白绿纸改为冷岩 `#D8DDE0`，同步降低顶部时钟/标题卡片、菜单和设置面板的纸面亮度。
- 冷岩浅色与自动封面都保持现有 1920×1080 图形层和 4K 放大限制。

## 1.5.0 — 2026-10-23

- 将桌面 bind mount 成 LG 原厂 Home 的 appid，应用退出、短按 Home 和开机直接进入自定义桌面，不再先闪 LG 原厂首页。
- 新增共享桌面状态服务；普通应用先把自己的 localStorage 同步给电视端状态文件，系统 Home 副本读取同一份首页应用、顺序、主题和背景。
- 新增长按返回约 0.7 秒回到桌面；短按返回仍完全交给应用内导航。
- 新增系统 Home 的挂载、卸载和恢复路径；`desktop_mode.py off` 卸载挂载并恢复原厂 Home，`on` 重新启用。
- 系统 Home 副本与普通应用都允许调用内容、VPN 和状态服务；内容图片通过共享缓存目录读取。
- 安装脚本改为先同步状态，再挂载系统 Home；不再启用旧的 Home 辅助接管。
- 保留 1920×1080 图形层、公开封面源、缓存刷新和 4K 放大限制说明。

## 1.4.1 — 2026-10-23

- 首页改为左侧竖排应用列表，聚焦应用显示动态封面；横向封面全幅、竖向封面在右侧以约 80% 高度显示。
- 封面使用双图层交叉淡入，不横向滑动，快速切换不堆叠；右下角显示标题和一行描述。
- 浅色、深色和自动主题；浅色下时钟和标题信息区使用半透明纸面。
- 菜单保留全部应用、输入源、网络连接和设置；设置重排为外观、桌面、系统三组，操作改为全宽行，统一图标、说明、焦点和选中态。
- 保留首页应用管理、排序、内容来源、VPN 状态和 LG 系统设置。
- 封面源优先高分辨率：YouTube `maxresdefault`、Apple TMDB 原图/1960 `video_show_home_large_2x`、TMDB 目录 `original`。
- 补充内容缓存刷新说明和 4K 图形层放大限制；更新中英文 README 与安装版本。

## 1.3.0 — 2026-10-22

- 为 Prime Video、Disney+、HBO Max 增加共用 TMDB 片库适配器，按平台、地区与订阅类型筛选。
- 地区默认美国，标题优先中文；电影和剧集使用不同 ID，缺少横向封面、未来上映和成人内容不进入片单。
- 平台信息由电视服务返回，前端动态挂载新识别的磁贴，不再维护四个平台白名单。
- 凭据保存到电视私有配置，缺失时保留品牌图标，不请求 TMDB；配置变化后自动重读。
- 保留四个已有公开来源，新增 TMDB 与 JustWatch 来源署名。

## 1.2.0 — 2026-10-22

- 常用应用取消六个上限，改为双行连续横向滚动，卡片尺寸不随尾部数量拉伸。
- 从图标提取主色，为自动明暗主题生成两套柔和底色及文字色，失败时使用声明色或中性色。
- 接入四路公开内容与翻转磁贴；电视端独立更新和缓存图片，不要求电脑常开。
- 设置固定标题，将来源状态分离，移除正式界面中的原型说明。
- 保留现有主题、应用选择、Home 接管和界面恢复设置。

## 1.1.1 — 2026-10-21

- 移除应用磁贴、电脑卡片和底部工具入口的装饰箭头。
- 移除首页底部的按键说明，保留编辑和排序功能。

## 1.1.0 — 2026-10-21

- 磁贴首页区分常用输入源、最多六个常用应用和底部工具入口。
- 新增自动明暗主题、两张本地壁纸与纯色背景，修正浅色 YouTube 磁贴的边界。
- 首页应用支持增减、排序与持久保存，首次升级读取旧版隐藏和排序设置。
- 通过设备适配层打开真实应用和输入源，读取 Alcyone 连接状态；浏览器不模拟设备操作成功。
- 保留 Home 接管、界面恢复和应用返回来源模块。

## 1.0.9 — 2026-10-21

- 新增“管理应用”：遥控器切换图标显示或隐藏，不卸载应用。
- root 助手提供已安装应用与本地图标；桌面打开时自动刷新，也支持手动刷新。
- 保留已保存的排序和隐藏选择；应用读取失败时继续使用原有列表，全部隐藏时保留管理入口。
- LG C5 实机验证刷新、隐藏、重开后保留选择和恢复显示；没有开关机。

## 1.0.8 — 2026-10-21

- 记录从新桌面进入应用的来源，退出应用后回新桌面；从原厂首页进入的应用保持原行为。
- 主动长按 Home、休眠、输入源切换与无关应用切换取消来源记录，超时回调不会触发返回。
- 哔哩哔哩两个入口各做一次遥控退出验证并通过；其他应用尚未实机验证。

## 1.0.7 — 2026-10-21

- 给界面恢复操作添加期限与回调所有权，忽略超时或休眠前的迟到回复。
- 限制恢复与保存重试次数，区分内存状态和已持久化状态。
- 助手重启时回收确认失效的 UNIX socket，保留活跃监听者。
- 停用先落地，不再依赖助手状态查询成功。
- 公开源码整理新增文档、CI、参数化连接工具和依赖校验。工具参数化部分未重新部署到电视。

## 1.0.6

- 桌面重新显示时清理遗留的确认键状态，修复输入源切回后设置按钮偶尔无响应。

## 1.0.4

- 记住关机前的新桌面或 HDMI，不再无条件在唤醒时打开桌面。

## 1.0.1–1.0.3

- 修正中文与日期，加入原厂首页入口和桌面空闲变暗。
- 将 Home 接管移到电视端，加入原生租约与长短按处理。
