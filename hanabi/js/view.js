// 遊んでいる画面を描く。1枚のキャンバスに、盤面・相手・次のブロック・爆発をまとめて描く
import { W, H, HID, BOMB, BIG, SHAPES, ghostY, fullRows, blastBox } from './rules.js';
import { skinOf } from './skins.js';
const TAU = Math.PI * 2, R = Math.random, ease = t => 1 - (1 - t) ** 3;
const ROWS = H - HID;

export class View {
  constructor(cv) { this.cv = cv; this.c = cv.getContext('2d'); this.lite = false; this.pad = 0; this.foe = true; this.skin = skinOf('matsuri'); this.reset(); }
  reset() { this.ps = []; this.rings = []; this.offs = new Map(); this.rise = 0; this.shake = 0; this.flash = 0; this.msg = null; this.px = null; this.snap = null; this.warn = 0; this.glow = []; this.foeHit = 0; this.time ||= 0; }
  setSkin(id) { this.skin = skinOf(id); this.layout(); }
  layout() {
    const w = this.cv.clientWidth, h = this.cv.clientHeight; if (!w || !h) return;
    const d = this.d = Math.min(devicePixelRatio || 1, this.lite ? 1.5 : 2.5); this.w = w; this.h = h; this.cv.width = Math.round(w * d); this.cv.height = Math.round(h * d);
    const top = this.top || 58, bot = this.pad + 14, wide = w > h * .78, gap = 14;
    const side = wide ? 11.2 * .6 : 3.05; // 横の列の幅（マス何個ぶんか）
    const s = Math.max(10, Math.floor(Math.min((h - top - bot) / (ROWS + .6), (w - gap * 2 - 8) / (W + side + .9)) * d) / d);
    const bw = s * W, bh = s * ROWS, sw = s * side, all = bw + s * .6 + gap + sw, x = Math.round((w - all) / 2 + s * .28), y = Math.round(top + s * .3 + Math.max(0, (h - top - bot - bh - s * .6) / 2));
    const sx = x + bw + s * .28 + gap, L = this.L = { w, h, cell: s, bx: x, by: y, bw, bh, sx, sw, wide };
    L.foe = { x: sx, y: y + s * (wide ? 4.6 : 7.6), w: sw, c: (sw - 8) / W }; L.foe.h = L.foe.c * ROWS + 8;
    this.sprites(s * d); this.mini = this.sheet(L.foe.c * d); this.small = this.sheet(s * (wide ? .8 : .66) * d);
    const b = this.back = document.createElement('canvas'); b.width = this.cv.width; b.height = this.cv.height; const c = b.getContext('2d'); c.scale(d, d); this.skin.bg(c, w, h); this.scene = null;
    this.skin.frame(c, L); this.side(c);
  }
  side(c) {
    const { L, skin } = this, { sx, sw, by, cell: s, wide } = L, lab = (t, x, y) => { c.fillStyle = skin.ink; c.font = `${Math.max(12, s * .46)}px "${skin.font}","Maru",sans-serif`; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(t, x, y); };
    const nh = wide ? s * 3.9 : s * 6.9; L.next = { x: sx, y: by - s * .2, w: sw, h: nh }; skin.panel(c, sx, by - s * .2, sw, nh); lab('つぎ', sx + s * .3, by + s * .32);
    if (this.foe) skin.panel(c, L.foe.x, L.foe.y, L.foe.w, L.foe.h);
    if (skin.light && this.foe) { c.fillStyle = 'rgba(255,234,228,.9)'; c.fillRect(L.foe.x + 4, L.foe.y + 4, L.foe.w - 8, L.foe.h - 8); }
  }
  sheet(px) {
    const one = (k, f) => { const e = document.createElement('canvas'), n = Math.max(2, Math.ceil(px * k)); e.width = e.height = n; f(e.getContext('2d'), n); return e; }, a = [null];
    for (let t = 1; t <= 6; t++) a[t] = one(1, (c, n) => this.skin.block(c, n, t)); a[7] = one(1, (c, n) => this.skin.junk(c, n)); a[8] = one(1, (c, n) => this.skin.bomb(c, n, 0)); a[9] = one(2, (c, n) => this.skin.bomb(c, n, 1)); return a;
  }
  sprites(px) {
    this.sp = this.sheet(px);
    const g = (k, n = 128) => { const e = document.createElement('canvas'); e.width = e.height = n; const c = e.getContext('2d'), q = c.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(.22, k); q.addColorStop(1, k.length > 7 ? k : k + '00'); c.fillStyle = q; c.fillRect(0, 0, n, n); return e; };
    this.lights = this.skin.sparks.map(k => g(k)); this.fire = g(this.skin.fuse);
  }
  cell(c, v, x, y, s, sheet, skip) { if (!v) return; if (v >= BIG) { if (v === BIG) c.drawImage(sheet[9], x, y, s * 2, s * 2); return; } c.drawImage(sheet[v], x, y, s, s); }

