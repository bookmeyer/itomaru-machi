// 立体の「本屋さんの街」。部品はすべて計算で組み立てる（画像ファイルなし）
import * as THREE from '../lib/three.module.min.js?v=13';
import * as BD from './board.js?v=13';
import { feeOf, COLORS } from './rules.js?v=13';
const { NODES, AREAS, SHOPS, ADJ } = BD, LAND = BD.LAND || {};
// 街の大きさは、地図の端から計算する（どんな地図でも動くように）
const mm = k => { const a = NODES.map(n => n[k]); return [Math.min(...a), Math.max(...a)]; }, [X0, X1] = mm('x'), [Y0, Y1] = mm('y');
const U = 6.6, H = 3, WX = x => (x - (X0 + X1) / 2) * U, WZ = y => (y - (Y0 + Y1) / 2) * U, W = n => [WX(n.x), WZ(n.y)], BX = (X1 - X0) / 2 * U, BZ = (Y1 - Y0) / 2 * U, GN = Math.ceil(Math.sqrt(NODES.length));
const C = h => new THREE.Color(h), V = (x, y, z) => new THREE.Vector3(x, y, z);
export const POP = '"ItoPop","Hiragino Maru Gothic ProN","Hiragino Sans","BIZ UDPGothic","Yu Gothic UI",Meiryo,sans-serif', INK = '#1d1430';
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
for (const k in G) { // 太い線は、形を少しふくらませて裏から描く。角がわれないよう、同じ場所の面の向きを足しておく
  const g = G[k], P = g.attributes.position, N = g.attributes.normal, m = new Map(), key = i => [P.getX(i), P.getY(i), P.getZ(i)].map(v => Math.round(v * 1e3) + 0).join(), o = []; g.ball = k === 'sph' || k === 'ico';
  for (let i = 0; i < P.count; i++) { const a = m.get(key(i)) || []; if (!a.length) m.set(key(i), a); const v = new THREE.Vector3().fromBufferAttribute(N, i); if (!a.some(q => q.dot(v) > .9)) a.push(v); }
  for (let i = 0; i < P.count; i++) { const v = m.get(key(i)).reduce((a, q) => a.add(q), new THREE.Vector3()); o.push(v.x, v.y, v.z); } g.setAttribute('on', new THREE.Float32BufferAttribute(o, 3));
}
class Batch {
  constructor() { this.p = []; this.n = []; this.c = []; this.o = []; this.lw = 1; }
  line(w) { this.lw = w; return this; }
  add(g, col, x, y, z, sx = 1, sy = 1, sz = 1, ry = 0, rx = 0, rz = 0) {
    const m = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(sx, sy, sz)), nm = new THREE.Matrix3().getNormalMatrix(m), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), O = g.attributes.on, w = this.lw;
    const P = g.attributes.position, N = g.attributes.normal, v = V(), c = C(col);
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m); this.p.push(v.x, v.y, v.z); v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); this.n.push(v.x, v.y, v.z); this.c.push(c.r, c.g, c.b); if (!g.ball) v.fromBufferAttribute(O, i).applyQuaternion(q); this.o.push(v.x * w, v.y * w, v.z * w); }
    return this;
  }
  box(c, x, y, z, w, h, d, ry, rx, rz) { return this.add(G.box, c, x, y + h / 2, z, w, h, d, ry, rx, rz); }
  cyl(c, x, y, z, r, h) { return this.add(G.cyl, c, x, y + h / 2, z, r, h, r); }
  cone(c, x, y, z, r, h) { return this.add(G.cone, c, x, y + h / 2, z, r, h, r); }
  sph(c, x, y, z, r, ry = r, rz = r) { return this.add(G.sph, c, x, y, z, r, ry, rz); }
  leaf(c, x, y, z, r, ry = r) { return this.add(G.ico, c, x, y, z, r, ry, r, x * 3 + z); }
  gable(c, x, y, z, w, h, d, ry) { return this.add(G.gable, c, x, y, z, w, h, d, ry); }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('on', new THREE.Float32BufferAttribute(this.o, 3)); return g; }
}
const rng = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

const WOOD = '#8a5a36', GLASS = '#bfe3ee', LIT = '#ffe9a8';

