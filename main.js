const { app, BrowserWindow, ipcMain, powerSaveBlocker, Menu, dialog } = require('electron');
const http = require('http');
const path = require('path');
const fs = require('fs');

let mainWindow = null;
let localServer = null;
let serverUrl = null;
let powerBlockerId = null;

const PREFS_FILE = () => path.join(app.getPath('userData'), 'solari-prefs.json');
const SESSIONS_FILE = () => path.join(app.getPath('userData'), 'solari-sessions.json');

const DEFAULT_PREFS = {
  mode: 'clock',          // 'clock' | 'track' | 'timer'
  is24Hour: true,
  soundEnabled: true,
  keepAwake: true,
  alwaysOnTop: false,
  cameraPreset: 0,
  timerDurationSec: 1500, // 25 min default
  activeTag: 'Coding'
};

function loadJson(filePath, fallback) {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    }
  } catch (err) {
    console.error('Failed to read JSON:', filePath, err);
  }
  return fallback;
}

function saveJson(filePath, data) {
  try {
    fs.mkdirSync(app.getPath('userData'), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
  } catch (err) {
    console.error('Failed to save JSON:', filePath, err);
  }
}

function loadPrefs() {
  return { ...DEFAULT_PREFS, ...loadJson(PREFS_FILE(), {}) };
}

function savePrefs(partial) {
  const merged = { ...loadPrefs(), ...partial };
  saveJson(PREFS_FILE(), merged);
  return merged;
}

function loadSessions() {
  const list = loadJson(SESSIONS_FILE(), []);
  return Array.isArray(list) ? list : [];
}

function saveSessions(list) {
  const safeList = Array.isArray(list) ? list : [];
  saveJson(SESSIONS_FILE(), safeList);
  return safeList;
}

function setPowerBlocker(enabled) {
  if (enabled) {
    if (powerBlockerId === null || !powerSaveBlocker.isStarted(powerBlockerId)) {
      powerBlockerId = powerSaveBlocker.start('prevent-display-sleep');
    }
  } else {
    if (powerBlockerId !== null && powerSaveBlocker.isStarted(powerBlockerId)) {
      powerSaveBlocker.stop(powerBlockerId);
    }
    powerBlockerId = null;
  }
  return powerBlockerId !== null && powerSaveBlocker.isStarted(powerBlockerId);
}

// Local loopback static server so Three.js ES modules & addons load with valid HTTP MIME types
// (eliminates Chromium file:// module/importmap/CORS failures in packaged builds).
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon'
};

function startLocalServer() {
  return new Promise((resolve, reject) => {
    const rendererRoot = path.resolve(__dirname, 'renderer');
    const threeRoot = path.resolve(__dirname, 'node_modules', 'three');

    localServer = http.createServer((req, res) => {
      try {
        const cleanUrl = (req.url || '/').split('?')[0];
        let targetPath = null;

        if (cleanUrl.startsWith('/vendor/three/')) {
          const rel = cleanUrl.slice('/vendor/three/'.length);
          const candidate = path.resolve(threeRoot, rel);
          if (candidate.startsWith(threeRoot)) {
            targetPath = candidate;
          }
        } else {
          const rel = cleanUrl === '/' ? 'index.html' : cleanUrl.replace(/^\/+/, '');
          const candidate = path.resolve(rendererRoot, rel);
          if (candidate.startsWith(rendererRoot)) {
            targetPath = candidate;
          }
        }

        if (!targetPath || !fs.existsSync(targetPath) || fs.statSync(targetPath).isDirectory()) {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Not found');
          return;
        }

        const ext = path.extname(targetPath).toLowerCase();
        const contentType = MIME_TYPES[ext] || 'application/octet-stream';
        res.writeHead(200, {
          'Content-Type': contentType,
          'Cache-Control': 'no-cache'
        });
        fs.createReadStream(targetPath).pipe(res);
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Internal error');
      }
    });

    localServer.on('error', reject);
    localServer.listen(0, '127.0.0.1', () => {
      const addr = localServer.address();
      serverUrl = `http://127.0.0.1:${addr.port}/`;
      resolve(serverUrl);
    });
  });
}

async function createWindow() {
  const prefs = loadPrefs();
  Menu.setApplicationMenu(null);

  if (!serverUrl) {
    await startLocalServer();
  }

  mainWindow = new BrowserWindow({
    width: 1320,
    height: 800,
    minWidth: 760,
    minHeight: 500,
    frame: false,
    backgroundColor: '#0C0C0F',
    show: false,
    autoHideMenuBar: true,
    alwaysOnTop: Boolean(prefs.alwaysOnTop),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  mainWindow.loadURL(serverUrl);

  mainWindow.once('ready-to-show', () => {
    setPowerBlocker(Boolean(prefs.keepAwake));
    mainWindow.show();
  });

  mainWindow.on('minimize', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('window:visibility', false);
    }
  });

  mainWindow.on('restore', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('window:visibility', true);
    }
  });

  mainWindow.on('enter-full-screen', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('window:fullscreen-changed', true);
    }
  });

  mainWindow.on('leave-full-screen', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('window:fullscreen-changed', false);
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// --- IPC Handlers ---
ipcMain.handle('app:get-state', () => {
  const prefs = loadPrefs();
  return {
    prefs,
    sessions: loadSessions(),
    isFullscreen: mainWindow ? mainWindow.isFullScreen() : false,
    isAlwaysOnTop: mainWindow ? mainWindow.isAlwaysOnTop() : false,
    isKeepAwake: powerBlockerId !== null && powerSaveBlocker.isStarted(powerBlockerId)
  };
});

ipcMain.handle('prefs:update', (_event, partial) => savePrefs(partial));

ipcMain.handle('sessions:save', (_event, sessions) => saveSessions(sessions));

ipcMain.handle('sessions:export-csv', async (_event, csvText) => {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
      title: 'Export SOLARI-01 Time Logbook',
      defaultPath: `solari-01-timelog-${today}.csv`,
      filters: [{ name: 'CSV Spreadsheet', extensions: ['csv'] }]
    });
    if (canceled || !filePath) return { ok: false, canceled: true };
    fs.writeFileSync(filePath, csvText, 'utf8');
    return { ok: true, filePath };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('window:minimize', () => { if (mainWindow) mainWindow.minimize(); });
ipcMain.handle('window:close', () => { if (mainWindow) mainWindow.close(); });

ipcMain.handle('window:toggle-fullscreen', () => {
  if (!mainWindow) return false;
  const next = !mainWindow.isFullScreen();
  mainWindow.setFullScreen(next);
  return next;
});

ipcMain.handle('window:exit-fullscreen', () => {
  if (!mainWindow) return false;
  if (mainWindow.isFullScreen()) mainWindow.setFullScreen(false);
  return false;
});

ipcMain.handle('window:toggle-pin', () => {
  if (!mainWindow) return false;
  const next = !mainWindow.isAlwaysOnTop();
  mainWindow.setAlwaysOnTop(next, 'screen-saver');
  savePrefs({ alwaysOnTop: next });
  return next;
});

ipcMain.handle('window:toggle-awake', () => {
  const currentlyActive = powerBlockerId !== null && powerSaveBlocker.isStarted(powerBlockerId);
  const next = setPowerBlocker(!currentlyActive);
  savePrefs({ keepAwake: next });
  return next;
});

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  setPowerBlocker(false);
  if (localServer) {
    try { localServer.close(); } catch {}
    localServer = null;
  }
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
  setPowerBlocker(false);
  if (localServer) {
    try { localServer.close(); } catch {}
    localServer = null;
  }
});
