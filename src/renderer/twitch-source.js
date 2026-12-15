// Twitchチャットを匿名（読み取り専用）で受信する。
// ログイン・APIキー不要。後でYouTubeなどを足せるよう、
// onMessage({ user, color, parts }) という共通の形で渡す。
// parts は [{type:'text', text}] または [{type:'emote', url, alt}] の配列。
class TwitchSource {
  constructor(channel, onMessage, onStatus, onRoomId) {
    this.onRoomId = onRoomId || (() => {});
    this.channel = String(channel || '').toLowerCase().replace(/^#/, '');
    this.onMessage = onMessage;
    this.onStatus = onStatus || (() => {});
    this.retryMs = 1000;
  }

  start() {
    const ws = new WebSocket('wss://irc-ws.chat.twitch.tv:443');
    this.ws = ws;
    ws.onopen = () => {
      this.retryMs = 1000;
      ws.send('CAP REQ :twitch.tv/tags');
      ws.send('PASS SCHMOOPIIE');
      ws.send('NICK justinfan' + Math.floor(10000 + Math.random() * 80000));
      ws.send('JOIN #' + this.channel);
      this.onStatus('connected #' + this.channel);
    };
    ws.onmessage = (ev) => {
      for (const line of ev.data.split('\r\n')) {
        if (line) this.handleLine(line);
      }
    };
    ws.onclose = () => {
      this.onStatus('disconnected, retry in ' + this.retryMs + 'ms');
      setTimeout(() => this.start(), this.retryMs);
      this.retryMs = Math.min(this.retryMs * 2, 30000);
    };
  }

  handleLine(line) {
    if (line.startsWith('PING')) {
      this.ws.send('PONG' + line.slice(4));
      return;
    }
    const msg = TwitchSource.parse(line);
    if (msg && msg.command === 'ROOMSTATE' && msg.tags['room-id'] && !this.roomId) {
      this.roomId = msg.tags['room-id'];
      this.onRoomId(this.roomId);
    }
    if (msg && msg.command === 'PRIVMSG') {
      this.onMessage({
        user: msg.tags['display-name'] || msg.nick,
        color: msg.tags.color || null,
        parts: TwitchSource.splitEmotes(msg.text, msg.tags.emotes),
      });
    }
  }

  // "@tags :nick!nick@host PRIVMSG #ch :text" を分解する
  static parse(line) {
    let rest = line;
    const tags = {};
    if (rest[0] === '@') {
      const sp = rest.indexOf(' ');
      for (const kv of rest.slice(1, sp).split(';')) {
        const i = kv.indexOf('=');
        tags[kv.slice(0, i)] = kv.slice(i + 1);
      }
      rest = rest.slice(sp + 1);
    }
    let nick = '';
    if (rest[0] === ':') {
      const sp = rest.indexOf(' ');
      nick = rest.slice(1, sp).split('!')[0];
      rest = rest.slice(sp + 1);
    }
    const ti = rest.indexOf(' :');
    const head = ti >= 0 ? rest.slice(0, ti) : rest;
    const text = ti >= 0 ? rest.slice(ti + 2) : '';
    const command = head.split(' ')[0];
    return { tags, nick, command, text };
  }

  // emotesタグ "25:0-4,12-16/1902:6-10" を使って、本文を文字とエモートに分ける。
  // 位置はコードポイント単位なので Array.from で数える。
  static splitEmotes(text, emotesTag) {
    const chars = Array.from(text);
    if (!emotesTag) return [{ type: 'text', text }];
    const ranges = [];
    for (const group of emotesTag.split('/')) {
      const [id, pos] = group.split(':');
      if (!pos) continue;
      for (const r of pos.split(',')) {
        const [s, e] = r.split('-').map(Number);
        ranges.push({ id, s, e });
      }
    }
    ranges.sort((a, b) => a.s - b.s);
    const parts = [];
    let cur = 0;
    for (const r of ranges) {
      if (r.s > cur) parts.push({ type: 'text', text: chars.slice(cur, r.s).join('') });
      parts.push({
        type: 'emote',
        alt: chars.slice(r.s, r.e + 1).join(''),
        // 3.0 = 最大サイズ。大きな文字でもぼやけないようにする
        url: 'https://static-cdn.jtvnw.net/emoticons/v2/' + r.id + '/default/dark/3.0',
      });
      cur = r.e + 1;
    }
    if (cur < chars.length) parts.push({ type: 'text', text: chars.slice(cur).join('') });
    return parts;
  }
}
if (typeof module !== 'undefined') module.exports = TwitchSource;
