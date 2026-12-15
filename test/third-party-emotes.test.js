const test = require('node:test');
const assert = require('node:assert/strict');
const ThirdPartyEmotes = require('../src/renderer/third-party-emotes.js');

function make() {
  const e = new ThirdPartyEmotes();
  e.addBttv([{ id: 'b1', code: 'catJAM' }]);
  e.add7tv([{ id: 's1', name: 'KEKW' }]);
  e.addFfz([{ code: 'OMEGALUL', images: { '1x': 'f1', '2x': 'f2' } }]);
  return e;
}

test('BTTV・7TV・FFZの各形式から画像URLを作る', () => {
  const e = make();
  assert.equal(e.map.get('catJAM'), 'https://cdn.betterttv.net/emote/b1/2x');
  assert.equal(e.map.get('KEKW'), 'https://cdn.7tv.app/emote/s1/2x.webp');
  assert.equal(e.map.get('OMEGALUL'), 'f2');
});

test('単語が完全に一致したときだけ画像にする', () => {
  const parts = make().apply([{ type: 'text', text: 'KEKW これは草 KEKWW catJAM' }]);
  assert.deepEqual(parts.map((p) => p.type), ['emote', 'text', 'emote']);
  assert.equal(parts[1].text, ' これは草 KEKWW ');
});

test('Twitchエモートの部分はそのまま残す', () => {
  const tw = { type: 'emote', url: 'x', alt: 'Kappa' };
  const parts = make().apply([tw, { type: 'text', text: ' KEKW' }]);
  assert.equal(parts[0], tw);
  assert.equal(parts[2].alt, 'KEKW');
});

test('壊れたAPI応答でも落ちない', () => {
  const e = new ThirdPartyEmotes();
  e.addBttv(null); e.add7tv(undefined); e.addFfz([{ code: 'x' }, null]);
  assert.equal(e.map.size, 0);
  const parts = [{ type: 'text', text: 'abc' }];
  assert.equal(e.apply(parts), parts);
});
