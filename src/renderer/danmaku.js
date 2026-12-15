// コメントを右から左へ流す。行（レーン）ごとに直前のコメントと
// ぶつからない行を選び、空きがなければ一番早く空く行に重ねる。
class Danmaku {
  constructor(stage, opts) {
    this.stage = stage;
    this.fontSize = opts.fontSize || 36;
    this.duration = (opts.durationSec || 6) * 1000;
    this.maxOnScreen = opts.maxOnScreen || 60;
    this.showEmotes = opts.showEmotes !== false;
    this.laneHeight = Math.round(this.fontSize * 1.3);
    this.active = 0;
    this.dropped = 0;
    this.paused = false;
    this.setArea(opts.topMarginPct ?? 10, opts.bottomMarginPct ?? 25);
  }

  // 上下の余白（%）からコメントを流す範囲とレーン数を決める
  setArea(topPct, bottomPct) {
    const H = window.innerHeight;
    this.top = Math.round(H * topPct / 100);
    const bottom = Math.round(H * (1 - bottomPct / 100));
    const usable = Math.max(this.laneHeight, bottom - this.top);
    const count = Math.max(1, Math.floor(usable / this.laneHeight));
    if (count !== this.laneCount) {
      this.laneCount = count;
      // 各レーンについて「最後のコメントの尾が右端を抜ける時刻」と
      // 「最後のコメントが左端に着く時刻」を持つ
      this.lanes = Array.from({ length: count }, () => ({ tailFree: 0, endAt: 0 }));
    }
    return { top: this.top, height: count * this.laneHeight };
  }

  setPaused(v) {
    this.paused = v;
    if (v) this.clear();
  }

  clear() {
    for (const el of [...this.stage.children]) {
      el.getAnimations().forEach((a) => a.cancel());
      el.remove();
    }
    this.active = 0;
    for (const L of this.lanes) { L.tailFree = 0; L.endAt = 0; }
  }

  async add(msg) {
    if (this.paused) return;
    if (this.active >= this.maxOnScreen) { this.dropped++; return; }
    this.active++; // 画像待ちの間も上限に数える

    const el = document.createElement('div');
    el.className = 'comment';
    el.style.fontSize = this.fontSize + 'px';
    const waits = [];
    for (const p of msg.parts) {
      if (p.type === 'emote' && this.showEmotes) {
        const img = document.createElement('img');
        img.className = 'emote';
        img.alt = p.alt;
        img.src = p.url;
        // 幅を正しく測るため、画像の読み込みを最大0.8秒待つ
        waits.push(Promise.race([img.decode().catch(() => {}), new Promise((r) => setTimeout(r, 800))]));
        el.appendChild(img);
      } else {
        el.appendChild(document.createTextNode(p.text ?? p.alt));
      }
    }
    el.style.visibility = 'hidden';
    this.stage.appendChild(el);
    if (waits.length) await Promise.all(waits);
    if (this.paused || !el.isConnected) { if (el.isConnected) { el.remove(); this.active--; } return; }

    const W = window.innerWidth;
    const width = Math.max(el.offsetWidth, 1);
    const speed = (W + width) / this.duration; // px/ms
    const now = performance.now();

    const lane = this.pickLane(now, speed, W);
    const L = this.lanes[lane];
    L.tailFree = now + width / speed;
    L.endAt = now + this.duration;

    el.style.top = (this.top + lane * this.laneHeight) + 'px';
    el.style.visibility = 'visible';
    const anim = el.animate(
      [{ transform: `translateX(${W}px)` }, { transform: `translateX(${-width}px)` }],
      { duration: this.duration, easing: 'linear' }
    );
    const done = () => { if (el.isConnected) { el.remove(); this.active--; } };
    anim.onfinish = done;
    anim.oncancel = () => { el.remove(); };
  }

  // NGワード（小文字化済み）を含むコメントか
  static isNg(msg, ngWords) {
    if (!ngWords || ngWords.length === 0) return false;
    const plain = msg.parts.map((p) => p.text ?? p.alt).join('').toLowerCase();
    return ngWords.some((w) => plain.includes(w));
  }

  // 追いつき衝突しない最初のレーンを探す
  pickLane(now, speed, W) {
    let best = 0, bestTime = Infinity;
    for (let i = 0; i < this.laneCount; i++) {
      const L = this.lanes[i];
      const tailOk = now >= L.tailFree;
      // 前のコメントが左端に着く前に、新しいコメントの頭が追いつかないか
      const catchUpOk = now + W / speed >= L.endAt;
      if (tailOk && catchUpOk) return i;
      const free = Math.max(L.tailFree, L.endAt - W / speed);
      if (free < bestTime) { bestTime = free; best = i; }
    }
    return best;
  }
}
if (typeof module !== 'undefined') module.exports = Danmaku;
