// コンピューターの相手。置ける場所を全部ためして、いちばんよい所へ動かす
import { W, H, BOMB, hits, turned, put, resolveAll, fullRows } from './rules.js';
const LV = [
  { wait: 620, step: 210, noise: 60, look: 0 }, { wait: 380, step: 130, noise: 14, look: 0 },
  { wait: 180, step: 75, noise: 2, look: 4 }, { wait: 60, step: 38, noise: 0, look: 6 },
];
function grade(b) {
  let holes = 0, rough = 0, sum = 0, top = 0, prev = -1, bombs = 0;
  for (let x = 0; x < W; x++) {
    let h = 0; for (let y = 0; y < H; y++) { const v = b[y * W + x]; if (v) { if (!h) h = H - y; if (v >= BOMB) bombs++; } else if (h) holes++; }
    sum += h; top = Math.max(top, h); if (prev >= 0) rough += Math.abs(h - prev); prev = h;
  }
  return -holes * 26 - rough * 4 - sum * 2.2 - Math.max(0, top - 9) ** 2 * 5 + fullRows(b).length * 16 + Math.min(bombs, 8) * 3;
}
export function places(b, p0) {
  const r = []; let p = p0; const seen = new Set();
  for (let t = 0; t < 4; t++) {
    for (let x = -2; x < W; x++) {
      const q = { ...p, x }; for (let i = 0; i < 3 && hits(b, q); i++) q.y--; if (hits(b, q)) continue;
      while (!hits(b, q, 0, 1)) q.y++;
      const key = q.cells.map(c => [c[0] + q.x, c[1] + q.y, c[2]].join()).sort().join(';'); if (seen.has(key)) continue; seen.add(key);
      const nb = b.slice(), over = put(nb, q), res = resolveAll(nb);
      r.push({ t, x, b: nb, s: grade(nb) + res.cells * 2.5 + res.chain * 14 + (res.rows - 1) * 22 * (res.rows > 0) + res.big * 40 + res.made * 30 - (over && !res.cells ? 1e5 : 0) });
    }
    p = turned(p);
  }
  return r.sort((a, c) => c.s - a.s);
}
export function best(g, lv, rand = Math.random) {
  const c = LV[lv], l = places(g.b, g.p); if (!l.length) return null;
  if (c.look) { // 次の1つまで先読み
    const d = g.q[0], q = nextPiece(d); for (const o of l.slice(0, c.look)) { const k = places(o.b, q)[0]; o.s = o.s * .3 + (k ? k.s : -1e6); } const head = l.splice(0, c.look).sort((a, b) => b.s - a.s); return head[0];
  }
  for (const o of l) o.s += rand() * c.noise; return l.sort((a, b) => b.s - a.s)[0];
}
import { SHAPES, startY } from './rules.js';
const nextPiece = d => { const s = SHAPES[d.s]; return { n: s.n, c: s.c, cells: s.cells.map(([x, y], i) => [x, y, i === d.k ? 1 : 0]), x: Math.floor((W - s.n) / 2), y: startY(s) }; };
// dtごとに呼ぶ。操作を1つずつ do(a) で出す
export function bot(lv) {
  const c = LV[lv]; let id = -1, tm = 0, plan = null, turns = 0;
  return (g, dt, act) => {
    if (g.phase !== 'play') return;
    if (id !== g.pieces) { id = g.pieces; plan = best(g, lv); turns = 0; tm = c.wait; }
    tm -= dt; if (tm > 0 || !plan) return; tm = c.step;
    if (turns < plan.t) { turns++; if (!act('T')) turns = 9; return; }
    if (g.p.x !== plan.x) { const x = g.p.x; act(plan.x < x ? 'L' : 'R'); if (g.p.x === x) { act('H'); } return; }
    act('H');
  };
}
