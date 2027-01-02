// スマホどうしの通信。3つの中つぎ（MQTT over WSS）に同時につなぎ、1つか2つ止まっても続ける。
// 流すのは「いまの自分のようす」だけ。毎回まるごと送り、攻撃は合計の段数で送るので、途中が抜けても・順番が入れかわっても、二重に数えない。
// 中身は部屋の番号から作った鍵で暗号化する。
export const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
const te = new TextEncoder(), td = new TextDecoder(), CH = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const pick = (n, A) => { let s = ''; while (s.length < n) for (const x of crypto.getRandomValues(new Uint8Array(n * 2))) if (x < 256 - 256 % A.length && s.length < n) s += A[x % A.length]; return s; };
export const newCode = () => pick(6, CH), newId = () => pick(12, CH);
export const cleanCode = s => String(s || '').normalize('NFKC').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
export const okCode = s => s.length === 6 && [...s].every(c => CH.includes(c));
export const cleanName = s => [...String(s ?? '').normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').trim()].slice(0, 8).join('');
async function keys(code) {
  const base = await crypto.subtle.importKey('raw', te.encode(code), 'PBKDF2', false, ['deriveBits']);
  const b = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: te.encode('hanabi-room-1'), iterations: 200000 }, base, 384));
  return { topic: 'hnb1/' + [...b.slice(0, 16)].map(x => x.toString(16).padStart(2, '0')).join(''), key: await crypto.subtle.importKey('raw', b.slice(16), 'AES-GCM', false, ['encrypt', 'decrypt']) };
}
async function seal(key, o) { const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, te.encode(JSON.stringify(o)))), u = new Uint8Array(12 + c.length); u.set(iv); u.set(c, 12); return u; }
async function unseal(key, buf) { try { const u = new Uint8Array(buf); if (u.length > 4000) return null; return JSON.parse(td.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12) }, key, u.slice(12)))); } catch { return null; } }

const int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
// 届いたものは、形と長さを全部たしかめる。1つでもおかしければ捨てる
export function check(m) {
  if (!m || typeof m !== 'object' || typeof m.d !== 'string' || !/^[A-Z0-9]{12}$/.test(m.d) || !int(m.q, 1, 9e15)) return null;
  if (m.bye) return { d: m.d, q: m.q, bye: 1 };
  if (!int(m.lv, 0, 3) || !int(m.atk, 0, 9999) || !int(m.inc, 0, 999) || !int(m.rdy, 0, 9999) || (m.role !== 'h' && m.role !== 'g')) return null;
  if (m.pic !== '' && !(typeof m.pic === 'string' && /^[0-9a-c]{162}$/.test(m.pic))) return null;
  if (typeof m.rk !== 'string' || !/^\d{1,4}\.\d{1,4}$/.test(m.rk)) return null;
  const o = { d: m.d, q: m.q, n: cleanName(m.n) || 'あいて', lv: m.lv, atk: m.atk, inc: m.inc, rdy: m.rdy, role: m.role, pic: m.pic, rk: m.rk, dead: m.dead ? 1 : 0, away: m.away ? 1 : 0, ctl: null };
  const c = m.ctl;
  if (m.role === 'h' && c) {
    if (!int(c.m, 0, 9999) || !int(c.r, 0, 9999) || !int(c.seed, 0, 2 ** 31) || !['lobby', 'play', 'res', 'fin'].includes(c.ph) || !Array.isArray(c.w) || c.w.length !== 2 || !c.w.every(x => int(x, 0, 2)) || !['', 'A', 'B', 'draw'].includes(c.last) || typeof c.to !== 'string' || !/^([A-Z0-9]{12})?$/.test(c.to)) return null;
    o.ctl = { m: c.m, r: c.r, seed: c.seed, ph: c.ph, w: c.w.slice(), last: c.last, to: c.to };
  }
  return o;
}

