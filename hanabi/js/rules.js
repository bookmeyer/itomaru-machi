// ルール本体。画面・通信に依存しない。状態 g はそのままJSONにできる。
// 盤面は横9×縦21（上3段は見えない控え）。マスの中身：0=空き 1〜6=ブロック 7=おじゃま 8=爆弾 9〜12=大きな爆弾の左上・右上・左下・右下
export const W = 9, H = 21, HID = 3;
export const JUNK = 7, BOMB = 8, BIG = 9;
// そろっている列の数 → 爆風の届くマス数 [左右, 上下]
export const POWER = [[0, 0], [2, 1], [3, 1], [4, 2], [4, 3], [8, 4], [8, 6]];
export const BIG_POWER = [3, 3];
export const powerOf = n => POWER[Math.min(n, POWER.length - 1)];

// 形：n=回転の箱の大きさ
const S = (n, c, ...cells) => ({ n, c, cells });
export const SHAPES = [
  S(2, 1, [0, 0], [1, 0]),
  S(3, 1, [0, 1], [1, 1], [2, 1]),
  S(2, 2, [0, 0], [0, 1], [1, 1]),
  S(2, 2, [1, 0], [0, 1], [1, 1]),
  S(2, 3, [0, 0], [1, 0], [0, 1], [1, 1]),
  S(3, 4, [1, 0], [0, 1], [1, 1], [2, 1]),
  S(3, 5, [2, 0], [0, 1], [1, 1], [2, 1]),
  S(3, 5, [0, 0], [0, 1], [1, 1], [2, 1]),
  S(3, 6, [1, 0], [2, 0], [0, 1], [1, 1]),
  S(3, 6, [0, 0], [1, 0], [1, 1], [2, 1]),
  S(4, 1, [0, 1], [1, 1], [2, 1], [3, 1]),
  S(3, 3, [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]),
];
const BOMBS_PER_BAG = 6; // 12個のうち爆弾入りの数

// 速さ（強さ）。fall=1段落ちる時間ms  take=受けるおじゃまの割合
export const LEVELS = [
  { name: 'はじめて', fall: 1000, take: .5, lock: 850 },
  { name: 'ふつう', fall: 650, take: 1, lock: 650 },
  { name: 'じょうず', fall: 400, take: 1, lock: 500 },
  { name: 'たつじん', fall: 220, take: 1, lock: 450 },
];
export const TIME = { boom: 300, settle: 200, rise: 160, lockMoves: 12 };

