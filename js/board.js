// 街の形（9×5の横長・33マス）。名前はすべてこのゲームのために付けたもの
export const AREAS = [
  { id: 0, name: 'さくら坂', icon: '🌸', col: '#f4b6c8', deep: '#c2567a' },
  { id: 1, name: 'みなと通り', icon: '⚓', col: '#a9d6ee', deep: '#2f7fae' },
  { id: 2, name: 'けやき台', icon: '🌳', col: '#bfe0a4', deep: '#4f8a35' },
  { id: 3, name: '古本横丁', icon: '📚', col: '#f0cf9a', deep: '#a8691f' },
  { id: 4, name: '駅まえ通り', icon: '🚉', col: '#d3c1ee', deep: '#7450ad' },
];
export const MARKS = [{ name: 'しおり', icon: '🔖' }, { name: 'えんぴつ', icon: '✏️' }, { name: 'めがね', icon: '👓' }, { name: 'ランプ', icon: '💡' }];
const S = (x, y, area, name, icon, price) => ({ x, y, t: 'shop', area, name, icon, price });
const T = (x, y, t, name, icon, o) => ({ x, y, t, name, icon, ...o });
export const NODES = [
  T(4, 2, 'bank', '銀行', '🏦'),
  T(0, 0, 'mark', 'しおりの角', '🔖', { m: 0 }), T(8, 0, 'mark', 'えんぴつの角', '✏️', { m: 1 }),
  T(8, 4, 'mark', 'めがねの角', '👓', { m: 2 }), T(0, 4, 'mark', 'ランプの角', '💡', { m: 3 }),
  T(4, 0, 'card', 'おたより', '💌'), T(4, 4, 'card', 'おたより', '💌'), T(4, 3, 'card', 'おたより', '💌'),
  T(0, 2, 'kabu', '株のまど口', '📈'), T(8, 2, 'kabu', '株のまど口', '📈'),
  T(4, 1, 'cafe', '喫茶こもれび', '☕'), T(5, 2, 'fair', '古本市', '🎪'), T(3, 2, 'depot', '井と丸運送 営業所', '🚚'),
  S(0, 1, 0, '絵本の店', '🧸', 160), S(1, 0, 0, '童話の店', '🏰', 170), S(2, 0, 0, '花の本屋', '🌷', 180), S(3, 0, 0, '紙しばい屋', '🎭', 190),
  S(5, 0, 1, '海の図鑑店', '🐳', 240), S(6, 0, 1, '地図の店', '🧭', 250), S(7, 0, 1, '旅の本屋', '🧳', 270), S(8, 1, 1, '船の本屋', '⛵', 280),
  S(8, 3, 2, '星の本屋', '🔭', 200), S(7, 4, 2, '動物の本屋', '🦒', 210), S(6, 4, 2, '園芸の本屋', '🌱', 220), S(5, 4, 2, '料理の本屋', '🍳', 230),
  S(3, 4, 3, 'まんが古書店', '💥', 110), S(2, 4, 3, '時代小説の店', '🏯', 120), S(1, 4, 3, 'なぞとき本店', '🔍', 130), S(0, 3, 3, 'レコードと本', '🎵', 140),
  S(1, 2, 4, '雑誌の店', '📰', 320), S(2, 2, 4, '文具と本の店', '🖋️', 340), S(6, 2, 4, '辞書の大店', '📖', 360), S(7, 2, 4, '本の百貨店', '🏬', 400),
].map((n, i) => ({ ...n, i }));
const at = {}; NODES.forEach(n => at[n.x + ',' + n.y] = n.i);
export const ADJ = NODES.map(n => [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([a, b]) => at[(n.x + a) + ',' + (n.y + b)]).filter(i => i !== undefined));
// (4,1)と(5,1)のように、線でつながっていないとなりは、マスが無いので自然に外れる
export const SHOPS = NODES.filter(n => n.t === 'shop').map(n => n.i);
export const inArea = a => SHOPS.filter(i => NODES[i].area === a);
export const dirOf = (a, b) => { const p = NODES[a], q = NODES[b]; return q.y < p.y ? '↑' : q.x > p.x ? '→' : q.y > p.y ? '↓' : '←'; };
export const dist = (() => { const D = NODES.map((_, s) => { const d = Array(NODES.length).fill(99); d[s] = 0; const q = [s]; while (q.length) { const c = q.shift(); for (const k of ADJ[c]) if (d[k] > d[c] + 1) { d[k] = d[c] + 1; q.push(k); } } return d; }); return (a, b) => D[a][b]; })();
