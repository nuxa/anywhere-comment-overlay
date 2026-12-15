// 設定の読み書き。保存先は %APPDATA%\comment-overlay\settings.json
const { app } = require('electron');
const fs = require('fs');
const path = require('path');

const DEFAULTS = {
  channel: '',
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

function filePath() {
  return path.join(app.getPath('userData'), 'settings.json');
}

function load() {
  try {
    const saved = JSON.parse(fs.readFileSync(filePath(), 'utf8'));
    return { ...DEFAULTS, ...saved };
  } catch {
    return { ...DEFAULTS };
  }
}

function save(s) {
  const merged = { ...DEFAULTS, ...s };
  fs.mkdirSync(path.dirname(filePath()), { recursive: true });
  fs.writeFileSync(filePath(), JSON.stringify(merged, null, 2), 'utf8');
  return merged;
}

module.exports = { DEFAULTS, load, save, filePath };
