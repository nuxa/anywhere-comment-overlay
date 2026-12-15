const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { DEFAULTS, withDefaults, createStore } = require('../src/settings.js');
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
