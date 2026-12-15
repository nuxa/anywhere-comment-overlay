const form = document.getElementById('f');
const LIST_FIELDS = ['ngWords', 'blockedProcesses'];
const NUM_FIELDS = ['display', 'fontSize', 'durationSec', 'maxOnScreen', 'topMarginPct', 'bottomMarginPct'];
const BOOL_FIELDS = ['showEmotes', 'thirdPartyEmotes', 'hideFromCapture', 'autoStopForAntiCheat'];
const PREVIEW_FIELDS = ['transparencyPct', 'topMarginPct', 'bottomMarginPct'];
let current = {};

function fill(s) {
  current = s;
  form.channel.value = s.channel || '';
  form.transparencyPct.value = Math.round((1 - (s.opacity ?? 1)) * 100);
  for (const k of NUM_FIELDS) form[k].value = s[k];
  for (const k of BOOL_FIELDS) form[k].checked = !!s[k];
  for (const k of LIST_FIELDS) form[k].value = (s[k] || []).join('\n');
  updateOutputs();
}

function read() {
  const s = { ...current };
  s.channel = form.channel.value.trim().replace(/^.*twitch\.tv\//, '').replace(/[/?#].*$/, '').toLowerCase();
  s.opacity = 1 - Number(form.transparencyPct.value) / 100;
  for (const k of NUM_FIELDS) s[k] = Number(form[k].value);
  for (const k of BOOL_FIELDS) s[k] = form[k].checked;
  for (const k of LIST_FIELDS) s[k] = form[k].value.split(/\r?\n/).map((v) => v.trim()).filter(Boolean);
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
})();
