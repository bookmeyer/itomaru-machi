// 通信のまとめ役。3つの中つぎ（MQTT）に同時につなぎ、1つか2つ止まっても続けられるようにする。
// 状態は「版番号つきの1つのまとまり」。版が新しいほうが勝つ。同じ版なら tag の小さいほうが勝つ（全員が同じ答えになる）。
export const BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://test.mosquitto.org:8081/mqtt',
];
const te = new TextEncoder(), td = new TextDecoder();
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
export const randId = n => {
  const A = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789', b = crypto.getRandomValues(new Uint8Array(n));
  return [...b].map(x => A[x % A.length]).join('');
};
export const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const randCode = () => [...crypto.getRandomValues(new Uint8Array(6))].map(x => CODE_CHARS[x % 31]).join('');
const sha = async s => crypto.subtle.digest('SHA-256', te.encode(s));
const aes = raw => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
export async function roomKeys(rid) {
  return { topic: 'itomaru4/' + hex(await sha('topic:' + rid)).slice(0, 32), key: await aes(await sha('key:' + rid)) };
}
export async function doorKeys(code) {
  const base = await crypto.subtle.importKey('raw', te.encode(code.toUpperCase()), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: te.encode('itomaru-door-1'), iterations: 200000 }, base, 384));
  return { topic: 'itomaru4d/' + hex(bits.slice(0, 16)), key: await aes(bits.slice(16)) };
}
export async function seal(key, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, te.encode(JSON.stringify(obj))));
  const o = new Uint8Array(12 + c.length); o.set(iv); o.set(c, 12); return o;
}
export async function unseal(key, buf) {
  try {
    const u = new Uint8Array(buf);
    return JSON.parse(td.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12) }, key, u.slice(12))));
  } catch (e) { return null; }
}
// a が b より新しければ正の数
export function cmp(a, b) {
  if (!a || !b) return (a ? 1 : 0) - (b ? 1 : 0);
  if (a.v !== b.v) return a.v - b.v;
  return a.tag === b.tag ? 0 : (a.tag < b.tag ? 1 : -1);
}

// 本物の中つぎ1本。切れても自分でつなぎ直す
export class MqttLink {
  constructor(url, mqtt) { this.url = url; this.mqtt = mqtt; this.up = false; this.dead = false; this.fail = 0; this.subs = []; }
  async start({ subs, will, onMsg, onUp, onDown }) {
    this.subs = subs; this.will = will; this.onMsg = onMsg; this.onUp = onUp; this.onDown = onDown; this.open();
  }
  open() {
    if (this.dead) return;
    clearTimeout(this.tm); this.kill();
    const my = this.c = this.mqtt.connect(this.url, {
      protocolVersion: 5, clean: true, keepalive: 20, reconnectPeriod: 0, connectTimeout: 8000,
      clientId: 'im' + randId(16), will: this.will && { ...this.will, qos: 1, retain: false },
    });
    const down = () => {
      if (this.c !== my) return;
      this.c = null; const was = this.up; this.up = false;
      try { my.end(true); } catch (e) {}
      if (was) this.onDown(this);
      this.fail++; clearTimeout(this.tm);
      this.tm = setTimeout(() => this.open(), Math.min(15000, 700 * 1.7 ** Math.min(this.fail, 7)) * (.8 + Math.random() * .4));
    };
    my.on('connect', () => {
      if (this.c !== my) return;
      my.subscribe(this.subs, { qos: 1 }, err => {
        if (this.c !== my) return;
        if (err) return down();
        this.up = true; this.fail = 0; this.onUp(this);
      });
    });
    my.on('message', (t, p) => { if (this.c === my) { this.last = Date.now(); this.onMsg(t, p, this); } });
    my.on('close', down); my.on('error', down); my.on('offline', down); my.on('disconnect', down);
  }
  kill() { const c = this.c; this.c = null; this.up = false; if (c) { try { c.end(true); } catch (e) {} } }
  publish(topic, payload, { retain = false, expiry } = {}) {
    if (!this.up || !this.c) return false;
    this.c.publish(topic, payload, { qos: retain ? 1 : 0, retain, properties: expiry ? { messageExpiryInterval: expiry } : undefined }, () => {});
    return true;
  }
  addSub(t) { if (this.subs.includes(t)) return; this.subs.push(t); if (this.up && this.c) this.c.subscribe(t, { qos: 1 }, () => {}); }
  // 画面が戻ったとき：すぐにつなぎ直す
  revive() { const was = this.up; this.fail = 0; this.kill(); if (was) this.onDown(this); this.open(); }
  stop() { this.dead = true; clearTimeout(this.tm); this.kill(); }
}

