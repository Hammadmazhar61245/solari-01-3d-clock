# SOLARI-01 — 3D Split-Flap Desk Clock, Time Tracker & Industrial Timer

An interactive 3D industrial split-flap desk clock, focus time tracker, and countdown timer built with **Three.js** and **Electron**.

---

## Features

- **Real-Time 3D Split-Flap Console:** Photorealistic Three.js split-flap housing with custom shaders, smooth mechanical flap flips, orbit/zoom camera controls, and 4 quick camera presets (*Front*, *3/4*, *Low*, *Flap Macro*).
- **Three Operational Modes:** Live **Clock** (12H / 24H), tagged **Time Tracker** with persistent session logbook & CSV export, and **Countdown Timer**.
- **Interactive 3D Hardware Controls:** Clickable top hardware keys—**Terracotta** (Play/Pause), **Graphite** (Reset), and **Brass** (Mode switch)—paired with synthesized mechanical split-flap clack audio.
- **Desktop Utility Ergonomics:** Frameless window, **Zen Mode**, **Always-on-Top** pinning, **Keep-Awake** display sleep prevention (`powerSaveBlocker`), and persistent user preferences via Electron IPC.
- **Local Loopback Asset Server:** Built-in `127.0.0.1` HTTP server in `main.js` ensures clean ES module & Three.js addon loading both in development and packaged Windows builds.

---

## Project Structure

```text
├── main.js              # Electron main process, IPC handlers, local HTTP server, powerSaveBlocker
├── preload.js           # Secure contextBridge API (window.solariAPI)
├── renderer/
│   ├── index.html       # Frameless HUD, logbook drawer & controls
│   ├── styles.css       # Industrial matte carbon & brass styling
│   ├── scene3d.js       # Three.js split-flap geometry, materials, camera presets & animation
│   ├── app.js           # Clock, time tracker, countdown timer, logbook & shortcuts
│   └── audio.js         # Web Audio mechanical split-flap clack synthesizer
├── package.json
└── README.md
```

---

## Getting Started

### Prerequisites
- **Node.js** v18+ (v20/v22 LTS recommended)

### Install & Run

```powershell
npm install
npm start
```

### Build Standalone Windows App

```powershell
# Fast-launching unpacked folder (outputs dist/win-unpacked/SOLARI-01.exe)
npm run build

# Single-file portable Windows executable
npm run build:portable
```

---

## Keyboard & Mouse Shortcuts

| Input | Action |
| :--- | :--- |
| **Drag Mouse / Scroll** | Orbit & zoom the 3D split-flap console |
| **Click 3D Top Keys** | Terracotta (Play/Pause), Graphite (Reset), Brass (Mode) |
| **`1` / `2` / `3` / `4`** | Front / 3/4 / Low / Flap Macro camera views |
| **`Tab`** | Switch Clock / Time Tracker / Countdown Timer |
| **`Space` / `R`** | Start-Pause / Reset |
| **`L`** | Open / Close Time Logbook & CSV export |
| **`M`** | Toggle mechanical split-flap clack sound |
| **`H`** | Toggle 12H / 24H clock |
| **`Z`** | Toggle Zen Mode |
| **`F` / `F11` / `Esc`** | Toggle / Exit Fullscreen |
| **`T`** | Pin Always-on-Top |