// お店1けん。lv=0 は空き店
function shopGeo(n, lv, col, r) {
  const b = new Batch(), a = AREAS[n.area], R = rng(n.i * 77 + 5), L = w => b.line(w);
  const walls = ['#fff1d6', '#ffe3cb', '#fff6e2', '#f4e6d6'][n.i % 4], w = 4, d = 3.1;
  b.box('#cfc6b6', 0, 0, .1, 4.6, .14, 3.9); // 土台
  if (!lv) {
    b.box('#e8e1d3', 0, .14, 0, 3.7, 1.7, 2.7); L(0); b.box('#b9b2a5', 0, .2, 1.36, 2.9, 1.15, .06); for (let i = 0; i < 5; i++) b.box('#a49d90', 0, .35 + i * .22, 1.4, 2.9, .04, .05);
    L(1); b.gable(a.col, 0, 1.84, 0, 3.2, 1, 4, Math.PI / 2); return b.geo();
  }
  const fl = [0, 1, 2, 3, 4, 5][lv], fh = 1.42; let y = .14;
  const body = lv >= 4 ? (lv === 5 ? '#fbf6ea' : '#f4efe6') : walls, trim = lv >= 3 ? a.deep : WOOD;
  // 1階：ガラスの入り口と本の並ぶ台
  b.box(body, 0, y, 0, w, 1.7, d); L(0); b.box(LIT, -.95, y + .25, d / 2 + .01, 1.6, 1.05, .06); b.box(LIT, .95, y + .25, d / 2 + .01, 1.3, 1.05, .06);
  b.box(trim, .95, y, d / 2 + .03, .1, 1.3, .08); b.box(trim, -.05, y, d / 2 + .03, .12, 1.35, .08); b.box(trim, 0, y + 1.3, d / 2 + .03, 3.7, .1, .1);
  const bk = ['#d9534f', '#3b82c4', '#f0b429', '#4caf7a', '#8e6bbf', '#f08a5d'];
  L(.7); b.box(WOOD, -1.1, y, d / 2 + .5, 1.5, .5, .6); L(.25); for (let i = 0; i < 9; i++) b.box(bk[(i + n.i) % 6], -1.72 + i * .155, y + .5, d / 2 + .5, .12, .3 + R() * .14, .42);
  for (let i = 0; i < 9; i++) b.box(bk[(i * 2 + n.i) % 6], -1.65 + i * .17, y + .32, d / 2 + .02 + .03, .13, .34 + R() * .2, .05);
  L(.55); // 持ち主の色の日よけ（しま模様）
  for (let i = 0; i < 8; i++) b.box(i % 2 ? '#fffaf0' : col, -1.84 + i * .525, y + 1.42, d / 2 + .42, .525, .09, 1, 0, .42);
  y += 1.7; L(1);
  for (let f = 1; f < fl; f++) {
    const s = 1 - f * (lv === 5 ? .045 : .02), ww = w * s, dd = d * s;
    b.box(f % 2 && lv === 3 ? '#e2b191' : body, 0, y, 0, ww, fh, dd); b.box(trim, 0, y - .04, 0, ww + .16, .12, dd + .16);
    L(.35); const k = lv >= 4 ? 4 : 3; for (let i = 0; i < k; i++) { const x = (i - (k - 1) / 2) * (ww / k); b.box(R() < .35 ? LIT : GLASS, x, y + .38, dd / 2 + .02, ww / k * .62, .74, .05); b.box('#ffffff', x, y + .3, dd / 2 + .05, ww / k * .7, .07, .1); }
    for (const sd of [-1, 1]) for (let i = 0; i < 2; i++) b.box(GLASS, sd * (ww / 2 + .01), y + .38, (i - .5) * dd * .48, .05, .74, dd * .28);
    y += fh; L(1);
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
const FACE = 'normal'; // 顔：normal（ふつう）／joy（うれしい）／shock（びっくり）
function pieceGeo(kind, col, ex = FACE, base = true) {
  const b = new Batch(), L = w => b.line(w); if (base) { b.cyl(col, 0, 0, 0, 1.02, .22); L(0); b.cyl('#ffffff', 0, .22, 0, .88, .05); L(1); }
  if (kind === 'truck') { const t = truckGeo('#e23b2e'); L(0); for (const s of [-1, 1]) { b.sph('#ffffff', s * .22, 1.3, 1, .17, .2, .06); b.sph(INK, s * .22, ex === 'joy' ? 1.33 : 1.28, 1.05, ex === 'shock' ? .05 : .09, ex === 'shock' ? .06 : .12, .05); } return merge(b, t, .62, .27); }
  const P = { dog: ['#d9a066', '#f6e3c5', '#8a5a36'], rabbit: ['#fbf7f2', '#ffffff', '#f3b8c0'], penguin: ['#37455c', '#ffffff', '#f2a33a'], bear: ['#9a6a44', '#e6c9a0', '#6b452a'], frog: ['#6fbf58', '#dff2c8', '#3f8a35'] }[kind], y = .27;
  b.sph(P[0], 0, y + .62, 0, .62, .7, .56); L(0); b.sph(P[1], 0, y + .55, .2, .44, .54, .42); L(.8); // 体
  b.sph(P[0], -.3, y + .1, .22, .24, .15, .32); b.sph(P[0], .3, y + .1, .22, .24, .15, .32);
  const h = y + 1.62; L(1); b.sph(P[0], 0, h, 0, .7, .62, .62); L(.6);
  b.add(G.cyl, col, 0, y + 1.14, .02, .5, .2, .46); b.box(col, .26, y + .74, .44, .2, .42, .1, 0, -.15); // えりまき
  L(0); const eye = (x, yy, z, s = .115) => {
    if (ex === 'joy') { for (const k of [-1, 1]) b.box(INK, x + k * .06, yy - .02, z + .03, .17, .055, .06, 0, 0, -k * .75); return; }
    if (ex === 'shock') { L(.45); b.sph('#ffffff', x, yy + .03, z - .04, .19, .22, .12); L(0); b.sph(INK, x, yy + .03, z + .07, .045, .05, .04); return; }
    b.sph(INK, x, yy, z, s, s * 1.3, s * .6); b.sph('#ffffff', x + .035, yy + .05, z + .055, s * .38); b.sph('#ffffff', x - .035, yy - .055, z + .055, s * .18); };
  const mouth = (yy, z, k = 1) => { if (ex === 'joy') { b.sph('#8a1f2b', 0, yy, z, .15 * k, .11 * k, .06); b.sph('#ff7a80', 0, yy - .045 * k, z + .03, .09 * k, .05 * k, .05); } else if (ex === 'shock') { b.sph('#5a1420', 0, yy - .05, z, .13 * k, .19 * k, .06); } else for (const a of [-1, 1]) b.box(INK, a * .055 * k, yy, z, .12 * k, .032, .04, 0, 0, a * .5); };
  const cheek = (x, yy, z) => b.sph('#ff9db0', x, yy, z, .1, .07, .05);
  if (ex === 'shock') { L(.5); for (const a of [-1, 1]) b.sph('#7fd4ff', a * .8, h + .42, .25, .09, .15, .08); L(0); }
  if (kind === 'dog') { b.sph(P[1], 0, h - .17, .5, .3, .22, .24); b.sph('#3a2a22', 0, h - .06, .73, .1, .075, .07); mouth(h - .25, .72, .9); for (const s of [-1, 1]) { cheek(s * .47, h - .14, .43); L(.8); b.add(G.sph, P[2], s * .62, h + .02, .05, .18, .42, .26, 0, 0, s * .25); L(0); eye(s * .25, h + .12, .57); } L(.8); b.add(G.sph, P[0], 0, y + .75, -.6, .12, .32, .12, 0, -.6); }
  if (kind === 'rabbit') { for (const s of [-1, 1]) { L(1); b.add(G.sph, P[0], s * .27, h + .92, -.05, .17, .58, .13, 0, 0, -s * .14); L(0); b.add(G.sph, P[2], s * .27, h + .92, .05, .09, .44, .08, 0, 0, -s * .14); eye(s * .26, h + .08, .55); cheek(s * .44, h - .13, .46); } b.sph('#ff7f98', 0, h - .07, .62, .07, .055, .05); mouth(h - .22, .585); L(.8); b.sph('#ffffff', 0, y + .4, -.58, .2); }
  if (kind === 'penguin') { b.sph(P[1], 0, h - .06, .17, .54, .48, .5); L(.35); b.add(G.cone, P[2], 0, h - .06, .74, .15, .3, .1, 0, Math.PI / 2); if (ex !== FACE) b.add(G.cone, '#d97a18', 0, h - .22, .7, .13, .24, .08, 0, Math.PI / 2 + .5); L(0); for (const s of [-1, 1]) { L(0); cheek(s * .4, h - .12, .54); eye(s * .22, h + .1, .62); L(.8); b.add(G.sph, P[0], s * .66, y + .66, 0, .1, .46, .24, 0, 0, s * .3); b.sph(P[2], s * .26, y + .05, .4, .22, .07, .26); } }
  if (kind === 'bear') { b.sph(P[1], 0, h - .17, .5, .27, .21, .2); b.sph('#3a2a22', 0, h - .08, .7, .1, .07, .06); mouth(h - .25, .68, .9); for (const s of [-1, 1]) { L(1); b.sph(P[0], s * .48, h + .48, 0, .24); L(0); b.sph(P[1], s * .48, h + .48, .12, .14); cheek(s * .47, h - .14, .43); eye(s * .25, h + .08, .57); } }
  if (kind === 'frog') { for (const s of [-1, 1]) { L(1); b.sph(P[0], s * .34, h + .5, .1, .27); L(0); b.sph('#ffffff', s * .34, h + .53, .24, .18); if (ex === 'joy') { for (const k of [-1, 1]) b.box(INK, s * .34 + k * .05, h + .5, .41, .14, .05, .05, 0, 0, -k * .75); } else b.sph(INK, s * .34, h + .53, .4, ex === 'shock' ? .045 : .09); cheek(s * .46, h - .1, .42); } if (ex === FACE) b.box(INK, 0, h - .2, .59, .46, .04, .04); else mouth(h - .2, .57, 1.5); }
  return b.geo();
}
function truckGeo(red) { // 前は +x
  const b = new Batch(), dk = darker(red, .55), L = w => b.line(w);
  b.box('#3b3f45', 0, .34, 0, 3.5, .18, 1.5); b.box(red, 1.18, .5, 0, 1.06, .72, 1.62); // あご
  b.add(G.box, red, 1.05, 1.52, 0, .86, .72, 1.5); L(.5); b.box('#9fe0ff', 1.45, 1.22, 0, .1, .6, 1.34, 0, 0, .16); L(1); b.box(red, 1.02, 1.84, 0, .98, .12, 1.56);
  L(.5); for (const s of [-1, 1]) { b.box('#9fe0ff', 1.08, 1.24, s * .76, .56, .5, .05); b.box('#fff3bf', 1.73, .72, s * .55, .06, .22, .3); b.box('#dfe5e8', 1.02, 1.05, s * .83, .2, .05, .04); b.box(dk, 1.55, 1.25, s * .92, .08, .26, .16); }
  b.box('#f4f4f2', 1.73, .5, 0, .07, .18, .7); b.box('#e9ecee', 1.72, .78, 0, .05, .1, .6);
  L(1); b.box('#e6e3dc', -.58, .5, 0, 2.3, .34, 1.62); b.box(red, -.58, .84, 0, 2.26, 1.16, 1.58); b.box(darker(red, .86), -.58, 2, 0, 2.3, .1, 1.62); b.box(darker(red, .86), -.58, 2.08, 0, 2.2, .08, 1.2); // ほろ
  L(.4); for (const x of [-1.66, -.95, -.2, .5]) b.box(dk, x, .84, 0, .05, 1.18, 1.64);
  L(.8); for (const x of [1.1, -1.05]) for (const s of [-1, 1]) { b.add(G.cyl, '#2b2b2e', x, .36, s * .72, .36, .26, .36, 0, Math.PI / 2); b.add(G.cyl, '#d9dcdf', x, .36, s * .8, .19, .14, .19, 0, Math.PI / 2); }
  L(0); for (const s of [-1, 1]) b.box('#ff7a5c', -1.75, .6, s * .6, .05, .16, .24);
  return b.geo();
}
function merge(b, g, s, y) { const P = g.attributes.position, N = g.attributes.normal, K = g.attributes.color, O = g.attributes.on; for (let i = 0; i < P.count; i++) { b.p.push(P.getZ(i) * s, P.getY(i) * s + y, P.getX(i) * s); b.n.push(N.getZ(i), N.getY(i), N.getX(i)); b.c.push(K.getX(i), K.getY(i), K.getZ(i)); b.o.push(O.getZ(i), O.getY(i), O.getX(i)); } for (let i = b.p.length / 3 - P.count; i < b.p.length / 3; i += 3) for (const a of [b.p, b.n, b.c, b.o]) for (let k = 0; k < 3; k++) { const u = (i + 1) * 3 + k, v = (i + 2) * 3 + k; [a[u], a[v]] = [a[v], a[u]]; } return b.geo(); }

const SKY = '#62c8ff', GRASS = '#8fdc5a';
const within = (q, x, y, m = 0) => q && x > q[0] - m && x < q[2] + m && y > q[1] - m && y < q[3] + m;
const ROADS = []; NODES.forEach(n => ADJ[n.i].forEach(k => { if (k > n.i) ROADS.push([n, NODES[k], Math.abs(n.x - NODES[k].x) + Math.abs(n.y - NODES[k].y)]); }));
function cityGeo() { // 動かないもの（草地・海・丘・雲・道・橋・木）
  const b = new Batch(), R = rng(20270101), { sea, isle, hill, park, river } = LAND; b.line(0);
  b.box(GRASS, 0, -1.1, 0, 2 * BX + 300, 1, 2 * BZ + 170);
  const seaX = sea ? WX(sea[0]) : 1e9;
  for (let x = -BX - 90, i = 0; x < BX + 90; x += 16, i++) if (x < seaX - 8) b.sph(i % 2 ? '#6cc24a' : '#7acb52', x, -2, -BZ - 23 - (i % 2) * 7, 12, 9, 6);
  for (let x = -BX - 90, i = 0; x < BX + 90; x += 17, i++) for (const k of [-1, 0, 1]) b.leaf('#ffffff', x + k * 2.8, 17 + (i % 3) * 3.4, -BZ - 40, 2.9 - Math.abs(k) * .8);
  if (sea) { // 海は、地図の右と奥のほうまで続く
    const z1 = WZ(sea[3]), z0 = -BZ - 90, x1 = BX + 150; b.box('#25b4d8', (seaX + x1) / 2, -.6, (z0 + z1) / 2, x1 - seaX, .54, z1 - z0); b.box('#f6e2ac', (seaX + x1) / 2, -.6, z1 + .5, x1 - seaX + 2, .58, 1.4); b.box('#f6e2ac', seaX - .5, -.6, (z0 + z1) / 2, 1.4, .58, z1 - z0);
    for (let i = 0; i < 90; i++) b.box('#8fe6f2', seaX + 2 + R() * 90, -.05, z1 - 2 - R() * 60, 1.2 + R() * 1.8, .03, .16);
  }
  if (isle) { const x = (WX(isle[0]) + WX(isle[2])) / 2, z = (WZ(isle[1]) + WZ(isle[3])) / 2, w = WX(isle[2]) - WX(isle[0]), d = WZ(isle[3]) - WZ(isle[1]); const slab = (c, y, m) => { b.box(c, x, y - .5, z, w + m * 2 - 5, .5, d + m * 2); b.box(c, x, y - .5, z, w + m * 2, .5, d + m * 2 - 5); for (const a of [-1, 1]) for (const e of [-1, 1]) b.cyl(c, x + a * (w / 2 + m - 2.5), y - .5, z + e * (d / 2 + m - 2.5), 2.5, .5); }; slab('#f6e2ac', .01, 2.4); slab('#a2e06a', .05, .6); }
  if (river) { const x = (WX(river[0]) + WX(river[2])) / 2, z = WZ(river[1]), w = WX(river[2]) - WX(river[0]); b.box('#d9efc0', x, -.6, z, w + 1.4, .53, 4.6); b.box('#45bfe6', x, -.6, z, w, .57, 3.4); for (const e of [-1, 1]) b.cyl('#45bfe6', x + e * w / 2, -.6, z, 1.7, .57); for (let i = 0; i < 14; i++) b.box('#b9f0fb', x + (R() - .5) * w, -.02, z + (R() - .5) * 2.4, 1 + R(), .03, .13); }
  if (park) b.box('#a6ea6e', (WX(park[0]) + WX(park[2])) / 2, -.6, (WZ(park[1]) + WZ(park[3])) / 2, WX(park[2]) - WX(park[0]), .54, WZ(park[3]) - WZ(park[1]));
  // 道：となりどうしは細い道、はなれた所は橋
  for (const [n, k, len] of ROADS) {
    const [x, z] = W(n), [p, q] = W(k), h = z === q, mx = (x + p) / 2, mz = (z + q) / 2, L = len * U;
    if (len < 1.5) { b.line(0); b.box('#fff3cf', mx, -.08, mz, h ? L : 2.6, .14, h ? 2.6 : L); continue; }
    const g = L - 2 * H; b.line(1); b.box('#e8a25c', mx, -.1, mz, h ? g : 3, .42, h ? 3 : g); b.line(0); for (let i = 1; i < g / .9; i++) { const o = -g / 2 + i * .9; b.box('#b8723a', mx + (h ? o : 0), .3, mz + (h ? 0 : o), h ? .1 : 2.9, .035, h ? 2.9 : .1); }
    for (const e of [-1, 1]) { b.line(.8); b.box('#ef4136', mx + (h ? 0 : e * 1.5), .95, mz + (h ? e * 1.5 : 0), h ? g : .2, .2, h ? .2 : g); b.line(.5); const m = Math.max(2, Math.round(g / 2.2)); for (let i = 0; i <= m; i++) { const o = -g / 2 + .15 + i * (g - .3) / m; b.box('#ef4136', mx + (h ? o : e * 1.5), .2, mz + (h ? e * 1.5 : o), .2, .85, .2); } }
  }
  b.line(1); const PK = '#ff9ec2', GR = '#5dbb4f', YL = '#f2c53d';
  const bush = (x, z, s) => { b.leaf('#4fb04a', x, .1, z, 1.1 * s, .9 * s); b.leaf('#66c456', x + .9 * s, .05, z + .2 * s, .8 * s, .65 * s); }, tree = (x, z, s, c) => { b.cyl('#8b5a36', x, -.1, z, .28 * s, 1.5 * s); b.leaf(c, x, 2.3 * s, z, 1.5 * s, 1.4 * s); }, flowers = (x, z) => { b.line(0); for (let i = 0; i < 4; i++) b.leaf(['#ff8fb4', '#ffe02e', '#ffffff'][(R() * 3) | 0], x + (R() - .5) * 4.6, .1, z + (R() - .5) * 4, .2); b.line(1); };
  const boat = (x, z, c) => { b.box('#ffffff', x, -.3, z, 3.2, .9, 1.4); b.box(c, x, .5, z, 3.3, .25, 1.5); b.cyl('#8a6a4a', x, .6, z, .08, 3); b.add(G.gable, c, x + .7, 1.2, z, 1.4, 2.3, .08); };
  const onRoad = (x, y) => NODES.some(n => Math.abs(n.x - x) < .8 && Math.abs(n.y - y) < .8) || ROADS.some(([n, k]) => x > Math.min(n.x, k.x) - .6 && x < Math.max(n.x, k.x) + .6 && y > Math.min(n.y, k.y) - .6 && y < Math.max(n.y, k.y) + .6);
  let sh = 0; for (let y = Y0 - 1; y <= Y1; y++) for (let x = X0 - 2; x <= X1 + 2; x++) {
    if (onRoad(x, y)) continue; const X = WX(x) + (R() - .5) * 2, Z = WZ(y) + (R() - .5) * 2, out = x < X0 || x > X1 || y < Y0;
    if (within(sea, x, y) && !within(isle, x, y)) { if (sh++ % 3 === 1) boat(X, Z, ['#ef4136', '#ffcf33', '#1faa59'][(sh / 3 | 0) % 3]); continue; } if (sea && y < Y0 && x > sea[0] - .5) continue;
    if (river && Math.abs(y - river[1]) < .6 && x > river[0] - .6 && x < river[2] + .6) { bush(X, WZ(river[1]) - 2.9, .6); continue; }
    if (within(park, x, y, .3)) { if (x % 2) { b.cyl('#ffffff', X, -.05, Z, 1.9, .45); b.line(0); b.cyl('#45bfe6', X, .32, Z, 1.6, .12); b.line(1); b.cyl('#ffffff', X, .3, Z, .3, 1.1); b.leaf('#c8f4ff', X, 1.7, Z, .6, .5); } else { tree(X - 1, Z, .9, GR); bush(X + 1.4, Z, .7); } flowers(X, Z); continue; }
    const c = within(hill, x, y, .5) ? PK : x > (X0 + X1) / 2 && y > (Y0 + Y1) / 2 - 1 ? (R() < .5 ? YL : GR) : R() < .3 ? PK : GR; if (out) { tree(X, Z, 1.2 + R() * .5, c); continue; }
    if (R() < .55) tree(X + 1, Z, .8 + R() * .15, c); else bush(X - 1, Z, .85); bush(X - 1.6, Z + 1, .5); flowers(X, Z);
  }
  return b.geo();
}
function propGeo(n) { // お店でないマスの建物（マスの奥がわに建てる）
  const b = new Batch(), L = w => b.line(w);
  if (n.t === 'bank') { b.box('#fff6df', 0, 0, 0, 4.2, 2.3, 2.3); L(.6); for (const x of [-1.6, -.55, .55, 1.6]) b.cyl('#ffffff', x, 0, 1.4, .2, 2.3); L(1); b.box('#ffcf33', 0, 2.3, .15, 4.8, .3, 3.1); b.gable('#1f9f86', 0, 2.6, .15, 4.8, 1.3, 3.1); b.add(G.cyl, '#ffe02e', 0, 3.1, 1.75, .42, .12, .42, 0, Math.PI / 2); }
  if (n.t === 'depot') { b.box('#fff6ea', 0, 0, 0, 4.4, 2.2, 2.4); b.box('#e8281c', 0, 2.2, 0, 4.7, .4, 2.7); L(.4); b.box('#9aa3ad', -.6, 0, 1.22, 2.4, 1.6, .06); L(.8); b.box('#d9a35f', 1.5, 0, 1.5, .8, .8, .8); b.box('#d9a35f', 1.6, .8, 1.5, .55, .5, .55); }
  if (n.t === 'cafe') { b.box('#a5683a', 0, 0, 0, 3, 1.7, 2.2); b.gable('#2f8f63', 0, 1.7, 0, 2.7, 1, 3.5, Math.PI / 2); L(0); b.box('#ffe9a8', 0, .6, 1.12, 2, .7, .05); L(.8); b.cyl('#ffffff', 0, 2.9, 0, .5, .55); }
  if (n.t === 'fair') { for (const [x, c] of [[-1.15, '#ef4136'], [1.15, '#2f7fe6']]) { L(.8); b.cyl('#8b5a36', x, 0, 0, .09, 2); b.cone(c, x, 1.7, 0, 1.3, .9); b.box('#a5683a', x, 0, .2, 1.8, .7, .9); L(.3); for (let i = 0; i < 6; i++) b.box(['#ef4136', '#ffcf33', '#1faa59'][i % 3], x - .65 + i * .26, .7, .2, .2, .45, .6); } }
  if (n.t === 'kabu') { L(.8); for (const x of [-1.5, 1.5]) b.cyl('#8b5a36', x, 0, 0, .13, 2.6); b.box('#123a3a', 0, .8, 0, 3.6, 1.9, .2); L(0); [[-1.2, 1.2, .5], [-.4, 1.55, -.35], [.4, 1.5, .5], [1.2, 2, .5]].forEach(([x, y, a]) => b.box('#7dff9a', x, y, .13, 1, .14, .04, 0, 0, a)); }
  if (n.t === 'mark') { L(.8); b.cyl('#ffffff', 0, 0, 0, 1, .5); b.cyl('#ffcf33', 0, .5, 0, .75, .3); }
  if (n.t === 'card') { L(.8); b.cyl('#ef4136', 0, 0, 0, .7, 2); b.sph('#ef4136', 0, 2, 0, .72, .5, .72); L(0); b.box(INK, 0, 1.5, .68, .7, .12, .08); b.box('#ffffff', 0, .7, .68, .6, .5, .06); }
  return b.geo();
}
const onOf = g => { const P = g.attributes.position, N = g.attributes.normal, m = new Map(), o = [], key = i => [P.getX(i), P.getY(i), P.getZ(i)].map(v => Math.round(v * 1e3) + 0).join(); for (let i = 0; i < P.count; i++) { const a = m.get(key(i)) || []; if (!a.length) m.set(key(i), a); const v = V().fromBufferAttribute(N, i); if (!a.some(q => q.dot(v) > .9)) a.push(v); } for (let i = 0; i < P.count; i++) { const v = m.get(key(i)).reduce((a, q) => a.add(q), V()); o.push(v.x, v.y, v.z); } g.setAttribute('on', new THREE.Float32BufferAttribute(o, 3)); return g; };
const ramp = (() => { const t = new THREE.DataTexture(new Uint8Array([165, 165, 255, 255]), 4, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
const toon = o => new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp, ...o });
const inkMat = uw => { const m = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide }); m.onBeforeCompile = q => { q.uniforms.uW = uw; q.vertexShader = 'attribute vec3 on;\nuniform float uW;\n' + q.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + on * uW;'); }; m.customProgramCacheKey = () => 'ink'; return m; };
const DEP = Math.max(0, NODES.findIndex(n => n.t === 'depot')), HOME = [-2.6, 2.1]; // マスの中で、コマが立つ所（値段をかくさない左手前）
const VFOV = 42, TAN = Math.tan(VFOV * Math.PI / 360);

export class View {
  constructor(host, { light = false, toLocal, onPick } = {}) {
    this.host = host; this.toLocal = toLocal; this.onPick = onPick; this.light = light; this.speed = 1; this.side = 0; this.sideNow = 0; this.ps = 1.85;
    const r = this.r = new THREE.WebGLRenderer({ antialias: !light, powerPreference: 'default' }); host.appendChild(r.domElement);
    r.shadowMap.enabled = !light; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = true;
    this.pr = light ? 1 : Math.min(devicePixelRatio || 1, 2); r.setPixelRatio(this.pr);
    const s = this.s = new THREE.Scene(); s.background = C(SKY); this.cam = new THREE.PerspectiveCamera(VFOV, 1, .5, 340); s.add(this.cam);
    s.add(new THREE.HemisphereLight('#ffffff', '#d8c8ff', 1.7)); const sun = new THREE.DirectionalLight('#ffffff', 2.4); sun.position.set(-23, 52, 29); s.add(sun);
    if (!light) { sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -BX - 9, right: BX + 9, top: BZ + 12, bottom: -BZ - 10, near: 5, far: 62 + BX + BZ }); sun.shadow.bias = -.0008; sun.shadow.normalBias = .06; }
    this.uw = { value: .07 }; this.ink = inkMat(this.uw); this.mat = toon(); this.props = []; this.shops = {}; this.P = []; this.tw = []; this.ups = []; this.geos = {};
    const city = new THREE.Mesh(cityGeo(), this.mat); city.castShadow = city.receiveShadow = true; s.add(city); if (!light) s.add(new THREE.Mesh(city.geometry, this.ink));
    this.makeTiles(); this.makeSigns(); this.makeDice();
    NODES.forEach(n => { if (n.t === 'shop') return; const o = this.solid(propGeo(n)), [x, z] = W(n); o.position.set(x, .5, z - 1.1); s.add(o); this.props.push({ g: o, x, z: z - 1.1, top: 3.6, k: 1, sx: 1, sy: 1, base: [1, .9, .9] }); });
    this.truck = new THREE.Group(); this.truck.add(this.solid(truckGeo('#e8281c'))); this.truckText(this.truck); s.add(this.truck); this.truckN = DEP;
    this.blob = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = 'rgba(29,20,48,.3)'; x.beginPath(); x.arc(32, 32, 30, 0, 7); x.fill(); return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }); })();
    this.addBlob(this.truck, 4.2, 2.4); this.place(this.truck, this.truckSpot(DEP), 0);
    this.arrows = new THREE.Group(); s.add(this.arrows);
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(3.2, .28, 8, 4), new THREE.MeshBasicMaterial({ color: '#ff5a00' })); this.ring.geometry.rotateZ(Math.PI / 4); this.ring.geometry.scale(1.42, 1.42, 1); this.ring.rotation.x = Math.PI / 2; this.ring.visible = false; s.add(this.ring);
    this.look = V(0, 0, 0); this.eye = V(0, 30, 30); this.zoom = 30; this.goal = { look: V(), eye: V() }; this.mode = 'follow'; this.focusAt = V(0, 0, 0); this.pan = null; this.snap = true;
    this.input(); new ResizeObserver(() => this.size()).observe(host); this.size();
    r.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; }); r.domElement.addEventListener('webglcontextrestored', () => { this.lost = false; r.shadowMap.needsUpdate = true; this.wake(); });
    this.last = 0; this.idleAt = 0; this.until = 0; this.loop = this.loop.bind(this); requestAnimationFrame(this.loop); this.wake();
  }
  solid(geo, mat = this.mat) { const g = new THREE.Group(), m = new THREE.Mesh(geo, mat), l = new THREE.Mesh(geo, this.ink); m.castShadow = true; m.receiveShadow = true; g.add(m, l); g.userData = { m, l }; return g; }
  xy(i, dx = 0, dz = 0) { const [x, z] = W(NODES[i]); return V(x + dx, .5, z + dz); }
  place(o, p, ry) { o.position.copy(p); if (ry !== undefined) o.rotation.y = ry; }
  addBlob(g, w, d) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), this.blob); m.rotation.x = -Math.PI / 2; m.position.y = .04; m.renderOrder = 1; g.add(m); g.userData.blob = m; }
  size() { const w = this.host.clientWidth, h = this.host.clientHeight; if (!w || !h) return; this.r.setSize(w, h); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.wake(); }
  // ---- マスの絵 ----
  makeTiles() {
    const c = this.tc = document.createElement('canvas'); c.width = c.height = this.light ? 1024 : 2048; this.tx = c.getContext('2d'); this.tt = new THREE.CanvasTexture(c); this.tt.colorSpace = THREE.SRGBColorSpace; this.tt.anisotropy = 8;
    const p = [], uv = [], ix = [], b = new Batch(), s = H - .14; NODES.forEach((n, i) => { const [x, z] = W(n), k = p.length / 3, u = (i % GN) / GN + .0008, v = 1 - Math.floor(i / GN) / GN - .0008, d = 1 / GN - .0016; b.box('#fff8e0', x, 0, z, 2 * H, .5, 2 * H); p.push(x - s, .515, z - s, x + s, .515, z - s, x + s, .515, z + s, x - s, .515, z + s); uv.push(u, v, u + d, v, u + d, v - d, u, v - d); ix.push(k, k + 2, k + 1, k, k + 3, k + 2); });
    this.tb = this.solid(b.geo()); this.tb.userData.m.castShadow = false; this.s.add(this.tb);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(ix);
    const m = new THREE.Mesh(g, toon({ vertexColors: false, map: this.tt, emissive: '#ffffff', emissiveMap: this.tt, emissiveIntensity: .1 })); m.receiveShadow = true; this.s.add(m); this.tk = [];
  }
  drawTile(i, own, fee, boost) {
    const n = NODES[i], key = [own, fee, boost].join(); if (this.tk[i] === key) return; this.tk[i] = key;
    const x = this.tx, S = this.tc.width / GN, a = AREAS[n.area], col = own >= 0 ? COLORS[own] : '#fff8e0';
    { const A = this.tb.userData.m.geometry.attributes.color, c = C(col); for (let k = i * 36; k < i * 36 + 36; k++) A.setXYZ(k, c.r, c.g, c.b); A.needsUpdate = true; }
    x.save(); x.translate((i % GN) * S, Math.floor(i / GN) * S); x.scale(S / 256, S / 256); x.beginPath(); x.rect(0, 0, 256, 256); x.clip(); x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = a ? a.col : { bank: '#ffdf4d', mark: '#fff0a0', card: '#ffc2d8', kabu: '#b5f2d2', cafe: '#f2d7b4', fair: '#ffd59a', depot: '#ffb0a5' }[n.t]; x.fillRect(0, 0, 256, 256);
    if (a) {
      x.fillStyle = col; x.fillRect(0, 158, 256, 98); x.fillStyle = INK; x.fillRect(0, 154, 256, 7); const t = String(own >= 0 ? fee : n.price), sz = boost ? 74 : t.length > 3 ? 80 : 94, cx = boost ? 126 : 152, mw = boost ? 130 : 196;
      x.font = `900 ${sz}px ${POP}`; x.lineJoin = 'round'; if (own >= 0) { x.strokeStyle = INK; x.lineWidth = 16; x.strokeText(t, cx, 211, mw); } x.fillStyle = own >= 0 ? '#ffffff' : INK; x.fillText(t, cx, 211, mw);
      if (boost) { x.font = `900 48px ${POP}`; x.lineWidth = 12; x.strokeStyle = INK; x.strokeText('×2', 222, 214); x.fillStyle = '#ffe02e'; x.fillText('×2', 222, 214); }
    } else { x.fillStyle = INK; x.font = `900 62px ${POP}`; x.fillText({ bank: '銀行', mark: 'しるし', card: 'おたより', kabu: '株', cafe: '喫茶', fair: '古本市', depot: '営業所' }[n.t], 128, 208, 244); if (n.t === 'mark') { x.font = `96px ${FONT}`; x.fillText(n.icon, 62, 78); } }
    x.restore(); this.tt.needsUpdate = true;
  }
  // ---- 看板の文字 ----
  makeSigns() {
    const c = this.sc = document.createElement('canvas'); c.width = 1024; c.height = 84 * Math.ceil((SHOPS.length + 1) / 3); this.sg = {}; this.drawSigns();
    this.st = new THREE.CanvasTexture(c); this.st.colorSpace = THREE.SRGBColorSpace; this.st.anisotropy = 4; this.sm = new THREE.MeshBasicMaterial({ map: this.st });
  }
  drawSigns() {
    const x = this.sc.getContext('2d'); x.textAlign = 'center'; x.textBaseline = 'middle';
    const put = (k, i, txt, bg, fg, plain) => { const X = (i % 3) * 340, Y = Math.floor(i / 3) * 84; x.fillStyle = plain ? bg : INK; x.fillRect(X, Y, 340, 84); x.fillStyle = bg; x.fillRect(X + 6, Y + 6, 328, 72); x.fillStyle = fg; let f = plain ? 66 : 54; x.font = `900 ${f}px ${POP}`; while (x.measureText(txt).width > 316) x.font = `900 ${--f}px ${POP}`; x.fillText(txt, X + 170, Y + 45); const Q = this.sc.height; this.sg[k] = [X / 1024, 1 - (Y + 84) / Q, (X + 340) / 1024, 1 - Y / Q]; };
    SHOPS.forEach((i, k) => put(i, k, NODES[i].icon + NODES[i].name, AREAS[NODES[i].area].deep, '#ffffff')); put('truck', SHOPS.length, '井と丸運送', '#e8281c', '#ffffff', 1);
  }
  refont() { this.tk = []; this.drawSigns(); this.st.needsUpdate = true; if (this.g) this.tiles(this.g); this.wake(); } // 字のファイルが読めたあとに、書き直す
  plane(k, w, h) { const [a, b, c, d] = this.sg[k], g = new THREE.PlaneGeometry(w, h); g.attributes.uv.array.set([a, d, c, d, a, b, c, b]); return new THREE.Mesh(g, this.sm); }
  truckText(t) { for (const s of [1, -1]) { const m = this.plane('truck', 2.16, .74); m.position.set(-.58, 1.45, s * .86); if (s < 0) m.rotation.y = Math.PI; t.add(m); } const k = this.plane('truck', 1.4, .5); k.position.set(-1.78, 1.5, 0); k.rotation.y = -Math.PI / 2; t.add(k); }
  makeDice() {
    const c = document.createElement('canvas'); c.width = 768; c.height = 128; const x = c.getContext('2d'), D = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, 1], [-1, 1], [1, -1]], 5: [[-1, -1], [1, 1], [-1, 1], [1, -1], [0, 0]], 6: [[-1, -1], [1, 1], [-1, 1], [1, -1], [-1, 0], [1, 0]] };
    for (let n = 1; n <= 6; n++) { const X = (n - 1) * 128; x.fillStyle = INK; x.fillRect(X, 0, 128, 128); x.fillStyle = '#ffffff'; x.fillRect(X + 4, 4, 120, 120); x.fillStyle = n === 1 ? '#ef2f22' : INK; for (const [a, b] of D[n]) { x.beginPath(); x.arc(X + 64 + a * 32, 64 + b * 32, n === 1 ? 25 : 14, 0, 7); x.fill(); } }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const g = new THREE.BoxGeometry(1, 1, 1), uv = g.attributes.uv; [3, 4, 1, 6, 2, 5].forEach((n, f) => { for (let i = 0; i < 4; i++) uv.setX(f * 4 + i, (uv.getX(f * 4 + i) + n - 1) / 6); });
    this.dice = new THREE.Group(); this.dice.add(new THREE.Mesh(g, toon({ vertexColors: false, map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: .25 })), new THREE.Mesh(new THREE.BoxGeometry(1.08, 1.08, 1.08), new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide }))); this.dice.visible = false; this.cam.add(this.dice);
    const H = Math.PI / 2; this.dr = { 2: [0, 0, 0], 5: [0, Math.PI, 0], 1: [H, 0, 0], 6: [-H, 0, 0], 3: [0, -H, 0], 4: [0, H, 0] }; // 目 → カメラに向ける回転
  }
  // ---- 状態を写す ----
  setShop(i, own, lv, grow) {
    const key = own + ',' + lv, o = this.shops[i]; if (o?.key === key) return o; if (o) { this.s.remove(o.g); o.g.userData.m.geometry.dispose(); this.props.splice(this.props.indexOf(o), 1); }
    const n = NODES[i], [x, z] = W(n), geo = shopGeo(n, own < 0 ? 0 : lv, own < 0 ? '#999' : COLORS[own]), g = this.solid(geo); g.position.set(x, .5, z - 1.05);
    const sg = this.plane(i, own < 0 ? 3 : 3.7, own < 0 ? .7 : .9); sg.position.set(0, own < 0 ? 2.1 : 2.3, own < 0 ? 1.82 : lv === 1 ? 2.1 : 1.72); sg.rotation.x = -.3; g.add(sg); this.s.add(g); this.r.shadowMap.needsUpdate = true;
    const q = this.shops[i] = { key, g, sg, x, z: z - 1.05, top: (geo.userData.top || 2.4) * .95 + 2, k: o?.k ?? 1, sx: 1, sy: 1, base: [1.12, own < 0 ? .8 : .95, .9] }; this.props.push(q); this.shape(q); if (grow) this.tween(620, t => { q.sx = .75 + .25 * back(t); q.sy = Math.max(.05, back(t)); this.shape(q); }); return q;
  }
  shape(o) { o.g.scale.set(o.base[0] * o.sx, o.base[1] * o.sy * o.k, o.base[2] * o.sx); if (o.sg && o.k <= .45) o.sg.visible = false; }
  geoOf(kind, col, ex, base = true) { const k = [kind, col, ex, base].join(); return this.geos[k] = this.geos[k] || pieceGeo(kind, COLORS[col], ex, base); }
  makePiece(kind, col, base = true) { const o = new THREE.Group(), b = this.solid(this.geoOf(kind, col, FACE, base)); b.userData.m.castShadow = b.userData.m.receiveShadow = false; o.add(b); this.addBlob(o, 2.6, 2.6); return o; }
  sync(s) {
    const g = s.g; if (!g) return; this.g = g; this.noGuest();
    s.seats.forEach((t, k) => { const key = t.piece + t.color; if (this.P[k]?.key === key) return; if (this.P[k]) this.s.remove(this.P[k].o); const o = this.makePiece(t.piece, t.color); o.scale.setScalar(this.ps); this.s.add(o); this.P[k] = { key, o, n: -1, kind: t.piece, col: t.color }; });
    while (this.P.length > s.seats.length) this.s.remove(this.P.pop().o);
    this.colors = s.seats.map(t => t.color); this.P.forEach((_, k) => this.face(k));
    for (const i of SHOPS) { const w = g.own[i]; this.setShop(i, w ? this.colors[w.o] : -1, w?.lv || 0); }
    this.tiles(g); g.P.forEach((q, k) => this.P[k].n = q.pos); this.cur = g.cur; this.stack(); this.truckN = g.truck.at; this.place(this.truck, this.truckSpot(g.truck.at)); this.focus(g.cur); this.wake();
  }
  tiles(g) { NODES.forEach((n, i) => { const w = g.own[i]; this.drawTile(i, w ? this.colors[w.o] : -1, w ? feeOf(g, i) : 0, w?.b > 0); }); }
  face(k, ex = FACE) { const p = this.P[k]; if (!p || p.ex === ex) return; p.ex = ex; const q = this.geoOf(p.kind, p.col, ex), u = p.o.children[0].userData; u.m.geometry = u.l.geometry = q; this.wake(); }
  truckSpot(i) { return this.xy(i, 3.2, 2.9); }
  // 同じマスのコマをずらして並べる（値段のまん中はあける）
  stack() { const by = {}; this.P.forEach((p, k) => (by[p.n] = by[p.n] || []).push(k)); for (const n in by) { const L = by[n].sort((a, b) => (b === this.cur) - (a === this.cur)), O = [HOME, [2.5, 2.1], [-2.9, -1.3], [2.9, -1.3]]; L.forEach((k, j) => { this.P[k].o.position.copy(this.xy(+n, ...O[j])); this.P[k].o.rotation.y = j % 2 ? -.4 : -.12; }); } }
  focus(k, now) { const p = this.P[k]; if (!p) return; this.cur = k; this.focusAt.copy(p.o.position); if (now) this.snap = true; this.wake(); }
  clampLook(v) { return V(Math.max(-BX, Math.min(BX, v.x)), 0, Math.max(-BZ - 1, Math.min(BZ + 2, v.z))); }
  setMode(m) { if (this.mode !== m) { this.mode = m; this.pan = null; this.pz = 0; } this.wake(1100); }
  // お店の人：持ち主と同じコマが、店先に出てくる
  guest(k, n) { this.noGuest(); const p = this.P[k]; if (!p) return; const o = this.makePiece(p.kind, p.col, false), b = o.children[0].userData; b.m.geometry = b.l.geometry = this.geoOf(p.kind, p.col, 'joy', false); o.position.copy(this.xy(n, 2.6, 1.5)); o.rotation.y = -.45; this.s.add(o); this.gu = { o, kind: p.kind }; this.tween(260, t => o.scale.setScalar(Math.max(.01, this.ps * .84 * back(t)))); return this.gu; }
  noGuest() { if (this.gu) { this.s.remove(this.gu.o); this.gu = null; this.wake(); } }
  // ---- 動き ----
  wake(ms = 400) { this.until = Math.max(this.until, performance.now() + ms); }
  tween(ms, fn) { ms /= this.speed; return new Promise(r => { if (document.hidden || ms < 20) { fn(1); return r(); } const o = { t0: performance.now(), ms, fn, r }; this.tw.push(o); this.wake(ms + 250); setTimeout(() => { const k = this.tw.indexOf(o); if (k >= 0) { this.tw.splice(k, 1); fn(1); r(); } }, ms + 300); }); }
  wait(ms) { return new Promise(r => setTimeout(r, ms / this.speed)); }
  aim() { // カメラの位置をきめる：follow＝低くコマのそば／plan＝少し上から／map＝街ぜんぶ
    const w = this.host.clientWidth, h = this.host.clientHeight, a = w / h, f = this.clampLook(this.pan || this.focusAt), L = this.goal.look, E = this.goal.eye, m = this.pan ? 'plan' : this.mode, side = m === 'follow' ? this.side * .8 : this.side;
    if (m === 'follow') { const k = this.pz ? this.pz / 17 : a < 1.7 ? 1.14 : 1.04; L.set(f.x + 2.7, 3.3, f.z - 4.4); E.set(f.x - 4 * k, 3 + 5.2 * k, f.z + 13.2 * k); }
    else if (m === 'plan') { const d = this.pz || 37; L.set(f.x + (this.pan ? 0 : 1.5), 0, f.z - (this.pan ? 0 : 1)); E.set(L.x, Math.sin(.98) * d, L.z + Math.cos(.98) * d); }
    else { const d = this.pz || Math.max((2 * BZ + 10) / (2 * TAN * (h - 62) / h), (2 * BX + 8.5) / (2 * TAN * a * (w - this.side - 20) / w)) * 1.05; L.set(0, 0, .6); E.set(0, Math.sin(1.2) * d, .6 + Math.cos(1.2) * d); }
    return [m, side, m === 'map' ? 18 : m === 'plan' ? 14 : 26];
  }
  loop(now) {
    requestAnimationFrame(this.loop); if (document.hidden || this.lost || this.off) return;
    const busy = now < this.until || this.tw.length || this.ups.length; // 何も動いていないときは、ゆっくり描く（電池のため）
    if (!busy && (this.light ? now - this.idleAt < 1000 : now - this.idleAt < 66)) return; if (this.light && busy && now - this.last < 30) return;
    const dt = Math.min(.1, (now - this.last) / 1000); this.idleAt = now;
    if (busy && this.last && !this.light) { this.ft = (this.ft || 16) * .95 + Math.min(200, now - this.last) * .05; if (this.ft > 42 && this.pr > 1 && now - (this.prAt || 0) > 3000) { this.prAt = now; this.pr = Math.max(1, this.pr - .5); this.r.setPixelRatio(this.pr); this.ft = 20; } }
    this.last = now;
    for (const o of this.tw.slice()) { const t = Math.min(1, (now - o.t0) / o.ms); o.fn(t); if (t >= 1) { const k = this.tw.indexOf(o); if (k >= 0) this.tw.splice(k, 1); o.r(); } }
    for (const u of this.ups.slice()) if (u(dt) === false) this.ups.splice(this.ups.indexOf(u), 1);
    const [m, side, up] = this.aim(), k = this.snap ? 1 : 1 - Math.exp(-dt * 4.6 * Math.max(1, this.speed * .8)); this.snap = false;
    this.look.lerp(this.goal.look, k); this.eye.lerp(this.goal.eye, k); this.sideNow += (side - this.sideNow) * k; this.upNow = (this.upNow || 0) + (up - (this.upNow || 0)) * k; this.zoom = this.eye.distanceTo(this.look); this.uw.value = Math.max(.045, Math.min(.16, this.zoom * (this.light ? .002 : .0027)));
    if (this.look.distanceTo(this.goal.look) > .03 || this.eye.distanceTo(this.goal.eye) > .05) this.wake(200);
    this.cam.position.copy(this.eye); this.cam.lookAt(this.look); const w = this.host.clientWidth, h = this.host.clientHeight; this.cam.setViewOffset(w, h, this.sideNow / 2, this.upNow, w, h); this.cam.updateMatrixWorld();
    // カメラとコマのあいだの建物は、ぺたんこにして見えるようにする
    const E = this.goal.eye, F = this.pan ? this.goal.look : this.focusAt; let moved = false;
    for (const o of this.props) { let g = m === 'map' ? .5 : m === 'plan' && (!o.sg || this.arrows.children.length && Math.hypot(o.x - F.x, o.z - F.z) < 5) ? .25 : 1; if (m !== 'map' && g === 1) { const t = (o.z - F.z) / (E.z - F.z); if (t > .1 && t < 1.25) { const lx = F.x + (E.x - F.x) * t, ly = 1 + (E.y - 1) * t; if (Math.abs(o.x - lx) < 4.6 + t * (m === 'follow' ? 7 : 2) && o.top > ly - 1.5) g = Math.max(.07, Math.min(1, (ly - 2) / o.top)); } } if (Math.abs(o.k - g) > .01) { o.k += (g - o.k) * Math.min(1, k * 2.2); this.shape(o); moved = true; } }
    // 遠くの建物は、線と看板をはぶいて軽くする
    if (!this.lodAt || now - this.lodAt > 250) { this.lodAt = now; const far = this.light ? 36 : m === 'map' ? 1e9 : 72; for (const o of this.props) { const d = Math.hypot(o.x - this.eye.x, o.z - this.eye.z, this.eye.y); o.g.userData.l.visible = d < far; if (o.sg) o.sg.visible = o.k > .45 && d < (this.light ? 40 : 66); } }
    if (moved) { this.wake(150); if (this.r.shadowMap.enabled) this.r.shadowMap.needsUpdate = true; }
    const ps = m === 'follow' ? 1.85 : m === 'plan' ? 1.2 : 1.45; if (Math.abs(this.ps - ps) > .01) { this.ps += (ps - this.ps) * k; this.wake(150); } this.truck.scale.setScalar(this.ps * .62);
    const p = this.P[this.cur]; this.P.forEach((q, i) => { q.o.scale.setScalar(this.ps); q.o.children[0].position.y = i === this.cur && !q.busy && !this.light ? Math.abs(Math.sin(now / 420)) * .14 : 0; });
    this.arrows.children.forEach(o => { o.position.y = 3.2 + Math.sin(now / 220) * .3; }); if (this.arrows.children.length || this.ring.visible) { this.ring.scale.setScalar(1 + Math.sin(now / 200) * .04); if (!this.light) this.wake(60); }
    this.r.render(this.s, this.cam); this.frames = (this.frames || 0) + 1; this.onFrame?.();
  }
  screen(v) { const p = v.clone().project(this.cam); return [(p.x + 1) / 2 * this.host.clientWidth, (1 - p.y) / 2 * this.host.clientHeight]; }
  // ふき出しのしっぽを向ける先：頭のてっぺんと、頭のまん中・大きさ（画面の位置）
  headOf(o, kind) { const s = o.scale.x, p = o.position, c = this.screen(V(p.x, p.y + 1.85 * s, p.z)), e = this.screen(V(p.x, p.y + (kind === 'rabbit' ? 3.2 : 2.6) * s, p.z)), r = this.screen(V(p.x + .78 * s, p.y + 1.85 * s, p.z)); return { c, top: e, r: Math.abs(r[0] - c[0]) }; }
  async roll(n, show) {
    const d = this.dice, h = TAN * 10, [a, b, c] = this.dr[n], A = a + Math.PI * 4, B = b - Math.PI * 4; d.visible = true; d.scale.setScalar(h * .42); const tx = h * this.cam.aspect * .2;
    await this.tween(950, t => { const e = out(t), bo = Math.abs(Math.cos(t * Math.PI * 2.5)) * (1 - t) ** 1.4; d.rotation.set(a + (A - a) * (1 - e) + .2, b + (B - b) * (1 - e) - .22, c + (1 - e) * 6); d.position.set(tx + h * this.cam.aspect * .6 * (1 - e), h * (.2 + bo * .5), -10); });
    show?.(n); await this.wait(620); await this.tween(160, t => d.scale.setScalar(Math.max(.01, h * .42 * (1 - t)))); d.visible = false;
  }
  async walk(k, path, left, onStep) {
    const p = this.P[k]; p.busy = true;
    for (let i = 0; i < path.length; i++) {
      const a = p.o.position.clone(), b = this.xy(path[i], ...HOME), r = Math.atan2(b.x - a.x, b.z - a.z), r0 = p.o.rotation.y; let dr = r - r0; dr = Math.atan2(Math.sin(dr), Math.cos(dr));
      await this.tween(330 * Math.min(1.7, Math.max(1, a.distanceTo(b) / U)), t => { p.o.position.lerpVectors(a, b, ease(t)); const y = Math.sin(t * Math.PI) * 1.5; p.o.position.y = .5 + y; p.o.rotation.y = r0 + dr * .8 * Math.min(1, t * 2.2); p.o.userData.blob.position.y = .04 - y / this.ps; this.focusAt.copy(p.o.position); });
      p.n = path[i]; onStep?.(left + path.length - 1 - i);
    }
    if (!left) { const r0 = p.o.rotation.y; await this.tween(160, t => p.o.rotation.y = r0 * (1 - t) - .12 * t); } p.busy = false;
  }
  async jump(k, n, ride) {
    const p = this.P[k], a = p.o.position.clone(), b = this.xy(n, ...HOME); p.busy = true; const d = a.distanceTo(b), ms = 500 + d * 28;
    if (ride) { const t0 = this.truck.position.clone(); this.truck.rotation.y = Math.atan2(-(b.z - a.z), b.x - a.x); await this.tween(ms * 1.3, t => { const e = ease(t); this.truck.position.lerpVectors(t0, this.truckSpot(n), e); this.truck.position.y = .5 + Math.sin(t * Math.PI) * 5; p.o.position.copy(this.truck.position).add(V(-.4, 2.1 * this.truck.scale.x, 0)); this.focusAt.copy(p.o.position).setY(0); }); this.truckN = n; const c = p.o.position.clone(); await this.tween(250, t => p.o.position.lerpVectors(c, b, t)); }
    else await this.tween(ms, t => { p.o.position.lerpVectors(a, b, ease(t)); p.o.position.y = .5 + Math.sin(t * Math.PI) * 4; this.focusAt.copy(p.o.position).setY(0); });
    p.o.position.copy(b); p.n = n; p.busy = false; this.stack();
  }
  async drive(path, follow) { for (const n of path) { const a = this.truck.position.clone(), b = this.truckSpot(n), r = Math.atan2(-(b.z - a.z), b.x - a.x), r0 = this.truck.rotation.y; let d = Math.atan2(Math.sin(r - r0), Math.cos(r - r0)); await this.tween((follow ? 260 : 190) * Math.min(1.7, Math.max(1, a.distanceTo(b) / U)), t => { this.truck.position.lerpVectors(a, b, t); this.truck.position.y = .5 + Math.abs(Math.sin(t * 9)) * .1; this.truck.rotation.y = r0 + d * Math.min(1, t * 3); if (follow) this.focusAt.copy(this.truck.position); }); this.truckN = n; } this.truck.rotation.y = 0; }
  fireworks(i, col, n = 5) {
    if (this.light) n = 2; const [x, z] = i === undefined ? [0, 0] : W(NODES[i]), N = 90;
    for (let k = 0; k < n; k++) setTimeout(() => {
      const g = new THREE.BufferGeometry(), p = new Float32Array(N * 3), v = [], o = V(x + (Math.random() - .5) * 14, 9 + Math.random() * 4, z - 4 + (Math.random() - .5) * 6); for (let j = 0; j < N; j++) { o.toArray(p, j * 3); v.push(V().randomDirection().multiplyScalar(5 + Math.random() * 3)); }
      g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const m = new THREE.Points(g, new THREE.PointsMaterial({ color: k % 2 ? '#ffe02e' : col, size: .6, transparent: true, depthWrite: false })); this.s.add(m); let t = 0;
      this.ups.push(dt => { t += dt; for (let j = 0; j < N; j++) { v[j].y -= 4 * dt; p[j * 3] += v[j].x * dt; p[j * 3 + 1] += v[j].y * dt; p[j * 3 + 2] += v[j].z * dt; } g.attributes.position.needsUpdate = true; m.material.opacity = Math.max(0, 1 - t / 1.5); if (t > 1.5) { this.s.remove(m); g.dispose(); m.material.dispose(); return false; } }); this.wake(1800);
    }, k * 260 / this.speed);
  }
  // 行ける方向の矢印・えらぶマスの輪
  ways(from, L) {
    this.arrows.clear(); if (!L) return this.wake(); this.ag = this.ag || (() => { const s = new THREE.Shape(); [[0, 1.7], [1.4, .1], [.55, .1], [.55, -1.3], [-.55, -1.3], [-.55, .1], [-1.4, .1]].forEach((p, i) => i ? s.lineTo(...p) : s.moveTo(...p)); const g = new THREE.ExtrudeGeometry(s, { depth: .4, bevelEnabled: false }); g.rotateX(-Math.PI / 2); return onOf(g.index ? g.toNonIndexed() : g); })();
    this.am = this.am || new THREE.MeshBasicMaterial({ color: '#ffe02e' }); this.al = this.al || inkMat({ value: .17 }); const [x, z] = W(NODES[from]);
    for (const n of L) { const [a, b] = W(NODES[n]), o = new THREE.Group(); o.add(new THREE.Mesh(this.ag, this.am), new THREE.Mesh(this.ag, this.al)); o.position.set(x + (a - x) * .56, 2.6, z + (b - z) * .56); o.rotation.y = Math.atan2(-(a - x), -(b - z)); o.scale.setScalar(1.15); this.arrows.add(o); } this.wake();
  }
  mark(i) { this.ring.visible = i !== null && i !== undefined; if (this.ring.visible) this.ring.position.copy(this.xy(i)).setY(.7); this.wake(); }
  // ---- コマの似顔絵（マンガの場面・持ち金の帯・ふき出しの横に使う） ----
  portrait(kind, col, ex = FACE, type = 'body') {
    const key = [kind, col, ex, type].join(); this.pics = this.pics || {}; if (this.pics[key]) return this.pics[key];
    const S = type === 'face' ? [144, 144] : type === 'truck' ? [760, 480] : type === 'shop' ? [680, 560] : [480, 560], r = this.r, s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, S[0] / S[1], .5, 60);
    s.add(new THREE.HemisphereLight('#ffffff', '#d8c8ff', 1.7)); const sun = new THREE.DirectionalLight('#ffffff', 2.4); sun.position.set(-4, 9, 8); s.add(sun); this.pm = this.pm || [toon(), inkMat({ value: .042 }), inkMat({ value: .075 })];
    const g = type === 'truck' ? truckGeo('#e8281c') : type === 'shop' ? shopGeo(NODES[kind], ex, COLORS[col]) : pieceGeo(kind, COLORS[col], ex), o = new THREE.Group(); o.add(new THREE.Mesh(g, this.pm[0]), new THREE.Mesh(g, this.pm[type === 'face' ? 2 : 1])); if (type === 'truck') this.truckText(o); s.add(o);
    const rab = kind === 'rabbit'; if (type === 'shop') { o.rotation.y = -.3; const k = 3.1 + ex * .75; cam.position.set(0, k * .5 + 2, Math.max(12.5, k * 2.9)); cam.lookAt(0, k * .46, 0); } else if (type === 'truck') { o.rotation.y = -.45; cam.position.set(0, 1.9, 7.2); cam.lookAt(0, 1.12, 0); } else if (type === 'face') { o.rotation.y = .1; const y = kind === 'truck' ? 1.15 : rab ? 2.42 : 2; cam.position.set(0, y + .15, rab ? 6.1 : 4.5); cam.lookAt(0, y, 0); } else { o.rotation.y = .28; const y = rab ? 1.85 : 1.48; cam.position.set(0, y + .7, rab ? 8.6 : 7); cam.lookAt(0, y, 0); }
    const t = new THREE.WebGLRenderTarget(S[0], S[1], { samples: 4 }), bg = new THREE.Color(); r.getClearColor(bg); const al = r.getClearAlpha(), sh = r.shadowMap.enabled, buf = new Uint8Array(S[0] * S[1] * 4);
    r.setClearColor(0, 0); r.setRenderTarget(t); r.clear(); r.render(s, cam); r.readRenderTargetPixels(t, 0, 0, S[0], S[1], buf); r.setRenderTarget(null); r.setClearColor(bg, al); t.dispose(); g.dispose(); this.wake();
    const lut = this.lut = this.lut || Uint8Array.from({ length: 256 }, (_, i) => { const v = i / 255; return Math.round(255 * (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055)); }), c = document.createElement('canvas'); c.width = S[0]; c.height = S[1]; const x = c.getContext('2d'), im = x.createImageData(S[0], S[1]);
    let any = 0; for (let y = 0; y < S[1]; y++) for (let i = 0; i < S[0]; i++) { const q = ((S[1] - 1 - y) * S[0] + i) * 4, w = (y * S[0] + i) * 4, A = buf[q + 3]; if (!A) continue; any++; for (let k = 0; k < 3; k++) im.data[w + k] = lut[Math.min(255, Math.round(buf[q + k] * 255 / A))]; im.data[w + 3] = A; }
    if (!any) return ''; x.putImageData(im, 0, 0); const bin = atob(c.toDataURL('image/png').split(',')[1]), u = new Uint8Array(bin.length); for (let i = 0; i < u.length; i++) u[i] = bin.charCodeAt(i); return this.pics[key] = URL.createObjectURL(new Blob([u], { type: 'image/png' }));
  }
  // ---- 指の操作（なぞる：見わたす／2本指：大きさ／タップ：マスを見る） ----
  input() {
    const el = this.r.domElement, pt = new Map(); let st = null; el.style.touchAction = 'none'; const at = e => this.toLocal ? this.toLocal(e.clientX, e.clientY, this.host) : [e.offsetX, e.offsetY];
    el.addEventListener('pointerdown', e => { pt.set(e.pointerId, at(e)); try { el.setPointerCapture(e.pointerId); } catch (x) {} const P = [...pt.values()]; st = { p: P[0], look: this.pan ? this.pan.clone() : this.mode === 'map' ? V(0, 0, 0) : this.clampLook(this.look), moved: pt.size > 1, z: this.zoom, d: P[1] ? Math.hypot(P[0][0] - P[1][0], P[0][1] - P[1][1]) : 0 }; });
    el.addEventListener('pointermove', e => { if (!pt.has(e.pointerId) || !st) return; pt.set(e.pointerId, at(e)); const P = [...pt.values()]; if (P.length > 1 && st.d) { this.pz = Math.max(13, Math.min(110, st.z * st.d / Math.hypot(P[0][0] - P[1][0], P[0][1] - P[1][1]))); this.wake(); return; } const dx = P[0][0] - st.p[0], dy = P[0][1] - st.p[1]; if (!st.moved && Math.hypot(dx, dy) < 9) return; st.moved = true; const k = 2 * TAN * (this.pz || 37) / this.host.clientHeight; this.pan = V(Math.max(-BX - 1, Math.min(BX + 1, st.look.x - dx * k)), 0, Math.max(-BZ - 2, Math.min(BZ + 2, st.look.z - dy * k * 1.2))); this.wake(700); this.onPan?.(); });
    const up = e => { if (!pt.has(e.pointerId)) return; pt.delete(e.pointerId); if (st && !st.moved && e.type === 'pointerup') { const i = this.pick(...at(e)); if (i !== null) this.onPick?.(i); } if (!pt.size) st = null; else st = { p: [...pt.values()][0], look: (this.pan || this.look).clone(), moved: true, z: this.zoom, d: 0 }; };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  }
  unpan() { this.pan = null; this.pz = 0; this.wake(900); }
  pick(x, y) { // 建物を押したら、そのマス。地面なら、いちばん近いマス
    const r = new THREE.Raycaster(), h = V(); this.cam.updateMatrixWorld(); r.setFromCamera(new THREE.Vector2(x / this.host.clientWidth * 2 - 1, 1 - y / this.host.clientHeight * 2), this.cam); let b = null, d = 1e9;
    for (const i of SHOPS) { const o = this.shops[i]; if (!o || o.k < .3) continue; const t = (o.top - 2) * o.k + .5, q = r.ray.intersectBox(new THREE.Box3(V(o.x - 2.2, .5, o.z - 1.4), V(o.x + 2.2, t, o.z + 1.4)), V()); if (q && q.distanceTo(r.ray.origin) < d) { d = q.distanceTo(r.ray.origin); b = i; } }
    if (!r.ray.intersectPlane(new THREE.Plane(V(0, 1, 0), -.5), h)) return b; let c = null, e = 3.4; for (const n of NODES) { const [X, Z] = W(n), k = Math.max(Math.abs(h.x - X), Math.abs(h.z - Z)); if (k < e) { e = k; c = n.i; } } return b !== null && d < h.distanceTo(r.ray.origin) ? b : c ?? b;
  }
}
