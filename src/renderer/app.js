(async () => {
  const config = await window.overlay.getConfig();
  const stageEl = document.getElementById('stage');
  stageEl.style.opacity = config.opacity ?? 1;
  const danmaku = new Danmaku(stageEl, config);
  const area = document.getElementById('area');
  const emotes = new ThirdPartyEmotes();
  const ngWords = (config.ngWords || []).map((w) => w.toLowerCase()).filter(Boolean);
  let status = 'starting';

  const drawArea = () => {
    const a = danmaku.setArea(config.topMarginPct, config.bottomMarginPct);
    area.style.top = a.top + 'px';
    area.style.height = a.height + 'px';
  };
  drawArea();

  const onMessage = (m) => {
    const plain = m.parts.map((p) => p.text ?? p.alt).join('').toLowerCase();
    if (ngWords.some((w) => plain.includes(w))) return;
    if (config.thirdPartyEmotes && config.showEmotes) m.parts = emotes.apply(m.parts);
    danmaku.add(m);
  };

  if (config.thirdPartyEmotes) emotes.load(null); // グローバル分を先に

  if (config.demo) {
    new DemoSource(config.demoRatePerSec, onMessage).start();
    status = 'demo ' + config.demoRatePerSec + '/s';
  } else if (config.channel) {
    new TwitchSource(
      config.channel, onMessage,
      (s) => { status = s; console.log('[twitch]', s); },
      (roomId) => { if (config.thirdPartyEmotes) emotes.load(roomId); },
    ).start();
  } else {
    status = 'チャンネル未設定（トレイアイコン → 設定）';
  }

  window.overlay.onPaused((v) => danmaku.setPaused(v));
  window.overlay.onPreviewArea((v) => { area.hidden = !v; });
  // 設定画面で動かしている値をすぐ反映（保存はしない）
  window.overlay.onPreviewSettings((p) => {
    if (p.opacity != null) { config.opacity = p.opacity; stageEl.style.opacity = p.opacity; }
    if (p.topMarginPct != null) config.topMarginPct = p.topMarginPct;
    if (p.bottomMarginPct != null) config.bottomMarginPct = p.bottomMarginPct;
    drawArea();
  });

  // 統計表示：オーバーレイ自身の描画FPS、同時表示数、上限で捨てた数
  const stats = document.getElementById('stats');
  window.overlay.onToggleStats(() => { stats.hidden = !stats.hidden; });
  let frames = 0, last = performance.now();
  const tick = (t) => {
    frames++;
    if (t - last >= 1000) {
      if (!stats.hidden) {
        stats.textContent = `overlay ${frames}fps | on screen ${danmaku.active} | dropped ${danmaku.dropped} | lanes ${danmaku.laneCount} | ${status}`;
      }
      frames = 0; last = t;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
})();
