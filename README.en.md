# LG webOS Minimalist Poster Desktop

> An immersive poster launcher crafted for rooted LG webOS TVs. Eliminate stock home clutter without fragile system-directory bind mounts, keeping stock Home, HDMI inputs, and power standby rock-solid.

[简体中文](README.md) | **English**

Current hardware and repository version: **v1.6.1**. Target platforms: LG webOS 24 / 25 / 26 (Verified on hardware: LG OLED42C5XCA, webOS 26 / Rockhopper 11.2.0).

---

## Why Use This Launcher?

LG stock webOS home features commercial promos, rotating banners, and background telemetry. This project uses **Route A (`helper-home` + `lginput2` native input hook)** to intercept the remote HOME button directly at the input daemon layer. The launcher runs directly on the TV Linux system without requiring an external streaming box or an always-on computer.

| Dimension | LG Stock webOS Home | This Poster Desktop (v1.6.1) |
|---|---|---|
| **Startup & Launch** | Waits for sponsored cards and ad networks | Short-press HOME launches directly from `lginput2` with zero stock flash or ads |
| **Stock Home Coexistence** | Overwriting `/usr/palm/applications/com.webos.app.home` conflicts with `sam` / `preload-manager` | **Long-press HOME (≥ 650ms) opens stock Home**, while blocking webOS 26 `screenzoom` |
| **App Exits** | Stays on vendor home | Content apps launched from the poster desktop automatically return to it on exit |
| **System Footprint** | Background preloads and telemetry run continuously | Disables redundant preloads & promos; includes idle and manual kernel cache cleanup |
| **OLED Visuals** | Bright clutter and gray backgrounds | Pure OLED Black theme with true off pixels |
| **Multi-Device Support** | Reboots or `sam` restarts drop active HDMI sessions | Never restarts `sam`; wake from standby preserves HDMI inputs and device labels |
| **Firmware Safety** | Leaves `com.webos.app.home` untouched on disk and in `sam` | **Zero system home overwrite**; 400ms lease fail-safe restores native keys automatically |

---

## Core Capabilities

### 1. Native Input-Layer Interception (`helper-home` / Route A)
- **`lginput2` Hook**: `service/native-home.js` (`ezinject` + `libinputhookpp.so` + 400ms lease) intercepts key `773` (HOME) inside `lginput2`. Short presses open `com.gathin.tvhome` immediately without flashing stock Home; long presses launch stock `com.webos.app.home` via Luna without leaking raw holds to `surface-manager` (preventing accidental webOS 26 `screenzoom` overlays).
- **No Stock Home Overwrite**: Leaves `/usr/palm/applications/com.webos.app.home` completely intact, eliminating `sam` metadata split-brain and `preload-manager` crash loops.
- **Fail-Safe Degradation**: If the helper process exits, the 400ms lease expires and `lginput2` passes keys straight through to webOS. Long-pressing Back (`> 650ms`) acts as an emergency escape back to the desktop.

### 2. Immersive Dynamic Posters and Discovery Radar
- **Multi-Platform Covers**: Asynchronously fetches dynamic backdrops from Bilibili, YouTube NASA RSS, Netflix Top 10, Apple TV Press, and TMDB (Prime Video, Disney+, Max).
- **Smooth Auto-Carousel**: Resting on apps with multiple titles smoothly crossfades between featured artworks every 10 seconds, updating titles and summaries in lockstep.
- **Trending Cinema Hall**: Tap right on the main menu to enter the full-screen discovery hall, featuring weekly movies and TV shows with original titles, TMDB ratings, and descriptions.
- **Network Resilience and SOCKS5 Proxy**: Automatically queries Alcyone local SOCKS5 loopback to route restricted poster domains through proxy, while keeping public domestic sources direct.

### 3. Low-Power TV Rendering Engine & Quiet Background Service (v1.6.1)
- **O(1) Bounded LRU Texture Pool (`app/pool.js`)**: `Map`-backed pool (8 home covers, 10 discovery items) with coalesced off-thread `decode()`. Preserves adjacent preloaded covers in foreground and automatically shrinks textures on `document.hidden` to free VRAM/RAM for third-party streaming apps; landscape covers decode once instead of twice.
- **Incremental IPC & Zero Background Contention**: `listApps` (`ifNoneMatch` ETag) and `publicContent` (`ifRevision`) short-circuit unchanged polls (live TV `listApps` payload drops from `59.8 KB` to `107 B`); removes 20s background `luna-send` VPN spawns, filters non-`EV_KEY` input devices, uses async capped logging, and caches weather for 15 minutes. Combined WebView + helper service PSS measures **62.3 MiB** (`48.7 + 13.6 MiB`).
- **Zero Hidden Overdraw & In-Place DOM Updates**: Suppresses legacy hidden 1080p `.scene:before` wallpaper, removes full-screen cinema CSS filters and excessive `will-change` layers, switches list/cinema focus in `O(1)` with `translate3d`, dirty-checks 10s clock/theme ticks, and updates dialogs in-place without rebuilding DOM trees.

