// 3つの世界。絵はすべてここでプログラムが描く（外の画像は使わない）。
const TAU = Math.PI * 2;
const rr = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2))); };
const lin = (c, x0, y0, x1, y1, ...s) => { const g = c.createLinearGradient(x0, y0, x1, y1); s.forEach((v, i) => Array.isArray(v) ? g.addColorStop(v[0], v[1]) : g.addColorStop(i / (s.length - 1), v)); return g; };
const rad = (c, x, y, r0, r1, ...s) => { const g = c.createRadialGradient(x, y, r0, x, y, r1); s.forEach((v, i) => Array.isArray(v) ? g.addColorStop(v[0], v[1]) : g.addColorStop(i / (s.length - 1), v)); return g; };
const off = (c, x, y, x1, y1, r1, ...s) => { const g = c.createRadialGradient(x, y, 0, x1, y1, r1); s.forEach((v, i) => g.addColorStop(i / (s.length - 1), v)); return g; };
const dot = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, TAU); };
const mix = (a, b, t) => { const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), A = p(a), B = p(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const lite = (h, t) => mix(h, '#ffffff', t), dark = (h, t) => mix(h, '#000000', t);
const seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

/* ================= 1. 夏祭りの夜 ================= */
const matsuri = {
  id: 'matsuri', name: '夏祭りの夜', title: 'どどん花火', lead: '木箱をそろえて、尺玉を打ち上げる',
  font: 'Dela', theme: '#2a0f22', sparks: ['#ffe9a8', '#ff8a5c', '#ff5d7a', '#8fe3ff', '#ffffff'], fuse: '#ffd98a', style: 'hanabi',
  cols: ['', '#cf4536', '#3a6fb8', '#6d9a42', '#9468bd', '#d8708f', '#2f9c9a'],
  block(c, s, t) {
    const k = this.cols[t], m = s * .03, w = s - m * 2, d = s * .13;
    c.fillStyle = dark(k, .62); rr(c, m, m, w, w, s * .15); c.fill();
    c.fillStyle = lin(c, 0, 0, 0, s, lite(k, .16), k, dark(k, .18)); rr(c, m, m, w, w - d, s * .15); c.fill();
    c.save(); rr(c, m + s * .09, m + s * .08, w - s * .18, w - d - s * .16, s * .07); c.fillStyle = dark(k, .16); c.fill(); c.clip();
    c.strokeStyle = 'rgba(255,240,205,.5)'; c.fillStyle = 'rgba(255,240,205,.36)'; c.lineWidth = s * .028; const q = s / 4;
    if (t === 1) for (let i = -1; i < 5; i++) for (let j = -1; j < 5; j++) { c.beginPath(); c.moveTo(i * q * 1.3, j * q * 1.3); c.lineTo((i + 1) * q * 1.3, (j + 1) * q * 1.3); c.moveTo((i + 1) * q * 1.3, j * q * 1.3); c.lineTo(i * q * 1.3, (j + 1) * q * 1.3); c.stroke(); }
    if (t === 2) for (let j = 5; j >= 0; j--) for (let i = -1; i < 4; i++) for (const r of [.19, .11]) { c.beginPath(); c.arc((i + (j % 2) / 2) * s * .38 + s * .12, j * s * .17 + s * .16, s * r, Math.PI, 0); c.stroke(); }
    if (t === 3) for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) if ((i + j) % 2) c.fillRect(i * s * .17, j * s * .17, s * .17, s * .17);
    if (t === 4) for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { dot(c, i * s * .32 + s * .02, j * s * .32 + s * .0, s * .22); c.stroke(); }
    if (t === 5) for (let i = 0; i < 5; i++) { const x = s * .5 + Math.cos(i * TAU / 5 - 1.57) * s * .15, y = s * .44 + Math.sin(i * TAU / 5 - 1.57) * s * .15; dot(c, x, y, s * .105); c.fill(); }
    if (t === 6) for (let j = 0; j < 5; j++) for (let i = -1; i < 5; i++) { const x = (i + (j % 2) / 2) * s * .25, y = j * s * .2; c.beginPath(); c.moveTo(x, y + s * .2); c.lineTo(x + s * .125, y); c.lineTo(x + s * .25, y + s * .2); c.fill(); }
    c.restore();
    c.fillStyle = 'rgba(255,255,255,.42)'; rr(c, m + s * .1, m + s * .025, w - s * .2, s * .035, s * .02); c.fill();
  },
  junk(c, s) {
    const m = s * .03, w = s - m * 2; c.fillStyle = '#1d191c'; rr(c, m, m, w, w, s * .12); c.fill();
    c.fillStyle = lin(c, 0, 0, 0, s, '#7d7578', '#575054'); rr(c, m, m, w, w - s * .12, s * .12); c.fill();
    c.strokeStyle = 'rgba(20,14,18,.5)'; c.lineWidth = s * .045; for (const r of [.3, .17]) { c.beginPath(); c.arc(s * .5, s * .74, s * r, Math.PI, 0); c.stroke(); }
    c.fillStyle = 'rgba(255,255,255,.22)'; rr(c, s * .13, s * .06, s * .74, s * .04, s * .02); c.fill();
  },
  bed(c, s, big) { c.fillStyle = '#3a1420'; rr(c, s * .02, s * .02, s * .96, s * .96, s * (big ? .1 : .18)); c.fill(); c.strokeStyle = big ? '#ffd36e' : '#c98a3c'; c.lineWidth = s * (big ? .025 : .045); c.stroke(); },
  bomb(c, s, big) {
    this.bed(c, s, big); const x = s * .48, y = s * .56, r = s * .35;
    c.save(); dot(c, x, y, r); c.clip(); c.fillStyle = off(c, x - r * .4, y - r * .5, x, y, r * 1.25, '#fff6d8', '#efcf8b', '#a8692e'); c.fillRect(0, 0, s, s);
    c.fillStyle = '#c9302c'; c.beginPath(); c.ellipse(x, y, r * .42, r * 1.1, 0, 0, TAU); c.ellipse(x, y, r * .2, r * 1.1, 0, 0, TAU, true); c.fill();
    c.fillStyle = 'rgba(201,48,44,.92)'; c.fillRect(0, y - r * .14, s, r * .28);
    c.fillStyle = lin(c, 0, y - r, 0, y + r, 'rgba(255,255,255,0)', [.5, 'rgba(60,10,0,0)'], [1, 'rgba(50,8,10,.6)']); c.fillRect(0, 0, s, s); c.restore();
    c.fillStyle = '#fff3cf'; dot(c, x, y, r * .27); c.fill(); c.fillStyle = '#c9302c'; star(c, x, y, r * .2, 5); c.fill();
    c.fillStyle = 'rgba(255,255,255,.75)'; c.beginPath(); c.ellipse(x - r * .42, y - r * .52, r * .22, r * .12, -.6, 0, TAU); c.fill();
    fuse(c, s, x + r * .25, y - r * .92, '#e8c68a', '#7d4a20');
  },
  bg(c, w, h) {
    c.fillStyle = lin(c, 0, 0, 0, h, [0, '#170b22'], [.35, '#3b1534'], [.62, '#8e2c3c'], [.74, '#d8603c'], [1, '#d8603c']); c.fillRect(0, 0, w, h);
    const R = seeded(7), hz = h * .74;
    for (let i = 0; i < 70; i++) { c.fillStyle = `rgba(255,235,220,${R() * .6})`; dot(c, R() * w, R() * h * .5, R() * 1.3 + .3); c.fill(); }
    for (const [x, y, r, k] of [[.16, .2, .2, '#ff9d6e'], [.86, .13, .16, '#ffd98a'], [.7, .36, .11, '#9fd8ff']]) burst(c, x * w, y * h, r * Math.min(w, h * .6), k, R);
    for (let l = 0; l < 2; l++) { c.fillStyle = ['#5b1c34', '#2b0f22'][l]; c.beginPath(); c.moveTo(0, hz); let x = 0; while (x < w) { const bw = w * (.05 + R() * .07), bh = h * (.03 + R() * .05) * (1.5 - l * .5); c.lineTo(x, hz - bh); c.lineTo(x + bw * .5, hz - bh - h * .016); c.lineTo(x + bw, hz - bh); c.lineTo(x + bw, hz - h * .01); x += bw; } c.lineTo(w, hz + 2); c.lineTo(0, hz + 2); c.fill(); }
    for (let i = 0; i < 46; i++) { c.fillStyle = R() > .3 ? '#ffc16a' : '#ff8657'; c.globalAlpha = .5 + R() * .5; c.fillRect(R() * w, hz - R() * h * .035, 2, 2.5); } c.globalAlpha = 1;
    c.fillStyle = lin(c, 0, hz, 0, h, '#6b2138', '#1c0b1e'); c.fillRect(0, hz, w, h - hz);
    for (let i = 0; i < 90; i++) { const y = hz + R() ** 1.4 * (h - hz), q = (y - hz) / (h - hz); c.fillStyle = `rgba(255,${150 + R() * 70 | 0},100,${.28 * (1 - q)})`; c.fillRect(R() * w, y, 8 + q * 46, 1 + q * 2); }
    // 提灯の列
    for (const [y0, sag, n, z] of [[-.015, .05, Math.round(w / 62), 1], [.03, .07, Math.round(w / 80), .72]]) {
      const Y = t => h * y0 + 4 * sag * h * t * (1 - t); c.strokeStyle = '#1a0a14'; c.lineWidth = 2; c.beginPath(); for (let i = 0; i <= 40; i++) c.lineTo(w * i / 40, Y(i / 40)); c.stroke();
      for (let i = 0; i < n; i++) lantern(c, w * (i + .5) / n, Y((i + .5) / n), 15 * z, i % 2 ? '#fff0cf' : '#f0523d');
    }
  },
  frame(c, L) {
    const { bx: x, by: y, bw: w, bh: h, cell: s } = L, p = s * .26;
    c.fillStyle = 'rgba(0,0,0,.35)'; rr(c, x - p, y - p + 5, w + p * 2, h + p * 2, 8); c.fill();
    c.fillStyle = lin(c, x - p, 0, x + w + p, 0, '#6e3a22', '#a8633a', '#7a4226', '#a05c35', '#5f301c'); rr(c, x - p, y - p, w + p * 2, h + p * 2, 7); c.fill();
    c.strokeStyle = 'rgba(40,14,6,.35)'; c.lineWidth = 1; for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(x - p + 2, y + h + p * (i + .5) / 5); c.lineTo(x + w + p - 2, y + h + p * (i + .3) / 5); c.stroke(); }
    c.fillStyle = 'rgba(255,214,160,.5)'; c.fillRect(x - p + 4, y - p + 1, w + p * 2 - 8, 1.4);
    c.fillStyle = lin(c, 0, y, 0, y + h, '#1c0d1b', '#2b1220'); c.fillRect(x, y, w, h); grid(c, L, 'rgba(255,200,160,.07)');
    c.fillStyle = lin(c, 0, y, 0, y + s * .5, 'rgba(0,0,0,.5)', 'rgba(0,0,0,0)'); c.fillRect(x, y, w, s * .5);
  },
  panel(c, x, y, w, h) { c.fillStyle = 'rgba(28,11,26,.84)'; rr(c, x, y, w, h, 8); c.fill(); c.strokeStyle = '#b06a3c'; c.lineWidth = 2; c.stroke(); },
  ink: '#fff1d8', band: '255,214,120',
};

