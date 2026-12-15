const test = require('node:test');
const assert = require('node:assert/strict');
const TwitchSource = require('../src/renderer/twitch-source.js');

test('PRIVMSGのタグ・送信者・本文を分解できる', () => {
  const m = TwitchSource.parse('@color=#FF0000;display-name=テスト :abc!abc@abc.tmi.twitch.tv PRIVMSG #ch :こんにちは :) です');
  assert.equal(m.command, 'PRIVMSG');
  assert.equal(m.nick, 'abc');
  assert.equal(m.tags['display-name'], 'テスト');
  assert.equal(m.tags.color, '#FF0000');
  assert.equal(m.text, 'こんにちは :) です');
});

test('タグなしの行やPINGも壊れずに分解できる', () => {
  assert.equal(TwitchSource.parse('PING :tmi.twitch.tv').command, 'PING');
  const r = TwitchSource.parse('@room-id=12345;slow=0 :tmi.twitch.tv ROOMSTATE #ch');
  assert.equal(r.command, 'ROOMSTATE');
  assert.equal(r.tags['room-id'], '12345');
});

test('エモートがないときは本文1つだけ', () => {
  assert.deepEqual(TwitchSource.splitEmotes('草', ''), [{ type: 'text', text: '草' }]);
});

test('エモート位置で本文を文字と画像に分ける', () => {
  // "Kappa 草ww Kappa": Kappa は 0-4 と 10-14
  const parts = TwitchSource.splitEmotes('Kappa 草ww Kappa', '25:0-4,10-14');
  assert.deepEqual(parts.map((p) => p.type), ['emote', 'text', 'emote']);
  assert.equal(parts[0].alt, 'Kappa');
  assert.equal(parts[1].text, ' 草ww ');
  assert.equal(parts[2].alt, 'Kappa');
  assert.match(parts[0].url, /emoticons\/v2\/25\/default\/dark\/3\.0$/);
});

test('絵文字（サロゲートペア）があっても位置がずれない', () => {
  // 😂 は1コードポイント。Kappa は 2-6
  const parts = TwitchSource.splitEmotes('😂 Kappa', '25:2-6');
  assert.equal(parts[0].text, '😂 ');
  assert.equal(parts[1].alt, 'Kappa');
});

test('複数種類のエモートを位置順に並べる', () => {
  const parts = TwitchSource.splitEmotes('A B', '2:2-2/1:0-0');
  assert.deepEqual(parts.map((p) => p.alt ?? p.text), ['A', ' ', 'B']);
  assert.match(parts[0].url, /\/1\//);
  assert.match(parts[2].url, /\/2\//);
});
