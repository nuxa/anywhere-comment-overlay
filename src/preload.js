const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('overlay', {
  getConfig: () => ipcRenderer.invoke('get-config'),
  getDefaults: () => ipcRenderer.invoke('get-defaults'),
  getDisplays: () => ipcRenderer.invoke('get-displays'),
  clipboardChannel: () => ipcRenderer.invoke('clipboard-channel'),
  twitchStatus: () => ipcRenderer.invoke('twitch-status'),
  twitchLogin: () => ipcRenderer.invoke('twitch-login'),
  twitchCancelLogin: () => ipcRenderer.invoke('twitch-cancel-login'),
  twitchLogout: () => ipcRenderer.invoke('twitch-logout'),
  twitchFollowed: () => ipcRenderer.invoke('twitch-followed'),
  onTwitchLoginResult: (cb) => ipcRenderer.on('twitch-login-result', (_e, v) => cb(v)),
  saveSettings: (s) => ipcRenderer.invoke('save-settings', s),
  onToggleStats: (cb) => ipcRenderer.on('toggle-stats', cb),
  onPaused: (cb) => ipcRenderer.on('set-paused', (_e, v) => cb(v)),
  previewSettings: (partial) => ipcRenderer.send('preview-settings', partial),
  onPreviewSettings: (cb) => ipcRenderer.on('preview-settings', (_e, v) => cb(v)),
  onPreviewArea: (cb) => ipcRenderer.on('preview-area', (_e, v) => cb(v)),
});