/* ================= 2. お菓子屋さん ================= */
const sweets = {
  id: 'sweets', name: 'お菓子屋さん', title: 'ぽぽんキッチン', lead: 'お菓子をならべて、さくらんぼに火をつける',
  font: 'Mochiy', theme: '#ffc9d6', sparks: ['#ff6f9a', '#ffd34f', '#ffffff', '#63d1b6', '#8b6bd6'], fuse: '#ffb03a', style: 'pop',
  cols: ['', '#ff6f98', '#7d4b34', '#46c4a4', '#ffc93f', '#7f86e6', '#ff9250'],
  block(c, s, t) {
    const k = this.cols[t], m = s * .025, w = s - m * 2, r = t === 2 ? s * .16 : s * .28;
    c.fillStyle = dark(k, .28); rr(c, m, m + s * .03, w, w - s * .03, r); c.fill();
    c.fillStyle = lin(c, 0, 0, 0, s, lite(k, .3), k, dark(k, .06)); rr(c, m, m, w, w - s * .07, r); c.fill();
    c.save(); rr(c, m, m, w, w - s * .07, r); c.clip();
    if (t === 1) { c.fillStyle = 'rgba(255,240,190,.9)'; for (const [x, y] of [[.3, .42], [.52, .32], [.72, .46], [.38, .66], [.62, .68]]) { c.beginPath(); c.ellipse(s * x, s * y, s * .028, s * .045, .3, 0, TAU); c.fill(); } }
    if (t === 2) { for (const x of [.1, .52]) for (const y of [.09, .49]) { c.fillStyle = dark(k, .22); rr(c, s * x, s * y, s * .38, s * .36, s * .05); c.fill(); c.fillStyle = lin(c, 0, s * y, 0, s * (y + .36), '#b0765a', '#82503a'); rr(c, s * x + s * .025, s * y, s * .33, s * .3, s * .045); c.fill(); } }
    if (t === 3) { c.fillStyle = '#fff4e2'; c.beginPath(); c.moveTo(0, s * .46); for (let i = 0; i <= 5; i++) c.quadraticCurveTo(s * (i * .2 - .1), s * (i % 2 ? .4 : .46), s * i * .2, s * .44); for (let i = 5; i >= 0; i--) c.quadraticCurveTo(s * (i * .2 + .1), s * (i % 2 ? .66 : .6), s * i * .2, s * .6); c.fill(); }
    if (t === 4) { c.strokeStyle = 'rgba(190,110,10,.5)'; c.lineWidth = s * .045; for (const q of [.27, .5, .73]) { c.beginPath(); c.moveTo(s * q, s * .1); c.lineTo(s * q, s * .84); c.moveTo(s * .1, s * (q - .03)); c.lineTo(s * .9, s * (q - .03)); c.stroke(); } }
    if (t === 5) { c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = s * .075; c.lineCap = 'round'; c.beginPath(); for (let a = 0; a < 11; a += .3) { const q = s * .028 * a; c.lineTo(s * .5 + Math.cos(a) * q, s * .47 + Math.sin(a) * q); } c.stroke(); }
    if (t === 6) { c.fillStyle = 'rgba(255,243,220,.85)'; for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(s * .5, s * .47); c.arc(s * .5, s * .47, s * .3, i * TAU / 6 + .12, (i + 1) * TAU / 6 - .12); c.fill(); } }
    c.restore();
    c.fillStyle = 'rgba(255,255,255,.62)'; c.beginPath(); c.ellipse(s * .34, s * .135, s * .18, s * .05, -.08, 0, TAU); c.fill(); dot(c, s * .63, s * .13, s * .034); c.fill();
  },
  junk(c, s) {
    c.fillStyle = '#a99c92'; rr(c, s * .03, s * .05, s * .94, s * .92, s * .1); c.fill(); c.fillStyle = lin(c, 0, 0, 0, s, '#e6ddd3', '#cbbfb3'); rr(c, s * .03, s * .03, s * .94, s * .87, s * .1); c.fill();
    c.fillStyle = '#9d8f84'; for (const x of [.28, .5, .72]) for (const y of [.26, .47, .68]) { dot(c, s * x, s * y, s * .042); c.fill(); }
  },
  bomb(c, s, big) {
    // 生クリームの上のさくらんぼ
    c.fillStyle = '#e8b9c2'; rr(c, s * .02, s * .02, s * .96, s * .96, s * .2); c.fill(); c.fillStyle = '#fffdf8'; rr(c, s * .035, s * .02, s * .93, s * .92, s * .2); c.fill();
    const x = s * .5, y = s * .56, r = s * .33;
    c.fillStyle = '#ffe3ea'; for (let i = 0; i < 9; i++) { dot(c, x + Math.cos(i * TAU / 9) * s * .31, y + Math.sin(i * TAU / 9) * s * .28, s * .11); c.fill(); }
    c.fillStyle = 'rgba(150,20,50,.25)'; c.beginPath(); c.ellipse(x, y + r * .9, r * .8, r * .22, 0, 0, TAU); c.fill();
    c.fillStyle = off(c, x - r * .35, y - r * .45, x, y, r * 1.15, '#ff7a86', '#d8132f', '#74001c'); dot(c, x, y, r); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.ellipse(x - r * .38, y - r * .42, r * .24, r * .15, -.7, 0, TAU); c.fill(); dot(c, x - r * .02, y - r * .64, r * .07); c.fill();
    c.fillStyle = '#3d0010'; for (const q of [-.28, .32]) { c.beginPath(); c.ellipse(x + r * q, y + r * .12, r * .09, r * .14, 0, 0, TAU); c.fill(); } c.strokeStyle = '#3d0010'; c.lineWidth = r * .09; c.lineCap = 'round'; c.beginPath(); c.arc(x + r * .02, y + r * .22, r * .16, .25, Math.PI - .25); c.stroke();
    fuse(c, s, x + r * .05, y - r * .86, '#7fbf5a', '#3f7a2c');
    if (big) { c.strokeStyle = '#ffc93f'; c.lineWidth = s * .03; rr(c, s * .03, s * .03, s * .94, s * .92, s * .18); c.stroke(); }
  },
  bg(c, w, h) {
    c.fillStyle = '#ffdfe6'; c.fillRect(0, 0, w, h); const R = seeded(5), sw = Math.max(26, w / 14);
    c.fillStyle = '#ffd2dc'; for (let x = 0; x < w; x += sw * 2) c.fillRect(x, 0, sw, h);
    // たな と お菓子
    for (const [fy, k] of [[.44, 1], [.68, 1.1]]) { const y = h * fy; let x = -10; while (x < w) { const z = (34 + R() * 20) * k; cake(c, x + z / 2, y, z, Math.floor(R() * 4)); x += z * 1.18; } c.fillStyle = '#e9a98f'; c.fillRect(0, y, w, 9); c.fillStyle = '#c9826a'; c.fillRect(0, y + 9, w, 5); }
    c.fillStyle = 'rgba(255,223,230,.5)'; c.fillRect(0, 0, w, h);
    const cy = h * .86; c.fillStyle = lin(c, 0, cy, 0, h, '#8fdccb', '#55b9a6'); c.fillRect(0, cy, w, h - cy); c.fillStyle = '#fff8ee'; c.fillRect(0, cy - 10, w, 14); c.fillStyle = 'rgba(40,110,100,.2)'; c.fillRect(0, cy + 4, w, 6);
    for (let x = sw / 2; x < w; x += sw * 1.6) { c.fillStyle = 'rgba(255,255,255,.35)'; dot(c, x, cy + (h - cy) * .55, 5); c.fill(); }
    // ひさし
    const ah = h * .065, n = Math.round(w / 34), aw = w / n; for (let i = 0; i < n; i++) { c.fillStyle = i % 2 ? '#fffaf2' : '#ff6f98'; c.beginPath(); c.moveTo(i * aw, 0); c.lineTo((i + 1) * aw, 0); c.lineTo((i + 1) * aw, ah); c.arc((i + .5) * aw, ah, aw / 2, 0, Math.PI); c.fill(); c.fillStyle = 'rgba(160,40,80,.12)'; c.beginPath(); c.arc((i + .5) * aw, ah, aw / 2, 0, Math.PI); c.fill(); }
  },
  frame(c, L) {
    const { bx: x, by: y, bw: w, bh: h, cell: s } = L, p = s * .3;
    c.fillStyle = 'rgba(190,80,110,.28)'; rr(c, x - p, y - p + 7, w + p * 2, h + p * 2, p * 1.5); c.fill();
    c.fillStyle = '#fff'; rr(c, x - p, y - p, w + p * 2, h + p * 2, p * 1.5); c.fill(); c.strokeStyle = '#ff9db6'; c.lineWidth = s * .07; c.setLineDash([s * .14, s * .14]); rr(c, x - p * .55, y - p * .55, w + p * 1.1, h + p * 1.1, p); c.stroke(); c.setLineDash([]);
    c.fillStyle = lin(c, 0, y, 0, y + h, '#fff6ef', '#ffeae4'); c.fillRect(x, y, w, h); grid(c, L, 'rgba(210,120,140,.13)');
  },
  panel(c, x, y, w, h) { c.fillStyle = 'rgba(190,80,110,.22)'; rr(c, x, y + 4, w, h, 14); c.fill(); c.fillStyle = '#fffaf5'; rr(c, x, y, w, h, 14); c.fill(); c.strokeStyle = '#ff9db6'; c.lineWidth = 2; c.stroke(); },
  ink: '#6b2b3e', band: '255,120,160', light: 1,
};

