# 安装到已 root 的电视

本指南适用于已完成 root、Homebrew Channel 和密钥 SSH 的电视。它不执行 root，也不修改固件或画质设置。安装会占用 `com.gathin.tvhome` 应用 ID；如果已有同 ID 桌面，安装会覆盖该桌面。

下面沿用本次 C5（webOS 24 / 25 / 26）的目录和原生协议。其他机型需要先核对输入进程架构和依赖兼容性。

## 准备连接

1. 安装 Python 3.12、Node.js 22 和 webOS CLI。

```sh
npm install --global @webos-tools/cli
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
```

2. 设置自己的电视地址和 root SSH 密钥路径。未提供时，工具自动回退读取本地 `~/.ssh/config` 中的 `Host lgtv` 别名免密连接。

```sh
export TV_HOST='your-tv-address'
export TV_SSH_KEY='/absolute/path/to/your/root-ssh-key'
```

3. 先用 SSH 确认电视主机密钥并验证 root 连接。

```sh
ssh -i "$TV_SSH_KEY" "root@$TV_HOST" id
```

输出必须包含 `uid=0`。安装工具使用批处理 SSH，不会代替你接受未知主机密钥或输入密码。

4. （推荐）在电视上启用 Homebrew Channel 的更新域名屏蔽，避免后续固件静默 OTA 升级破坏 root 环境：

```sh
ssh "${TV_HOST:-lgtv}" "touch /var/luna/preferences/webosbrew_block_updates && sync -f /var/luna/preferences"
```

## 同步应用并打包

1. 从电视同步应用列表。

```sh
.venv/bin/python tools/sync-apps.py "$TV_HOST"
```

首次配对会在电视上显示连接提示。允许后，配对凭据仅保存在本地、已被 Git 忽略的 `tools/.lgtv-key.json`。同步得到的 `app/apps.js` 是安装时快照，服务通过电视端助手实时刷新应用列表，新增应用后不必重新打包；此快照仅用于读取失败时回退。该文件会包含你的应用清单，已被 Git 忽略。仓库只跟踪 `app/apps.example.js` 示例。

2. 在 `app/config.js` 的 `computerInput` 中指定常用输入源，默认 HDMI 4。首页应用安装后在“编辑桌面”中选择。
3. 从 [原生依赖来源](native.md) 所列的固定构建记录取得 ARM32 产物，解压后验证并复制。

```sh
python3 scripts/prepare_native.py /absolute/path/to/native-artifact
```

4. 打包。

```sh
bash scripts/build.sh
```

输出为 `build/com.gathin.tvhome_<version>_all.ipk`（当前为 `1.6.0`）。构建会核对原生依赖 SHA256，并保留未压缩的 JavaScript，便于比对安装文件。构建不连接电视。

## 安装并启用（Route A / `helper-home`）

```sh
.venv/bin/python tools/install.py
```

安装工具完成以下操作：

1. 如已有运行中的助手进程，核对工作目录后平滑停止，并清理任何历史遗留的 `system-home` / `screensaver` bind mount 及开机钩子（仅当实际存在遗留系统目录挂载时才会重启一次 `sam` 复原）。
2. 上传 IPK，通过 `com.webos.appInstallService/dev/install` 安装。
3. 重新执行 Homebrew Channel 的 `elevate-service`，恢复安装时被重建的 Luna 权限。
4. 启动桌面一次，将本地设置同步至 `/var/lib/lg-c5-home/app-state.json`。
5. 写入 `/var/lib/lg-c5-home/native-enabled` 与 `/home/root/.config/lginputhook/keybinds.json`（`{"773":{"action":"timed_ignore"}}`），注册 `42-gathin-optimize` 与 `60-lg-c5-home`（`autostart.sh`）开机钩子。
6. 执行系统优化（`service/optimize.sh on`，停用 YouTube 与 LG Channels 预加载、压制推广开关），并启动原生输入监听助手。

工具不重启电视。启用后：
- **短按 Home** 直接通过 `lginput2` 原生拦截进入自建桌面，无原厂闪回；
- **长按 Home（≥ 650ms）** 取消返回拦截并通过 Luna 打开原厂 `com.webos.app.home`，且阻断 webOS 26 放大窗口误触；
- **应用退出** 由 `return-origin` 仅将从自建桌面进入的应用拉回自建桌面；
- **应用卡死时** 可长按返回约 0.7 秒强制回到桌面。

## 停用与恢复启用

```sh
.venv/bin/python tools/desktop_mode.py off
.venv/bin/python tools/desktop_mode.py on
```

`off` 写入 `disabled` 标记、删除 `native-enabled` 与 `lease`、移除 `keybinds.json` 中的 `773` 绑定和自启钩子、恢复 `optimize.sh off` 并停止助手进程，使 HOME 键完全回归纯原厂行为；同时保留应用、root 与最近输入源设置。`on` 重新启用原生 Hook 与开机自启钩子。

（可选）若需单独替换或恢复 LG 系统屏保：

```sh
.venv/bin/python tools/screensaver_mode.py on   # 或 off
```

> 注意：在 webOS 26 上由于开机自启阶段不能重启 `sam`，默认安装不再挂载系统屏保替换，保留原厂屏保以避免 `sam` 缓存类型为 `flutter` 而目录被替换为 `web` 的冲突。

## 系统性能分析与可逆瘦身

1. 查看当前电视可用内存、常驻预加载应用与遥测推广项：

```sh
python3 tools/profile.py
```

2. 预演或应用系统瘦身（停用 LG 频道与浏览器常驻预加载、关闭 ACR 与广告，建立开机自启钩子）：

```sh
python3 tools/debloat.py plan
python3 tools/debloat.py apply
```

3. 恢复出厂预加载与遥测设置：

```sh
python3 tools/debloat.py restore
```
