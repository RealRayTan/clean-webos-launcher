# clean-webos-launcher

A minimalist poster desktop for rooted LG webOS 24 / 25 / 26 TVs (**v1.8.0**, verified on LG OLED C5 / webOS 26): **zero ads, instant Home launch, untouched system files, and a built-in 64-bit Mihomo VPN—no external streaming box or always-on PC required.**

[简体中文](README.md) | **English** | [Changelog](CHANGELOG.md) | [Install Guide](docs/install.md) | [Architecture](docs/architecture.md)

## Preview

| LG Stock Home | Minimalist Poster Desktop |
|---|---|
| [![LG stock home](docs/images/lg-home.png)](docs/images/lg-home.png) | [![Custom desktop](docs/images/poster-home-1.5.3.png)](docs/images/poster-home-1.5.3.png) |

## Highlights

- **Non-Destructive Stock Coexistence**: Intercepts Home at the `lginput2` input layer—short-press opens this desktop, long-press opens LG stock Home. Remembers active PC/console HDMI inputs across standby and reverts cleanly with one command.
- **Live Poster Gallery & OLED Stage**: Dynamic artwork for Bilibili, YouTube, Netflix, Apple TV, TMDB, and LAN Plex libraries, plus a Spotify 3×2 album wall and minimal OLED brand stage; Auto / Dark / Light / Pure OLED Black themes synced to local sunrise/sunset weather.
- **Built-in 64-bit Mihomo VPN**: Runs inside the existing launcher service (zero extra WebApp or Node process, ~**26 MiB** core RSS). Toggle VPN, hot-switch nodes, test latency, and manage autostart directly in the desktop menu; configs are validated and pushed from your laptop.
- **Built for Low-RAM TVs**: Bounded texture pool (`w1280` backdrops), incremental IPC, safe background debloating, and idle/one-click cache cleanup while keeping LG's native 3-minute OLED burn-in screensaver intact.

## Remote Controls

| Action | Behavior |
|---|---|
| **Short-press Home** | Opens the minimalist poster desktop immediately |
| **Long-press Home (~1s)** | Opens LG stock Home cleanly (without triggering screen zoom) |
| **Short-press Back in app** | Normal app Back; apps launched from here return on exit |
| **Long-press Back (~0.7s)** | Emergency escape to desktop if an app freezes |
| **Bottom-left Menu** | All Apps, Inputs, Clean RAM, Network & VPN panel, Settings |

## Quick Start

Requirements: a rooted LG webOS TV with **Homebrew Channel** (SSH enabled; OTA blocking recommended via `touch /var/luna/preferences/webosbrew_block_updates`) and a computer with Node.js 22 + Python 3.12 for installation/config pushes.

1. **Set TV SSH target** (or configure `Host lgtv` in `~/.ssh/config`):
   ```sh
   export TV_HOST='192.168.x.x'
   export TV_SSH_KEY='/path/to/your/key'
   ```
2. **Prepare build tools & pinned native binaries** (first time only):
   ```sh
   npm install --global @webos-tools/cli
   python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
   python3 scripts/prepare_native.py /path/to/native-artifact
   ```
3. **Build and deploy** (no reboot needed—press Home):
   ```sh
   bash scripts/build.sh
   .venv/bin/python tools/install.py
   ```
4. **(Optional) Deploy built-in 64-bit Mihomo VPN & push TV config**:
   ```sh
   # First time: verify & install pinned mihomo arm64 + push TV config
   python3 tools/setup-vpn.py

   # Routine updates: push validated config and live-reload
   python3 tools/setup-vpn.py --config-only
   ```
5. **Disable or revert anytime**:
   ```sh
   .venv/bin/python tools/desktop_mode.py off   # Restore LG stock Home
   .venv/bin/python tools/desktop_mode.py on    # Re-enable poster desktop
   ```

## Docs & Verification

- Further reading: [Install Guide](docs/install.md) · [Catalog & TMDB/Plex](docs/streaming-catalog.md) · [Architecture](docs/architecture.md) · [Native Checksums](docs/native.md) · [Verification](docs/verification.md) · [Project Record](docs/project-record.md)
- Local checks (no TV access):
  ```sh
  node --test tests/*.cjs
  python3 -m compileall -q tools scripts service/vpn-launch.py
  bash -n scripts/build.sh service/autostart.sh service/optimize.sh
  ```

## Credits & License

Adapted from webos-vibehack; native Home hook uses inputhookpp / ezinject; built-in VPN pins upstream MetaCubeX/mihomo (GPL-3.0, binaries not committed). See [docs/credits.md](docs/credits.md) and [docs/native.md](docs/native.md). Custom code is MIT-licensed ([LICENSE](LICENSE)). Not affiliated with LG Electronics.
