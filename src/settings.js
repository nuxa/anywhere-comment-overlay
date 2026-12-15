// 設定の読み書き。保存先は %APPDATA%\anywhere-comment-overlay\settings.json
const fs = require('fs');
const path = require('path');

const DEFAULTS = {
  channel: '',
  recentChannels: [],      // 最近使ったチャンネル（新しい順）
  // フォロー中一覧用。dev.twitch.tv で登録した公開クライアントのID（秘密情報ではない）
  twitchClientId: 'bq9gzrr0955aktfxjamn4vs5zwrme5',
  display: 0,              // モニター番号（0から）
  fontSize: 36,
  durationSec: 6,          // 1コメントが画面を横切る秒数
  maxOnScreen: 60,         // 同時表示の上限
  opacity: 1.0,
  topMarginPct: 10,        // 画面上端から何%は流さない（HUD避け）
  bottomMarginPct: 25,     // 画面下端から何%は流さない
  showEmotes: true,
  thirdPartyEmotes: true,  // BTTV / 7TV / FFZ
  ngWords: [],             // 含むコメントは流さない
  hideFromCapture: false,  // 録画・配信キャプチャに映さない
  autoStopForAntiCheat: true,
  blockedProcesses: [      // 起動中はオーバーレイを完全に閉じる（Riot Vanguard対象など）
    'League of Legends.exe',
    'VALORANT-Win64-Shipping.exe',
  ],
  demoRatePerSec: 5,
};

// 保存されていない項目は初期値で埋める。配列は毎回コピーして初期値を汚さない
function withDefaults(s) {
  const merged = { ...DEFAULTS, ...(s || {}) };
  for (const k of Object.keys(DEFAULTS)) {
    if (Array.isArray(DEFAULTS[k])) merged[k] = Array.isArray(merged[k]) ? [...merged[k]] : [...DEFAULTS[k]];
  }
  return merged;
}

function createStore(dir) {
  const filePath = () => path.join(typeof dir === 'function' ? dir() : dir, 'settings.json');
  return {
    filePath,
    load() {
      try {
        return withDefaults(JSON.parse(fs.readFileSync(filePath(), 'utf8')));
      } catch {
        return withDefaults();
      }
    },
    save(s) {
      const merged = withDefaults(s);
      fs.mkdirSync(path.dirname(filePath()), { recursive: true });
      fs.writeFileSync(filePath(), JSON.stringify(merged, null, 2), 'utf8');
      return merged;
    },
  };
}

// 設定フォルダの名前を変えたとき、古いフォルダの中身を一度だけ引き継ぐ
function migrateDir(oldDir, newDir) {
  try {
    if (fs.existsSync(newDir) || !fs.existsSync(oldDir)) return false;
    fs.mkdirSync(newDir, { recursive: true });
    for (const f of ['settings.json', 'twitch-token.bin']) {
      const src = path.join(oldDir, f);
      if (fs.existsSync(src)) fs.copyFileSync(src, path.join(newDir, f));
    }
    return true;
  } catch {
    return false;
  }
}

module.exports = { DEFAULTS, withDefaults, createStore, migrateDir };
