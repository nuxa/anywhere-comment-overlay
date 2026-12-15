const form = document.getElementById('f');
const LIST_FIELDS = ['ngWords', 'blockedProcesses'];
const NUM_FIELDS = ['display', 'fontSize', 'durationSec', 'maxOnScreen', 'topMarginPct', 'bottomMarginPct'];
const BOOL_FIELDS = ['showEmotes', 'thirdPartyEmotes', 'hideFromCapture', 'autoStopForAntiCheat'];
const PREVIEW_FIELDS = ['transparencyPct', 'topMarginPct', 'bottomMarginPct'];
let current = {};

function fill(s) {
  current = s;
  form.channel.value = s.channel || '';
  form.twitchClientId.value = s.twitchClientId || '';
  renderRecent();
  form.transparencyPct.value = SettingsNormalize.opacityToTransparency(s.opacity);
  for (const k of NUM_FIELDS) form[k].value = s[k];
  for (const k of BOOL_FIELDS) form[k].checked = !!s[k];
  for (const k of LIST_FIELDS) form[k].value = (s[k] || []).join('\n');
  updateOutputs();
}

function read() {
  const s = { ...current };
  s.channel = SettingsNormalize.channel(form.channel.value);
  s.twitchClientId = form.twitchClientId.value.trim();
  s.opacity = SettingsNormalize.transparencyToOpacity(form.transparencyPct.value);
  for (const k of NUM_FIELDS) s[k] = Number(form[k].value);
  for (const k of BOOL_FIELDS) s[k] = form[k].checked;
  for (const k of LIST_FIELDS) s[k] = SettingsNormalize.lines(form[k].value);
  return s;
}

function updateOutputs() {
  for (const o of document.querySelectorAll('output[data-for]')) o.textContent = form[o.dataset.for].value;
}

form.addEventListener('input', (e) => {
  updateOutputs();
  if (PREVIEW_FIELDS.includes(e.target.name)) {
    const s = read();
    window.overlay.previewSettings({
      opacity: s.opacity, topMarginPct: s.topMarginPct, bottomMarginPct: s.bottomMarginPct,
    });
  }
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const saved = await window.overlay.saveSettings(read());
  fill(saved);
  refreshTwitch();
  const msg = document.getElementById('msg');
  msg.textContent = '保存しました';
  setTimeout(() => { msg.textContent = ''; }, 2000);
});

document.getElementById('reset').addEventListener('click', async () => {
  const d = await window.overlay.getDefaults();
  fill({ ...d, channel: form.channel.value });
});

(async () => {
  const displays = await window.overlay.getDisplays();
  for (const d of displays) form.display.add(new Option(d.label, d.index));
  fill(await window.overlay.getConfig());
  checkClipboard();
  refreshTwitch();
})();

// ---- チャンネルをすばやく選ぶ ----
function selectChannel(ch) {
  form.channel.value = ch;
  form.requestSubmit(); // すぐ保存して反映
}

function renderRecent() {
  const box = document.getElementById('recent');
  box.textContent = '';
  const list = current.recentChannels || [];
  document.getElementById('recentBox').hidden = list.length === 0;
  for (const ch of list) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = ch;
    if (ch === current.channel) b.className = 'current';
    b.addEventListener('click', () => selectChannel(ch));
    box.appendChild(b);
  }
}

let clipChannel = null;
async function checkClipboard() {
  clipChannel = await window.overlay.clipboardChannel();
  const show = !!clipChannel && clipChannel !== current.channel;
  document.getElementById('clipSuggest').hidden = !show;
  if (show) document.getElementById('clipName').textContent = clipChannel;
}
window.addEventListener('focus', checkClipboard);
// フォーカスの出入りに頼らず、設定画面を開いている間は1秒ごとに確認する
setInterval(checkClipboard, 1000);
document.getElementById('useClip').addEventListener('click', () => {
  if (clipChannel) selectChannel(clipChannel);
  document.getElementById('clipSuggest').hidden = true;
});

// ---- フォロー中の配信 ----
function showState(name) {
  for (const el of document.querySelectorAll('#followed [data-state]')) el.hidden = el.dataset.state !== name;
}
function setFollowedMsg(t) { document.getElementById('followedMsg').textContent = t || ''; }

async function refreshTwitch() {
  const st = await window.overlay.twitchStatus();
  if (!st.hasClientId) return showState('noClient');
  if (!st.loggedIn) return showState('loggedOut');
  showState('loggedIn');
  await loadFollowed();
}

async function loadFollowed() {
  setFollowedMsg('');
  const ul = document.getElementById('followedList');
  ul.textContent = '読み込み中…';
  const r = await window.overlay.twitchFollowed();
  ul.textContent = '';
  if (!r.ok) {
    setFollowedMsg(r.error);
    // ログインが切れていたらログインボタンに戻す
    const st = await window.overlay.twitchStatus();
    if (!st.loggedIn) showState('loggedOut');
    return;
  }
  if (r.streams.length === 0) { ul.textContent = 'フォロー中で配信している人はいません'; return; }
  for (const s of r.streams) {
    const li = document.createElement('li');
    if (s.login === current.channel) li.className = 'current';
    const left = document.createElement('div');
    const name = document.createElement('div'); name.className = 'name'; name.textContent = s.name;
    const game = document.createElement('div'); game.className = 'game'; game.textContent = s.game || '';
    left.append(name, game);
    const v = document.createElement('div'); v.className = 'viewers'; v.textContent = `● ${s.viewers.toLocaleString()}人`;
    li.append(left, v);
    li.title = s.title || '';
    li.addEventListener('click', () => selectChannel(s.login));
    ul.appendChild(li);
  }
}

document.getElementById('login').addEventListener('click', async () => {
  setFollowedMsg('');
  try {
    const r = await window.overlay.twitchLogin();
    document.getElementById('userCode').textContent = r.userCode;
    showState('waiting');
  } catch (e) {
    setFollowedMsg(String(e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''));
  }
});
document.getElementById('cancelLogin').addEventListener('click', async () => {
  await window.overlay.twitchCancelLogin();
  showState('loggedOut');
});
window.overlay.onTwitchLoginResult((r) => {
  if (r.ok) refreshTwitch(); else { setFollowedMsg(r.error); showState('loggedOut'); }
});
document.getElementById('refreshFollowed').addEventListener('click', loadFollowed);
document.getElementById('logout').addEventListener('click', async () => {
  await window.overlay.twitchLogout();
  refreshTwitch();
});