const KEEP = 3 * 86400; // 中つぎに残す長さ（秒）
export class Room {
  // links: 中つぎの配列（空なら1台で遊ぶ形） / reduce(state, action) → 次の状態 か null
  constructor({ rid, code, dev, links = [], reduce, store, onState, onNet }) {
    Object.assign(this, { rid, code, dev, links, reduce, store, onState, onNet });
    this.local = !links.length; this.state = null; this.seen = {}; this.todo = []; this.away = false; this.timers = [];
    this.stat = { sent: 0, got: 0, lost: 0, redo: 0 };
  }
  async open(initial) {
    const saved = this.store?.load(this.rid);
    this.state = cmp(initial, saved) > 0 ? initial : saved;
    if (this.state) this.onState(this.state, 'load');
    if (this.local) return;
    Object.assign(this, await roomKeys(this.rid));
    if (this.code) await this.makeDoor(this.code);
    const will = { topic: this.topic + '/p', payload: bufOf(await seal(this.key, { d: this.dev, bye: 1 })) };
    for (const l of this.links) l.start({
      subs: [this.topic + '/s', this.topic + '/p', ...(this.door ? [this.door.topic + '/q'] : [])], will,
      onMsg: (t, p, l) => this.recv(t, p, l),
      onUp: l => { this.wake(l); this.onNet?.(); },
      onDown: () => this.onNet?.(),
    });
    this.timers.push(setInterval(() => this.beat(), 6000));
    this.timers.push(setInterval(() => this.check(), 1500));
  }
  get online() { return this.local || this.links.some(l => l.up); }
  async makeDoor(code) { this.code = code; const k = await doorKeys(code); this.door = { topic: k.topic, data: bufOf(await seal(k.key, { rid: this.rid })) }; for (const l of this.links) if (l.subs) { l.addSub?.(k.topic + '/q'); l.publish(k.topic, this.door.data, { retain: true, expiry: KEEP }); } }
  async wake(l) {
    l.got = null; l.upAt = Date.now();
    if (this.door) l.publish(this.door.topic, this.door.data, { retain: true, expiry: KEEP });
    await this.beat();
    // 中つぎに残っているものが古ければ（または空なら）、手元の新しいものを出す
    setTimeout(() => this.push(l), 1200 + Math.random() * 800);
  }
  async beat(hidden) {
    if (this.local || this.closed) return;
    const now = Date.now(), near = Object.keys(this.seen).filter(d => now - this.seen[d].t < 9000 && !this.seen[d].away && !this.seen[d].bye);
    const m = await seal(this.key, { d: this.dev, v: this.state?.v || 0, away: (hidden ?? this.away) ? 1 : 0, near });
    for (const l of this.links) l.publish(this.topic + '/p', bufOf(m));
  }
  async push(l, force) {
    if (!l.up || !this.state || this.closed) return;
    if (!force && cmp(this.state, l.got) <= 0) return;
    const st = this.state;
    if (this.sealedOf !== st) { const s = bufOf(await seal(this.key, st)); if (this.state !== st) return this.push(l, force); this.sealed = s; this.sealedOf = st; }
    if (l.publish(this.topic + '/s', this.sealed, { retain: true, expiry: KEEP })) { this.stat.sent++; l.sentAt = Date.now(); }
  }
  async recv(topic, payload, l) {
    // 番号で部屋をさがしている人に、部屋のありかを教える
    if (this.door && topic === this.door.topic + '/q') return void setTimeout(() => l.publish(this.door.topic, this.door.data, { retain: true, expiry: KEEP }), Math.random() * 300);
    const m = await unseal(this.key, payload); if (!m || this.closed) return;
    if (topic.endsWith('/p')) {
      if (m.d === this.dev) return;
      const now = Date.now(), was = this.isOn(m.d);
      if (m.bye) { // 片方の中つぎだけ切れたのか、本当に抜けたのか。元気なら次の合図（6秒以内）でもどる
        const s = this.seen[m.d]; if (s) s.bye = now;
      } else {
        this.seen[m.d] = { t: now, away: !!m.away, v: m.v };
        // 古い版のまま・まだ何も持っていない人がいたら、いまの状態を渡す（控えを残さない中つぎのため）
        if (this.state && (m.v || 0) < this.state.v && !m.away && !l.help) l.help = setTimeout(() => { l.help = 0; this.push(l, true); }, (m.v ? 900 : 50) + Math.random() * 500);
        for (const d of m.near || []) if (d !== this.dev && !(this.seen[d]?.t > now - 9000)) this.seen[d] = { t: now - 9000, away: false };
      }
      if (was !== this.isOn(m.d)) this.onNet?.();
      return;
    }
    this.stat.got++;
    if (cmp(m, l.got) > 0) l.got = m;
    this.adopt(m);
  }
  adopt(m) {
    if (cmp(m, this.state) <= 0) return;
    const prev = this.state; this.state = m; this.store?.save(this.rid, m);
    this.onState(m, prev && m.v === prev.v + 1 ? 'next' : 'jump');
    // 自分の操作が同時書きで負けていたら、少しずらして、新しい状態の上でやり直す
    if (this.lost().length) { this.stat.lost++; clearTimeout(this.redo); this.redo = setTimeout(() => this.flush(), 20 + Math.random() * 180); }
  }
  // 端末ごとの通し番号（ack）で、「もう入ったか」を見分ける。二重に入ることも、抜けることもない
  lost() { const k = this.state?.ack?.[this.dev] || 0; return this.todo.filter(a => a.seq > k); }
  flush() {
    if (!this.state || this.closed) return; let ok = false;
    for (const a of this.lost()) { if (this.apply(a)) { ok = true; this.stat.redo++; } else this.todo = this.todo.filter(x => x !== a); }
    if (ok) for (const l of this.links) this.push(l);
  }
  apply(a) {
    const n = this.reduce(this.state, a); if (!n) return false;
    n.v = this.state.v + 1; n.tag = a.id + (a.seq ? '.' + randId(3) : ''); n.ack = a.seq ? { ...this.state.ack, [this.dev]: a.seq } : this.state.ack;
    this.state = n; this.store?.save(this.rid, n); this.onState(n, 'next'); return true;
  }
  submit(a) {
    if (!this.state || this.closed) return false;
    if (this.lost().length) this.flush(); // 先の操作が残っていれば、順番どおりに
    a.by = this.dev; a.now = Date.now();
    if (a.bot) a.id = 'c' + this.state.v; // コンピューターの手は、だれが書いても同じ中身
    else { a.id = randId(6); a.seq = this.seq = Math.max(Date.now(), (this.seq || 0) + 1, (this.state.ack?.[this.dev] || 0) + 1); } // 時刻をもとにする。強制終了で手元の控えが少し古くても、使った番号とぶつからない
    if (!this.apply(a)) return false;
    if (!this.local && a.seq) this.todo.push(a);
    for (const l of this.links) this.push(l);
    return true;
  }
  // 自分が送った最新が、どこかの中つぎから戻ってきたか
  get settled() { return this.local || !this.state || this.links.some(l => l.up && cmp(l.got, this.state) >= 0); }
  check() {
    // 届いていない中つぎに、もう一度出す（取りこぼし・片方だけの人への橋わたし）
    const now = Date.now();
    // 出しても戻ってこない線は、見かけだけつながっている。切って、つなぎ直す
    for (const l of this.links) { if (!l.up || cmp(this.state, l.got) <= 0) l.stuck = 0; else if (!l.stuck) l.stuck = now; else if (now - l.stuck > 9000 && now - l.upAt > 9000) { l.stuck = 0; l.revive(); } }
    // 自分の合図（6秒ごと）も戻ってこない線は、つながって見えるだけ
    for (const l of this.links) if (l.up && now - l.upAt > 15000 && now - (l.last || l.upAt) > 15000) l.revive?.();
    for (const l of this.links) if (l.up && now - l.upAt > 2000 && cmp(this.state, l.got) > 0 && now - (l.sentAt || 0) > 2500 + Math.random() * 1500) this.push(l);
    // 自分の操作は、しばらく覚えておく（届いたあとでも、ほかの人の同時書きに負けることがあるため）
    this.todo = this.todo.filter(a => now - a.now < 30000);
    this.onNet?.();
  }
  isOn(d) {
    if (d === this.dev) return this.online; const s = this.seen[d]; if (!s) return false;
    return Date.now() - s.t < 20000 && !s.bye && !s.away;
  }
  // いまつながっている端末（自分をふくむ・順番は全員同じ）
  members() { return [this.dev, ...Object.keys(this.seen).filter(d => this.isOn(d))].sort(); }
  setAway(a) {
    this.away = a; if (this.local) return;
    if (a) { this.hiddenAt = Date.now(); this.beat(true); }
    else { if (Date.now() - (this.hiddenAt || 0) > 4000 || !this.online) this.links.forEach(l => l.revive()); this.beat(false); }
  }
  async close() {
    if (this.closed) return; this.closed = true; this.timers.forEach(clearInterval);
    if (!this.local && this.key) { const m = bufOf(await seal(this.key, { d: this.dev, bye: 1 })); for (const l of this.links) l.publish(this.topic + '/p', m); }
    setTimeout(() => this.links.forEach(l => l.stop()), 300);
  }
}
let B = null; export const setBuffer = b => { B = b; };
const bufOf = u => (B ? B.from(u) : u);

// 短い番号から、部屋のIDを調べる
export async function findRoom(code, mqtt, brokers = BROKERS, wait = 12000) {
  const k = await doorKeys(code);
  return new Promise(res => {
    const links = brokers.map(u => new MqttLink(u, mqtt)); let done = false;
    const fin = r => { if (done) return; done = true; clearTimeout(tm); links.forEach(l => l.stop()); res(r); };
    const tm = setTimeout(() => fin(links.some(l => l.ever) ? { err: 'none' } : { err: 'net' }), wait);
    links.forEach(l => l.start({ subs: [k.topic], onUp: () => { l.ever = true; l.publish(k.topic + '/q', 'q'); }, onDown: () => {}, onMsg: async (t, p) => { const m = await unseal(k.key, p); if (m?.rid) fin({ rid: m.rid }); } }));
  });
}
