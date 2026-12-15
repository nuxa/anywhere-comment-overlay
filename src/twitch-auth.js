// Twitchログイン（Device Code Grant Flow）と、フォロー中で配信中のチャンネル取得。
// アプリにパスワードを入力せず、ブラウザでコードを入れてもらう方式。
// fetch とトークン保存先は差し替え可能（テスト用）。
const ID = 'https://id.twitch.tv/oauth2';
const HELIX = 'https://api.twitch.tv/helix';
const SCOPES = 'user:read:follows';

class TwitchAuth {
  constructor({ clientId, fetchImpl, loadToken, saveToken, now }) {
    this.clientId = clientId;
    this.fetch = fetchImpl || fetch;
    this.loadToken = loadToken || (() => null);
    this.saveToken = saveToken || (() => {});
    this.now = now || (() => Date.now());
    this.token = this.loadToken();
  }

  isLoggedIn() { return !!(this.token && this.token.access_token); }

  // 1. ログイン開始：ブラウザで入力するコードを受け取る
  async startDeviceLogin() {
    if (!this.clientId) throw new Error('クライアントIDが未設定です');
    const r = await this.fetch(`${ID}/device`, {
      method: 'POST',
      body: new URLSearchParams({ client_id: this.clientId, scopes: SCOPES }),
    });
    const j = await r.json();
    if (!r.ok) throw new Error(j.message || 'ログインを開始できませんでした');
    return {
      deviceCode: j.device_code,
      userCode: j.user_code,
      verificationUri: j.verification_uri,
      intervalMs: (j.interval || 5) * 1000,
      expiresAt: this.now() + (j.expires_in || 1800) * 1000,
    };
  }

  // 2. ユーザーがブラウザで承認するまで待つ。承認されたら true
  //    'authorization_pending' の間は sleep して再試行する
  async waitForApproval(login, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), isCancelled = () => false) {
    while (this.now() < login.expiresAt) {
      if (isCancelled()) return false;
      const r = await this.fetch(`${ID}/token`, {
        method: 'POST',
        body: new URLSearchParams({
          client_id: this.clientId,
          scopes: SCOPES,
          device_code: login.deviceCode,
          grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
        }),
      });
      const j = await r.json();
      if (r.ok && j.access_token) {
        this.setToken(j);
        return true;
      }
      const msg = String(j.message || '');
      if (!/authorization_pending|slow_down/.test(msg)) throw new Error(msg || 'ログインに失敗しました');
      await sleep(login.intervalMs);
    }
    throw new Error('コードの有効期限が切れました。もう一度ログインしてください');
  }

  setToken(j) {
    this.token = { access_token: j.access_token, refresh_token: j.refresh_token, user_id: this.token && this.token.user_id };
    this.saveToken(this.token);
  }

  logout() {
    this.token = null;
    this.saveToken(null);
  }

  async refresh() {
    if (!this.token || !this.token.refresh_token) { this.logout(); return false; }
    const r = await this.fetch(`${ID}/token`, {
      method: 'POST',
      body: new URLSearchParams({
        client_id: this.clientId,
        grant_type: 'refresh_token',
        refresh_token: this.token.refresh_token,
      }),
    });
    const j = await r.json();
    if (!r.ok || !j.access_token) { this.logout(); return false; }
    const userId = this.token.user_id;
    this.setToken(j);
    this.token.user_id = userId;
    this.saveToken(this.token);
    return true;
  }

  // 期限切れ(401)なら1回だけリフレッシュしてやり直す
  async helix(pathAndQuery, retried = false) {
    const r = await this.fetch(`${HELIX}${pathAndQuery}`, {
      headers: { 'Client-Id': this.clientId, Authorization: `Bearer ${this.token.access_token}` },
    });
    if (r.status === 401 && !retried && await this.refresh()) return this.helix(pathAndQuery, true);
    if (r.status === 401) throw new Error('ログインが切れました。もう一度ログインしてください');
    const j = await r.json();
    if (!r.ok) throw new Error(j.message || `Twitch API エラー (${r.status})`);
    return j;
  }

  async userId() {
    if (this.token.user_id) return this.token.user_id;
    const j = await this.helix('/users');
    this.token.user_id = j.data && j.data[0] && j.data[0].id;
    this.saveToken(this.token);
    return this.token.user_id;
  }

  // フォロー中で配信中のチャンネル（視聴者数の多い順）
  async followedLive() {
    if (!this.isLoggedIn()) return [];
    const uid = await this.userId();
    const out = [];
    let cursor = '';
    for (let page = 0; page < 5; page++) {
      const j = await this.helix(`/streams/followed?user_id=${encodeURIComponent(uid)}&first=100${cursor ? `&after=${encodeURIComponent(cursor)}` : ''}`);
      for (const s of j.data || []) {
        out.push({ login: s.user_login, name: s.user_name, game: s.game_name, title: s.title, viewers: s.viewer_count });
      }
      cursor = j.pagination && j.pagination.cursor;
      if (!cursor) break;
    }
    return out.sort((a, b) => b.viewers - a.viewers);
  }
}

module.exports = TwitchAuth;
