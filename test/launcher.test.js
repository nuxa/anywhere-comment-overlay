const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const bats = fs.readdirSync(root).filter((f) => f.endsWith('.bat'));

test('batファイルはすべてCRLF改行（cmd.exeで正しく動くように）', () => {
  assert.ok(bats.length >= 4);
  for (const f of bats) {
    const s = fs.readFileSync(path.join(root, f), 'latin1');
    assert.ok(!/[^\r]\n/.test(s), `${f} にLFだけの改行がある`);
  }
});

test('起動.bat は Electron本体がなければダウンロードしてから起動する', () => {
  const s = fs.readFileSync(path.join(root, '起動.bat'), 'latin1');
  const download = s.indexOf('node "node_modules\\electron\\install.js"');
  const launch = s.indexOf('start "" "node_modules\\electron\\dist\\electron.exe"');
  assert.ok(download > 0, 'install.js を実行していない');
  assert.ok(launch > download, '起動より前にダウンロードしていない');
});

test('設定画面のCSSで hidden 属性が display 指定に負けない', () => {
  const css = fs.readFileSync(path.join(root, 'src/settings-ui/settings.css'), 'utf8');
  assert.match(css, /\[hidden\]\s*\{\s*display:\s*none\s*!important/);
});

test('クリップボードは非同期APIとして await して読む（Electron 45〜）', () => {
  const main = fs.readFileSync(path.join(root, 'src/main.js'), 'utf8');
  assert.match(main, /await clipboard\.readText\(\)/);
});
