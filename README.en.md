# Minimalist Poster Desktop for LG webOS TVs

> **Ditch LG's ad-filled, sluggish stock home screen—turn your LG TV into a clean, ultra-fast, cinema-grade poster desktop.**

[简体中文](README.md) | **English**

Current version: **v1.6.1** · Works on rooted LG webOS 24 / 25 / 26 TVs (verified on LG OLED C5 / webOS 26).

---

## What It Does in One Sentence

No more sponsored banners, cluttered shelves, or lag every time you turn on your TV.

This launcher runs **directly on your TV**—no Apple TV, no streaming box, and no always-on PC required. Short-press the remote's Home button for the clean poster desktop, long-press Home anytime to open LG's stock home screen, and roll back cleanly with a single command.

| Experience | LG Stock Home | Minimalist Poster Desktop (v1.6.1) |
|---|---|---|
| **Opening Home** | Ads, promos, and slow-loading banners | **Zero ads, instant launch** on short Home press—no stock Home flash |
| **Overall Speed** | Heavy background preloads & tracking slow down the TV | **Even other apps feel faster**—tiny memory footprint and zero background noise |
| **Stock Home** | Stock only | **Best of both worlds**: short-press for clean desktop, long-press for LG stock Home |
| **PC / Console HDMI** | Boot-time home relaunches can steal your HDMI screen | **Never steals HDMI**: if you turned off on PC or PS5, waking up stays right there |
| **OLED Friendly** | Bright, cluttered gray blocks | **True Pure OLED Black** theme turns black pixels completely off |
| **Safety** | — | **Never overwrites system files**; auto-reverts to stock keys if stopped, 1-command uninstall |

---

## Preview

| LG Stock Home (Ads & Clutter) | Minimalist Poster Desktop (Clean Cinema Layout) |
|---|---|
| [![LG stock home](docs/images/lg-home.png)](docs/images/lg-home.png) | [![Custom desktop](docs/images/poster-home-1.5.3.png)](docs/images/poster-home-1.5.3.png) |

---

## Why It Feels So Good

### 1. A Gallery-Style Home Screen with Live Movie & Show Posters
- Highlight an app (Bilibili, YouTube, Netflix, Apple TV, Prime Video, etc.) and the backdrop smoothly switches to high-res trending artwork, automatically cycling to the next title every 10 seconds when idle.
- Press Right to open the full-screen **Trending Discovery Hall** for weekly top movies and TV shows with ratings and synopses.

### 2. Not Just a Faster Desktop—Your Other TV Apps Speed Up Too
- TVs have tight shared RAM and CPU. v1.6.1 eliminates hidden background churn: no wasteful polling, incremental data syncing, and automatic texture cleanup whenever you switch to another app. The entire launcher and background helper use just **~62 MB** of RAM combined.
- Automatically stops heavy vendor preloads and ad promos, plus includes a one-click **Clean RAM** button and silent idle cache cleanup—leaving maximum memory and CPU for the streaming app you're actually watching.

### 3. Effortless Remote Controls for Streaming, PCs & Consoles
- **Short-press Home**: Jumps straight to the poster desktop.
- **Long-press Home (~1s)**: Opens LG's stock home screen cleanly (without triggering webOS 26 screen zoom).
- **Smart App Exit**: Apps opened from the poster desktop return right back to it when you exit.
- **Frozen App Escape**: Hold **Back (~0.7s)** anytime to force your way back to the desktop.
- **Remembers Your Last Input**: Powering off on PC / PS5 / Switch brings you straight back to that HDMI port on wake.

### 4. Four Refined Themes + Automatic Sunrise/Sunset Switching
- Choose **Auto, Dark, Cold-Stone Light, or Pure OLED Black**, synced with local weather and sunrise/sunset times.
- Keeps LG's native 3-minute OLED burn-in protection screen saver untouched.

---

## Remote Control Cheat Sheet

| Button | Action |
|---|---|
| **Short-press Home** | Opens the poster desktop instantly |
| **Long-press Home (~1s)** | Opens LG's stock home screen |
| **Right on Main List** | Opens the full-screen Trending Discovery Hall |
| **Short-press Back in App** | Normal app Back; exits return to the poster desktop |
| **Long-press Back (~0.7s)** | Emergency return to desktop if an app freezes |
| **Menu → Clean RAM** | Reclaims extra TV cache memory in one click |

---

## Quick Start

### What You Need
1. A **rooted** LG webOS TV with **Homebrew Channel** installed (and SSH enabled in its settings).
2. Recommended: block silent OTA firmware updates on the TV (`touch /var/luna/preferences/webosbrew_block_updates`) so updates don't wipe root.
3. A computer with Python 3.12 and Node.js 22 (only needed once for installation).

### Install in 3 Steps
1. **Point to your TV** (or use `Host lgtv` in `~/.ssh/config`):
   ```sh
   export TV_HOST='192.168.x.x'
   export TV_SSH_KEY='/path/to/your/key'
   ```
2. **Set up build tools** (first time only):
   ```sh
   npm install --global @webos-tools/cli
   python3 -m venv .venv
   .venv/bin/pip install -r requirements.txt
   python3 scripts/prepare_native.py /path/to/native-artifact
   ```
3. **Build and deploy to the TV**:
   ```sh
   bash scripts/build.sh
   .venv/bin/python tools/install.py
   ```
No reboot needed—just press Home on your remote.

### Toggle or Revert Anytime
```sh
# Disable and restore LG stock Home completely
.venv/bin/python tools/desktop_mode.py off

# Re-enable the minimalist poster desktop
.venv/bin/python tools/desktop_mode.py on
```

---

## Deep-Dive Docs & Development

Want the engineering details, benchmarks, or setup guides?

- [Detailed Installation Guide](docs/install.md)
- [Streaming Catalog & TMDB Setup](docs/streaming-catalog.md)
- [Architecture & Under-the-Hood Design](docs/architecture.md)
- [Changelog](CHANGELOG.md)
- [Hardware Verification & Benchmarks](docs/verification.md)
- [Project Evolution Record](docs/project-record.md)
- [Native Binary Checksums](docs/native.md)

Local checks (no TV connection required):
```sh
node --test tests/*.cjs
python3 -m compileall -q tools scripts
bash -n scripts/build.sh service/autostart.sh service/optimize.sh
```

---

## Credits & License

Built on top of webos-vibehack with native Home interception via inputhookpp and ezinject. See [docs/credits.md](docs/credits.md) for full attributions. Custom code is MIT-licensed ([LICENSE](LICENSE), [licenses/webos-vibehack-MIT.txt](licenses/webos-vibehack-MIT.txt)). Not affiliated with LG Electronics; rooting is performed at the user's own discretion.
