// 設定画面の入力を整える（テストできるようにDOMから切り離してある）
const SettingsNormalize = {
  // "https://www.twitch.tv/Foo?x=1" や "#Foo" でも "foo" にする
  channel(input) {
    return String(input || '').trim()
      .replace(/^#/, '')
      .replace(/^.*twitch\.tv\//i, '')
      .replace(/[/?#].*$/, '')
      .toLowerCase();
  },
  // テキストエリアの複数行 → 空行を除いた配列
  lines(text) {
    return String(text || '').split(/\r?\n/).map((v) => v.trim()).filter(Boolean);
  },
  // 透過率(%) ⇔ 不透明度(0〜1)
  transparencyToOpacity(pct) {
    const p = Math.min(100, Math.max(0, Number(pct) || 0));
    return Math.round((1 - p / 100) * 100) / 100;
  },
  opacityToTransparency(opacity) {
    const o = opacity == null ? 1 : Math.min(1, Math.max(0, Number(opacity)));
    return Math.round((1 - o) * 100);
  },
};
if (typeof module !== 'undefined') module.exports = SettingsNormalize;
