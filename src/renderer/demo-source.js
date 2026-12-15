// 負荷テスト用：チャットがなくても、ダミーのコメントを一定ペースで流す。
class DemoSource {
  constructor(ratePerSec, onMessage) {
    this.rate = ratePerSec || 5;
    this.onMessage = onMessage;
  }
  start() {
    const samples = ['草', 'うますぎる', 'ナイス！', 'wwwwwwww', 'GG', 'それはそう',
      '今のどうやったの？', '8888888888', 'こんばんは〜', 'えぐい',
      'Lorem ipsum dolor sit amet', '初見です！', 'かわいい', '強すぎて草'];
    setInterval(() => {
      const t = samples[Math.floor(Math.random() * samples.length)];
      this.onMessage({ user: 'demo', color: null, parts: [{ type: 'text', text: t }] });
    }, 1000 / this.rate);
  }
}
if (typeof module !== 'undefined') module.exports = DemoSource;
