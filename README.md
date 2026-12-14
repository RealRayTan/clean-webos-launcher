# LG webOS 极简海报中文桌面

> 为已 root 的 LG webOS 电视打造的沉浸式海报桌面。告别原厂首页广告与卡顿，以输入层无感接管取代脆弱的系统目录覆盖，保持原厂主页、HDMI 与开关机链路稳定可靠。

**简体中文** | [English](README.en.md)

当前实机与源码版本：**v1.6.1**。适用平台：LG webOS 24 / 25 / 26（已实机验证：LG OLED42C5XCA，webOS 26 / Rockhopper 11.2.0）。

---

## 为什么选择本桌面？

LG 原厂 webOS 首页存在开机商业广告、滚动推荐横幅与后台遥测。本项目通过 **Route A（`helper-home` + `lginput2` 原生输入层拦截）** 将实体遥控器 HOME 键与后台桌面调度独立接管：桌面直接运行在电视端 Linux 系统上，不需要外部电视盒子，也不需要电脑常开。

| 体验维度 | LG 原厂 webOS 首页 | 本项目海报桌面 (v1.6.1) |
|---|---|---|
| **启动与唤起** | 强制等待商业卡片与推荐流加载 | 短按 HOME 在 `lginput2` 层直接拦截唤起，零广告、无原厂闪回 |
| **原厂桌面共存** | 覆盖系统目录易引发 `sam` / `preload-manager` 冲突 | **长按 HOME（≥ 650ms）直达原厂首页**，且阻断 webOS 26 放大窗口误触 |
| **应用退出** | 停留在原厂主页 | 从自建桌面启动的内容应用退出后自动回到自建桌面 |
| **系统减负** | 开机常驻 YouTube / LG 频道预加载与遥测 | 停用冗余后台预加载与广告推广，内置内核缓存一键与闲置清理 |
| **OLED 视觉** | 杂乱高亮度色块与全屏浅色底色 | Pure OLED 纯黑底色，像素级完全关闭 |
| **多设备联动** | 易受开机重拉影响丢掉输入源 | 待机唤醒严格保留电脑 / 游戏机物理 HDMI 输入源与设备标签 |
| **固件安全性** | 不修改系统分区、不替换 `com.webos.app.home` | **零系统目录覆盖**，助手异常退出 400ms 自动放行原生按键，一键还原 |

---

## 核心特性

### 1. 原生输入层接管与安全共存 (Route A / `helper-home`)
- **`lginput2` 层拦截**：通过 `service/native-home.js`（`ezinject` + `libinputhookpp.so` + 400ms 租约）直接拦截遥控器 HOME 键（`773`）：短按零闪回打开 `com.gathin.tvhome`；长按经由 Luna 打开原厂 `com.webos.app.home`，并阻断长按事件穿透到底层合成器（避免 webOS 26 触发 `screenzoom` 放大窗口）。
- **不覆盖原厂系统 Home**：不向 `/usr/palm/applications/com.webos.app.home` 执行 bind mount，不重启或强杀 `sam`，从根本上杜绝 `sam` 状态分裂与 `preload-manager` 死循环。
- **断线自适应兜底**：若桌面后台助手退出，400ms 租约自动失效，`lginput2` 立即恢复原厂按键直通，遥控器永不失灵；第三方应用卡死时可长按返回（`> 650ms`）强制回到桌面。

### 2. 沉浸式海报流与影视雷达 (Cinema Posters)
- **多平台动态海报**：实时拉取哔哩哔哩热门、YouTube NASA、Netflix 周榜、Apple TV 精选与 TMDB（Prime Video / Disney+ / Max）公开片库封面。
- **平滑轮播机制**：光标停留在多作品应用时每 10 秒自动交叉淡入切换下一部作品，标题与简介同步联动。
- **探索大厅 (Trending Radar)**：顶栏一键直达全屏探索大厅，提供电影与剧集周榜精选、原名、年代、TMDB 评分与剧情简介。
- **网络自愈与代理直通**：自动读取电视端 Alcyone 本地 SOCKS5 端口，针对受限海报域名独立走代理，国内公开源直连，失败自动保留缓存。

### 3. 低功耗电视前端管线与零干扰后台 (v1.6.1 Engine)
- **O(1) 有界 LRU 显存池 (`app/pool.js`)**：基于 `Map` 的有界显存池（主页 8 张、探索大厅 10 张）与并发合并离屏 `decode()`；前台保留当前与邻近封面，切入其他应用（`document.hidden`）时自动收缩释放纹理，横版海报避免重复解码隐藏图层。
- **增量 IPC 与后台降噪**：`listApps`（`ifNoneMatch` ETag）与 `publicContent`（`ifRevision`）支持未变更增量短路（真机 `listApps` 载荷由 `59.8 KB` 降至 `107 B`）；取消 20s 后台 VPN 进程派生、过滤非按键 evdev 轮询、日志异步限额写入、天气 15 分钟缓存，实测前端 + 后台服务总 PSS 仅 **62.3 MiB**（48.7 + 13.6 MiB），显著降低对其他前台应用的硬件争抢。
- **零隐形 Overdraw 与原地增量 DOM**：剔除隐形 1080p `.scene:before` 背景、探索大厅全屏滤镜与冗余 `will-change` 图层；列表与大厅采用 `O(1)` 脏焦点更新与 `translate3d` 硬件合成，时钟与主题轮询零无效 DOM 写入，设置与排序弹窗采用原地增量更新。

