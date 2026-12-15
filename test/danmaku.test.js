const test = require('node:test');
const assert = require('node:assert/strict');

// DOMなしで動かすため、ウィンドウサイズだけ用意する
global.window = { innerWidth: 1920, innerHeight: 1000 };
const Danmaku = require('../src/renderer/danmaku.js');

function make(opts = {}) {
  return new Danmaku({ children: [] }, { fontSize: 40, durationSec: 6, ...opts });
}

test('上下の余白からレーン数と開始位置を決める', () => {
  const d = make({ topMarginPct: 10, bottomMarginPct: 20 }); // 100px〜800px、1レーン52px
  assert.equal(d.top, 100);
  assert.equal(d.laneCount, Math.floor(700 / 52));
});

test('余白が大きすぎても最低1レーンは確保する', () => {
  const d = make({ topMarginPct: 60, bottomMarginPct: 60 });
  assert.equal(d.laneCount, 1);
});

test('空いているレーンは上から順に使う', () => {
  const d = make();
  assert.equal(d.pickLane(0, 0.5, 1920), 0);
});

test('前のコメントがまだ右端にいるレーンは避ける', () => {
  const d = make();
  d.lanes[0].tailFree = 1000; // 尾が抜けるのは1000ms後
  d.lanes[0].endAt = 6000;
  assert.equal(d.pickLane(0, 0.5, 1920), 1);
});

test('速いコメントが前のコメントに追いつくレーンは避ける', () => {
  const d = make();
  d.lanes[0].tailFree = 0;
  d.lanes[0].endAt = 5000; // 前のコメントは5秒後に左端
  // 新しいコメントは 1920/1.0 = 1920ms で左端に着く → 追いつくので不可
  assert.equal(d.pickLane(0, 1.0, 1920), 1);
});

test('全レーンが埋まっていたら一番早く空くレーンに重ねる', () => {
  const d = make({ topMarginPct: 0, bottomMarginPct: 85 }); // 150px → 2レーン
  assert.equal(d.laneCount, 2);
  d.lanes[0].tailFree = 3000; d.lanes[0].endAt = 6000;
  d.lanes[1].tailFree = 1000; d.lanes[1].endAt = 6000;
  assert.equal(d.pickLane(0, 0.5, 1920), 1);
});

test('NGワードは大文字小文字を区別せず、エモート名も対象', () => {
  const msg = { parts: [{ type: 'text', text: 'これはSPAMです' }, { type: 'emote', alt: 'BadEmote' }] };
  assert.equal(Danmaku.isNg(msg, ['spam']), true);
  assert.equal(Danmaku.isNg(msg, ['bademote']), true);
  assert.equal(Danmaku.isNg(msg, ['ok']), false);
  assert.equal(Danmaku.isNg(msg, []), false);
});
