// 立体の「本屋さんの街」。部品はすべて計算で組み立てる（画像ファイルなし）
import * as THREE from '../lib/three.module.min.js?v=3';
import { NODES, AREAS, SHOPS, ADJ } from './board.js?v=3';
import { feeOf, COLORS } from './rules.js?v=3';
const U = 6, W = n => [(n.x - 4) * U, (n.y - 2) * U];
const C = h => new THREE.Color(h), V = (x, y, z) => new THREE.Vector3(x, y, z);
const FONT = '"Hiragino Maru Gothic ProN","Hiragino Kaku Gothic ProN","BIZ UDPGothic","Yu Gothic UI",Meiryo,sans-serif';
const ease = t => t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2, out = t => 1 - (1 - t) ** 3;
const back = t => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;

// 小さな部品を1つの形にまとめる（描く回数をへらす）
const G = { box: new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), cyl: new THREE.CylinderGeometry(1, 1, 1, 14).toNonIndexed(), cone: new THREE.ConeGeometry(1, 1, 9).toNonIndexed(), sph: new THREE.SphereGeometry(1, 16, 11).toNonIndexed(), ico: new THREE.IcosahedronGeometry(1, 1) };
G.ico = G.ico.index ? G.ico.toNonIndexed() : G.ico;
G.gable = (() => { // 三角屋根（幅x・高さy・奥行z）
  const g = new THREE.BufferGeometry(), a = [-.5, 0, .5], b = [.5, 0, .5], c = [0, 1, .5], d = [-.5, 0, -.5], e = [.5, 0, -.5], f = [0, 1, -.5];
  g.setAttribute('position', new THREE.Float32BufferAttribute([a, b, c, e, d, f, b, e, f, b, f, c, d, a, c, d, c, f, d, e, b, d, b, a].flat(), 3)); g.computeVertexNormals(); return g;
})();
class Batch {
  constructor() { this.p = []; this.n = []; this.c = []; }
  add(g, col, x, y, z, sx = 1, sy = 1, sz = 1, ry = 0, rx = 0, rz = 0) {
    const m = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(sx, sy, sz)), nm = new THREE.Matrix3().getNormalMatrix(m);
    const P = g.attributes.position, N = g.attributes.normal, v = V(), c = C(col);
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m); this.p.push(v.x, v.y, v.z); v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); this.n.push(v.x, v.y, v.z); this.c.push(c.r, c.g, c.b); }
    return this;
  }
  box(c, x, y, z, w, h, d, ry, rx, rz) { return this.add(G.box, c, x, y + h / 2, z, w, h, d, ry, rx, rz); }
  cyl(c, x, y, z, r, h) { return this.add(G.cyl, c, x, y + h / 2, z, r, h, r); }
  cone(c, x, y, z, r, h) { return this.add(G.cone, c, x, y + h / 2, z, r, h, r); }
  sph(c, x, y, z, r, ry = r, rz = r) { return this.add(G.sph, c, x, y, z, r, ry, rz); }
  leaf(c, x, y, z, r, ry = r) { return this.add(G.ico, c, x, y, z, r, ry, r, x * 3 + z); }
  gable(c, x, y, z, w, h, d, ry) { return this.add(G.gable, c, x, y, z, w, h, d, ry); }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); return g; }
}
const rng = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// お店の建つ場所（マスのどちら側か）
const SPOT = NODES.map(n => {
  if (n.t !== 'shop') return null; const [x, z] = W(n);
  if (n.x === 0) return [x - 5.1, z]; if (n.x === 8) return [x + 5.1, z]; return [x, z - 5];
});
const WOOD = '#8a5a36', GLASS = '#bfe3ee', LIT = '#ffe9a8';

// お店1けん。lv=0 は空き店
function shopGeo(n, lv, col, r) {
  const b = new Batch(), a = AREAS[n.area], R = rng(n.i * 77 + 5);
  const walls = ['#f6e7cf', '#efd9c0', '#f3ead9', '#e9dccb'][n.i % 4], w = 4, d = 3.1;
  b.box('#cfc6b6', 0, 0, .1, 4.6, .14, 3.9); // 土台
  if (!lv) {
    b.box('#e8e1d3', 0, .14, 0, 3.7, 1.7, 2.7); b.box('#b9b2a5', 0, .2, 1.36, 2.9, 1.15, .06); for (let i = 0; i < 5; i++) b.box('#a49d90', 0, .35 + i * .22, 1.4, 2.9, .04, .05);
    b.gable(a.col, 0, 1.84, 0, 3.2, 1, 4, Math.PI / 2); return b.geo();
  }
  const fl = [0, 1, 2, 3, 4, 5][lv], fh = 1.42; let y = .14;
  const body = lv >= 4 ? (lv === 5 ? '#fbf6ea' : '#f4efe6') : walls, trim = lv >= 3 ? a.deep : WOOD;
  // 1階：ガラスの入り口と本の並ぶ台
  b.box(body, 0, y, 0, w, 1.7, d); b.box(LIT, -.95, y + .25, d / 2 + .01, 1.6, 1.05, .06); b.box(LIT, .95, y + .25, d / 2 + .01, 1.3, 1.05, .06);
  b.box(trim, .95, y, d / 2 + .03, .1, 1.3, .08); b.box(trim, -.05, y, d / 2 + .03, .12, 1.35, .08); b.box(trim, 0, y + 1.3, d / 2 + .03, 3.7, .1, .1);
  const bk = ['#d9534f', '#3b82c4', '#f0b429', '#4caf7a', '#8e6bbf', '#f08a5d'];
  b.box(WOOD, -1.1, y, d / 2 + .5, 1.5, .5, .6); for (let i = 0; i < 9; i++) b.box(bk[(i + n.i) % 6], -1.72 + i * .155, y + .5, d / 2 + .5, .12, .3 + R() * .14, .42);
  for (let i = 0; i < 9; i++) b.box(bk[(i * 2 + n.i) % 6], -1.65 + i * .17, y + .32, d / 2 + .02 + .03, .13, .34 + R() * .2, .05);
  // 持ち主の色の日よけ（しま模様）
  for (let i = 0; i < 8; i++) b.box(i % 2 ? '#fffaf0' : col, -1.84 + i * .525, y + 1.42, d / 2 + .42, .525, .09, 1, 0, .42);
  y += 1.7;
  for (let f = 1; f < fl; f++) {
    const s = 1 - f * (lv === 5 ? .045 : .02), ww = w * s, dd = d * s;
    b.box(f % 2 && lv === 3 ? '#e2b191' : body, 0, y, 0, ww, fh, dd); b.box(trim, 0, y - .04, 0, ww + .16, .12, dd + .16);
    const k = lv >= 4 ? 4 : 3; for (let i = 0; i < k; i++) { const x = (i - (k - 1) / 2) * (ww / k); b.box(R() < .35 ? LIT : GLASS, x, y + .38, dd / 2 + .02, ww / k * .62, .74, .05); b.box('#ffffff', x, y + .3, dd / 2 + .05, ww / k * .7, .07, .1); }
    for (const sd of [-1, 1]) for (let i = 0; i < 2; i++) b.box(GLASS, sd * (ww / 2 + .01), y + .38, (i - .5) * dd * .48, .05, .74, dd * .28);
    y += fh;
  }
  if (lv <= 2) b.gable(lv === 1 ? a.deep : a.deep, 0, y, 0, d + .7, 1.25, w + .5, Math.PI / 2), b.box('#b0745a', 1.2, y + .3, -.5, .4, 1.1, .4);
  else {
    b.box(trim, 0, y, 0, w * .96, .2, d * .96); b.box('#ddd6c8', 0, y + .1, 0, w * .84, .14, d * .84);
    if (lv === 3) { b.box('#c9c1b2', -1, y + .2, -.4, .9, .6, .8); b.leaf('#6faf55', .9, y + .5, .3, .45); b.leaf('#83bf63', .3, y + .42, .6, .32); }
    if (lv === 4) { b.cyl('#c0b7a7', -1, y + .2, -.4, .5, .9); b.cone(a.deep, -1, y + 1.1, -.4, .62, .5); b.leaf('#6faf55', 1, y + .5, .2, .5); }
    if (lv === 5) { // 屋上の大きな本
      b.box('#e8c15a', 0, y + .2, 0, 2.4, .3, 1.5); for (const sd of [-1, 1]) { b.box(col, sd * .85, y + .72, .05, 1.75, .16, 1.6, 0, .5, sd * .2); b.box('#fffdf5', sd * .82, y + .84, .08, 1.6, .22, 1.44, 0, .5, sd * .2); for (let i = 0; i < 3; i++) b.box('#9fb4c4', sd * .84, y + 1.12 + (i - 1) * -.1, .02 + (i - 1) * .3, 1.1, .03, .07, 0, .5, sd * .2); }
    }
  }
  // 旗
  const fx = 1.7, top = y + (lv <= 2 ? .5 : .2); b.cyl('#8d8a84', fx, top - .6, -.9, .05, 2.2); b.sph('#f4c542', fx, top + 1.65, -.9, .11); b.box(col, fx + .62, top + .85, -.9, 1.2, .72, .06);
  const g = b.geo(); g.userData.top = y; return g;
}

