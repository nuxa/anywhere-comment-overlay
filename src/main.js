// 透過・最前面・クリック透過のオーバーレイウィンドウを作る。
// ゲームのプロセスには一切触れない（注入・フックなし）。
const {
  app, BrowserWindow, screen, globalShortcut, ipcMain, Tray, Menu, nativeImage, Notification,
  clipboard, shell, safeStorage,
} = require('electron');
const fs = require('fs');
const path = require('path');
const Normalize = require('./settings-ui/normalize');
const TwitchAuth = require('./twitch-auth');
const { DEFAULTS, createStore, migrateDir } = require('./settings');
const settingsStore = createStore(() => app.getPath('userData'));
const ProcessGuard = require('./process-guard');

const isDemo = process.argv.includes('--demo');

// 設定の保存先フォルダ名を固定する（%APPDATA%\anywhere-comment-overlay）。
// 旧名（comment-overlay）のフォルダがあれば、設定とログイン情報を引き継ぐ
const USER_DATA = path.join(app.getPath('appData'), 'anywhere-comment-overlay');
migrateDir(path.join(app.getPath('appData'), 'comment-overlay'), USER_DATA);
app.setPath('userData', USER_DATA);
// 通知やタスクバーでのアプリの識別子（インストーラーの appId と合わせる）
if (process.platform === 'win32') app.setAppUserModelId('io.github.nuxa.anywhere-comment-overlay');

// ---- 自動アップデート（インストーラー版のみ。GitHub Releases を見る） ----
let autoUpdater = null;
function setupAutoUpdate() {
  if (!app.isPackaged) return;
  try {
    ({ autoUpdater } = require('electron-updater'));
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.on('update-downloaded', (info) => {
      notify(`新しいバージョン ${info.version} を準備しました。次に終了したときに更新されます。`);
    });
    autoUpdater.on('error', (err) => console.error('[update]', err.message));
    autoUpdater.checkForUpdates().catch(() => {});
    // 起動しっぱなしでも6時間ごとに確認
    setInterval(() => autoUpdater.checkForUpdates().catch(() => {}), 6 * 60 * 60 * 1000);
  } catch (e) {
    console.error('[update] unavailable', e.message);
  }
}
async function checkUpdateManually() {
  if (!autoUpdater) { notify('アップデート確認はインストーラー版でのみ使えます。'); return; }
  try {
    const r = await autoUpdater.checkForUpdates();
    const latest = r && r.updateInfo && r.updateInfo.version;
    if (!latest || latest === app.getVersion()) notify(`最新版です（${app.getVersion()}）`);
    else notify(`新しいバージョン ${latest} をダウンロードしています…`);
  } catch (e) {
    notify('アップデートを確認できませんでした: ' + e.message);
  }
}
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
    title: 'AnywhereCommentOverlay',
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
    title: 'どこでもコメントオーバーレイ 設定',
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
  if (Notification.isSupported()) new Notification({ title: 'どこでもコメントオーバーレイ', body, icon: ICON }).show();
}

function updateTray() {
  if (!tray) return;
  const state = blockedBy ? `停止中（${blockedBy} を検知）` : userVisible ? '表示中' : '非表示';
  tray.setToolTip('どこでもコメントオーバーレイ: ' + state);
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: state, enabled: false },
    { type: 'separator' },
    { label: '表示 ON/OFF（Ctrl+Shift+F10）', click: toggleVisible, enabled: !blockedBy },
    { label: '統計表示 ON/OFF（Ctrl+Shift+F11）', click: () => overlay && overlay.webContents.send('toggle-stats'), enabled: !!overlay },
    { label: '設定…', click: openSettings },
    { label: `アップデートを確認（現在 ${app.getVersion()}）`, click: checkUpdateManually },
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
  rest.recentChannels = Normalize.pushRecent(settings.recentChannels, rest.channel);
  settings = settingsStore.save(rest);
  if (!twitchAuth || twitchAuth.clientId !== settings.twitchClientId) twitchAuth = makeAuth();
  guard.setNames(settings.autoStopForAntiCheat ? settings.blockedProcesses : []);
  guard.check();
  recreateOverlay();
  if (settingsWin && overlay) {
    overlay.webContents.once('did-finish-load', () => overlay && overlay.webContents.send('preview-area', true));
  }
  return settings;
});
ipcMain.handle('get-defaults', () => DEFAULTS);

// クリップボードにTwitchのURLがあれば、そのチャンネル名
// Electron 45 では clipboard.readText() が Promise を返す
ipcMain.handle('clipboard-channel', async () => Normalize.channelFromUrl(await clipboard.readText()));

// ---- Twitchログイン（フォロー中の配信一覧用） ----
// トークンは Windows の資格情報で暗号化して保存する
const tokenFile = () => path.join(app.getPath('userData'), 'twitch-token.bin');
function loadToken() {
  try {
    const buf = fs.readFileSync(tokenFile());
    const json = safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(buf) : buf.toString('utf8');
    return JSON.parse(json);
  } catch { return null; }
}
function saveToken(t) {
  try {
    if (!t) { fs.rmSync(tokenFile(), { force: true }); return; }
    const json = JSON.stringify(t);
    fs.writeFileSync(tokenFile(), safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(json) : json);
  } catch (e) { console.error('token save failed', e.message); }
}
let twitchAuth = null;
let loginAttempt = 0;
function makeAuth() {
  return new TwitchAuth({ clientId: settings.twitchClientId, loadToken, saveToken });
}

ipcMain.handle('twitch-status', () => ({
  hasClientId: !!settings.twitchClientId,
  loggedIn: !!(twitchAuth && twitchAuth.isLoggedIn()),
}));
ipcMain.handle('twitch-login', async (e) => {
  const attempt = ++loginAttempt;
  const login = await twitchAuth.startDeviceLogin();
  shell.openExternal(login.verificationUri);
  // 承認待ちは裏で続け、結果を設定画面に知らせる
  twitchAuth.waitForApproval(login, undefined, () => attempt !== loginAttempt)
    .then((ok) => { if (ok && !e.sender.isDestroyed()) e.sender.send('twitch-login-result', { ok: true }); })
    .catch((err) => { if (!e.sender.isDestroyed()) e.sender.send('twitch-login-result', { ok: false, error: err.message }); });
  return { userCode: login.userCode, verificationUri: login.verificationUri };
});
ipcMain.handle('twitch-cancel-login', () => { loginAttempt++; });
ipcMain.handle('twitch-logout', () => { twitchAuth.logout(); });
ipcMain.handle('twitch-followed', async () => {
  try {
    return { ok: true, streams: await twitchAuth.followedLive() };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});
// 設定画面でスライダーを動かしている間、保存せずにオーバーレイへ即反映する
ipcMain.on('preview-settings', (_e, partial) => {
  if (overlay) overlay.webContents.send('preview-settings', partial);
});

app.whenReady().then(() => {
  if (!gotLock) return;
  settings = settingsStore.load();
  twitchAuth = makeAuth();

  tray = new Tray(nativeImage.createFromPath(ICON));
  tray.on('click', openSettings);
  updateTray();

  guard.setNames(settings.autoStopForAntiCheat ? settings.blockedProcesses : []);
  guard.start();
  createOverlay();
  setupAutoUpdate();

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
