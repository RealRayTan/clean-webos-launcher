# LG 电视极简海报桌面

> **告别 LG 原厂首页的满屏广告和卡顿——把你的 LG 电视，变成一块干净、顺滑、像私人影院一样的中文桌面。**

**简体中文** | [English](README.en.md)

当前版本：**v1.6.1** · 适用于已获取 Root 的 LG webOS 24 / 25 / 26 电视（已在 LG OLED C5 / webOS 26 实机验证）。

---

## 一句话看懂它能帮你做什么

打开 LG 电视，不再是满屏推广卡片、卡顿的推荐流和关不掉的广告。

装上它之后，**不需要买 Apple TV 或电视盒子，也不用电脑一直开着**——直接在电视本机运行，短按遥控器「主页键」秒进极简海报桌面，长按「主页键」照样能回 LG 原厂桌面，随时一键还原，不伤系统。

| 日常体验 | LG 原厂首页 | 极简海报桌面 (v1.6.1) |
|---|---|---|
| **打开桌面** | 满屏广告与推广卡片，加载慢 | **零广告、秒打开**，短按主页键直达，无原厂画面闪一下 |
| **系统流畅度** | 后台常驻大量无用应用和广告统计，越用越卡 | **整机跟着变快**——桌面极省内存，切去 B 站/YouTube 等 App 也更跟手 |
| **原厂桌面** | 只有原厂 | **随时切换**：短按进极简桌面，长按主页键照常打开 LG 原厂首页 |
| **接电脑 / 游戏机** | 经常开机莫名其妙被拉回电视首页 | **绝不抢画面**：关机前在玩电脑或 PS5，下次开机依然直接进 HDMI |
| **OLED 护眼** | 灰蒙蒙的高亮大色块 | **纯黑 OLED 主题**，黑色像素彻底熄灭，更省电更护屏 |
| **安全性** | — | **不改原厂系统文件**，异常自动恢复原生按键，随时一行命令卸载还原 |

---

## 界面长什么样？

| LG 原厂首页（广告与大块横幅） | 极简海报桌面（干净留白 + 电影感海报） |
|---|---|
| [![LG 原厂首页](docs/images/lg-home.png)](docs/images/lg-home.png) | [![中文桌面](docs/images/poster-home-1.5.3.png)](docs/images/poster-home-1.5.3.png) |

---

## 为什么大家用完都回不去了？

### 1. 干净得像艺术画廊，热门新片自动换封面
- 聚焦到不同应用（哔哩哔哩、YouTube、Netflix、Apple TV、Prime Video 等），背景自动换上当下热门影视的大幅高清海报，停顿 10 秒还会像画廊一样自动轮播下一部。
- 按一下右键，直接进入全屏**「探索热门」影视墙**，本周高分电影和热播剧集、评分与简介一览无余。

### 2. 不止桌面丝滑，连打开其他 App 都跟着变快
- 电视本身内存有限，这套桌面把所有后台浪费都砍掉了：不偷偷后台跑任务、不重复读取应用列表、切去其他应用时桌面自动释放图片占用的显存，整套桌面和后台加起来只占约 **62 MB** 内存。
- 同时自动帮你关掉后台偷跑的广告推送与预加载大户（如 LG 频道等），菜单里还自带**「清理内存」**按钮，闲置时也会悄悄帮你释放缓存——空出来的内存和算力全留给正在看的视频 App。

### 3. 遥控器完全顺手，电脑党 / 主机党狂喜
- **短按主页键**：瞬间回到极简桌面。
- **长按主页键**：回到 LG 原厂首页（不用担心误触新版系统的屏幕放大功能）。
- **退出应用不迷路**：从极简桌面打开的 B 站、YouTube 等应用，退出后自动回到极简桌面。
- **卡死应急逃生**：万一某个 App 卡死退不出来，**长按返回键约 0.7 秒**即可强行退回桌面。
- **记住你的输入源**：上次关机前在用电脑 / PS5 / Switch，下次开机直接回到那个 HDMI 接口，绝不乱切。

