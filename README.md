<div align="center">

<img src="https://img.shields.io/badge/Electron-28-47848F?style=for-the-badge&logo=electron&logoColor=white"/>
<img src="https://img.shields.io/badge/Platform-Windows-0078D6?style=for-the-badge&logo=windows&logoColor=white"/>
<img src="https://img.shields.io/badge/Version-1.0.0-69f0ae?style=for-the-badge"/>
<img src="https://img.shields.io/badge/License-MIT-7c4dff?style=for-the-badge"/>

<br/>
<br/>

```
██████╗ ███████╗ ██████╗██╗  ██╗    ██╗      █████╗ ██╗   ██╗███╗   ██╗ ██████╗██╗  ██╗███████╗██████╗
██╔══██╗██╔════╝██╔════╝██║ ██╔╝    ██║     ██╔══██╗██║   ██║████╗  ██║██╔════╝██║  ██║██╔════╝██╔══██╗
██║  ██║█████╗  ██║     █████╔╝     ██║     ███████║██║   ██║██╔██╗ ██║██║     ███████║█████╗  ██████╔╝
██║  ██║██╔══╝  ██║     ██╔═██╗     ██║     ██╔══██║██║   ██║██║╚██╗██║██║     ██╔══██║██╔══╝  ██╔══██╗
██████╔╝███████╗╚██████╗██║  ██╗    ███████╗██║  ██║╚██████╔╝██║ ╚████║╚██████╗██║  ██║███████╗██║  ██║
╚═════╝ ╚══════╝ ╚═════╝╚═╝  ╚═╝    ╚══════╝╚═╝  ╚═╝ ╚═════╝ ╚═╝  ╚═══╝ ╚═════╝╚═╝  ╚═╝╚══════╝╚═╝  ╚═╝
```

**A Steam Deck–inspired desktop launcher for Windows**  
*App launcher · File manager · Soundboard with Discord mixer · System monitor · Script runner*

</div>

---

## ✨ Features

| Module | What it does |
|--------|-------------|
| 🚀 **App Launcher** | Scans Start Menu & Desktop, instant search, one-click launch |
| 📁 **File Manager** | Drive browser, breadcrumb navigation, context menu (rename / delete / open) |
| 🎵 **Soundboard** | Play sounds by button click — like Soundpad. MP3/WAV/OGG/FLAC support |
| 🎛️ **Audio Mixer** | Route mic + sounds to **VB-Audio CABLE** so Discord hears both |
| 🔊 **Audio Control** | System volume slider, mute toggle, audio device list |
| ⚡ **Script Runner** | PowerShell & Batch editor with live streaming output, save/load scripts |
| 📊 **System Monitor** | Real-time CPU / RAM / Disk usage, process list with kill button |
| ⚙️ **Quick Actions** | Shutdown, restart, sleep, lock, screenshot, open Task Manager |
| 🚀 **Autostart** | One-click Windows startup toggle (registry via Electron API) |

---

## 🖥️ Screenshots

> *UI language: Russian · Theme: dark Steam-inspired*

<table>
<tr>
<td><b>App Launcher</b></td>
<td><b>Soundboard</b></td>
</tr>
<tr>
<td>Grid of installed apps with emoji icons and instant search</td>
<td>Sound cards with wave animation, per-card volume, dual output</td>
</tr>
<tr>
<td><b>Audio Mixer</b></td>
<td><b>System Monitor</b></td>
</tr>
<tr>
<td>Mic → CABLE Input → Discord routing diagram</td>
<td>Live CPU/RAM bars, disk usage, killable process table</td>
</tr>
</table>

---

## 🎤 Soundboard + Discord Mixer

The killer feature. Route your soundboard **and** your microphone to a virtual audio cable so Discord friends hear everything.

```
Your Mic ──┐
           ├──► AudioContext ──► CABLE Input ──► CABLE Output ──► Discord
Sounds ────┘                          │
                                      └──► Monitor (your headphones)
```

