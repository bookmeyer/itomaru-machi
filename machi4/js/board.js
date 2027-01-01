// 街の形。setMap で街をえらぶと、下の値がぜんぶ入れかわる（生きた束縛）
import { DATA } from './maps.js?v=31';
export const MARKS = [{ name: 'しおり', icon: '🔖' }, { name: 'えんぴつ', icon: '✏️' }, { name: 'めがね', icon: '👓' }, { name: 'ランプ', icon: '💡' }];
export const MAPS = DATA.map(d => ({ id: d.id, name: d.name, sub: d.sub, n: d.nodes.length, photo: d.photo }));
export let MAP = null, AREAS = [], NODES = [], EDGES = [], WAYS = [], ADJ = [], DEPOT = 0, SHOPS = [], LAND = {}, BANKS = [0], dist = () => 0;
const cache = {};
function make(d) {
  const areas = d.areas.map((a, id) => ({ id, ...a })), real = !!d.photo;
  const nodes = d.nodes.map(([t, x, y, name, icon, k, price], i) => ({ i, x, y, t, name, icon, ...(t === 'shop' ? { area: k, price, long: real ? name + 'の本屋さん' : name } : t === 'mark' ? { m: k } : {}) }));
  const adj = nodes.map(() => []); d.edges.forEach(([a, b]) => { adj[a].push(b); adj[b].push(a); });
  const D = nodes.map((_, s) => { const r = Array(nodes.length).fill(99); r[s] = 0; const q = [s]; for (const c of q) for (const k of adj[c]) if (r[k] > r[c] + 1) { r[k] = r[c] + 1; q.push(k); } return r; });
  return { d, areas, nodes, adj, D, shops: nodes.filter(n => n.t === 'shop').map(n => n.i), depot: nodes.findIndex(n => n.t === 'depot') };
}
// 街をえらぶ。かわったら true
export function setMap(id) {
  const d = DATA.find(x => x.id === id) || DATA[0]; if (MAP && MAP.id === d.id) return false;
  const c = cache[d.id] = cache[d.id] || make(d); MAP = d; AREAS = c.areas; NODES = c.nodes; EDGES = d.edges; WAYS = d.ways; ADJ = c.adj; DEPOT = c.depot; SHOPS = c.shops; LAND = d.land || {}; BANKS = NODES.filter(n => n.t === 'bank').map(n => n.i); dist = (a, b) => c.D[a][b]; return true;
}
// 道すじ：a から b まで、本物の道にそった点の列（両はしのマスもふくむ）
export function wayOf(a, b) { const k = EDGES.findIndex(([p, q]) => (p === a && q === b) || (p === b && q === a)), m = k < 0 ? [] : WAYS[k] || [], P = [NODES[EDGES[k]?.[0] ?? a], ...m.map(([x, y]) => ({ x, y })), NODES[EDGES[k]?.[1] ?? b]].map(p => [p.x, p.y]); return k >= 0 && EDGES[k][0] !== a ? P.reverse() : P; }
export const nearBank = i => BANKS.reduce((a, b) => dist(i, b) < dist(i, a) ? b : a, BANKS[0]); // いちばん近い銀行
export const inArea = a => SHOPS.filter(i => NODES[i].area === a);
export const dirOf = (a, b) => { const w = wayOf(a, b), p = w[0], q = w[1]; return '→↘↓↙←↖↑↗'[(Math.round(Math.atan2(q[1] - p[1], q[0] - p[0]) / (Math.PI / 4)) + 8) % 8]; };
setMap('soka');
