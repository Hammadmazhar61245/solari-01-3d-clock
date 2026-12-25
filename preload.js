const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('solariAPI', {
  getState: () => ipcRenderer.invoke('app:get-state'),
  updatePrefs: (partial) => ipcRenderer.invoke('prefs:update', partial),
  saveSessions: (sessions) => ipcRenderer.invoke('sessions:save', sessions),
  exportCsv: (csvText) => ipcRenderer.invoke('sessions:export-csv', csvText),

  minimize: () => ipcRenderer.invoke('window:minimize'),
  close: () => ipcRenderer.invoke('window:close'),
  toggleFullscreen: () => ipcRenderer.invoke('window:toggle-fullscreen'),
  exitFullscreen: () => ipcRenderer.invoke('window:exit-fullscreen'),
  togglePin: () => ipcRenderer.invoke('window:toggle-pin'),
  toggleAwake: () => ipcRenderer.invoke('window:toggle-awake'),

  onVisibilityChange: (cb) => {
    ipcRenderer.on('window:visibility', (_event, visible) => cb(visible));
  },

  onFullscreenChange: (cb) => {
    ipcRenderer.on('window:fullscreen-changed', (_event, isFullscreen) => cb(isFullscreen));
  }
});
