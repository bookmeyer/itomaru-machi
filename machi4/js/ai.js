// コンピューターの考え方。状態だけから決めるので、どの端末が動かしても同じ答えになる
import { NODES, AREAS, SHOPS, inArea, dist, nearBank, ADJ } from './board.js?v=32';
import * as R from './rules.js?v=32';
const hash = (g, k) => { let h = (g.seed ^ Math.imul(g.turn + 1, 2654435761) ^ Math.imul(k + 7, 40503)) >>> 0; h ^= h >>> 13; h = Math.imul(h, 1274126177) >>> 0; return ((h ^ h >>> 16) >>> 0) / 4294967296; };
function avgFee(g, p) { let t = 0; for (const i of SHOPS) if (g.own[i] && g.own[i].o !== p) t += R.feeOf(g, i); return t / NODES.length; }
function spot(g, p, i) { // そのマスに止まるうれしさ
  const n = NODES[i], q = g.P[p], o = g.own[i]; let v = 0;
  if (n.t === 'shop') v = !o ? (q.c >= n.price ? 40 + 45 * R.countIn(g, p, n.area) + n.price * .15 : 0) : o.o === p ? (R.upgradable(g, p).length ? 110 : 10) : -R.feeOf(g, i);
  else v = { bank: 60, mark: 30, card: 30, kabu: 45, cafe: 35, fair: 105, depot: 60, eki: 55, yu: 60, kuji: 150, zei: -R.taxOf(g, p) }[n.t];
  if (g.truck.at === i) v += 110; return v;
}
function wayScore(g, p, from, to, left, q) {
  const mk = q.mk.slice(); let v = 0, prev = from, cur = to, l = left - 1; const n = NODES[to];
  const pass = i => { const x = NODES[i]; if (g.bag[i]) v += g.bag[i] * .8; if (x.t === 'bank') v += 100; if (x.t === 'mark' && !mk[x.m]) { mk[x.m] = 1; v += 70; } if (x.t === 'bank') { if (mk.every(Boolean)) { v += R.salaryOf(g, p); mk.fill(0); } if (R.total(g, p) >= g.target) v += 99999; } };
  pass(cur);
  while (l > 0) { const o = ADJ[cur].filter(k => k !== prev); if (o.length > 1) { let b = -1e9; for (const k of o) b = Math.max(b, wayScore(g, p, cur, k, l, { ...q, mk })); return v + b * .9; } prev = cur; cur = o[0]; l--; pass(cur); }
  v += spot(g, p, cur);
  const need = NODES.filter(n => n.t === 'mark' && !mk[n.m]).map(n => n.i); // 次の目あてへの近さ
  v -= 6 * (need.length && R.total(g, p) < g.target ? Math.min(...need.map(i => dist(cur, i))) : dist(cur, nearBank(cur))); return v;
}
export function think(s) {
  const g = s.g, p = g.cur, q = g.P[p], k = g.ask, seat = s.seats[p], A = { k: k.t, turn: g.turn, bot: 1 };
  const keep = Math.min(700, 60 + avgFee(g, p) * 7);
  switch (k.t) {
    case 'roll': {
      if (q.c < keep * .6 && q.st.some(Boolean)) { const a = AREAS.map(x => x.id).sort((x, y) => q.st[y] * R.kabu(g, y) - q.st[x] * R.kabu(g, x))[0]; const n = Math.min(q.st[a], Math.ceil((keep * 1.3 - q.c) / R.kabu(g, a))); if (n >= 3) return { ...A, t: 'sellKabu', a, n }; }
      if (q.c < 130 && !k.again && R.canWork(g, p)) return { ...A, t: 'work' };
      return { ...A, t: 'roll' };
    }
    case 'debt': return { ...A, t: 'sellAuto' };
    case 'way': { let b = null, bv = -1e9; for (const n of k.o) { const v = wayScore(g, p, q.pos, n, k.left, q) + hash(g, n) * 12; if (v > bv) { bv = v; b = n; } } return { ...A, t: 'way', n: b }; }
    case 'buy': { const n = NODES[k.n], c = R.countIn(g, p, n.area); return q.c - n.price >= keep * (c ? .25 : .45) || c >= 2 ? { ...A, t: 'buy' } : { ...A, t: 'skip' }; }
    case 'up': { let b = null, bv = 0; for (const i of R.upgradable(g, p)) { const lv = g.own[i].lv + 1, c = R.upCost(i, lv), n = R.countIn(g, p, NODES[i].area); if (q.c - c < keep * .6) continue; const d = R.feeAt(i, lv, n) - R.feeAt(i, lv - 1, n); const v = d / c + q.st[NODES[i].area] * c / 40 / c * .5 + hash(g, i) * .1; if (v > bv) { bv = v; b = i; } } return b === null ? { ...A, t: 'skip' } : { ...A, t: 'up', n: b }; }
    case 'x5': { const n = NODES[k.n], c = R.buyoutCost(g, k.n); return q.c - c > keep * .7 && ((R.countIn(g, p, n.area) === 3 && R.total(g, p) * .6 > c) || (R.countIn(g, p, n.area) === 2 && R.total(g, p) * .3 > c && hash(g, 3) < .4)) ? { ...A, t: 'x5' } : { ...A, t: 'skip' }; }
    case 'kabu': {
      const spare = q.c - keep * 1.25; let b = null, bv = .3;
      for (const a of AREAS) { const v = R.kabu(g, a.id), mine = R.countIn(g, p, a.id), top = Math.max(...g.P.map((_, j) => R.countIn(g, j, a.id))); const sc = mine * .3 + top * .15 + hash(g, a.id) * .3; if (spare >= v * 5 && sc > bv) { bv = sc; b = a.id; } }
      if (b === null) return { ...A, t: 'skip' }; const n = Math.min(R.BUY_MAX, Math.floor(spare * .6 / R.kabu(g, b))); return n < 3 ? { ...A, t: 'skip' } : { ...A, t: 'kabu', a: b, n };
    }
    case 'box': return { ...A, t: 'box' };
    case 'eki': { const need = NODES.filter(n => n.t === 'mark' && !q.mk[n.m]).map(n => n.i), far = i => need.length && R.total(g, p) < g.target ? Math.min(...need.map(k => dist(i, k))) : dist(i, nearBank(i)); let b = null, bv = far(q.pos) - 2; for (const i of R.stations(q.pos)) { const v = far(i); if (v < bv) { bv = v; b = i; } } return b === null ? { ...A, t: 'skip' } : { ...A, t: 'train', n: b }; }
    case 'ride': { let b = 0, bv = -1e9; for (const n of NODES) { if (n.i === q.pos) continue; let v = spot(g, p, n.i); const mk = q.mk.filter(Boolean).length; if (n.t === 'bank') v += R.total(g, p) >= g.target ? 99999 : mk === 4 ? R.salaryOf(g, p) * 1.3 : 0; if (n.t === 'mark' && !q.mk[n.m]) v += 60 + mk * 40; if (v > bv) { bv = v; b = n.i; } } return { ...A, t: 'ride', n: b }; }
    case 'depot': return { ...A, t: 'depot', n: R.shopsOf(g, p).sort((a, b) => R.feeOf(g, b) - R.feeOf(g, a))[0] };
  }
}