  /* ---- 出来事 → 演出 ---- */
  on(e, g) {
    const L = this.L; if (!L) return; const s = L.cell, X = x => L.bx + (x + .5) * s, Y = y => L.by + (y - HID + .5) * s;
    if (e.t === 'drop') { this.bump = Math.min(7, e.d * .5); }
    if (e.t === 'lock') { for (const [x, y] of e.cells) this.glow.push({ x, y, t: 0 }); if (!this.lite) for (const [x, y] of e.cells) if (R() < .5) this.ps.push({ k: 'dust', x: X(x), y: Y(y) + s * .5, vx: (R() - .5) * 90, vy: -R() * 40, l: 0, m: .35, r: s * .13 }); }
    if (e.t === 'big') { this.rings.push({ x: X(e.x + .5), y: Y(e.y + .5), r: s * 2.4, l: 0, m: .5, k: 1 }); this.say('大玉!', .9); }
    if (e.t === 'fuse') this.arm = { rows: e.rows, n: e.n, bombs: e.bombs, t: 0 };
    if (e.t === 'settle' && this.snap) this.drop(this.snap, g.b);
    if (e.t === 'rise') { this.rise = e.n; this.shake = Math.max(this.shake, 5); }
    if (e.t === 'warn') this.warn = 1;
    if (e.t === 'boom') this.boom(e, X, Y, s);
    if (e.t === 'done') { const p = []; if (e.chain > 1) p.push(`${e.chain}連鎖`); if (e.rows > 1) p.push(`${e.rows}列`); this.say(p.join(' ') || 'ドカン', 1.1, e.atk ? `相手へ ${e.atk}段` : e.cut ? `${e.cut}段 打ち消した` : ''); if (e.atk && this.foe) this.beam = { t: 0, n: e.atk }; }
  }
  say(t, m, sub = '') { this.msg = { t, sub, l: 0, m }; }
  drop(a, b) { // 列ごとに下からの順番が変わらないことを使って、落ちた距離を出す
    for (let x = 0; x < W; x++) { const o = []; for (let y = H - 1; y >= 0; y--) if (a[y * W + x]) o.push(y); let i = 0; for (let y = H - 1; y >= 0; y--) if (b[y * W + x]) { const d = y - (o[i++] ?? y); if (d > 0) this.offs.set(y * W + x, { d, t: 0 }); } }
  }
  boom(e, X, Y, s) {
    this.arm = null; const big = e.bombs.some(b => b.big), pw = Math.min(1, .3 + e.n * .14 + e.gone.length / 90 + (big ? .25 : 0)), sk = this.skin, lite = this.lite, n = sk.sparks.length, cap = lite ? 70 : 340;
    this.shake = Math.max(this.shake, 5 + pw * 17); this.flash = Math.max(this.flash, .25 + pw * .5);
    for (const b of e.bombs) {
      const q = blastBox(b, e.n), cx = X(b.x + b.big * .5), cy = Y(b.y + b.big * .5), r = Math.max(q.x1 - q.x0, q.y1 - q.y0) * s * .62 + s;
      this.rings.push({ x: cx, y: cy, r, l: 0, m: .5, k: 0 }, { x: cx, y: cy, r: r * .8, l: -.07, m: .55, k: 1 }); this.rings.push({ x: cx, y: cy, r: r * .95, l: 0, m: .36, k: 2, i: (R() * n) | 0 });
      const m = Math.round((lite ? 8 : 34) * (b.big ? 1.7 : 1)), i0 = (R() * n) | 0;
      for (let i = 0; i < m && this.ps.length < cap; i++) { const a = i * TAU / m + R() * .1, v = r * (2.1 + R() * 1.1) * (i % 2 ? 1 : .62); this.ps.push({ k: sk.style, x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 0, m: .7 + R() * .65, r: s * (.1 + R() * .12), i: (i0 + (i % 2)) % n, h: [] }); }
    }
    for (const g of e.gone) { const k = lite ? 1 : 3, v = Math.min(g.v, BOMB); for (let i = 0; i < k && this.ps.length < cap; i++) { const b = e.bombs[0], a = Math.atan2(g.y - b.y, g.x - b.x) + (R() - .5) * 1.2, q = s * (6 + R() * 11); this.ps.push({ k: 'shard', v, sx: R() * .55, sy: R() * .55, x: X(g.x) + (R() - .5) * s * .5, y: Y(g.y) + (R() - .5) * s * .5, vx: Math.cos(a) * q, vy: Math.sin(a) * q - s * 5, l: 0, m: .7 + R() * .6, r: s * (.22 + R() * .24), a: R() * 6, va: (R() - .5) * 14 }); } if (!lite && R() < .55) this.ps.push({ k: 'smoke', x: X(g.x), y: Y(g.y), vx: (R() - .5) * 50, vy: -20 - R() * 50, l: -R() * .1, m: .8 + R() * .7, r: s * (.5 + R() * .5) }); }
    if (navigator.vibrate && this.buzz) try { navigator.vibrate(big ? 90 : 35); } catch (x) {}
  }