const darker = (c, k) => '#' + C(c).multiplyScalar(k).getHexString();
// コマ。足もとに持ち主の色の台
function pieceGeo(kind, col) {
  const b = new Batch(); b.cyl(col, 0, 0, 0, 1.02, .22); b.cyl('#ffffff', 0, .22, 0, .88, .05);
  if (kind === 'truck') { const t = truckGeo('#e23b2e'); return merge(b, t, .62, .27); }
  const P = { dog: ['#d9a066', '#f6e3c5', '#8a5a36'], rabbit: ['#fbf7f2', '#ffffff', '#f3b8c0'], penguin: ['#37455c', '#ffffff', '#f2a33a'], bear: ['#9a6a44', '#e6c9a0', '#6b452a'], frog: ['#6fbf58', '#dff2c8', '#3f8a35'] }[kind], y = .27;
  b.sph(P[0], 0, y + .62, 0, .62, .7, .56); b.sph(P[1], 0, y + .55, .2, .44, .54, .42); // 体
  b.sph(P[0], -.3, y + .1, .22, .24, .15, .32); b.sph(P[0], .3, y + .1, .22, .24, .15, .32);
  const h = y + 1.62; b.sph(P[0], 0, h, 0, .7, .62, .62);
  b.add(G.cyl, col, 0, y + 1.14, .02, .5, .2, .46); b.box(col, .26, y + .74, .44, .2, .42, .1, 0, -.15); // えりまき
  const eye = (x, yy, z, s = .085) => { b.sph('#2a2320', x, yy, z, s, s * 1.2, s * .7); b.sph('#ffffff', x + .025, yy + .035, z + .05, s * .36); };
  if (kind === 'dog') { b.sph(P[1], 0, h - .17, .5, .3, .22, .24); b.sph('#3a2a22', 0, h - .06, .73, .1, .075, .07); for (const s of [-1, 1]) { b.add(G.sph, P[2], s * .62, h + .02, .05, .18, .42, .26, 0, 0, s * .25); eye(s * .25, h + .1, .57); } b.add(G.sph, P[0], 0, y + .75, -.6, .12, .32, .12, 0, -.6); }
  if (kind === 'rabbit') { for (const s of [-1, 1]) { b.add(G.sph, P[0], s * .27, h + .92, -.05, .17, .58, .13, 0, 0, -s * .14); b.add(G.sph, P[2], s * .27, h + .92, .05, .09, .44, .08, 0, 0, -s * .14); eye(s * .26, h + .06, .56); b.sph('#f7c9ce', s * .42, h - .14, .47, .1, .07, .05); } b.sph(P[2], 0, h - .1, .62, .07, .055, .05); b.sph('#ffffff', 0, y + .4, -.58, .2); }
  if (kind === 'penguin') { b.sph(P[1], 0, h - .06, .17, .54, .48, .5); b.add(G.cone, P[2], 0, h - .08, .74, .15, .3, .1, 0, Math.PI / 2); for (const s of [-1, 1]) { eye(s * .22, h + .1, .62); b.add(G.sph, P[0], s * .66, y + .66, 0, .1, .46, .24, 0, 0, s * .3); b.sph(P[2], s * .26, y + .05, .4, .22, .07, .26); } }
  if (kind === 'bear') { b.sph(P[1], 0, h - .17, .5, .27, .21, .2); b.sph('#3a2a22', 0, h - .08, .7, .1, .07, .06); for (const s of [-1, 1]) { b.sph(P[0], s * .48, h + .48, 0, .24); b.sph(P[1], s * .48, h + .48, .1, .14); eye(s * .25, h + .08, .57); } }
  if (kind === 'frog') { for (const s of [-1, 1]) { b.sph(P[0], s * .34, h + .5, .1, .27); b.sph('#ffffff', s * .34, h + .53, .27, .17); b.sph('#2a2320', s * .34, h + .53, .42, .08); b.sph('#f5a7a0', s * .46, h - .1, .42, .11, .07, .05); } b.box(P[2], 0, h - .2, .6, .5, .05, .05); }
  return b.geo();
}
function truckGeo(red) { // 前は +x
  const b = new Batch(), dk = darker(red, .55);
  b.box('#3b3f45', 0, .34, 0, 3.5, .18, 1.5); b.box(red, 1.18, .5, 0, 1.06, .72, 1.62); // あご
  b.add(G.box, red, 1.05, 1.52, 0, .86, .72, 1.5); b.box('#8fd0e8', 1.45, 1.22, 0, .1, .6, 1.34, 0, 0, .16); b.box(red, 1.02, 1.84, 0, .98, .12, 1.56);
  for (const s of [-1, 1]) { b.box('#8fd0e8', 1.08, 1.24, s * .76, .56, .5, .05); b.box('#fff3bf', 1.73, .72, s * .55, .06, .22, .3); b.box('#dfe5e8', 1.02, 1.05, s * .83, .2, .05, .04); b.box(dk, 1.55, 1.25, s * .92, .08, .26, .16); }
  b.box('#f4f4f2', 1.73, .5, 0, .07, .18, .7); b.box('#e9ecee', 1.72, .78, 0, .05, .1, .6);
  b.box('#e6e3dc', -.58, .5, 0, 2.3, .34, 1.62); b.box(red, -.58, .84, 0, 2.26, 1.16, 1.58); b.box(darker(red, .86), -.58, 2, 0, 2.3, .1, 1.62); b.box(darker(red, .86), -.58, 2.08, 0, 2.2, .08, 1.2); // ほろ
  for (const x of [-1.66, -.95, -.2, .5]) b.box(dk, x, .84, 0, .05, 1.18, 1.64);
  for (const x of [1.1, -1.05]) for (const s of [-1, 1]) { b.add(G.cyl, '#2b2b2e', x, .36, s * .72, .36, .26, .36, 0, Math.PI / 2); b.add(G.cyl, '#d9dcdf', x, .36, s * .8, .19, .14, .19, 0, Math.PI / 2); }
  for (const s of [-1, 1]) b.box('#ff7a5c', -1.75, .6, s * .6, .05, .16, .24);
  return b.geo();
}
function merge(b, g, s, y) { const P = g.attributes.position, N = g.attributes.normal, K = g.attributes.color; for (let i = 0; i < P.count; i++) { b.p.push(P.getZ(i) * s, P.getY(i) * s + y, P.getX(i) * s); b.n.push(N.getZ(i), N.getY(i), N.getX(i)); b.c.push(K.getX(i), K.getY(i), K.getZ(i)); } for (let i = b.p.length / 3 - P.count; i < b.p.length / 3; i += 3) for (const a of [b.p, b.n, b.c]) for (let k = 0; k < 3; k++) { const u = (i + 1) * 3 + k, v = (i + 2) * 3 + k; [a[u], a[v]] = [a[v], a[u]]; } return b.geo(); }

