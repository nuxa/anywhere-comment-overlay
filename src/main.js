// 透過・最前面・クリック透過のオーバーレイウィンドウを作る。
// ゲームのプロセスには一切触れない（注入・フックなし）。
const {
  app, BrowserWindow, screen, globalShortcut, ipcMain, Tray, Menu, nativeImage, Notification,
} = require('electron');
const path = require('path');
const { DEFAULTS, createStore } = require('./settings');
const settingsStore = createStore(() => app.getPath('userData'));
const ProcessGuard = require('./process-guard');

const isDemo = process.argv.includes('--demo');
const ICON = path.join(__dirname, '..', 'assets', process.platform === 'win32' ? 'icon.ico' : 'icon32.png');

let settings;
let overlay = null;        // オーバーレイのウィンドウ
let settingsWin = null;    // 設定画面
let tray = null;
let userVisible = true;    // ホットキー/トレイでの表示ON/OFF
let blockedBy = null;      // 検知したアンチチート対象のプロセス名
let topTimer = null;

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  // すでに起動中にもう一度 起動.bat / ショートカットを実行したら、設定画面を開く
  app.on('second-instance', () => {
    if (app.isReady()) openSettings();
  });
}

function targetDisplay() {
  const displays = screen.getAllDisplays();
  return displays[settings.display] || screen.getPrimaryDisplay();
}

function createOverlay() {
  if (overlay) return;
  const { x, y, width, height } = targetDisplay().bounds;
  overlay = new BrowserWindow({
    x, y, width, height,
    transparent: true,
    frame: false,
    resizable: false,
    movable: false,
    focusable: false,      // ゲームからフォーカスを奪わない
    skipTaskbar: true,
    hasShadow: false,
    alwaysOnTop: true,
    show: false,
    title: 'comment-overlay',
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });
  overlay.setAlwaysOnTop(true, 'screen-saver');
  overlay.setIgnoreMouseEvents(true);
  overlay.setContentProtection(!!settings.hideFromCapture);
  overlay.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  overlay.once('ready-to-show', () => applyVisibility());
  overlay.on('closed', () => { overlay = null; });

  // 他のウィンドウが最前面を取り返したときの保険
  clearInterval(topTimer);
  topTimer = setInterval(() => {
    if (overlay && !overlay.isDestroyed() && overlay.isVisible()) overlay.moveTop();
  }, 2000);
}

function destroyOverlay() {
  clearInterval(topTimer);
  if (overlay && !overlay.isDestroyed()) overlay.destroy();
  overlay = null;
}

function applyVisibility() {
  if (!overlay) return;
  if (userVisible) { overlay.showInactive(); overlay.moveTop(); } else overlay.hide();
  overlay.webContents.send('set-paused', !userVisible);
  updateTray();
}

function toggleVisible() {
  userVisible = !userVisible;
  applyVisibility();
  updateTray();
}

function recreateOverlay() {
  destroyOverlay();
  if (!blockedBy) createOverlay();
}

function openSettings() {
  if (settingsWin) { settingsWin.show(); settingsWin.focus(); return; }
  settingsWin = new BrowserWindow({
    width: 560, height: 820,
    title: 'コメントオーバーレイ 設定',
    icon: ICON,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  settingsWin.loadFile(path.join(__dirname, 'settings-ui', 'settings.html'));
  if (overlay) overlay.webContents.send('preview-area', true);
  settingsWin.on('closed', () => {
    settingsWin = null;
    if (overlay) overlay.webContents.send('preview-area', false);
  });
}

function notify(body) {
  if (Notification.isSupported()) new Notification({ title: 'コメントオーバーレイ', body, icon: ICON }).show();
}

function updateTray() {
  if (!tray) return;
  const state = blockedBy ? `停止中（${blockedBy} を検知）` : userVisible ? '表示中' : '非表示';
  tray.setToolTip('コメントオーバーレイ: ' + state);
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: state, enabled: false },
    { type: 'separator' },
    { label: '表示 ON/OFF（Ctrl+Shift+F10）', click: toggleVisible, enabled: !blockedBy },
    { label: '統計表示 ON/OFF（Ctrl+Shift+F11）', click: () => overlay && overlay.webContents.send('toggle-stats'), enabled: !!overlay },
    { label: '設定…', click: openSettings },
    { type: 'separator' },
    { label: '終了（Ctrl+Shift+F12）', click: () => app.quit() },
  ]));
}

const guard = new ProcessGuard((hit) => {
  blockedBy = hit;
  if (hit) {
    destroyOverlay();
    notify(`${hit} を検知したので、オーバーレイを閉じました。ゲーム終了後に自動で再開します。`);
  } else {
    createOverlay();
  }
  updateTray();
});

// ---- 設定画面・オーバーレイとのやりとり ----
ipcMain.handle('get-config', () => ({ ...settings, demo: isDemo }));
ipcMain.handle('get-displays', () => screen.getAllDisplays().map((d, i) => ({
  index: i,
  label: `${i + 1}: ${d.size.width}×${d.size.height}${d.id === screen.getPrimaryDisplay().id ? '（メイン）' : ''}`,
})));
ipcMain.handle('save-settings', (_e, s) => {
  const { demo, ...rest } = s || {};
  settings = settingsStore.save(rest);
  guard.setNames(settings.autoStopForAntiCheat ? settings.blockedProcesses : []);
  guard.check();
  recreateOverlay();
  if (settingsWin && overlay) {
    overlay.webContents.once('did-finish-load', () => overlay && overlay.webContents.send('preview-area', true));
  }
  return settings;
});
ipcMain.handle('get-defaults', () => DEFAULTS);
// 設定画面でスライダーを動かしている間、保存せずにオーバーレイへ即反映する
ipcMain.on('preview-settings', (_e, partial) => {
  if (overlay) overlay.webContents.send('preview-settings', partial);
});

app.whenReady().then(() => {
  if (!gotLock) return;
  settings = settingsStore.load();

  tray = new Tray(nativeImage.createFromPath(ICON));
  tray.on('click', openSettings);
  updateTray();

  guard.setNames(settings.autoStopForAntiCheat ? settings.blockedProcesses : []);
  guard.start();
  createOverlay();

  // 初回（チャンネル未設定）は設定画面を開く
  if (!settings.channel && !isDemo) openSettings();

  globalShortcut.register('Control+Shift+F10', toggleVisible);
  globalShortcut.register('Control+Shift+F11', () => overlay && overlay.webContents.send('toggle-stats'));
  globalShortcut.register('Control+Shift+F12', () => app.quit());

  screen.on('display-removed', recreateOverlay);
  screen.on('display-added', recreateOverlay);
});

app.on('will-quit', () => globalShortcut.unregisterAll());
// 設定画面を閉じてもトレイに常駐し続ける
app.on('window-all-closed', () => {});