**Setup (one-time):**
1. Install [VB-Audio Virtual Cable](https://vb-audio.com/Cable/) (free) and reboot
2. Open **🎛️ Devices** tab → select your mic, set *Output* to `CABLE Input`, set *Monitor* to your headphones
3. Click **Mic Mix ON**
4. In Discord: `Settings → Voice → Input Device → CABLE Output`

Done. Discord now hears your voice + any sound you play from the board simultaneously.

---

## 📦 Download & Run

### Option A — Portable (recommended)

Download the latest release, unzip, run `Deck Launcher.exe`. No install needed.

```
Deck Launcher-win32-x64\
└── Deck Launcher.exe   ← double-click
```

### Option B — Build from source

**Requirements:** Node.js 18+, npm

```bash
git clone https://github.com/your-username/deck-launcher.git
cd deck-launcher
npm install
```

**Run in dev mode:**
```bash
# Windows — clear ELECTRON_RUN_AS_NODE first (VS Code sets it)
set ELECTRON_RUN_AS_NODE=
npx electron .
# or just double-click start-dev.bat
```

**Build portable exe:**
```bash
npx electron-packager . "Deck Launcher" --platform=win32 --arch=x64 --out=release --no-asar --ignore="node_modules" --ignore="release"
```

Output: `release\Deck Launcher-win32-x64\Deck Launcher.exe`

---

## 🛠️ Tech Stack

| Layer | Technology |
|-------|------------|
| Shell | [Electron](https://electronjs.org/) 28 (Chromium 120, Node 18) |
| Frontend | Vanilla JS + HTML5 + CSS3 (no framework, no bundler) |
| Audio | Web Audio API · `HTMLMediaElement.setSinkId()` · `AudioContext.setSinkId()` |
| System info | Node.js `os` module + PowerShell `Get-CimInstance` |
| Packaging | `@electron/packager` |
| Persistence | `app.getPath('userData')` JSON files + `localStorage` |

**Zero runtime dependencies** — only devDependencies (`electron`, `electron-packager`).  
The packaged exe is fully self-contained.

---

## 📁 Project Structure

```
deck-launcher/
├── main.js          # Electron main process — all IPC handlers
├── preload.js       # Context bridge (secure renderer ↔ main API)
├── index.html       # UI shell — tab panels, sidebar
├── renderer.js      # Frontend logic — all tab modules
├── styles.css       # Steam-inspired dark theme
├── start-dev.bat    # Dev launcher (clears ELECTRON_RUN_AS_NODE)
└── package.json
```

**IPC channels exposed via `window.api`:**

| Category | Methods |
|----------|---------|
| Window | `winMinimize` `winMaximize` `winClose` |
| Apps | `getApps` `launchApp` |
| Files | `getFiles` `getDrives` `openFile` `deleteFile` `renameFile` `createFolder` |
| Audio | `getVolume` `setVolume` `toggleMute` `getAudioDevices` |
| Soundboard | `getSoundboard` `saveSoundboard` `openSoundDialog` `pathToUrl` |
| Scripts | `runScript` `getSavedScripts` `saveScript` `deleteScript` |
| System | `getSystemInfo` `getProcesses` `killProcess` `systemPower` `takeScreenshot` |
| Startup | `getAutostart` `setAutostart` |

---

## ⚠️ Known Limitations

- **Windows only** — uses PowerShell for system info, Win32 audio API, Windows startup registry
- **setSinkId()** requires VB-Audio Cable for Discord routing (free third-party driver)
- **NSIS installer** build requires Developer Mode or Administrator (symlink permission for winCodeSign). Use portable exe instead
- **ELECTRON_RUN_AS_NODE=1** — VS Code sets this env var in its terminal which breaks Electron launch. Use `start-dev.bat` or a separate terminal

---

## 🤝 Contributing

Pull requests welcome. For major changes open an issue first.

```bash
# Dev workflow
git clone ...
npm install
# Edit main.js / renderer.js / styles.css
set ELECTRON_RUN_AS_NODE=  && npx electron .   # test
npx electron-packager . "Deck Launcher" --platform=win32 --arch=x64 --out=release --no-asar --ignore="node_modules" --ignore="release"  # build
```

---

## 📄 License

MIT © 2025

---

<div align="center">

Built with [Electron](https://electronjs.org/) · Inspired by Steam Deck's Big Picture mode

</div>