### 4. 系统减负与内核清理 (Debloat & RAM Manager)
- **后台常驻预载切断**：停用 YouTube（`youtube.leanback.v4`）与 LG 频道（`com.webos.app.lgchannels`）后台静默预加载（保留原厂 `com.webos.app.home` 正常预加载）。
- **遥测与推广压制**：停用非必要遥测守护进程并关闭主页推广、屏保广告、AI Nudge 与广告追踪，严格保留 `sdx`（设置菜单）、`ss.gateway`（投屏发现）、`connman` 与 `alwaysready`（待机电源）。
- **内核内存一键与闲置清理**：菜单集成“清理内存”，调用 root 权限释放 Linux 内核 PageCache 缓存；闲置 5 分钟在桌面或屏保下自动静默回收，观影与 HDMI 游戏自动避让。

### 5. OLED 主题与实时天气
- **四套主题与动态冷岩**：支持自动、深色、冷岩浅色与 Pure OLED 纯黑。
- **实时天气与日出日落**：本地气象数据驱动，支持根据日出日落时间自动切换深浅主题。
- **零目录覆盖保留原厂屏保**：彻底遵循 Route A 零系统目录挂载原则，保留原厂 `com.webos.app.screensaver`（含 3 分钟 OLED 防烧屏保护），不再通过 bind mount 覆写屏保目录。

---

## 界面展示

| LG 原厂首页 (臃肿横幅) | 项目中文桌面 (冷岩浅色) |
|---|---|
| [![LG 原厂首页](docs/images/lg-home.png)](docs/images/lg-home.png) | [![中文桌面](docs/images/poster-home-1.5.3.png)](docs/images/poster-home-1.5.3.png) |

---

## 快速上手

### 前置要求
1. 电视已完成 root，并安装好 **Homebrew Channel**。
2. 开启 Homebrew Channel 设置中的 **SSH 服务**（默认端口 22，建议配置公钥免密登录）。
3. 建议在电视端确认启用更新屏蔽（`touch /var/luna/preferences/webosbrew_block_updates`），避免固件静默 OTA 升级覆盖 root 环境。
4. 本机安装有 Python 3.12 与 Node.js 22。

### 安装步骤
1. 配置连接目标（环境变量优先，也支持 `~/.ssh/config` 中的 `Host lgtv` 别名）：
   ```sh
   export TV_HOST='192.168.x.x'
   export TV_SSH_KEY='/path/to/your/key'
   ```
2. 安装本地构建工具并准备原生二进制：
   ```sh
   npm install --global @webos-tools/cli
   python3 -m venv .venv
   .venv/bin/pip install -r requirements.txt
   python3 scripts/prepare_native.py /path/to/native-artifact
   ```
3. 构建安装包并一键推送到电视：
   ```sh
   bash scripts/build.sh
   .venv/bin/python tools/install.py
   ```
安装工具完成后电视无需重启，直接按遥控器 Home 键即可体验。

### 一键恢复与开关
- **停用自定义桌面接管（恢复纯原厂 HOME 键行为）**：
  ```sh
  .venv/bin/python tools/desktop_mode.py off
  ```
- **重新启用自定义桌面接管（`helper-home` + 原生 Hook）**：
  ```sh
  .venv/bin/python tools/desktop_mode.py on
  ```

---

## 遥控器与日常交互指南

| 遥控器操作 | 系统响应与动作 |
|---|---|
| **短按 Home 键** | 秒级打开海报桌面（无原厂闪回） |
| **长按 Home 键（≥ 650ms）** | 打开 LG 原厂系统桌面（不触发放大窗口） |
| **应用内短按返回** | 优先响应第三方应用自有返回逻辑；从本桌面进入的应用退出时自动回到本桌面 |
| **应用卡死或无法退出时** | **长按返回约 0.7 秒**强行回到海报桌面（逃生通道） |
| **关机后待机唤醒** | 关机前若为桌面则恢复桌面；若为 HDMI 则保留物理输入源 |
| **主菜单按向右键** | 顶栏直接进入“探索热门”全景影视大厅 |
| **菜单选择“清理内存”** | 手动执行 Linux 内核 PageCache 回收与内存碎片紧缩 |

---

## 本地开发与代码检查

本地检查在电脑本地运行，不需要连接电视设备：

```sh
node --test tests/*.cjs
python3 -m compileall -q tools scripts
bash -n scripts/build.sh service/autostart.sh service/optimize.sh
```

---

## 架构与深入文档

- [按键接管与系统恢复原理 (Architecture)](docs/architecture.md)
- [安装与部署详细操作 (Installation Guide)](docs/install.md)
- [原生依赖来源与严格哈希校验 (Native Checksums)](docs/native.md)
- [流媒体动态片库设置 (Streaming Catalog)](docs/streaming-catalog.md)
- [实机验证记录与硬件审计 (Verification Record)](docs/verification.md)
- [项目演进历史与复盘 (Project Evolution)](docs/project-record.md)
- [版本变更日志 (Changelog)](CHANGELOG.md)

---

## 上游与许可

前端起点来自 webos-vibehack，原生依赖为 inputhookpp 与 ezinject，其余项目为设计参考或独立应用。完整清单、许可与素材署名见[上游与致谢](docs/credits.md)。

新增代码与桌面改造采用 MIT 许可，上游版权声明保留在 [LICENSE](LICENSE) 和[原始许可文件](licenses/webos-vibehack-MIT.txt)。`app/fonts/` 下的字体遵循 SIL OFL 1.1；`inputhookpp` 与 `ezinject` 按各自许可发布。本项目与 LG 官方无关，root 属于用户自主行为。