export function rng(o, k) {
  let t = o[k] = (o[k] + 0x6D2B79F5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const at = (x, y) => y * W + x;
const isBomb = v => v >= BOMB;
export const emptyBoard = () => Array(W * H).fill(0);

/* ---- 盤面の計算（テストしやすいよう、盤面だけを受け取る） ---- */
export function fullRows(b) {
  const r = [];
  for (let y = 0; y < H; y++) { let k = 1; for (let x = 0; x < W; x++) if (!b[at(x, y)]) { k = 0; break; } if (k) r.push(y); }
  return r;
}
// 爆弾の一覧 [{x,y,big}]。大きな爆弾は左上のマスで表す
const bombAt = (b, x, y) => { const v = b[at(x, y)]; if (v === BOMB) return { x, y, big: 0 }; if (v >= BIG) { const q = v - BIG; return { x: x - (q & 1), y: y - (q >> 1), big: 1 }; } return null; };
const addBomb = (list, o) => { if (o && !list.some(p => p.x === o.x && p.y === o.y)) list.push(o); };
export function bombsInRows(b, rows) { const l = []; for (const y of rows) for (let x = 0; x < W; x++) addBomb(l, bombAt(b, x, y)); return l; }
// 小さい爆弾が2×2に集まったら、大きな爆弾にする。できた数を返す
export function merge(b) {
  const made = [];
  for (let y = H - 2; y >= 0; y--) for (let x = 0; x < W - 1; x++)
    if (b[at(x, y)] === BOMB && b[at(x + 1, y)] === BOMB && b[at(x, y + 1)] === BOMB && b[at(x + 1, y + 1)] === BOMB) {
      b[at(x, y)] = BIG; b[at(x + 1, y)] = BIG + 1; b[at(x, y + 1)] = BIG + 2; b[at(x + 1, y + 1)] = BIG + 3; made.push({ x, y });
    }
  return made;
}
export function blastBox(o, n) {
  const p = powerOf(n), q = o.big ? [Math.max(p[0], BIG_POWER[0]), Math.max(p[1], BIG_POWER[1])] : p, e = o.big ? 1 : 0;
  return { x0: Math.max(0, o.x - q[0]), x1: Math.min(W - 1, o.x + e + q[0]), y0: Math.max(0, o.y - q[1]), y1: Math.min(H - 1, o.y + e + q[1]) };
}
// 爆弾の一団を同時に爆発させる。巻きこまれた爆弾は next に入り、次の波で爆発する（それまで消えない）
export function blast(b, wave, n) {
  const gone = [], next = [], hit = new Set();
  const own = new Set(); for (const o of wave) for (let j = 0; j <= o.big; j++) for (let i = 0; i <= o.big; i++) own.add(at(o.x + i, o.y + j));
  for (const o of wave) { const r = blastBox(o, n); for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) if (b[at(x, y)]) hit.add(at(x, y)); }
  for (const k of [...hit].sort((p, q) => p - q)) {
    const x = k % W, y = (k / W) | 0;
    if (isBomb(b[k]) && !own.has(k)) addBomb(next, bombAt(b, x, y)); else gone.push({ x, y, v: b[k] });
  }
  for (const c of gone) b[at(c.x, c.y)] = 0;
  return { gone, next };
}
// 浮いたマスを下へつめる。大きな爆弾は2列いっしょに落ちる。動いたかを返す
export function settle(b) {
  let any = false, moved = true;
  while (moved) {
    moved = false;
    for (let y = H - 2; y >= 0; y--) for (let x = 0; x < W; x++) {
      const v = b[at(x, y)];
      if (!v || v >= BIG && v !== BIG + 2) continue; // 大きな爆弾は左下のマスで代表する
      if (v === BIG + 2) {
        if (b[at(x, y + 1)] || b[at(x + 1, y + 1)]) continue;
        for (const [i, w] of [[0, 2], [1, 3]]) { b[at(x + i, y + 1)] = BIG + w; b[at(x + i, y)] = BIG + w - 2; b[at(x + i, y - 1)] = 0; }
        moved = any = true;
      } else if (!b[at(x, y + 1)]) { b[at(x, y + 1)] = v; b[at(x, y)] = 0; moved = any = true; }
    }
  }
  return any;
}
// 全部まとめて計算（コンピューターの先読み・テスト用）
export function resolveAll(b) {
  const r = { cells: 0, chain: 0, rows: 0, big: 0, made: merge(b).length };
  for (let guard = 0; guard < 60; guard++) {
    const rows = fullRows(b); let wave = bombsInRows(b, rows);
    if (!wave.length) break;
    r.rows = Math.max(r.rows, rows.length);
    while (wave.length) { const k = blast(b, wave, rows.length); r.cells += k.gone.length; r.big += wave.filter(o => o.big).length; r.chain++; wave = k.next; }
    settle(b); r.made += merge(b).length;
  }
  return r;
}
// 相手に送るおじゃまの段数。爆発が大きいほど・連鎖が続くほど多い
export function attackOf({ cells, chain, rows, big }) {
  if (!cells) return 0;
  return Math.min(9, Math.floor(cells / 15) + Math.max(0, rows - 1) + Math.floor(chain / 2) + big * 2);
}

/* ---- 1人ぶんのゲーム ---- */
export function create({ seed = 1, lv = 1, junkSeed } = {}) {
  const g = {
    b: emptyBoard(), p: null, q: [], bag: [], seed: seed | 0, js: (junkSeed ?? seed * 31 + 7) | 0, lv, t: 0, ft: 0, lt: 0, lm: 0,
    phase: 'play', tm: 0, n: 0, wave: [], run: null, inc: 0, atk: 0, half: 0, score: 0, chainMax: 0, boomed: 0, pieces: 0, ev: [],
  };
  while (g.q.length < 3) g.q.push(draw(g));
  spawn(g); return g;
}
function draw(g) {
  if (!g.bag.length) {
    const sh = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng(g, 'seed') * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const k = sh(SHAPES.map((_, i) => i < BOMBS_PER_BAG ? 1 : 0));
    g.bag = sh(SHAPES.map((_, i) => i)).map((s, i) => [s, k[i]]);
  }
  const [s, hasBomb] = g.bag.pop(), r = rng(g, 'seed');
  return { s, k: hasBomb ? Math.floor(r * SHAPES[s].cells.length) : -1 };
}
// 出た瞬間から全体が見える高さ。つかえるときだけ、上の控えの段へずらす
export const startY = sh => HID - Math.min(...sh.cells.map(c => c[1]));
function spawn(g) {
  const d = g.q.shift(), sh = SHAPES[d.s]; g.q.push(draw(g));
  g.p = { n: sh.n, c: sh.c, cells: sh.cells.map(([x, y], i) => [x, y, i === d.k ? 1 : 0]), x: Math.floor((W - sh.n) / 2), y: startY(sh) };
  g.ft = g.lt = g.lm = 0; g.phase = 'play'; g.pieces++;
  for (let i = 0; i < HID && hits(g.b, g.p); i++) g.p.y--; if (hits(g.b, g.p)) die(g);
}
function die(g) { g.phase = 'dead'; g.ev.push({ t: 'dead' }); }
export const hits = (b, p, dx = 0, dy = 0) => p.cells.some(([x, y]) => { x += p.x + dx; y += p.y + dy; return x < 0 || x >= W || y >= H || (y >= 0 && b[at(x, y)]); });
export const turned = p => ({ ...p, cells: p.cells.map(([x, y, k]) => [p.n - 1 - y, x, k]) });
export function ghostY(g) { let d = 0; while (!hits(g.b, g.p, 0, d + 1)) d++; return g.p.y + d; }
export function put(b, p) { let over = true; for (const [x, y, k] of p.cells) { const Y = y + p.y; if (Y >= 0) b[at(x + p.x, Y)] = k ? BOMB : p.c; if (Y >= HID) over = false; } return over; }

// 操作：L R=左右 T=回す D=1段下 H=一気に落とす
export function input(g, a) {
  if (g.phase !== 'play' || !g.p) return false;
  const p = g.p; let ok = false;
  if (a === 'L' || a === 'R') { const d = a === 'L' ? -1 : 1; if (!hits(g.b, p, d)) { p.x += d; ok = true; } }
  else if (a === 'T') {
    const q = turned(p);
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, -1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, -2]]) if (!hits(g.b, q, dx, dy)) { g.p = { ...q, x: p.x + dx, y: p.y + dy }; ok = true; break; }
  } else if (a === 'D') { if (!hits(g.b, p, 0, 1)) { p.y++; g.ft = 0; g.score++; return true; } return false; }
  else if (a === 'H') { const y = ghostY(g), d = y - p.y; p.y = y; g.score += d; g.ev.push({ t: 'drop', d }); lock(g); return true; }
  if (ok) { g.ev.push({ t: a === 'T' ? 'turn' : 'move' }); if (g.lt && g.lm < TIME.lockMoves) { g.lt = 0; g.lm++; } }
  return ok;
}
function lock(g) {
  const cells = g.p.cells.map(([x, y]) => [x + g.p.x, y + g.p.y]), over = put(g.b, g.p); g.p = null;
  g.ev.push({ t: 'lock', cells });
  g.run = { cells: 0, chain: 0, rows: 0, big: 0 };
  for (const m of merge(g.b)) g.ev.push({ t: 'big', ...m });
  const had = check(g);
  if (over && !had) die(g);
}
// そろった列に爆弾があれば爆発へ。なければ後始末へ
function check(g) {
  const rows = fullRows(g.b), w = bombsInRows(g.b, rows);
  if (!w.length) { finish(g); return false; }
  g.n = rows.length; g.run.rows = Math.max(g.run.rows, g.n); g.wave = w; g.phase = 'boom'; g.tm = TIME.boom * .5;
  g.ev.push({ t: 'fuse', rows, bombs: w, n: g.n }); return true;
}
function finish(g) {
  const r = g.run;
  if (r && r.cells) {
    let a = attackOf(r); g.score += r.cells * 10 * r.rows + r.chain * 100 + r.big * 300; g.boomed += r.cells; g.chainMax = Math.max(g.chainMax, r.chain);
    const c = Math.min(a, g.inc); g.inc -= c; a -= c; g.atk += a;
    g.ev.push({ t: 'done', ...r, atk: a, cut: c });
  } else if (g.inc > 0) { g.phase = 'rise'; g.tm = TIME.rise; g.run = null; return; }
  g.run = null; spawn(g);
}
export function addJunk(g, n) {
  let over = false;
  for (let i = 0; i < n; i++) {
    for (let x = 0; x < W; x++) if (g.b[x]) over = true;
    g.b.splice(0, W);
    const hole = Math.floor(rng(g, 'js') * W), bm = rng(g, 'js') < .22 ? Math.floor(rng(g, 'js') * W) : -1;
    for (let x = 0; x < W; x++) g.b.push(x === hole ? 0 : x === bm ? BOMB : JUNK);
  }
  return over;
}
// 長引くほど、受けるおじゃまが増える（1分までは等倍、そのあと20秒ごとに+35%、最大5倍）
export const heat = t => Math.min(5, 1 + Math.max(0, Math.floor((t - 40000) / 20000)) * .35);
// 相手からの攻撃を受け取る（すぐには上がらず、次に置いたときにせり上がる）
export function receive(g, n) {
  const v = n * LEVELS[g.lv].take * heat(g.t) + g.half; const k = Math.floor(v); g.half = v - k;
  if (k > 0) { g.inc += k; g.ev.push({ t: 'warn', n: k }); }
}
export const fallMs = g => Math.max(90, LEVELS[g.lv].fall * .93 ** Math.floor(g.t / 20000));
export function tick(g, dt) {
  if (g.phase === 'dead') return;
  g.t += dt;
  if (g.phase === 'play') {
    if (hits(g.b, g.p, 0, 1)) { g.lt += dt; g.ft = 0; if (g.lt >= LEVELS[g.lv].lock) lock(g); return; }
    g.ft += dt; const ms = fallMs(g);
    while (g.phase === 'play' && g.ft >= ms) { g.ft -= ms; if (hits(g.b, g.p, 0, 1)) break; g.p.y++; g.lt = 0; }
    return;
  }
  g.tm -= dt; if (g.tm > 0) return;
  if (g.phase === 'boom') {
    const k = blast(g.b, g.wave, g.n), r = g.run; r.cells += k.gone.length; r.chain++; r.big += g.wave.filter(o => o.big).length;
    g.ev.push({ t: 'boom', bombs: g.wave, n: g.n, gone: k.gone, chain: r.chain });
    g.wave = k.next; g.phase = k.next.length ? 'boom' : 'settle'; g.tm = k.next.length ? Math.max(130, TIME.boom - r.chain * 25) : TIME.boom * .8;
  } else if (g.phase === 'settle') {
    if (settle(g.b)) g.ev.push({ t: 'settle' });
    for (const m of merge(g.b)) g.ev.push({ t: 'big', ...m });
    g.phase = 'look'; g.tm = TIME.settle;
  } else if (g.phase === 'look') check(g);
  else if (g.phase === 'rise') {
    const n = Math.min(4, g.inc); g.inc -= n; const over = addJunk(g, n);
    g.ev.push({ t: 'rise', n }); if (over) return die(g);
    for (const m of merge(g.b)) g.ev.push({ t: 'big', ...m });
    spawn(g);
  }
}
// 相手に見せる用の、いまの盤面（1マス1文字）。落下中のブロックも重ねる
export function picture(g) { const b = g.b.slice(); if (g.p) put(b, g.p); return b.slice(HID * W).map(v => v.toString(16)).join(''); }
// 2人の結果。両方が上まで積もったら引き分け
export const judge = (deadA, deadB) => deadA && deadB ? 'draw' : deadA ? 'B' : deadB ? 'A' : null;