### 4. 四套高级主题 + 本地天气自动切换
- 内置 **自动 / 深色 / 冷岩浅色 / 纯黑 OLED** 四套主题，接入本地天气与日出日落时间，白天清爽、夜晚护眼。
- 保留 LG 原厂 3 分钟 OLED 防烧屏屏保，安心使用。

---

## 遥控器操作一览

| 怎么按 | 会发生什么 |
|---|---|
| **短按主页键 (Home)** | 秒进极简海报桌面 |
| **长按主页键（约 1 秒）** | 打开 LG 原厂首页 |
| **主列表按右键** | 打开全屏「探索热门」影视墙 |
| **应用内短按返回** | 正常执行 App 自己的返回；退出后自动回到本桌面 |
| **长按返回键（约 0.7 秒）** | 遇到 App 卡死时，强行拉回桌面 |
| **菜单 → 清理内存** | 一键释放电视多余缓存，立刻变流畅 |

---

## 怎么安装？

### 安装前需要准备
1. 一台已经 **Root** 并装好 **Homebrew Channel** 的 LG webOS 电视（并在 Homebrew Channel 设置里打开 SSH）。
2. 建议开启电视的更新屏蔽（`touch /var/luna/preferences/webosbrew_block_updates`），避免系统悄悄自动升级把 Root 弄丢。
3. 一台装有 Python 3.12 和 Node.js 22 的电脑（只在安装时用一次，装完以后电脑完全不用开着）。

### 三步装进电视
1. **指定电视地址**（也可直接配在 `~/.ssh/config` 的 `Host lgtv` 里）：
   ```sh
   export TV_HOST='192.168.x.x'
   export TV_SSH_KEY='/path/to/your/key'
   ```
2. **准备本地打包环境**（首次需要）：
   ```sh
   npm install --global @webos-tools/cli
   python3 -m venv .venv
   .venv/bin/pip install -r requirements.txt
   python3 scripts/prepare_native.py /path/to/native-artifact
   ```
3. **打包并一键推送到电视**：
   ```sh
   bash scripts/build.sh
   .venv/bin/python tools/install.py
   ```
装完不用重启电视，直接按一下遥控器主页键就能用。

### 随时开关 / 恢复原厂
想临时停用或彻底恢复 LG 原厂主页，只需一行命令：
```sh
# 停用接管，完全恢复 LG 原厂主页
.venv/bin/python tools/desktop_mode.py off

# 重新开启极简海报桌面
.venv/bin/python tools/desktop_mode.py on
```

---

## 深入文档与开发者资料

如果你对背后的底层原理、按键拦截机制、实机性能数据和开发测试感兴趣，可以继续查阅：

- [详细安装与排错指南](docs/install.md)
- [流媒体海报源与 TMDB 配置](docs/streaming-catalog.md)
- [架构设计与底层原理](docs/architecture.md)
- [版本更新历史 (Changelog)](CHANGELOG.md)
- [实机测试与性能验证记录](docs/verification.md)
- [项目演进复盘](docs/project-record.md)
- [原生依赖校验说明](docs/native.md)

本地自检命令（无需连接电视）：
```sh
node --test tests/*.cjs
python3 -m compileall -q tools scripts
bash -n scripts/build.sh service/autostart.sh service/optimize.sh
```

---

## 致谢与开源许可

本项目前端基于 webos-vibehack 深度改造，底层按键拦截依赖 inputhookpp 与 ezinject，完整致谢与素材署名见 [docs/credits.md](docs/credits.md)。新增代码采用 MIT 许可（见 [LICENSE](LICENSE) 与 [licenses/webos-vibehack-MIT.txt](licenses/webos-vibehack-MIT.txt)）。本项目与 LG 官方无关，电视 Root 属于用户自主行为。