function cityGeo() { // 動かないもの全部（道・木・家・海）
  const b = new Batch(), R = rng(20270101), X = 4 * U, Z = 2 * U;
  const wash = [['#f8dfe6', -1, -1], ['#d8ebf5', 1, -1], ['#dcedc9', 1, 1], ['#f4e2c2', -1, 1]];
  b.box('#a9cf86', 0, -1.2, 2, 112, 1, 78);
  for (const [c, x, z] of wash) b.box(c, x * (X / 2 + 4.6), -.2, z * (Z / 2 + 4.3) - .6, X + 9, .12, Z + 8.4);
  b.box('#e4d9f2', 0, -.19, -2.7, 2 * X - 4, .16, 11.6);
  // 道
  const road = (x, z, w, d) => { b.box('#d9d2c4', x, -.1, z, w + .9, .14, d + .9); b.box('#8d8a90', x, -.04, z, w, .12, d); };
  road(0, -Z, 2 * X + 3.4, 3.4); road(0, Z, 2 * X + 3.4, 3.4); road(-X, 0, 3.4, 2 * Z + 3.4); road(X, 0, 3.4, 2 * Z + 3.4); road(0, 0, 2 * X, 3.4); road(0, 0, 3.4, 2 * Z);
  NODES.forEach(n => ADJ[n.i].forEach(k => { if (k < n.i) return; const [x, z] = W(n), [p, q] = W(NODES[k]), h = z === q; b.box('#fff8e6', (x + p) / 2, .085, (z + q) / 2, h ? .8 : .22, .03, h ? .22 : .8); }));
  const tree = (x, z, s, c, c2) => { b.cyl('#8b6242', x, 0, z, .16 * s, 1 * s); b.leaf(c, x, 1.5 * s, z, .85 * s, .8 * s); b.leaf(c2, x + .35 * s, 1.95 * s, z + .1 * s, .55 * s); };
  const pine = (x, z, s) => { b.cyl('#7a5538', x, 0, z, .14 * s, .7 * s); b.cone('#4f8f57', x, .5 * s, z, .95 * s, 1.4 * s); b.cone('#5fa366', x, 1.25 * s, z, .7 * s, 1.2 * s); };
  const sak = (x, z, s = 1) => tree(x, z, s, '#f3a9bf', '#f9c6d4'), grn = (x, z, s = 1) => tree(x, z, s, '#6cae56', '#8cc66f');
  const house = (x, z, w, h, d, c, r, ry = 0) => { b.box(c, x, -.1, z, w, h, d, ry); b.gable(r, x, h - .1, z, d + .5, h * .5, w + .4, ry + Math.PI / 2); if (!ry) { b.box('#fff6d8', x - w * .22, h * .35, z + d / 2, w * .2, h * .3, .06); b.box('#9a6b46', x + w * .22, 0, z + d / 2, w * .2, h * .5, .06); } };
  const lamp = (x, z) => { b.cyl('#5b6168', x, 0, z, .07, 2.3); b.sph('#fff0b8', x, 2.4, z, .24); b.cone('#5b6168', x, 2.55, z, .3, .22); };
  // 木と街灯（マスのすき間）
  for (const x of [-21, -9]) sak(x, -Z + 3.4, .9); for (const x of [-16, -4.2]) sak(x, -Z + 3.9, .75);
  for (const x of [9, 21]) pine(x, -Z + 3.5, .9); for (const x of [4.2, 15]) pine(x, -Z + 3.7, .8);
  for (const x of [9, 21, 15]) grn(x, 3.3, .85); for (const x of [-9, -21, -15]) grn(x, 3.3, .8);
  for (const [x, z] of [[-3, -Z + 2.9], [3, -Z + 2.9], [-3, 2.9], [3, 2.9], [-X + 3, 2.9], [X - 3, 2.9], [-X + 3, -2.9], [X - 3, -2.9], [-3, -2.9], [3, Z - 2.9], [-3, Z - 2.9]]) lamp(x, z);
  for (const [x, z, k] of [[-X - 3.4, -Z - 3, 's'], [-X - 6.6, -Z - 5.2, 's'], [X + 3.6, Z + 3.2, 'g'], [X + 6.5, Z + 1, 'g'], [X + 3.4, 0, 'g'], [-X - 3.5, 1, 'g'], [-X - 5, -1.3, 's']]) (k === 's' ? sak : grn)(x, z, 1.1);
  // 手前の公園と家並み
  for (let i = 0; i < 17; i++) { const x = -32 + i * 4 + R() * 1.6, z = Z + 5.4 + R() * 2.4; if (i % 4 === 2) house(x, z + 1.2, 2.6, 1.6, 2.2, ['#f3e6d2', '#e9eef0', '#f5dccf'][i % 3], ['#c9776b', '#6f93ad', '#a68a5b'][i % 3]); else grn(x, z, .8 + R() * .5); }
  b.box('#f0e3c4', 0, -.17, Z + 4.6, 62, .1, 1.5);
  // 奥の家並み
  const wc = ['#f1e4d0', '#e6ecee', '#f4d9cc', '#e8e2f0', '#dfead8'], rc = ['#b8695c', '#5f86a3', '#9a8050', '#7d6a9c', '#64906a'];
  for (let i = 0; i < 15; i++) { const x = -37 + i * 5.1 + R(), z = -Z - 11.2 - R() * 1.5, h = 1.8 + R() * 1.8; house(x, z, 3.2 + R(), h, 2.8, wc[i % 5], rc[(i * 3) % 5]); if (i % 2) (x < 0 ? sak : pine)(x + 2.6, z + 2.4, 1); }
  for (let i = 0; i < 12; i++) { const x = -38 + i * 7 + R() * 2, z = -Z - 17 - R() * 2; b.leaf(i % 2 ? '#8fbf78' : '#7fb26c', x, -.6, z, 4.6 + R() * 2, 3 + R() * 2); }
  for (const z of [-13, -7.5, 1.5, 7.5, 13]) { house(-X - 12 - R() * 2, z, 3, 2 + R(), 3, wc[Math.abs(z | 0) % 5], rc[(z + 20 | 0) % 5]); sak(-X - 9.3, z + 2.6, .9); }
  // 海と港（右）
  b.box('#6fb9d8', X + 23, -.5, -4, 24, .44, 52); b.box('#e8d9b0', X + 10.6, -.32, -4, 1.6, .3, 52);
  for (let i = 0; i < 16; i++) b.box('#a5d8ea', X + 13 + R() * 12, -.05, -26 + R() * 44, 1.2 + R(), .03, .14);
  b.box('#b48a5e', X + 13.4, .05, -9, 6, .16, 1.3); for (const x of [11.5, 13.5, 15.5]) b.cyl('#7f5f3f', X + x, -.5, -8.4, .12, .7);
  for (const [x, z, c] of [[14.2, -6.6, '#e06a5a'], [15, -12, '#4f86b8'], [14.5, 3, '#f0b84a']]) { b.box(c, X + x, -.05, z, 2.4, .5, 1); b.box('#ffffff', X + x - .3, .45, z, .9, .5, .7); b.cyl('#8a6a4a', X + x + .5, .4, z, .05, 1.5); }
  b.cyl('#ffffff', X + 12.4, 0, -16, 1, 4.4); b.cyl('#e0584a', X + 12.4, 1.3, -16, 1.03, .8); b.cyl('#e0584a', X + 12.4, 3, -16, 1.03, .7); b.cyl('#fff0b0', X + 12.4, 4.4, -16, .7, .8); b.cone('#e0584a', X + 12.4, 5.2, -16, .95, .9);
  // 銀行（右上のとなり）・井と丸運送の営業所（左）・喫茶・古本市
  const B = [6, -5.1]; b.box('#d8cfbd', B[0], 0, B[1], 5, .3, 4); b.box('#fbf3e0', B[0], .3, B[1] - .2, 4.3, 2.6, 2.9); for (const x of [-1.7, -.6, .6, 1.7]) b.cyl('#ffffff', B[0] + x, .3, B[1] + 1.55, .2, 2.6); b.box('#e8c15a', B[0], 2.9, B[1], 4.9, .3, 3.8); b.gable('#3f7f6e', B[0], 3.2, B[1], 4.9, 1.3, 3.8); b.cyl('#f4cf5a', B[0], 3.4, B[1] + 1.92, .42, .01); b.add(G.cyl, '#f4cf5a', B[0], 3.75, B[1] + 1.95, .4, .1, .4, 0, Math.PI / 2); b.box('#8a5a36', B[0], .3, B[1] + 1.27, 1, 1.7, .1);
  const D = [-6, -5.1]; b.box('#cfc8ba', D[0], 0, D[1], 5, .14, 4.2); b.box('#f5f0e6', D[0], .14, D[1] - .2, 4.5, 2.5, 3); b.box('#d23a2c', D[0], 2.64, D[1] - .2, 4.8, .35, 3.3); b.box('#6f747a', D[0] - .7, .14, D[1] + 1.32, 2.6, 1.55, .06); for (let i = 0; i < 6; i++) b.box('#888e95', D[0] - .7, .3 + i * .24, D[1] + 1.36, 2.6, .05, .04); b.box('#8a5a36', D[0] + 1.55, .14, D[1] + 1.34, .8, 1.4, .06);
  for (const [x, z, s] of [[1.7, 1.9, .6], [2.2, 1.7, .5], [1.75, 2.35, .45]]) b.box('#c79a63', D[0] + x, .14, D[1] + z, s, s, s);
  const K = [-3.55, -Z + 5.9]; b.box('#7a4b2e', K[0], 0, K[1], 2, 1.5, 1.9); b.box(LIT, K[0], .5, K[1] + .96, 1.3, .6, .05); b.gable('#3c6e58', K[0], 1.5, K[1], 2.4, .8, 2.3, Math.PI / 2); b.cyl('#ffffff', K[0], 2.15, K[1] + .6, .3, .4);
  for (const [x, c] of [[4.1, '#e0584a'], [7.9, '#3f8fc4']]) { b.cyl('#a07a52', x, 0, 3.4, .06, 1.7); b.cone(c, x, 1.5, 3.4, 1, .6); b.box(WOOD, x, 0, 3.4, 1.3, .5, .7); for (let i = 0; i < 6; i++) b.box(['#d9534f', '#f0b429', '#4caf7a'][i % 3], x - .5 + i * .2, .5, 3.4, .14, .3, .45); }
  return b.geo();
}