class Link {
  constructor(url, mqtt, topic, room) { Object.assign(this, { url, mqtt, topic, room, up: false, n: 0, dead: false }); this.open(); }
  open() {
    if (this.dead) return; clearTimeout(this.tm); this.kill();
    let c; try { c = this.mqtt.connect(this.url, { protocolVersion: 4, clean: true, keepalive: 15, reconnectPeriod: 0, connectTimeout: 7000, clientId: 'h' + pick(18, CH), will: { topic: this.topic, payload: this.room.will, qos: 0, retain: false } }); } catch { return this.again(); }
    this.c = c; const down = () => { if (this.c !== c) return; this.kill(); this.again(); };
    c.on('connect', () => { if (this.c === c) c.subscribe(this.topic, { qos: 0 }, e => { if (this.c !== c) return; if (e) return down(); this.up = true; this.n = 0; this.last = Date.now(); this.room.send(true); this.room.onNet?.(); }); });
    c.on('message', (t, p) => { if (this.c === c) { this.last = Date.now(); this.room.recv(p); } });
    for (const e of ['close', 'error', 'offline']) c.on(e, down);
  }
  again() { this.room.onNet?.(); if (!this.dead) this.tm = setTimeout(() => this.open(), Math.min(9000, 500 * 1.7 ** Math.min(this.n++, 6)) * (.8 + Math.random() * .4)); }
  kill() { const c = this.c; this.c = null; this.up = false; if (c) { c.on('error', () => {}); try { c.end(true); } catch {} } }
  pub(u) { if (this.up) try { this.c.publish(this.topic, u, { qos: 0 }); } catch {} }
  stop() { this.dead = true; clearTimeout(this.tm); this.kill(); }
}
const buf = u => globalThis.mqtt?.Buffer ? globalThis.mqtt.Buffer.from(u) : u;

export class Room {
  // state() … いま送る中身を返す関数 / onPeer(m) … 相手のようすが届いた
  constructor({ code, dev, role, state, onPeer, onNet, mqtt, brokers = BROKERS }) { Object.assign(this, { code, dev, role, state, onPeer, onNet, mqtt, brokers }); this.q = Date.now(); this.seen = {}; this.links = []; this.lastSend = 0; }
  async open() {
    Object.assign(this, await keys(this.code)); this.will = buf(await seal(this.key, { d: this.dev, q: 9e15, bye: 1 })); if (this.closed) return;
    this.links = this.brokers.map(u => new Link(u, this.mqtt, this.topic, this));
    this.tm = setInterval(() => { const t = Date.now(); if (t - this.lastSend > 900) this.send(true); for (const l of this.links) if (l.up && t - l.last > 7000) { l.kill(); l.again(); } }, 300);
  }
  get online() { return this.links.some(l => l.up); }
  // 変わったときに呼ぶ。送りすぎないよう、0.12秒に1回まで
  async send(now) {
    if (this.closed || !this.key) return; const t = Date.now();
    if (!now && t - this.lastSend < 120) { this.late ||= setTimeout(() => { this.late = 0; this.send(true); }, 125 - (t - this.lastSend)); return; }
    this.lastSend = t; const u = buf(await seal(this.key, { ...this.state(), d: this.dev, role: this.role, q: ++this.q })); if (!this.closed) for (const l of this.links) l.pub(u);
  }
  async recv(p) {
    const m = check(await unseal(this.key, p)); if (!m || this.closed || m.d === this.dev) return;
    if (m.bye) { this.onPeer(m); return; }
    if (m.q <= (this.seen[m.d] || 0)) return; if (Object.keys(this.seen).length > 30) this.seen = {}; this.seen[m.d] = m.q; this.onPeer(m);
  }
  revive() { for (const l of this.links) { l.n = 0; l.open(); } }
  async close() { if (this.closed) return; if (this.key) { const u = buf(await seal(this.key, { d: this.dev, q: ++this.q, bye: 1 })); for (const l of this.links) l.pub(u); } this.closed = true; clearInterval(this.tm); setTimeout(() => this.links.forEach(l => l.stop()), 250); }
}