  /* ---- 毎コマ ---- */
  frame(g, foe, dt) {
    const L = this.L; if (!L) return; const { c, d, skin: K } = this, s = L.cell, S = dt / 1000; this.time += S; const T = this.time;
    this.shake = Math.max(0, this.shake - this.shake * 7 * S - S * 3); this.bump = Math.max(0, (this.bump || 0) - S * 50); this.flash = Math.max(0, this.flash - S * 2.4); this.rise = Math.max(0, this.rise - S * 14); this.warn = Math.max(0, this.warn - S);
    c.setTransform(d, 0, 0, d, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    const sh = this.calm ? 0 : this.shake, ox = (R() - .5) * sh, oy = (R() - .5) * sh + (this.calm ? 0 : this.bump);
    c.drawImage(this.back, 0, 0, L.w, L.h);
    c.save(); c.translate(ox, oy);
    if (sh > 1) c.drawImage(this.back, (L.bx - s * .3) * d, (L.by - s * .3) * d, (L.bw + s * .6) * d, (L.bh + s * .6) * d, L.bx - s * .3, L.by - s * .3, L.bw + s * .6, L.bh + s * .6);
    c.save(); c.beginPath(); c.rect(L.bx, L.by, L.bw, L.bh); c.clip();
    const b = g.b, yy = y => L.by + (y - HID + this.rise) * s;
    // そろっているのに爆弾がない列は、うっすら光らせて「ためこみ中」を示す
    for (let y = HID; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x, v = b[i]; if (!v) continue; let o = 0, f = this.offs.get(i); if (f) { f.t += S / (.1 + f.d * .025); if (f.t >= 1) this.offs.delete(i); else o = -f.d * (1 - f.t * f.t); } this.cell(c, v, L.bx + x * s, yy(y + o), s, this.sp); }
    const full = g.phase === 'play' ? fullRows(b) : []; for (const y of full) { const p = .5 + Math.sin(T * 5 - y * .6) * .5; c.fillStyle = `rgba(${K.band},${.12 + p * .2})`; c.fillRect(L.bx, yy(y), L.bw, s); c.fillStyle = `rgba(${K.band},.9)`; c.fillRect(L.bx, yy(y) + s * .2, 3, s * .6); c.fillRect(L.bx + L.bw - 3, yy(y) + s * .2, 3, s * .6); }
    for (const q of this.glow) { q.t += S * 5; c.globalAlpha = Math.max(0, .55 * (1 - q.t)); c.fillStyle = '#fff'; c.fillRect(L.bx + q.x * s, yy(q.y), s, s); } this.glow = this.glow.filter(q => q.t < 1); c.globalAlpha = 1;
    const sparks = [];
    for (let y = HID; y < H; y++) for (let x = 0; x < W; x++) { const v = b[y * W + x]; if ((v === BOMB || v === BIG) && !this.offs.has(y * W + x)) sparks.push([L.bx + x * s, yy(y), v === BIG ? s * 2 : s, x + y]); }
    if (g.p) {
      const p = g.p, gy = ghostY(g); if (!this.px || this.pid !== g.pieces) { this.px = [p.x, p.y]; this.pid = g.pieces; } const q = Math.min(1, S * 26); this.px[0] += (p.x - this.px[0]) * q; this.px[1] += (p.y - this.px[1]) * Math.min(1, S * 22);
      const has = new Set(p.cells.map(([x, y]) => x + ',' + y)); c.strokeStyle = K.light ? 'rgba(120,40,70,.55)' : 'rgba(255,255,255,.6)'; c.lineWidth = Math.max(1.5, s * .06); c.beginPath();
      for (const [x, y] of p.cells) { const X = L.bx + (x + p.x) * s, Y = yy(y + gy); c.fillStyle = K.light ? 'rgba(200,90,120,.13)' : 'rgba(255,255,255,.09)'; c.fillRect(X, Y, s, s); if (!has.has(x + ',' + (y - 1))) { c.moveTo(X, Y); c.lineTo(X + s, Y); } if (!has.has(x + ',' + (y + 1))) { c.moveTo(X, Y + s); c.lineTo(X + s, Y + s); } if (!has.has((x - 1) + ',' + y)) { c.moveTo(X, Y); c.lineTo(X, Y + s); } if (!has.has((x + 1) + ',' + y)) { c.moveTo(X + s, Y); c.lineTo(X + s, Y + s); } } c.stroke();
      for (const [x, y, k] of p.cells) { const X = L.bx + (x + this.px[0]) * s, Y = L.by + (y + this.px[1] - HID) * s; this.cell(c, k ? BOMB : p.c, X, Y, s, this.sp); if (k) sparks.push([X, Y, s, 0]); }
    }
    if (this.arm) { const a = this.arm; a.t += S; const p = Math.min(1, a.t / .14); c.globalCompositeOperation = K.light ? 'source-over' : 'lighter'; for (const y of a.rows) { c.fillStyle = `rgba(${K.band},${.55 * p})`; const w = L.bw * p; c.fillRect(L.bx + (L.bw - w) / 2, yy(y) + s * .1, w, s * .8); } for (const o of a.bombs) { const q = s * (o.big ? 4 : 2.6) * p; c.drawImage(this.fire, L.bx + (o.x + .5 + o.big * .5) * s - q / 2, yy(o.y + .5 + o.big * .5) - q / 2, q, q); } c.globalCompositeOperation = 'source-over'; }
    // 導火線の火・機雷の光
    c.globalCompositeOperation = K.light ? 'source-over' : 'lighter';
    for (const [x, y, z, k] of sparks) { const fl = .75 + Math.sin(T * 17 + k * 2.1) * .2 + R() * .12; if (K.noFuse) { const q = z * (.62 + Math.sin(T * 4 + k) * .12); c.globalAlpha = .55; c.drawImage(this.fire, x + z / 2 - q / 2, y + z / 2 - q / 2, q, q); c.globalAlpha = 1; } else { const q = z * .5 * fl, X = x + z * (K.id === 'sweets' ? .665 : .72), Y = y + z * (K.id === 'sweets' ? .19 : .155); c.drawImage(this.fire, X - q / 2, Y - q / 2, q, q); } }
    c.globalCompositeOperation = 'source-over';
    c.restore();
    // 受けるおじゃまの予告
    if (g.inc > 0) { const n = Math.min(g.inc, ROWS), p = .7 + Math.sin(T * 9) * .3; c.fillStyle = `rgba(255,60,60,${p})`; c.fillRect(L.bx - s * .2, L.by + L.bh - n * s, s * .15, n * s); }
    c.restore();
    this.drawNext(c, g); if (this.foe && foe) this.drawFoe(c, foe, S); this.parts(c, S);
    if (this.flash > .01 && !this.calm) { c.globalAlpha = this.flash * .26; c.fillStyle = K.light ? '#fff' : '#fff2d8'; c.fillRect(0, 0, L.w, L.h); c.globalAlpha = 1; }
    if (this.msg) this.text(c, S);
    this.snap = b.slice();
  }
  drawNext(c, g) { const { L } = this, N = L.next, s = L.cell * (L.wide ? .8 : .66); g.q.slice(0, 2).forEach((q, i) => { const sh = SHAPES[q.s], xs = sh.cells.map(p => p[0]), ys = sh.cells.map(p => p[1]), w = Math.max(...xs) - Math.min(...xs) + 1, h = Math.max(...ys) - Math.min(...ys) + 1, cx = L.wide ? N.x + N.w * (i ? .74 : .28) : N.x + N.w / 2, cy = L.wide ? N.y + N.h * .62 : N.y + L.cell * (2.3 + i * 2.85), z = s * (i ? .82 : 1) * Math.min(1, (N.w - 10) / (4 * s)) * (w < 4 ? 1 : 1); sh.cells.forEach(([x, y], k) => this.cell(c, k === q.k ? BOMB : sh.c, cx + (x - Math.min(...xs) - w / 2) * z, cy + (y - Math.min(...ys) - h / 2) * z, z, this.small)); }); }
  drawFoe(c, f, S) { const F = this.L.foe, s = F.c, x0 = F.x + 4, y0 = F.y + 4; this.foeHit = Math.max(0, this.foeHit - S * 3); const o = this.calm ? 0 : this.foeHit * 5, ox = (R() - .5) * o; for (let i = 0; i < f.pic.length; i++) { const v = f.pic[i]; if (v) this.cell(c, v, x0 + (i % W) * s + ox, y0 + ((i / W) | 0) * s, s, this.mini); } if (f.dead) { c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(x0, y0, s * W, s * ROWS); } if (f.inc) { c.fillStyle = '#ff3c3c'; c.fillRect(F.x + F.w - 5, F.y + F.h - 4 - Math.min(ROWS, f.inc) * s, 4, Math.min(ROWS, f.inc) * s); } }
  foeBoom(n) { this.foeHit = 1; const F = this.L?.foe; if (!F) return; this.rings.push({ x: F.x + F.w / 2, y: F.y + F.h * .7, r: F.w * .5, l: 0, m: .4, k: 1 }); }
  parts(c, S) {
    const K = this.skin, add = K.light ? 'source-over' : 'lighter', s = this.L.cell;
    for (const r of this.rings) { r.l += S; if (r.l < 0) continue; const t = Math.min(1, r.l / r.m), q = r.r * ease(t); if (r.k === 2) { c.globalCompositeOperation = add; c.globalAlpha = (1 - t) * .95; const z = r.r * 2.3 * (.6 + t * .5); c.drawImage(this.lights[r.i], r.x - z / 2, r.y - z / 2, z, z); } else { c.globalCompositeOperation = add; c.globalAlpha = (1 - t) ** 1.5; c.strokeStyle = r.k ? K.sparks[0] : '#fff'; c.lineWidth = Math.max(.5, s * .5 * (1 - t) * (r.k ? .5 : 1)); c.beginPath(); c.arc(r.x, r.y, q, 0, TAU); c.stroke(); } }
    this.rings = this.rings.filter(r => r.l < r.m);
    for (const p of this.ps) {
      p.l += S; if (p.l < 0) continue; const t = p.l / p.m; if (t >= 1) continue; p.x += p.vx * S; p.y += p.vy * S;
      if (p.k === 'shard') { p.vy += s * 42 * S; p.a += p.va * S; c.globalCompositeOperation = 'source-over'; c.globalAlpha = Math.min(1, (1 - t) * 2.2); c.save(); c.translate(p.x, p.y); c.rotate(p.a); const im = this.sp[p.v], n = im.width; c.beginPath(); c.moveTo(-p.r / 2, -p.r / 2); c.lineTo(p.r / 2, -p.r * .3); c.lineTo(p.r * .3, p.r / 2); c.lineTo(-p.r * .4, p.r * .35); c.clip(); c.drawImage(im, n * p.sx, n * p.sy, n * .45, n * .45, -p.r / 2, -p.r / 2, p.r, p.r); c.restore(); }
      else if (p.k === 'smoke') { c.globalCompositeOperation = 'source-over'; c.globalAlpha = (1 - t) * .2; c.fillStyle = K.light ? '#fff' : K.id === 'deep' ? '#8fdbe6' : '#d9b6a6'; c.beginPath(); c.arc(p.x, p.y, p.r * (1 + t * 1.3), 0, TAU); c.fill(); }
      else if (p.k === 'dust') { c.globalCompositeOperation = 'source-over'; c.globalAlpha = (1 - t) * .5; c.fillStyle = K.ink; c.beginPath(); c.arc(p.x, p.y, p.r * (1 - t * .5), 0, TAU); c.fill(); }
      else {
        const dr = Math.exp(-3.4 * S); p.vx *= dr; p.vy *= dr; c.globalCompositeOperation = add; c.globalAlpha = Math.min(1, (1 - t) * 1.6);
        if (p.k === 'hanabi') { p.vy += s * 5 * S; p.h.push(p.x, p.y); if (p.h.length > 22) p.h.splice(0, 2); c.strokeStyle = K.sparks[p.i]; c.lineWidth = Math.max(1, p.r * .42); c.lineCap = 'round'; c.beginPath(); for (let i = 0; i < p.h.length; i += 2) c.lineTo(p.h[i], p.h[i + 1]); c.stroke(); const z = p.r * 3.6 * (t > .5 && R() < .4 ? 1.7 : 1); c.drawImage(this.lights[p.i], p.x - z / 2, p.y - z / 2, z, z); }
        if (p.k === 'pop') { p.vy += s * 20 * S; c.globalAlpha = Math.min(1, (1 - t) * 2.5); const r = p.r * 1.15; if (p.i === 2) { c.fillStyle = '#f2c98a'; c.beginPath(); c.arc(p.x, p.y + r * .35, r * .85, 0, TAU); c.fill(); c.fillStyle = '#fffbe9'; for (const [a, b] of [[-.55, .1], [.55, 0], [0, -.55]]) { c.beginPath(); c.arc(p.x + a * r, p.y + b * r, r * .75, 0, TAU); c.fill(); } } else { c.save(); c.translate(p.x, p.y); c.rotate(p.x * .05 + p.l * 9); c.fillStyle = K.sparks[p.i]; c.beginPath(); c.roundRect(-r, -r * .38, r * 2, r * .76, r * .38); c.fill(); c.restore(); } }
        if (p.k === 'bubble') { p.vy -= s * 9 * S; const r = p.r * (1.1 + t * .8); c.strokeStyle = K.sparks[p.i]; c.lineWidth = Math.max(1, r * .2); c.beginPath(); c.arc(p.x + Math.sin(p.l * 11 + p.r) * 3, p.y, r, 0, TAU); c.stroke(); c.fillStyle = 'rgba(255,255,255,.8)'; c.beginPath(); c.arc(p.x - r * .3, p.y - r * .35, r * .2, 0, TAU); c.fill(); if (t < .45) { const z = r * 5 * (1 - t * 2); c.drawImage(this.lights[p.i], p.x - z / 2, p.y - z / 2, z, z); } }
      }
    }
    this.ps = this.ps.filter(p => p.l < p.m);
    if (this.beam) { const B = this.beam, L = this.L; B.t += S * 2.6; if (B.t >= 1) { this.beam = null; this.foeBoom(B.n); } else { c.globalCompositeOperation = add; for (let i = 0; i < 9; i++) { const t = Math.max(0, B.t - i * .03), e = t * t * (3 - 2 * t), x = L.bx + L.bw / 2 + (L.foe.x + L.foe.w / 2 - L.bx - L.bw / 2) * e, y = L.by + L.bh * .55 + (L.foe.y + L.foe.h * .7 - L.by - L.bh * .55) * e - Math.sin(t * Math.PI) * s * 4, z = s * (2.2 - i * .2); c.globalAlpha = 1 - i * .1; c.drawImage(this.fire, x - z / 2, y - z / 2, z, z); } } }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }
  text(c, S) {
    const m = this.msg, L = this.L, K = this.skin; m.l += S; const t = m.l / m.m; if (t >= 1) { this.msg = null; return; }
    const z = this.calm ? 1 : t < .12 ? .5 + t / .12 * .65 : t < .2 ? 1.15 - (t - .12) / .08 * .15 : 1, x = L.bx + L.bw / 2, y = L.by + L.bh * .34 - t * L.cell * .7;
    c.save(); c.translate(x, y); c.scale(z, z); c.globalAlpha = Math.min(1, (1 - t) * 4); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    const put = (s, f, yy) => { c.font = `${f}px "${K.font}","Maru",sans-serif`; const mw = L.bw * .94, w = c.measureText(s).width; if (w > mw) c.font = `${f * mw / w}px "${K.font}","Maru",sans-serif`; c.lineWidth = f * .22; c.strokeStyle = K.light ? '#fff' : '#1a0a14'; c.strokeText(s, 0, yy); c.fillStyle = K.light ? '#e0315f' : K.sparks[0]; c.fillText(s, 0, yy); };
    put(m.t, L.cell * 1.55, 0); if (m.sub) put(m.sub, L.cell * .72, L.cell * 1.35); c.restore();
  }
}
export const unpic = s => [...s].map(h => parseInt(h, 16));
