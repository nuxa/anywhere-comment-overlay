const test = require('node:test');
const assert = require('node:assert/strict');
const ProcessGuard = require('../src/process-guard.js');

const SAMPLE = [
  '"System Idle Process","0","Services","0","8 K"',
  '"League of Legends.exe","1234","Console","1","1,234,567 K"',
  '"Cyberpunk2077.exe","5678","Console","1","9,999 K"',
  '',
].join('\r\n');

test('tasklistの出力からプロセス名を取り出す', () => {
  const s = ProcessGuard.parseTasklist(SAMPLE);
  assert.ok(s.has('league of legends.exe'));
  assert.ok(s.has('cyberpunk2077.exe'));
  assert.equal(s.size, 3);
});

test('監視対象が動いていれば、その名前を返す（大文字小文字は無視）', () => {
  const s = ProcessGuard.parseTasklist(SAMPLE);
  assert.equal(ProcessGuard.findBlocked(s, ['VALORANT-Win64-Shipping.exe', 'League of Legends.exe']), 'league of legends.exe');
});

test('監視対象が動いていなければ null', () => {
  const s = ProcessGuard.parseTasklist(SAMPLE);
  assert.equal(ProcessGuard.findBlocked(s, ['VALORANT-Win64-Shipping.exe']), null);
  assert.equal(ProcessGuard.findBlocked(s, []), null);
});

test('状態が変わったときだけ通知する', () => {
  const calls = [];
  const g = new ProcessGuard((hit) => calls.push(hit));
  g.update('a.exe'); g.update('a.exe'); g.update(null); g.update(null);
  assert.deepEqual(calls, ['a.exe', null]);
});