export class View {
  constructor(host, { light = false, toLocal, onPick } = {}) {
    this.host = host; this.toLocal = toLocal; this.onPick = onPick; this.light = light; this.speed = 1;
    const r = this.r = new THREE.WebGLRenderer({ antialias: !light, powerPreference: 'default' }); host.appendChild(r.domElement);
    r.shadowMap.enabled = !light; r.shadowMap.type = THREE.PCFSoftShadowMap; r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = true;
    this.pr = light ? 1 : Math.min(devicePixelRatio || 1, 2); r.setPixelRatio(this.pr);
    const s = this.s = new THREE.Scene(); s.background = C('#bfe3f2'); s.fog = new THREE.Fog('#cfe9f2', 105, 175);
    this.cam = new THREE.PerspectiveCamera(32, 1, 1, 220); s.add(this.cam);
    s.add(new THREE.HemisphereLight('#f4f8ff', '#c9b698', 2.1)); const sun = new THREE.DirectionalLight('#fff0d4', 2.3); sun.position.set(-26, 46, 26); s.add(sun);
    if (!light) { sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -44, right: 44, top: 30, bottom: -30, near: 5, far: 120 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .05; sun.shadow.radius = 2; }
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const city = new THREE.Mesh(cityGeo(), this.mat); city.castShadow = city.receiveShadow = true; s.add(city);
    this.makeTiles(); this.makeSigns(); this.makeDice(); this.shops = {}; this.P = []; this.tw = []; this.ups = [];
    this.truck = new THREE.Group(); this.truck.add(new THREE.Mesh(truckGeo('#e23b2e'), this.mat)); this.truckText(); this.truck.scale.setScalar(.95); s.add(this.truck); this.truckN = 12; this.place(this.truck, this.xy(12), 0);
    this.blob = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 4, 32, 32, 31); g.addColorStop(0, 'rgba(40,30,50,.5)'); g.addColorStop(1, 'rgba(40,30,50,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }); })();
    this.addBlob(this.truck, 4.4, 2.6);
    this.arrows = new THREE.Group(); s.add(this.arrows);
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(2.75, .17, 8, 40), new THREE.MeshBasicMaterial({ color: '#ff8a00' })); this.ring.rotation.x = Math.PI / 2; this.ring.visible = false; s.add(this.ring);
    this.look = V(0, 0, 0); this.zoom = 1; this.goal = { look: V(0, 0, 0), zoom: 1 }; this.mode = 'follow'; this.focusAt = V(0, 0, 0); this.pan = null;
    this.input(); new ResizeObserver(() => this.size()).observe(host); this.size();
    r.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; }); r.domElement.addEventListener('webglcontextrestored', () => { this.lost = false; r.shadowMap.needsUpdate = true; this.wake(); });
    this.last = 0; this.idleAt = 0; this.until = 0; this.loop = this.loop.bind(this); requestAnimationFrame(this.loop); this.wake();
  }
  xy(i, dx = 0, dz = 0) { const [x, z] = W(NODES[i]); return V(x + dx, .25, z + dz); }
  place(o, p, ry) { o.position.copy(p); if (ry !== undefined) o.rotation.y = ry; }
  addBlob(g, w, d) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), this.blob); m.rotation.x = -Math.PI / 2; m.position.y = .03; m.renderOrder = 1; g.add(m); g.userData.blob = m; }
  size() { const w = this.host.clientWidth, h = this.host.clientHeight; if (!w || !h) return; this.r.setSize(w, h); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.wake(); }
  // ---- マスの絵 ----
  makeTiles() {
    const c = this.tc = document.createElement('canvas'); c.width = c.height = 1024; this.tx = c.getContext('2d'); this.tt = new THREE.CanvasTexture(c); this.tt.colorSpace = THREE.SRGBColorSpace; this.tt.anisotropy = 4;
    const p = [], uv = [], ix = [], b = new Batch(); NODES.forEach((n, i) => { const [x, z] = W(n), s = n.t === 'bank' ? 2.7 : 2.35, k = p.length / 3, u = (i % 6) / 6 + .002, v = 1 - Math.floor(i / 6) / 6 - .002, d = 1 / 6 - .004; b.box('#fffdf6', x, .02, z, s * 2, .2, s * 2); p.push(x - s, .235, z - s, x + s, .235, z - s, x + s, .235, z + s, x - s, .235, z + s); uv.push(u, v, u + d, v, u + d, v - d, u, v - d); ix.push(k, k + 2, k + 1, k, k + 3, k + 2); });
    const base = new THREE.Mesh(b.geo(), this.mat); base.receiveShadow = true; this.s.add(base);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(ix);
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: this.tt, emissive: '#ffffff', emissiveMap: this.tt, emissiveIntensity: .12 })); m.receiveShadow = true; this.s.add(m); this.tk = [];
  }
  drawTile(i, own, fee, boost) {
    const n = NODES[i], key = [own, fee, boost].join(); if (this.tk[i] === key) return; this.tk[i] = key;
    const x = this.tx, s = 1024 / 6, X = (i % 6) * s, Y = Math.floor(i / 6) * s; x.save(); x.translate(X, Y); x.clearRect(0, 0, s, s); x.beginPath(); x.rect(0, 0, s, s); x.clip(); x.textAlign = 'center'; x.textBaseline = 'middle';
    const a = AREAS[n.area], bg = a ? a.col : { bank: '#ffd75e', mark: '#fff3c4', card: '#ffd9dc', kabu: '#cdeedd', cafe: '#e7d3bd', fair: '#ffe0b0', depot: '#f9c9c2' }[n.t], ed = a ? (own >= 0 ? COLORS[own] : a.deep) : { bank: '#c68a00', mark: '#d9a400', card: '#d8606b', kabu: '#2f8f63', cafe: '#86572f', fair: '#d9771a', depot: '#cf3427' }[n.t];
    x.fillStyle = ed; x.fillRect(0, 0, s, s); const k = own >= 0 ? 17 : 8; x.fillStyle = bg; x.beginPath(); x.roundRect ? x.roundRect(k, k, s - 2 * k, s - 2 * k, 16) : x.rect(k, k, s - 2 * k, s - 2 * k); x.fill();
    x.fillStyle = '#2c2430'; if (n.t === 'shop') {
      x.font = `56px ${FONT}`; x.fillText(n.icon, s / 2, s * .33); x.font = `900 ${fee >= 1000 ? 48 : 56}px ${FONT}`;
      if (own >= 0) { x.fillStyle = COLORS[own]; x.fillRect(k, s * .56, s - 2 * k, s * .44 - k); x.fillStyle = '#fff'; x.fillText(fee, s / 2, s * .74); if (boost) { x.font = `900 34px ${FONT}`; x.fillStyle = '#d4141a'; x.fillText('×2', s * .8, s * .2); } } else x.fillText(n.price, s / 2, s * .75);
    } else { x.font = `${n.t === 'bank' ? 78 : 70}px ${FONT}`; x.fillText(n.icon, s / 2, s * .42); x.font = `900 31px ${FONT}`; x.fillText({ bank: '銀 行', mark: 'しるし', card: 'おたより', kabu: '株', cafe: '喫茶', fair: '古本市', depot: '井と丸' }[n.t], s / 2, s * .8); }
    x.restore(); this.tt.needsUpdate = true;
  }
  // ---- 看板の文字 ----
  makeSigns() {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const x = c.getContext('2d'); x.textAlign = 'center'; x.textBaseline = 'middle'; this.sg = {};
    const put = (k, i, txt, bg, fg) => { const X = (i % 3) * 340, Y = Math.floor(i / 3) * 84; x.fillStyle = bg; x.fillRect(X, Y, 340, 84); x.fillStyle = fg; let f = 52; x.font = `900 ${f}px ${FONT}`; while (x.measureText(txt).width > 316) x.font = `900 ${--f}px ${FONT}`; x.fillText(txt, X + 170, Y + 45); this.sg[k] = [X / 1024, 1 - (Y + 84) / 1024, (X + 340) / 1024, 1 - Y / 1024]; };
    SHOPS.forEach((i, k) => put(i, k, NODES[i].icon + NODES[i].name, AREAS[NODES[i].area].deep, '#fffdf2'));
    put('truck', 21, '井と丸運送', '#e23b2e', '#ffffff'); put('depot', 22, '井と丸運送', '#d23a2c', '#ffffff'); put('bank', 23, '街の銀行', '#e8c15a', '#4a3305'); put('cafe', 24, '喫茶こもれび', '#3c6e58', '#fff');
    this.st = new THREE.CanvasTexture(c); this.st.colorSpace = THREE.SRGBColorSpace; this.st.anisotropy = 4; this.sm = new THREE.MeshLambertMaterial({ map: this.st, emissive: '#fff', emissiveMap: this.st, emissiveIntensity: .15 });
    const a = this.plane('depot', 4, .95); a.position.set(-6, 2.3, -3.25); a.rotation.x = -.35; const b = this.plane('bank', 3, .62); b.position.set(6, 2.62, -3.12); const d = this.plane('cafe', 2, .5); d.position.set(-3.55, 1.4, -2 * U + 6.9); this.s.add(a, b, d);
  }
  plane(k, w, h) { const [a, b, c, d] = this.sg[k], g = new THREE.PlaneGeometry(w, h); g.attributes.uv.array.set([a, d, c, d, a, b, c, b]); return new THREE.Mesh(g, this.sm); }
  truckText() { for (const s of [1, -1]) { const m = this.plane('truck', 2.1, .78); m.position.set(-.58, 1.45, s * .84); if (s < 0) m.rotation.y = Math.PI; this.truck.add(m); } const k = this.plane('truck', 1.4, .5); k.position.set(-1.76, 1.5, 0); k.rotation.y = -Math.PI / 2; this.truck.add(k); }
  makeDice() {
    const c = document.createElement('canvas'); c.width = 768; c.height = 128; const x = c.getContext('2d'), D = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, 1], [-1, 1], [1, -1]], 5: [[-1, -1], [1, 1], [-1, 1], [1, -1], [0, 0]], 6: [[-1, -1], [1, 1], [-1, 1], [1, -1], [-1, 0], [1, 0]] };
    for (let n = 1; n <= 6; n++) { const X = (n - 1) * 128; x.fillStyle = '#e9ddc4'; x.fillRect(X, 0, 128, 128); x.fillStyle = '#fffdf7'; x.beginPath(); x.roundRect ? x.roundRect(X + 5, 5, 118, 118, 22) : x.rect(X + 5, 5, 118, 118); x.fill(); x.fillStyle = n === 1 ? '#d63a2e' : '#2f2a36'; for (const [a, b] of D[n]) { x.beginPath(); x.arc(X + 64 + a * 32, 64 + b * 32, n === 1 ? 24 : 13.5, 0, 7); x.fill(); } }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const g = new THREE.BoxGeometry(1, 1, 1), uv = g.attributes.uv; [3, 4, 1, 6, 2, 5].forEach((n, f) => { for (let i = 0; i < 4; i++) uv.setX(f * 4 + i, (uv.getX(f * 4 + i) + n - 1) / 6); });
    this.dice = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: .25 })); this.dice.visible = false; this.cam.add(this.dice);
    // 目 → カメラに向ける回転（面の順：+x3 -x4 +y1 -y6 +z2 -z5）
    const H = Math.PI / 2; this.dr = { 2: [0, 0, 0], 5: [0, Math.PI, 0], 1: [H, 0, 0], 6: [-H, 0, 0], 3: [0, -H, 0], 4: [0, H, 0] };
  }
  // ---- 状態を写す ----
  setShop(i, own, lv, grow) {
    const key = own + ',' + lv, o = this.shops[i]; if (o?.key === key) return o; if (o) { this.s.remove(o.g); o.m.geometry.dispose(); }
    const n = NODES[i], g = new THREE.Group(), mt = this.mat.clone(), m = new THREE.Mesh(shopGeo(n, own < 0 ? 0 : lv, own < 0 ? '#999' : COLORS[own]), mt); m.castShadow = m.receiveShadow = !this.light; g.add(m); g.position.set(SPOT[i][0], 0, SPOT[i][1]);
    const sg = this.plane(i, own < 0 ? 2.9 : 3.5, own < 0 ? .6 : .82); sg.position.set(0, own < 0 ? 1.95 : 2.16, own < 0 ? 1.82 : lv === 1 ? 2.05 : 1.66); sg.rotation.x = -.35; g.add(sg); this.s.add(g); this.r.shadowMap.needsUpdate = true;
    this.shops[i] = { key, g, m, mt, sg, lv: own < 0 ? 0 : lv, top: m.geometry.userData.top || 2 }; if (grow) this.tween(620, t => g.scale.set(.75 + .25 * back(t), Math.max(.05, back(t)), .75 + .25 * back(t))); return this.shops[i];
  }
  sync(s) {
    const g = s.g; if (!g) return; this.g = g;
    s.seats.forEach((t, k) => { const key = t.piece + t.color; if (this.P[k]?.key === key) return; if (this.P[k]) this.s.remove(this.P[k].o); const o = new THREE.Group(), m = new THREE.Mesh(pieceGeo(t.piece, COLORS[t.color]), this.mat); o.add(m); o.scale.setScalar(1.12); this.addBlob(o, 3, 3); this.s.add(o); this.P[k] = { key, o, n: -1 }; });
    while (this.P.length > s.seats.length) this.s.remove(this.P.pop().o);
    this.colors = s.seats.map(t => t.color);
    for (const i of SHOPS) { const w = g.own[i]; this.setShop(i, w ? this.colors[w.o] : -1, w?.lv || 0); }
    this.tiles(g); g.P.forEach((q, k) => this.P[k].n = q.pos); this.stack(); this.truckN = g.truck.at; this.place(this.truck, this.truckSpot(g.truck.at)); this.cur = g.cur; this.focus(g.cur); this.wake();
  }
  tiles(g) { NODES.forEach((n, i) => { const w = g.own[i]; this.drawTile(i, w ? this.colors[w.o] : -1, w ? feeOf(g, i) : 0, w?.b > 0); }); }
  truckSpot(i) { return this.xy(i, 0, -.95); }
  // 同じマスのコマをずらして並べる
  stack() { const by = {}; this.P.forEach((p, k) => (by[p.n] = by[p.n] || []).push(k)); for (const n in by) { const L = by[n], O = L.length === 1 ? [[0, -.3]] : L.length === 2 ? [[-1, -.3], [1, -.3]] : [[-1.1, -.9], [1.1, -.9], [-1, .9], [1, .9]]; L.forEach((k, j) => this.P[k].o.position.copy(this.xy(+n, O[j][0], O[j][1]))); } }
  focus(k, now) { const p = this.P[k]; if (!p) return; this.cur = k; this.focusAt.copy(p.o.position); if (now) this.look.copy(this.clampLook(this.focusAt)); this.fade(); this.wake(); }
  fade() { const f = this.focusAt; for (const i in this.shops) { const o = this.shops[i], dx = Math.abs(o.g.position.x - f.x), dz = o.g.position.z - f.z, hide = this.mode === 'follow' && o.lv >= 3 && dx < 4 && dz > 2 && dz < 3 + o.top * .95; if (o.hid !== hide) { o.hid = hide; o.mt.transparent = hide; o.mt.opacity = hide ? .32 : 1; o.sg.visible = !hide; o.mt.needsUpdate = true; } } }
  clampLook(v) { return V(Math.max(-21, Math.min(21, v.x)), 0, Math.max(-11, Math.min(10, v.z)) - 1.2); }
  setMode(m) { this.mode = m; this.pan = null; this.fade(); this.wake(900); }
  // ---- 動き ----
  wake(ms = 400) { this.until = Math.max(this.until, performance.now() + ms); }
  tween(ms, fn) { ms /= this.speed; return new Promise(r => { if (document.hidden || ms < 20) { fn(1); return r(); } const o = { t0: performance.now(), ms, fn, r }; this.tw.push(o); this.wake(ms + 250); setTimeout(() => { const k = this.tw.indexOf(o); if (k >= 0) { this.tw.splice(k, 1); fn(1); r(); } }, ms + 300); }); }
  wait(ms) { return new Promise(r => setTimeout(r, ms / this.speed)); }
  loop(now) {
    requestAnimationFrame(this.loop); if (document.hidden || this.lost || this.off) return;
    const busy = now < this.until || this.tw.length || this.ups.length; // 何も動いていないときは、ゆっくり描く（電池のため）
    if (!busy && (this.light ? now - this.idleAt < 1000 : now - this.idleAt < 66)) return; if (this.light && busy && now - this.last < 30) return;
    const dt = Math.min(.1, (now - this.last) / 1000); this.idleAt = now;
    if (busy && this.last && !this.light) { this.ft = (this.ft || 16) * .95 + Math.min(200, now - this.last) * .05; if (this.ft > 42 && this.pr > 1 && now - (this.prAt || 0) > 3000) { this.prAt = now; this.pr = Math.max(1, this.pr - .5); this.r.setPixelRatio(this.pr); this.ft = 20; } }
    this.last = now;
    for (const o of this.tw.slice()) { const t = Math.min(1, (now - o.t0) / o.ms); o.fn(t); if (t >= 1) { const k = this.tw.indexOf(o); if (k >= 0) this.tw.splice(k, 1); o.r(); } }
    for (const u of this.ups.slice()) if (u(dt) === false) this.ups.splice(this.ups.indexOf(u), 1);
    const all = this.mode === 'all', a = this.cam.aspect, full = Math.max(56, 102 / a);
    if (this.pan) this.goal.look.copy(this.pan); else if (all) this.goal.look.set(0, 0, -1.5); else this.goal.look.copy(this.clampLook(this.focusAt));
    this.goal.zoom = this.pz || (all ? full : Math.max(36, 48 / Math.max(.9, a))); const k = 1 - Math.exp(-dt * 5); this.look.lerp(this.goal.look, k); this.zoom = this.zoom < 5 ? this.goal.zoom : this.zoom + (this.goal.zoom - this.zoom) * k;
    if (this.look.distanceTo(this.goal.look) > .03 || Math.abs(this.zoom - this.goal.zoom) > .05) this.wake(200);
    const e = all ? 1.06 : .9; this.cam.position.set(this.look.x, Math.sin(e) * this.zoom, this.look.z + Math.cos(e) * this.zoom); this.cam.lookAt(this.look);
    const p = this.P[this.cur]; this.P.forEach((q, i) => { const y = i === this.cur && !q.busy && !this.light ? Math.abs(Math.sin(now / 420)) * .22 : 0; q.o.children[0].position.y = y; });
    this.arrows.children.forEach(o => { o.position.y = 1.5 + Math.sin(now / 220) * .28; }); if (this.arrows.children.length || this.ring.visible) { this.ring.scale.setScalar(1 + Math.sin(now / 200) * .05); if (!this.light) this.wake(60); }
    this.r.render(this.s, this.cam); this.frames = (this.frames || 0) + 1; this.onFrame?.();
  }
  screen(v) { const p = v.clone().project(this.cam); return [(p.x + 1) / 2 * this.host.clientWidth, (1 - p.y) / 2 * this.host.clientHeight]; }
  async roll(n) {
    const d = this.dice, h = Math.tan(this.cam.fov * Math.PI / 360) * 10, [a, b, c] = this.dr[n], A = a + Math.PI * 4, B = b - Math.PI * 4, q = (x, y, z) => d.rotation.set(x, y, z);
    d.visible = true; d.scale.setScalar(h * .42); const tilt = .16;
    await this.tween(950, t => { const e = out(t), bo = Math.abs(Math.cos(t * Math.PI * 2.5)) * (1 - t) ** 1.4; q(a + (A - a) * (1 - e) + tilt, b + (B - b) * (1 - e) - tilt, c + (1 - e) * 6); d.position.set(h * this.cam.aspect * (.75 * (1 - e)), h * (-.25 + bo * .9), -10); });
    await this.wait(520); await this.tween(160, t => d.scale.setScalar(Math.max(.01, h * .42 * (1 - t)))); d.visible = false;
  }
  async walk(k, path, left, onStep) {
    const p = this.P[k]; p.busy = true;
    for (let i = 0; i < path.length; i++) {
      const a = p.o.position.clone(), b = this.xy(path[i], 0, -.3), r = Math.atan2(b.x - a.x, b.z - a.z), r0 = p.o.rotation.y; let dr = r - r0; dr = Math.atan2(Math.sin(dr), Math.cos(dr));
      await this.tween(300, t => { p.o.position.lerpVectors(a, b, ease(t)); p.o.position.y = .25 + Math.sin(t * Math.PI) * .9; p.o.rotation.y = r0 + dr * Math.min(1, t * 2.2); p.o.userData.blob.position.y = .03 - (p.o.position.y - .25) / 1.12; this.focusAt.copy(p.o.position); });
      p.n = path[i]; onStep?.(left + path.length - 1 - i); this.fade();
    }
    if (!left) { const r0 = p.o.rotation.y; await this.tween(160, t => p.o.rotation.y = r0 * (1 - t)); p.o.rotation.y = 0; } p.busy = false;
  }
  async jump(k, n, ride) {
    const p = this.P[k], a = p.o.position.clone(), b = this.xy(n, 0, -.3); p.busy = true; const d = a.distanceTo(b), ms = 500 + d * 28;
    if (ride) { const t0 = this.truck.position.clone(), dx = b.x - a.x; this.truck.rotation.y = Math.atan2(-(b.z - a.z), dx); await this.tween(ms * 1.3, t => { const e = ease(t); this.truck.position.lerpVectors(t0, this.truckSpot(n), e); this.truck.position.y = .25 + Math.sin(t * Math.PI) * 5; p.o.position.copy(this.truck.position).add(V(-.4, 2, 0)); this.focusAt.copy(p.o.position).setY(0); }); this.truckN = n; await this.tween(250, t => p.o.position.lerpVectors(p.o.position.clone(), b, t)); }
    else await this.tween(ms, t => { p.o.position.lerpVectors(a, b, ease(t)); p.o.position.y = .25 + Math.sin(t * Math.PI) * 4; this.focusAt.copy(p.o.position).setY(0); });
    p.o.position.copy(b); p.n = n; p.busy = false; this.stack(); this.fade();
  }
  async drive(path, follow) { for (const n of path) { const a = this.truck.position.clone(), b = this.truckSpot(n), r = Math.atan2(-(b.z - a.z), b.x - a.x), r0 = this.truck.rotation.y; let d = Math.atan2(Math.sin(r - r0), Math.cos(r - r0)); await this.tween(follow ? 260 : 190, t => { this.truck.position.lerpVectors(a, b, t); this.truck.position.y = .25 + Math.abs(Math.sin(t * 9)) * .06; this.truck.rotation.y = r0 + d * Math.min(1, t * 3); if (follow) this.focusAt.copy(this.truck.position); }); this.truckN = n; } }
  fireworks(i, col, n = 5) {
    if (this.light) n = 2; const [x, z] = i === undefined ? [0, 0] : SPOT[i] || W(NODES[i]), N = 90;
    for (let k = 0; k < n; k++) setTimeout(() => {
      const g = new THREE.BufferGeometry(), p = new Float32Array(N * 3), v = [], o = V(x + (Math.random() - .5) * 12, 9 + Math.random() * 4, z + (Math.random() - .5) * 6); for (let j = 0; j < N; j++) { o.toArray(p, j * 3); v.push(V().randomDirection().multiplyScalar(5 + Math.random() * 3)); }
      g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const m = new THREE.Points(g, new THREE.PointsMaterial({ color: k % 2 ? '#fff2a8' : col, size: .5, transparent: true, depthWrite: false })); this.s.add(m); let t = 0;
      this.ups.push(dt => { t += dt; for (let j = 0; j < N; j++) { v[j].y -= 4 * dt; p[j * 3] += v[j].x * dt; p[j * 3 + 1] += v[j].y * dt; p[j * 3 + 2] += v[j].z * dt; } g.attributes.position.needsUpdate = true; m.material.opacity = Math.max(0, 1 - t / 1.5); if (t > 1.5) { this.s.remove(m); g.dispose(); m.material.dispose(); return false; } }); this.wake(1800);
    }, k * 260 / this.speed);
  }
  // 行ける方向の矢印・えらぶマスの輪
  ways(from, L) {
    this.arrows.clear(); if (!L) return this.wake(); this.ag = this.ag || (() => { const s = new THREE.Shape(); [[0, 1.5], [1.25, .1], [.5, .1], [.5, -1.2], [-.5, -1.2], [-.5, .1], [-1.25, .1]].forEach((p, i) => i ? s.lineTo(...p) : s.moveTo(...p)); const g = new THREE.ExtrudeGeometry(s, { depth: .28, bevelEnabled: false }); g.rotateX(-Math.PI / 2); return g; })();
    this.am = this.am || new THREE.MeshLambertMaterial({ color: '#ff8a00', emissive: '#ff6a00', emissiveIntensity: .45 }); const [x, z] = W(NODES[from]);
    for (const n of L) { const [a, b] = W(NODES[n]), m = new THREE.Mesh(this.ag, this.am); m.position.set(x + (a - x) * .8, 1.5, z + (b - z) * .8); m.rotation.y = Math.atan2(-(a - x), -(b - z)); this.arrows.add(m); } this.wake();
  }
  mark(i) { this.ring.visible = i !== null && i !== undefined; if (this.ring.visible) { this.ring.position.copy(this.xy(i)).setY(.4); } this.wake(); }
  // ---- 指の操作（なぞる：見わたす／2本指：大きさ／タップ：マスを見る） ----
  input() {
    const el = this.r.domElement, pt = new Map(); let st = null; el.style.touchAction = 'none'; const at = e => this.toLocal ? this.toLocal(e.clientX, e.clientY, this.host) : [e.offsetX, e.offsetY];
    el.addEventListener('pointerdown', e => { pt.set(e.pointerId, at(e)); try { el.setPointerCapture(e.pointerId); } catch (x) {} const P = [...pt.values()]; st = { p: P[0], look: this.look.clone(), moved: pt.size > 1, z: this.zoom, d: P[1] ? Math.hypot(P[0][0] - P[1][0], P[0][1] - P[1][1]) : 0 }; });
    el.addEventListener('pointermove', e => { if (!pt.has(e.pointerId) || !st) return; pt.set(e.pointerId, at(e)); const P = [...pt.values()]; if (P.length > 1 && st.d) { this.pz = Math.max(22, Math.min(95, st.z * st.d / Math.hypot(P[0][0] - P[1][0], P[0][1] - P[1][1]))); this.wake(); return; } const dx = P[0][0] - st.p[0], dy = P[0][1] - st.p[1]; if (!st.moved && Math.hypot(dx, dy) < 9) return; st.moved = true; const k = 2 * Math.tan(this.cam.fov * Math.PI / 360) * this.zoom / this.host.clientHeight; this.pan = V(Math.max(-26, Math.min(26, st.look.x - dx * k)), 0, Math.max(-15, Math.min(14, st.look.z - dy * k * 1.25))); this.look.copy(this.pan); this.wake(); this.onPan?.(); });
    const up = e => { if (!pt.has(e.pointerId)) return; pt.delete(e.pointerId); if (st && !st.moved && e.type === 'pointerup') { const i = this.pick(...at(e)); if (i !== null) this.onPick?.(i); } if (!pt.size) st = null; else st = { p: [...pt.values()][0], look: this.look.clone(), moved: true, z: this.zoom, d: 0 }; };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  }
  unpan() { this.pan = null; this.pz = 0; this.wake(900); }
  pick(x, y) {
    const r = new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2(x / this.host.clientWidth * 2 - 1, 1 - y / this.host.clientHeight * 2), this.cam); const h = V(); if (!r.ray.intersectPlane(new THREE.Plane(V(0, 1, 0), -.3), h)) return null;
    let b = null, d = 3.3; for (const n of NODES) { const [X, Z] = W(n), k = Math.max(Math.abs(h.x - X), Math.abs(h.z - Z)); if (k < d) { d = k; b = n.i; } } return b;
  }
}
