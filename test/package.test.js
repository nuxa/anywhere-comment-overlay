const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

test('アプリ名に商標（Twitch）を含めない', () => {
  assert.doesNotMatch(pkg.productName, /twitch/i);
  assert.doesNotMatch(pkg.build.productName, /twitch/i);
  assert.doesNotMatch(pkg.name, /twitch/i);
});

test('Windows用のNSISインストーラーを作る設定になっている', () => {
  const t = pkg.build.win.target.map((x) => x.target || x);
  assert.ok(t.includes('nsis'));
  assert.ok(fs.existsSync(path.join(root, pkg.build.win.icon)), 'アイコンがない');
});

test('アプリに必要なファイルがパッケージに含まれる', () => {
  for (const f of ['src/**/*', 'assets/**/*', 'package.json', 'LICENSE']) {
    assert.ok(pkg.build.files.includes(f), f);
  }
  assert.ok(fs.existsSync(path.join(root, 'LICENSE')));
  assert.equal(pkg.license, 'MIT');
});

test('自動アップデートはGitHub Releasesを見る', () => {
  const pub = pkg.build.publish[0];
  assert.equal(pub.provider, 'github');
  assert.ok(pub.owner && pub.repo);
  assert.ok(pkg.dependencies['electron-updater'], 'electron-updater は実行時に必要');
});

test('main.jsのappIdとビルド設定のappIdが一致する', () => {
  const main = fs.readFileSync(path.join(root, 'src/main.js'), 'utf8');
  assert.ok(main.includes(`setAppUserModelId('${pkg.build.appId}')`));
});

test('設定の保存先フォルダ名を固定している（productName変更で設定が消えないように）', () => {
  const main = fs.readFileSync(path.join(root, 'src/main.js'), 'utf8');
  assert.match(main, /path\.join\(app\.getPath\('appData'\), 'anywhere-comment-overlay'\)/);
  assert.match(main, /app\.setPath\('userData', USER_DATA\)/);
});

test('アプリ名は「どこでもコメントオーバーレイ」で統一し、exeのファイル名は英数字', () => {
  assert.equal(pkg.productName, 'どこでもコメントオーバーレイ');
  assert.equal(pkg.build.productName, 'どこでもコメントオーバーレイ');
  assert.equal(pkg.build.nsis.shortcutName, 'どこでもコメントオーバーレイ');
  assert.match(pkg.build.executableName, /^[A-Za-z0-9_-]+$/);
  assert.match(pkg.build.artifactName, /^[A-Za-z0-9_${}.-]+$/);
});

test('インストール先フォルダ名は英数字のパッケージ名（anywhere-comment-overlay）になる', () => {
  // 日本語の productName の場合、electron-builder は package.json の name をフォルダ名に使う
  assert.equal(pkg.name, 'anywhere-comment-overlay');
});
