SOLARI-01 — 3D Digital Split-Flap Desk Clock, Time Tracker & Countdown Timer
============================================================================

Built with Three.js + Electron using a local loopback HTTP server (127.0.0.1)
and non-module UI initialization so all buttons, 3D split-flaps, shaders, and
audio work cleanly both in `npm start` and packaged Windows builds.

SETUP & RUN (Windows PowerShell):
1. Extract this ZIP and open PowerShell inside `solari-01-3d-clock`.
2. Install dependencies:
   npm install
3. Unpack your cached Electron 33.4.11 binary (avoids Node v26 postinstall block):
   $zip = (Get-ChildItem "$env:LOCALAPPDATA\electron\Cache" -Recurse -Filter "electron-v33.4.11-win32-x64.zip" | Select-Object -First 1).FullName
   New-Item -ItemType Directory -Force -Path ".\node_modules\electron\dist" | Out-Null
   Expand-Archive -Path $zip -DestinationPath ".\node_modules\electron\dist" -Force
   Set-Content -Path ".\node_modules\electron\path.txt" -Value "electron.exe" -NoNewline -Encoding ascii
4. Test the app:
   npm start
5. Build the fast-launching Windows desktop app (outputs to `dist\win-unpacked\SOLARI-01.exe`):
   npm run build
6. Open `dist\win-unpacked` and create a desktop/taskbar shortcut to `SOLARI-01.exe`:
   explorer .\dist\win-unpacked

SHORTCUTS:
- Drag Mouse / Scroll : Orbit & zoom the 3D Split-Flap console
- Click 3D Top Keys   : Terracotta (Play/Pause), Graphite (Reset), Brass (Mode)
- 1 / 2 / 3 / 4       : Front / 3/4 / Low / Flap Macro camera views
- Tab                 : Switch Clock / Track / Timer
- Space / R           : Start-Pause / Reset
- L                   : Open / Close Time Logbook & CSV export
- M                   : Toggle mechanical split-flap clack sound
- H                   : Toggle 12H / 24H
- Z                   : Toggle Zen Mode
- F / F11 / Esc       : Toggle / Exit Fullscreen
- T                   : Pin Always-on-Top
