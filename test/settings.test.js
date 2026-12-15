const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { DEFAULTS, withDefaults, createStore, migrateDir } = require('../src/settings.js');
const N = require('../src/settings-ui/normalize.js');

test('保存ファイルがないときは初期値', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'co-'));
  assert.deepEqual(createStore(dir).load(), DEFAULTS);
});

test('保存して読み直すと同じ値。足りない項目は初期値で埋まる', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'co-'));
  const store = createStore(dir);
  store.save({ channel: 'foo', opacity: 0.5 });
  const s = store.load();
  assert.equal(s.channel, 'foo');
  assert.equal(s.opacity, 0.5);
  assert.equal(s.fontSize, DEFAULTS.fontSize);
});

test('壊れた設定ファイルでも初期値で起動できる', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'co-'));
  fs.writeFileSync(path.join(dir, 'settings.json'), '{broken');
  assert.deepEqual(createStore(dir).load(), DEFAULTS);
});

test('初期値の配列を書き換えても DEFAULTS は汚れない', () => {
  const s = withDefaults();
  s.blockedProcesses.push('x.exe');
  assert.ok(!DEFAULTS.blockedProcesses.includes('x.exe'));
});

test('初期値でLoLとVALORANTを自動停止の対象にしている', () => {
  assert.equal(DEFAULTS.autoStopForAntiCheat, true);
  assert.ok(DEFAULTS.blockedProcesses.includes('League of Legends.exe'));
  assert.ok(DEFAULTS.blockedProcesses.includes('VALORANT-Win64-Shipping.exe'));
});

test('チャンネル名はURLや#付きでも正規化する', () => {
  assert.equal(N.channel('https://www.twitch.tv/StylishNoob4?sr=a'), 'stylishnoob4');
  assert.equal(N.channel('#Foo'), 'foo');
  assert.equal(N.channel('  bar  '), 'bar');
  assert.equal(N.channel(''), '');
});

test('透過率と不透明度を相互に変換できる', () => {
  assert.equal(N.transparencyToOpacity(0), 1);
  assert.equal(N.transparencyToOpacity(30), 0.7);
  assert.equal(N.transparencyToOpacity(150), 0);
  assert.equal(N.opacityToTransparency(0.7), 30);
  assert.equal(N.opacityToTransparency(undefined), 0);
});

test('複数行の入力は空行を除いて配列にする', () => {
  assert.deepEqual(N.lines('a\r\n\n  b \n'), ['a', 'b']);
});

test('クリップボードのTwitch URLからチャンネル名を取り出す', () => {
  assert.equal(N.channelFromUrl('https://www.twitch.tv/StylishNoob4'), 'stylishnoob4');
  assert.equal(N.channelFromUrl('twitch.tv/foo_bar?sr=a'), 'foo_bar');
  assert.equal(N.channelFromUrl('https://www.twitch.tv/cr_vanilla'), 'cr_vanilla');
  assert.equal(N.channelFromUrl('https://www.twitch.tv/sen10ce3\r\n'), 'sen10ce3');
  assert.equal(N.channelFromUrl('https://m.twitch.tv/foo/videos'), 'foo');
  assert.equal(N.channelFromUrl('https://www.twitch.tv/directory/category/x'), null);
  assert.equal(N.channelFromUrl('https://www.youtube.com/watch?v=x'), null);
  assert.equal(N.channelFromUrl('ただの文章 twitch.tv/foo'), null);
  assert.equal(N.channelFromUrl(''), null);
});

test('最近使ったチャンネルは新しい順・重複なし・最大件数まで', () => {
  assert.deepEqual(N.pushRecent(['a', 'b', 'c'], 'b'), ['b', 'a', 'c']);
  assert.deepEqual(N.pushRecent(['a', 'b'], 'C', 2), ['c', 'a']);
  assert.deepEqual(N.pushRecent(undefined, 'x'), ['x']);
  assert.deepEqual(N.pushRecent(['a'], ''), ['a']);
});

test('フォロー一覧用のクライアントIDが初期値に入っている', () => {
  assert.ok(DEFAULTS.twitchClientId.length > 10);
  assert.deepEqual(DEFAULTS.recentChannels, []);
});

test('旧フォルダの設定とログイン情報を新フォルダへ一度だけ引き継ぐ', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'co-'));
  const oldDir = path.join(base, 'comment-overlay');
  const newDir = path.join(base, 'anywhere-comment-overlay');
  fs.mkdirSync(oldDir);
  fs.writeFileSync(path.join(oldDir, 'settings.json'), '{"channel":"foo"}');
  fs.writeFileSync(path.join(oldDir, 'twitch-token.bin'), 'x');
  assert.equal(migrateDir(oldDir, newDir), true);
  assert.equal(createStore(newDir).load().channel, 'foo');
  assert.ok(fs.existsSync(path.join(newDir, 'twitch-token.bin')));
  // 2回目は何もしない（新しい設定を上書きしない）
  fs.writeFileSync(path.join(oldDir, 'settings.json'), '{"channel":"old"}');
  assert.equal(migrateDir(oldDir, newDir), false);
  assert.equal(createStore(newDir).load().channel, 'foo');
});

test('旧フォルダがなければ何もしない', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'co-'));
  assert.equal(migrateDir(path.join(base, 'a'), path.join(base, 'b')), false);
  assert.ok(!fs.existsSync(path.join(base, 'b')));
});
