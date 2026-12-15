const test = require('node:test');
const assert = require('node:assert/strict');
const TwitchAuth = require('../src/twitch-auth.js');

// 呼ばれたURLを記録し、用意した応答を順に返す偽fetch
function fakeFetch(responses) {
  const calls = [];
  const fn = async (url, opts = {}) => {
    calls.push({ url, opts, body: opts.body ? Object.fromEntries(opts.body) : null });
    const r = responses.shift();
    if (!r) throw new Error('unexpected fetch ' + url);
    return { ok: r.status === undefined || r.status < 400, status: r.status || 200, json: async () => r.body };
  };
  fn.calls = calls;
  return fn;
}

function make(responses, token = null) {
  let saved = token;
  const f = fakeFetch(responses);
  const auth = new TwitchAuth({
    clientId: 'cid', fetchImpl: f, loadToken: () => saved, saveToken: (t) => { saved = t; }, now: () => 0,
  });
  return { auth, f, saved: () => saved };
}

test('クライアントIDがなければログインを始めない', async () => {
  const auth = new TwitchAuth({ clientId: '', fetchImpl: fakeFetch([]) });
  await assert.rejects(auth.startDeviceLogin(), /クライアントID/);
});

test('ログイン開始で、入力コードとURLを受け取る', async () => {
  const { auth, f } = make([{ body: { device_code: 'dc', user_code: 'ABCD1234', verification_uri: 'https://www.twitch.tv/activate?device-code=ABCD1234', interval: 5, expires_in: 1800 } }]);
  const l = await auth.startDeviceLogin();
  assert.equal(l.userCode, 'ABCD1234');
  assert.match(l.verificationUri, /twitch\.tv\/activate/);
  assert.equal(f.calls[0].body.client_id, 'cid');
  assert.equal(f.calls[0].body.scopes, 'user:read:follows');
});

test('承認待ちの間は再試行し、承認されたらトークンを保存する', async () => {
  const { auth, f, saved } = make([
    { status: 400, body: { message: 'authorization_pending' } },
    { status: 400, body: { message: 'authorization_pending' } },
    { body: { access_token: 'at', refresh_token: 'rt' } },
  ]);
  const sleeps = [];
  const ok = await auth.waitForApproval({ deviceCode: 'dc', intervalMs: 5000, expiresAt: 1 }, async (ms) => sleeps.push(ms));
  assert.equal(ok, true);
  assert.deepEqual(sleeps, [5000, 5000]);
  assert.equal(saved().access_token, 'at');
  assert.equal(f.calls[2].body.grant_type, 'urn:ietf:params:oauth:grant-type:device_code');
  assert.equal(auth.isLoggedIn(), true);
});

test('拒否されたらエラーにする', async () => {
  const { auth } = make([{ status: 400, body: { message: 'access_denied' } }]);
  await assert.rejects(auth.waitForApproval({ deviceCode: 'dc', intervalMs: 1, expiresAt: 1 }, async () => {}), /access_denied/);
});

test('キャンセルされたら待つのをやめる', async () => {
  const { auth } = make([]);
  assert.equal(await auth.waitForApproval({ deviceCode: 'dc', intervalMs: 1, expiresAt: 1 }, async () => {}, () => true), false);
});

test('フォロー中の配信を視聴者数の多い順に返す（ページ送り対応）', async () => {
  const { auth, f } = make([
    { body: { data: [{ id: '42' }] } },
    { body: { data: [{ user_login: 'a', user_name: 'A', game_name: 'G', title: 't', viewer_count: 10 }], pagination: { cursor: 'c1' } } },
    { body: { data: [{ user_login: 'b', user_name: 'B', game_name: 'H', title: 'u', viewer_count: 500 }], pagination: {} } },
  ], { access_token: 'at', refresh_token: 'rt' });
  const list = await auth.followedLive();
  assert.deepEqual(list.map((s) => s.login), ['b', 'a']);
  assert.match(f.calls[1].url, /streams\/followed\?user_id=42&first=100$/);
  assert.match(f.calls[2].url, /after=c1/);
  assert.equal(f.calls[1].opts.headers['Client-Id'], 'cid');
  assert.equal(f.calls[1].opts.headers.Authorization, 'Bearer at');
});

test('期限切れなら1回だけリフレッシュしてやり直す', async () => {
  const { auth, saved } = make([
    { status: 401, body: {} },
    { body: { access_token: 'at2', refresh_token: 'rt2' } },
    { body: { data: [], pagination: {} } },
  ], { access_token: 'at', refresh_token: 'rt', user_id: '42' });
  assert.deepEqual(await auth.followedLive(), []);
  assert.equal(saved().access_token, 'at2');
  assert.equal(saved().user_id, '42');
});

test('リフレッシュも失敗したらログアウト状態にする', async () => {
  const { auth, saved } = make([
    { status: 401, body: {} },
    { status: 400, body: { message: 'Invalid refresh token' } },
  ], { access_token: 'at', refresh_token: 'rt', user_id: '42' });
  await assert.rejects(auth.followedLive(), /ログインが切れました/);
  assert.equal(auth.isLoggedIn(), false);
  assert.equal(saved(), null);
});

test('未ログインなら空の一覧', async () => {
  const { auth } = make([]);
  assert.deepEqual(await auth.followedLive(), []);
});
