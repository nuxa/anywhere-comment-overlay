// BTTV / 7TV / FFZ のエモート（グローバル＋チャンネル）を読み込み、
// 「エモート名 → 画像URL」の対応表を作る。取得に失敗したものは文字のまま流す。
class ThirdPartyEmotes {
  constructor() { this.map = new Map(); }

  async load(twitchUserId) {
    const jobs = [];
    if (!this.globalLoaded) {
      this.globalLoaded = true;
      jobs.push(
      this.fetchJson('https://api.betterttv.net/3/cached/emotes/global')
        .then((list) => this.addBttv(list)),
      this.fetchJson('https://api.betterttv.net/3/cached/frankerfacez/emotes/global')
        .then((list) => this.addFfz(list)),
      this.fetchJson('https://7tv.io/v3/emote-sets/global')
        .then((set) => this.add7tv(set && set.emotes)),
      );
    }
    if (twitchUserId) {
      jobs.push(
        this.fetchJson(`https://api.betterttv.net/3/cached/users/twitch/${twitchUserId}`)
          .then((u) => { this.addBttv(u && u.channelEmotes); this.addBttv(u && u.sharedEmotes); }),
        this.fetchJson(`https://api.betterttv.net/3/cached/frankerfacez/users/twitch/${twitchUserId}`)
          .then((list) => this.addFfz(list)),
        this.fetchJson(`https://7tv.io/v3/users/twitch/${twitchUserId}`)
          .then((u) => this.add7tv(u && u.emote_set && u.emote_set.emotes)),
      );
    }
    await Promise.allSettled(jobs);
    console.log('[emotes] third-party loaded:', this.map.size);
  }

  async fetchJson(url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(url + ' ' + r.status);
    return r.json();
  }

  addBttv(list) {
    for (const e of list || []) {
      if (e && e.code && e.id) this.map.set(e.code, `https://cdn.betterttv.net/emote/${e.id}/2x`);
    }
  }

  addFfz(list) {
    for (const e of list || []) {
      const img = e && e.images && (e.images['2x'] || e.images['1x']);
      if (e && e.code && img) this.map.set(e.code, img);
    }
  }

  add7tv(list) {
    for (const e of list || []) {
      if (e && e.name && e.id) this.map.set(e.name, `https://cdn.7tv.app/emote/${e.id}/2x.webp`);
    }
  }

  // 文字の部分を空白で区切り、エモート名と一致する単語を画像に置き換える
  apply(parts) {
    if (this.map.size === 0) return parts;
    const out = [];
    for (const p of parts) {
      if (p.type !== 'text') { out.push(p); continue; }
      for (const tok of p.text.split(/(\s+)/)) {
        const url = this.map.get(tok);
        if (url) out.push({ type: 'emote', url, alt: tok });
        else if (tok) {
          const last = out[out.length - 1];
          if (last && last.type === 'text') last.text += tok; else out.push({ type: 'text', text: tok });
        }
      }
    }
    return out;
  }
}
if (typeof module !== 'undefined') module.exports = ThirdPartyEmotes;