### 4. Safe System Optimization and Kernel RAM Management
- **Preload Policy Override**: Suppresses background preloads for YouTube (`youtube.leanback.v4`) and LG Channels (`com.webos.app.lgchannels`), while preserving stock `com.webos.app.home` preload.
- **Safe Daemon Pruning**: Stops non-essential telemetry units and disables vendor ad switches while strictly protecting `sdx` (Settings gear menu), `ss.gateway` (DIAL casting), `connman`, and `alwaysready` (standby power).
- **One-Click and Idle Kernel Cache Reclamation**: The drawer menu offers a Clean RAM button to drop PageCache and compact memory with root privileges. The idle daemon silently reclaims caches after 5 minutes of idle time on the desktop or screen saver.

### 5. Tailored OLED Aesthetics and Live Weather
- **Four Distinct Themes**: Features Auto, Dark, Cold-stone Light, and Pure OLED Black.
- **Live Local Weather**: Reads local weather conditions and dynamically matches theme transitions to sunset and sunrise times.
- **Stock Screen Saver Preserved**: Follows Route A with zero system directory mounts, keeping the stock `com.webos.app.screensaver` (and its 3-minute OLED burn-in protection) untouched.

---

## Interface Preview

| LG Stock Home (Vendor Clutter) | Custom Desktop (Cold-stone Light) |
|---|---|
| [![LG stock home](docs/images/lg-home.png)](docs/images/lg-home.png) | [![Custom desktop](docs/images/poster-home-1.5.3.png)](docs/images/poster-home-1.5.3.png) |

---

## Quick Start

### Prerequisites
1. Rooted LG webOS TV with **Homebrew Channel** installed.
2. SSH service enabled in Homebrew Channel settings (default port 22, public key authentication recommended).
3. Recommended on TV: enable firmware update blocking (`touch /var/luna/preferences/webosbrew_block_updates`) to prevent silent OTA updates from altering root state.
4. Local development environment with Python 3.12 and Node.js 22.

### Installation
1. Configure connection targets (environment variables take precedence, or use `Host lgtv` in `~/.ssh/config`):
   ```sh
   export TV_HOST='192.168.x.x'
   export TV_SSH_KEY='/path/to/your/key'
   ```
2. Install dependencies and verify native binaries:
   ```sh
   npm install --global @webos-tools/cli
   python3 -m venv .venv
   .venv/bin/pip install -r requirements.txt
   python3 scripts/prepare_native.py /path/to/native-artifact
   ```
3. Build the release package and deploy to the TV:
   ```sh
   bash scripts/build.sh
   .venv/bin/python tools/install.py
   ```
The installer enables the native hook immediately without requiring a reboot. Press Home on the remote to begin.

### Rollback and Mode Switches
- **Disable custom launcher interception (restore pure stock HOME behavior)**:
  ```sh
  .venv/bin/python tools/desktop_mode.py off
  ```
- **Re-enable custom launcher (`helper-home` + native hook)**:
  ```sh
  .venv/bin/python tools/desktop_mode.py on
  ```

---

## Daily Remote Navigation

| Remote Button | Action and Response |
|---|---|
| **Short Press Home** | Opens the custom poster desktop without stock Home flash |
| **Long Press Home (≥ 650ms)** | Opens stock LG Home cleanly without triggering screen zoom |
| **Short Press Back in App** | Handled natively by the third-party app; apps opened from the custom desktop return to it on exit |
| **Stuck or Frozen App** | **Hold Back for ~0.7s** to force return to the custom desktop |
| **Wake from Standby** | Restores the desktop if active before sleep, or preserves physical HDMI inputs |
| **Right Arrow on Main Menu** | Quick jump to the Trending Cinema discovery hall |
| **Drawer Menu Clean RAM** | Reclaims kernel PageCache memory and compacts memory fragments |

---

## Local Development and Verification

Run local checks on your computer without connecting to the TV:

```sh
node --test tests/*.cjs
python3 -m compileall -q tools scripts
bash -n scripts/build.sh service/autostart.sh service/optimize.sh
```

---

## Architectural Documentation

- [Home Interception and Recovery Architecture](docs/architecture.md)
- [Installation and Deployment Guide](docs/install.md)
- [Native Dependency Verification and Checksums](docs/native.md)
- [Streaming Catalog Configuration](docs/streaming-catalog.md)
- [Hardware Verification and Benchmark Records](docs/verification.md)
- [Project Evolution Record](docs/project-record.md)
- [Changelog](CHANGELOG.md)

---

## Upstream and Licenses

The frontend originated from webos-vibehack. Native components are inputhookpp and ezinject. Detailed license information and asset attributions are in [Credits](docs/credits.md).

Custom code and launcher enhancements are released under the MIT License in [LICENSE](LICENSE) and [upstream license](licenses/webos-vibehack-MIT.txt). Bundled fonts adhere to SIL OFL 1.1. Native dependencies follow their respective licenses. This project is not affiliated with LG Electronics.
