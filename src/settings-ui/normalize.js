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
  // クリップボードの文字がTwitchチャンネルのURLなら、チャンネル名を返す（違えば null）
  channelFromUrl(text) {
    const m = String(text || '').trim().match(/^(?:https?:\/\/)?(?:www\.|m\.)?twitch\.tv\/([A-Za-z0-9_]{3,25})(?:[/?#]|$)/i);
    if (!m) return null;
    const name = m[1].toLowerCase();
    // チャンネルではないTwitchのページ
    const RESERVED = ['directory', 'videos', 'settings', 'search', 'downloads', 'turbo', 'subscriptions',
      'inventory', 'wallet', 'drops', 'friends', 'messages', 'payments', 'prime', 'jobs', 'p', 'store'];
    return RESERVED.includes(name) ? null : name;
  },
  // 最近使ったチャンネル：先頭に追加、重複を除き、最大 max 件
  pushRecent(list, channel, max = 10) {
    const ch = String(channel || '').toLowerCase();
    const rest = (list || []).filter((c) => c && c !== ch);
    return (ch ? [ch, ...rest] : rest).slice(0, max);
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