/* ================= 3. 深い海 ================= */
const deep = {
  id: 'deep', name: '深い海の底', title: '深海ドカン', lead: '光る結晶を積んで、機雷をはじけさせる',
  font: 'Antique', theme: '#052a36', sparks: ['#aef6ff', '#4fd8e8', '#ffffff', '#ff8f6b', '#c9b6ff'], fuse: '#ff7a4d', style: 'bubble',
  cols: ['', '#25b7cf', '#7a6cf0', '#e8688a', '#36b583', '#e0a63c', '#4b8df0'],
  block(c, s, t) {
    const k = this.cols[t], m = s * .035, a = m, b = s - m, q = s * .17;
    const poly = (...p) => { c.beginPath(); p.forEach(([x, y]) => c.lineTo(x, y)); c.closePath(); };
    const o = s * .1; poly([a + o, a], [b - o, a], [b, a + o], [b, b - o], [b - o, b], [a + o, b], [a, b - o], [a, a + o]); c.fillStyle = dark(k, .45); c.fill(); c.save(); c.clip();
    poly([a, a], [b, a], [b - q, a + q], [a + q, a + q]); c.fillStyle = lite(k, .55); c.fill();
    poly([a, a], [a + q, a + q], [a + q, b - q], [a, b]); c.fillStyle = lite(k, .2); c.fill();
    poly([b, a], [b, b], [b - q, b - q], [b - q, a + q]); c.fillStyle = dark(k, .22); c.fill();
    poly([a, b], [a + q, b - q], [b - q, b - q], [b, b]); c.fillStyle = dark(k, .42); c.fill();
    c.fillStyle = lin(c, a, a, b, b, lite(k, .28), k, dark(k, .2)); c.fillRect(a + q, a + q, s - 2 * (m + q), s - 2 * (m + q));
    c.save(); c.beginPath(); c.rect(a + q, a + q, s - 2 * (m + q), s - 2 * (m + q)); c.clip(); c.fillStyle = 'rgba(255,255,255,.26)'; const M = s * .5;
    if (t === 1) { poly([M, a + q], [b - q, M], [M, b - q], [a + q, M]); c.fill(); }
    if (t === 2) { poly([a, a], [b, a], [a, b]); c.fill(); }
    if (t === 3) { dot(c, M, M, s * .17); c.fill(); }
    if (t === 4) { poly([M, a + q], [b - q, b - q], [a + q, b - q]); c.fill(); }
    if (t === 5) { c.fillRect(M - s * .065, 0, s * .13, s); c.fillRect(0, M - s * .065, s, s * .13); }
    if (t === 6) { c.fillRect(0, a + q, s, s * .14); c.fillRect(0, M + s * .05, s, s * .14); }
    c.restore(); c.restore();
    c.fillStyle = 'rgba(255,255,255,.9)'; c.beginPath(); c.ellipse(a + q * 1.15, a + q * .95, s * .07, s * .028, -.75, 0, TAU); c.fill();
  },
  junk(c, s) {
    const R = seeded(11); c.fillStyle = '#16262b'; rr(c, s * .03, s * .03, s * .94, s * .94, s * .2); c.fill(); c.fillStyle = off(c, s * .35, s * .25, s * .5, s * .5, s * .7, '#71878a', '#48595d', '#2b3a3f'); rr(c, s * .05, s * .04, s * .9, s * .87, s * .2); c.fill();
    for (const [x, y, r] of [[.3, .34, .12], [.66, .6, .15], [.7, .27, .08], [.3, .7, .09]]) { c.fillStyle = '#9fb0ae'; dot(c, s * x, s * y, s * r); c.fill(); c.fillStyle = '#26353a'; dot(c, s * x, s * y, s * r * .52); c.fill(); }
  },
  bomb(c, s, big) {
    c.fillStyle = '#04171f'; rr(c, s * .02, s * .02, s * .96, s * .96, s * .14); c.fill(); c.strokeStyle = big ? '#ffb08a' : '#ff7a4d'; c.globalAlpha = .9; c.lineWidth = s * (big ? .025 : .04); c.stroke(); c.globalAlpha = 1;
    const x = s * .5, y = s * .5, r = s * .29; c.fillStyle = rad(c, x, y, r * .5, s * .5, 'rgba(255,110,60,.55)', 'rgba(255,110,60,0)'); c.fillRect(0, 0, s, s);
    for (let i = 0; i < 8; i++) { c.save(); c.translate(x, y); c.rotate(i * TAU / 8 + .39); c.fillStyle = lin(c, 0, -s * .05, 0, s * .05, '#a9bcc2', '#46565e'); rr(c, r * .85, -s * .035, s * .12, s * .07, s * .02); c.fill(); c.fillStyle = '#dbe7ea'; dot(c, r + s * .085, 0, s * .045); c.fill(); c.restore(); }
    c.fillStyle = off(c, x - r * .4, y - r * .5, x, y, r * 1.2, '#b7cad0', '#4d6069', '#0f1c23'); dot(c, x, y, r); c.fill();
    c.strokeStyle = 'rgba(8,18,24,.7)'; c.lineWidth = s * .022; c.beginPath(); c.ellipse(x, y, r, r * .32, 0, 0, TAU); c.stroke();
    c.fillStyle = '#1a0a08'; dot(c, x, y, r * .47); c.fill(); c.fillStyle = rad(c, x, y, 0, r * .42, '#fff3d6', '#ff9a4d', '#e0371b'); dot(c, x, y, r * .38); c.fill();
    c.fillStyle = 'rgba(255,255,255,.8)'; c.beginPath(); c.ellipse(x - r * .5, y - r * .58, r * .2, r * .09, -.7, 0, TAU); c.fill();
  },
  bg(c, w, h) {
    c.fillStyle = lin(c, 0, 0, 0, h, [0, '#1a8a9c'], [.22, '#0d5a6d'], [.6, '#063140'], [1, '#021219']); c.fillRect(0, 0, w, h); const R = seeded(21);
    c.globalCompositeOperation = 'screen'; for (let i = 0; i < 9; i++) { const x = w * (i / 8 * 1.2 - .1), q = w * (.04 + R() * .09), sl = w * (.12 + R() * .1); c.fillStyle = lin(c, 0, 0, 0, h * .75, `rgba(150,240,240,${.1 + R() * .13})`, 'rgba(120,230,240,0)'); c.beginPath(); c.moveTo(x, -5); c.lineTo(x + q * .5, -5); c.lineTo(x + sl + q * 1.6, h * .75); c.lineTo(x + sl, h * .75); c.fill(); } c.globalCompositeOperation = 'source-over';
    c.fillStyle = 'rgba(3,38,50,.75)'; for (const [x, y, z] of [[.1, .2, 1], [.2, .235, .7], [.05, .27, .6], [.88, .5, .9], [.8, .53, .6]]) fish(c, x * w, y * h, 15 * z);
    for (let l = 0; l < 3; l++) { c.fillStyle = ['#07394a', '#052a37', '#031b25'][l]; c.beginPath(); c.moveTo(0, h); let y0 = h * (.77 + l * .07); for (let i = 0; i <= 12; i++) c.lineTo(w * i / 12, y0 + Math.sin(i * 1.3 + l * 2) * h * .018 + R() * h * .012); c.lineTo(w, h); c.fill(); const n = Math.round(w / 48); for (let i = 0; i < n; i++) coral(c, w * (i + R()) / n, y0 + h * .03, h * (.05 + R() * .06), R, l === 2 ? ['#5c2338', '#123f4b', '#4a3a72'][i % 3] : c.fillStyle); }
    for (let i = 0; i < 46; i++) { const x = R() * w, y = R() * h, r = 1 + R() ** 3 * 9; c.strokeStyle = `rgba(190,245,250,${.16 + R() * .3})`; c.lineWidth = 1; dot(c, x, y, r); c.stroke(); c.fillStyle = 'rgba(255,255,255,.35)'; dot(c, x - r * .35, y - r * .4, r * .18); c.fill(); }
  },
  frame(c, L) {
    const { bx: x, by: y, bw: w, bh: h, cell: s } = L, p = s * .26;
    c.fillStyle = 'rgba(0,0,0,.35)'; rr(c, x - p, y - p + 6, w + p * 2, h + p * 2, p * 1.2); c.fill();
    c.fillStyle = lin(c, x - p, y, x + w + p, y + h, '#9db9be', '#47656d', '#86a5ab', '#2c464e'); rr(c, x - p, y - p, w + p * 2, h + p * 2, p * 1.2); c.fill(); c.fillStyle = '#10303a'; rr(c, x - p * .35, y - p * .35, w + p * .7, h + p * .7, p * .4); c.fill();
    c.fillStyle = lin(c, 0, y, 0, y + h, '#073443', '#031a23'); c.fillRect(x, y, w, h); grid(c, L, 'rgba(140,230,240,.08)');
    for (const X of [x - p * .67, x + w + p * .67]) for (let i = 0; i < 7; i++) { const Y = y + h * i / 6; c.fillStyle = '#1f383f'; dot(c, X, Y + .8, p * .17); c.fill(); c.fillStyle = '#d5e4e6'; dot(c, X, Y, p * .14); c.fill(); }
  },
  panel(c, x, y, w, h) { c.fillStyle = 'rgba(4,30,40,.8)'; rr(c, x, y, w, h, 10); c.fill(); c.strokeStyle = '#6d959d'; c.lineWidth = 2; c.stroke(); },
  ink: '#e2f7fa', band: '140,240,255', noFuse: 1,
};

