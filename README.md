# clean-webos-launcher

适用于已 Root LG webOS 24 / 25 / 26 电视的极简海报桌面（**v1.8.0**，LG OLED C5 / webOS 26 实机验证）：**零广告秒开、不改原厂系统文件、内置 64 位 Mihomo VPN，无需外接盒子或常开电脑。**

**简体中文** | [English](README.en.md) | [更新日志](CHANGELOG.md) | [安装排错](docs/install.md) | [架构设计](docs/architecture.md)

## 界面预览

| LG 原厂首页 | 极简海报桌面 |
|---|---|
| [![LG 原厂首页](docs/images/lg-home.png)](docs/images/lg-home.png) | [![极简海报桌面](docs/images/poster-home-1.5.3.png)](docs/images/poster-home-1.5.3.png) |

## 核心特性

- **原厂无损共存**：`lginput2` 输入层拦截主页键——短按秒进本桌面、长按打开 LG 原厂桌面，关机在电脑 / 主机 HDMI 时唤醒绝不抢画面，随时一行命令还原。
- **海报画廊与极简舞台**：聚焦自动展示 B 站 / YouTube / Netflix / Apple TV / TMDB / 局域网 Plex 实时海报与 Spotify 3×2 专辑墙，无片单应用自动落回 OLED 品牌舞台；内置自动 / 深色 / 浅色 / OLED 纯黑主题与本地日出日落天气。
- **内置 64 位 Mihomo VPN**：直接并入桌面后台服务（零独立 WebApp、单核心常驻约 **26 MiB** RSS），左下角「网络连接」弹窗内一键开关、毫秒热切节点、延迟测速与开机自动连接；配置由笔记本校验推送，电视不存订阅链接。
- **低内存电视优化**：有界显存池与 `w1280` 剧照、增量 IPC 同步、自动清理系统后台广告大户、闲置与一键释放缓存，保留原厂 3 分钟 OLED 防烧屏屏保。

## 遥控器操作

| 按键 | 行为 |
|---|---|
| **短按主页键 (Home)** | 秒进极简海报桌面 |
| **长按主页键（约 1 秒）** | 打开 LG 原厂首页（不误触系统放大镜） |
| **应用内短按返回** | 正常返回；从本桌面启动的应用退出后自动回桌面 |
| **长按返回键（约 0.7 秒）** | 应用卡死时强制退回桌面 |
| **左下角菜单** | 全部应用、输入源、清理内存、网络与 VPN 面板、设置 |

## 快速安装

前提：已 Root 并安装 **Homebrew Channel**（开启 SSH），建议屏蔽系统 OTA 更新（`touch /var/luna/preferences/webosbrew_block_updates`）；电脑装有 Node.js 22 与 Python 3.12（仅安装与推配置时使用）。

1. **配置电视连接**（或直接在 `~/.ssh/config` 配置 `Host lgtv`）：
   ```sh
   export TV_HOST='192.168.x.x'
   export TV_SSH_KEY='/path/to/your/key'
   ```
2. **首次准备打包环境与原生依赖**：
   ```sh
   npm install --global @webos-tools/cli
   python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
   python3 scripts/prepare_native.py /path/to/native-artifact
   ```
3. **打包并安装到电视**（无需重启，装完按主页键即生效）：
   ```sh
   bash scripts/build.sh
   .venv/bin/python tools/install.py
   ```
4. **（可选）部署内置 64 位 Mihomo VPN 与推送配置**：
   ```sh
   # 首次：校验下载官方 mihomo arm64 并生成/推送电视配置
   python3 tools/setup-vpn.py

   # 日常：仅更新配置并热重载（配合 edge-routing）
   python3 tools/setup-vpn.py --config-only
   ```
5. **随时切换 / 恢复原厂**：
   ```sh
   .venv/bin/python tools/desktop_mode.py off   # 恢复 LG 原厂主页
   .venv/bin/python tools/desktop_mode.py on    # 重新启用本桌面
   ```

## 文档与验证

- 进阶文档：[安装排错](docs/install.md) · [海报与 TMDB/Plex 配置](docs/streaming-catalog.md) · [架构设计](docs/architecture.md) · [原生依赖校验](docs/native.md) · [实机验证](docs/verification.md) · [演进复盘](docs/project-record.md)
- 本地自检（不访问电视）：
  ```sh
  node --test tests/*.cjs
  python3 -m compileall -q tools scripts service/vpn-launch.py
  bash -n scripts/build.sh service/autostart.sh service/optimize.sh
  ```

## 许可与致谢

前端基于 webos-vibehack 改造，原生按键拦截使用 inputhookpp / ezinject，内置 VPN 核心锁定上游 MetaCubeX/mihomo（GPL-3.0，二进制不入库），详见 [docs/credits.md](docs/credits.md) 与 [docs/native.md](docs/native.md)。新增代码采用 MIT 许可（[LICENSE](LICENSE)）。本项目与 LG 官方无关。
