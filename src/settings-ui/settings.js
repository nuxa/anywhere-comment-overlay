const form = document.getElementById('f');
const LIST_FIELDS = ['ngWords', 'blockedProcesses'];
const NUM_FIELDS = ['display', 'fontSize', 'durationSec', 'maxOnScreen', 'topMarginPct', 'bottomMarginPct'];
const BOOL_FIELDS = ['showEmotes', 'thirdPartyEmotes', 'hideFromCapture', 'autoStopForAntiCheat'];
const PREVIEW_FIELDS = ['transparencyPct', 'topMarginPct', 'bottomMarginPct'];
let current = {};

function fill(s) {
  current = s;
  form.channel.value = s.channel || '';
  form.transparencyPct.value = SettingsNormalize.opacityToTransparency(s.opacity);
  for (const k of NUM_FIELDS) form[k].value = s[k];
  for (const k of BOOL_FIELDS) form[k].checked = !!s[k];
  for (const k of LIST_FIELDS) form[k].value = (s[k] || []).join('\n');
  updateOutputs();
}

function read() {
  const s = { ...current };
  s.channel = SettingsNormalize.channel(form.channel.value);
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