/* ---- 部品 ---- */
function star(c, x, y, r, n) { c.beginPath(); for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n - Math.PI / 2, q = i % 2 ? r * .45 : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.closePath(); }
function fuse(c, s, x, y, k, d) { c.lineCap = 'round'; for (const [w, q] of [[.085, d], [.05, k]]) { c.strokeStyle = q; c.lineWidth = s * w; c.beginPath(); c.moveTo(x, y + s * .03); c.quadraticCurveTo(x + s * .03, y - s * .09, x + s * .15, y - s * .085); c.stroke(); } }
function grid(c, L, k) { c.strokeStyle = k; c.lineWidth = 1; for (let i = 1; i < 9; i++) { const x = Math.round(L.bx + i * L.cell) + .5; c.beginPath(); c.moveTo(x, L.by); c.lineTo(x, L.by + L.bh); c.stroke(); } for (let i = 1; i < 18; i++) { const y = Math.round(L.by + i * L.cell) + .5; c.beginPath(); c.moveTo(L.bx, y); c.lineTo(L.bx + L.bw, y); c.stroke(); } }
function burst(c, x, y, r, k, R) { c.strokeStyle = k; c.lineCap = 'round'; const n = 34; for (let ring = 0; ring < 3; ring++) for (let i = 0; i < n; i++) { const a = (i + ring * .33) * TAU / n, q = r * (.5 + ring * .25) * (.9 + R() * .15); c.globalAlpha = .12 + ring * .07; c.lineWidth = 1.3; c.beginPath(); c.moveTo(x + Math.cos(a) * q * .55, y + Math.sin(a) * q * .55); c.quadraticCurveTo(x + Math.cos(a) * q * .9, y + Math.sin(a) * q * .9, x + Math.cos(a) * q, y + Math.sin(a) * q + r * .06); c.stroke(); c.globalAlpha *= 2; c.fillStyle = k; dot(c, x + Math.cos(a) * q, y + Math.sin(a) * q + r * .06, 1.3); c.fill(); } c.globalAlpha = 1; }
function lantern(c, x, y, r, k) { c.fillStyle = rad(c, x, y + r * 1.3, 0, r * 3, 'rgba(255,170,90,.38)', 'rgba(255,170,90,0)'); c.fillRect(x - r * 3, y - r * 2, r * 6, r * 6.6); c.fillStyle = '#20101a'; c.fillRect(x - r * .5, y, r, r * .28); c.fillRect(x - r * .5, y + r * 2.3, r, r * .28); c.fillStyle = off(c, x, y + r * 1.4, x, y + r * 1.3, r * 1.3, lite(k, .6), k, dark(k, .35)); c.beginPath(); c.ellipse(x, y + r * 1.28, r, r * 1.1, 0, 0, TAU); c.fill(); c.strokeStyle = 'rgba(60,10,10,.28)'; c.lineWidth = 1; for (const q of [-.6, -.3, 0, .3, .6]) { const ww = Math.sqrt(1 - q * q) * r; c.beginPath(); c.moveTo(x - ww, y + r * (1.28 + q * 1.1)); c.quadraticCurveTo(x, y + r * (1.38 + q * 1.1), x + ww, y + r * (1.28 + q * 1.1)); c.stroke(); } }
function cake(c, x, y, z, t) {
  c.fillStyle = '#fff'; c.beginPath(); c.ellipse(x, y - 2, z * .48, 4, 0, 0, TAU); c.fill();
  if (t === 0) { c.fillStyle = '#ffe9b8'; rr(c, x - z * .34, y - z * .5, z * .68, z * .48, 5); c.fill(); c.fillStyle = '#ff8fac'; c.fillRect(x - z * .34, y - z * .32, z * .68, z * .09); c.fillStyle = '#fff'; rr(c, x - z * .37, y - z * .58, z * .74, z * .16, 8); c.fill(); c.fillStyle = '#e8344f'; dot(c, x, y - z * .64, z * .1); c.fill(); }
  if (t === 1) { c.fillStyle = '#e29d5c'; c.beginPath(); c.moveTo(x - z * .3, y - z * .4); c.lineTo(x + z * .3, y - z * .4); c.lineTo(x + z * .2, y - 3); c.lineTo(x - z * .2, y - 3); c.fill(); c.fillStyle = '#8fdccb'; for (const [a, b, r] of [[-.16, .46, .17], [.16, .46, .17], [0, .6, .18]]) { dot(c, x + z * a, y - z * b, z * r); c.fill(); } c.fillStyle = '#e8344f'; dot(c, x, y - z * .8, z * .07); c.fill(); }
  if (t === 2) { const k = ['#c9a7ee', '#ffb0c4', '#ffe08a']; for (let i = 0; i < 3; i++) { const Y = y - 4 - i * z * .22; c.fillStyle = k[i]; rr(c, x - z * .28, Y - z * .2, z * .56, z * .2, z * .1); c.fill(); c.fillStyle = '#fff8ea'; c.fillRect(x - z * .26, Y - z * .125, z * .52, z * .05); } }
  if (t === 3) { c.fillStyle = '#8a5238'; rr(c, x - z * .36, y - z * .36, z * .72, z * .34, 4); c.fill(); c.fillStyle = '#5f3422'; rr(c, x - z * .36, y - z * .4, z * .72, z * .14, 6); c.fill(); c.fillStyle = '#fff'; for (const q of [-.22, 0, .22]) { dot(c, x + z * q, y - z * .44, z * .08); c.fill(); } }
}
function fish(c, x, y, r) { c.beginPath(); c.ellipse(x, y, r, r * .42, 0, 0, TAU); c.fill(); c.beginPath(); c.moveTo(x - r * .8, y); c.lineTo(x - r * 1.5, y - r * .45); c.lineTo(x - r * 1.3, y); c.lineTo(x - r * 1.5, y + r * .45); c.fill(); }
function coral(c, x, y, h, R, k) { c.strokeStyle = k; c.lineCap = 'round'; const br = (x, y, a, l, w) => { const X = x + Math.cos(a) * l, Y = y + Math.sin(a) * l; c.lineWidth = w; c.beginPath(); c.moveTo(x, y); c.lineTo(X, Y); c.stroke(); if (l > h * .12) for (const d of [-.5, .45]) br(X, Y, a + d * (.7 + R() * .6), l * .66, w * .72); }; br(x, y, -Math.PI / 2, h * .42, h * .085); }

export const SKINS = [matsuri, sweets, deep];
export const skinOf = id => SKINS.find(s => s.id === id) || SKINS[0];
