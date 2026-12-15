// 指定したゲームのプロセスが動いているかを数秒おきに確認する。
// tasklist を呼ぶだけで、ゲームのプロセスには触れない。
const { execFile } = require('child_process');

class ProcessGuard {
  constructor(onChange, intervalMs = 5000) {
    this.onChange = onChange;
    this.intervalMs = intervalMs;
    this.names = [];
    this.found = null;
  }

  setNames(names) {
    this.names = (names || []).map((n) => n.trim().toLowerCase()).filter(Boolean);
  }

  start() {
    this.check();
    this.timer = setInterval(() => this.check(), this.intervalMs);
  }

  stop() { clearInterval(this.timer); }

  check() {
    if (process.platform !== 'win32' || this.names.length === 0) {
      this.update(null);
      return;
    }
    execFile('tasklist', ['/fo', 'csv', '/nh'], { windowsHide: true, maxBuffer: 8 * 1024 * 1024 },
      (err, stdout) => {
        if (err) return;
        this.update(ProcessGuard.findBlocked(ProcessGuard.parseTasklist(stdout), this.names));
      });
  }

  // tasklist /fo csv /nh の出力から、プロセス名（小文字）の集合を作る
  static parseTasklist(stdout) {
    return new Set(
      String(stdout).split(/\r?\n/)
        .map((l) => (l.match(/^"([^"]+)"/) || [])[1])
        .filter(Boolean)
        .map((n) => n.toLowerCase())
    );
  }

  // 監視対象のうち、動いている最初のプロセス名を返す（なければ null）
  static findBlocked(running, names) {
    return (names || []).map((n) => n.trim().toLowerCase()).find((n) => n && running.has(n)) || null;
  }

  update(hit) {
    if (hit !== this.found) {
      this.found = hit;
      this.onChange(hit);
    }
  }
}

module.exports = ProcessGuard;
