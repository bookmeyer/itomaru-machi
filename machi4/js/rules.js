// ルールだけの部分。画面も通信も知らない。reduce(状態, 操作) → 次の状態（できない操作は null）
import { NODES, ADJ, SHOPS, AREAS, MARKS, DEPOT, MAP, setMap, inArea, nearBank } from './board.js?v=32';
export const LENS = {
  s: { name: 'さくっと', min: 30, start: 2500, target: 7000, rounds: 15 },
  m: { name: 'ふつう', min: 60, start: 2500, target: 18000, rounds: 30 },
  l: { name: 'じっくり', min: 100, start: 2500, target: 40000, rounds: 50 },
};
// 目標の金額から、4人で遊んだときのおよその分数（自動対戦で調べた値）
export const aboutMin = t => { const T = [[3000, 5], [5000, 18], [7000, 28], [9000, 37], [12000, 46], [18000, 60], [28000, 78], [42000, 102], [55000, 116], [150000, 210]]; for (let i = 1; i < T.length; i++) if (t <= T[i][0]) { const [a, b] = T[i - 1], [c, d] = T[i]; return Math.round((b + (d - b) * (t - a) / (c - a)) / 5) * 5 || 5; } return 210; };
export const RESTART = 600, MAXLV = 5;
const UPC = [0, 0, .8, 1.2, 1.8, 2.6];            // その段にするお金（はじめの値段の何倍か）
const FEE = [0, .4, .9, 1.7, 3, 4.8];          // 買い物料（はじめの値段の何倍か）
const SET = [0, 1, 1.25, 1.6, 2.2];               // 同じ地域に何けん持っているか
export const COLORS = ['#ef4136', '#2f7fe6', '#1faa59', '#f5a300'];
export const PIECES = ['cat', 'dog', 'rabbit', 'hamster', 'penguin', 'panda', 'bear', 'fox', 'lion', 'frog', 'owl', 'truck'];
export const PIECE_NAME = { cat: 'ねこ', dog: 'しばいぬ', rabbit: 'うさぎ', hamster: 'ハムスター', penguin: 'ペンギン', panda: 'パンダ', bear: 'くま', fox: 'きつね', lion: 'ライオン', frog: 'かえる', owl: 'ふくろう', truck: '軽トラック' };
export const PIECE_ICON = { cat: '🐱', dog: '🐶', rabbit: '🐰', hamster: '🐹', penguin: '🐧', panda: '🐼', bear: '🐻', fox: '🦊', lion: '🦁', frog: '🐸', owl: '🦉', truck: '🚚' };
const CPU_NAMES = ['ページ', 'インク', 'カバー', 'しおり']; // コンピューターの呼び名

export const newRoom = ({ rid, dev, now }) => ({ v: 1, tag: 'new', rid, ack: {}, ph: 'lobby', cfg: { total: 4, map: 'soka', mode: 'goal', len: 's', target: 0, min: 30, speed: 1 }, host: dev, seats: [], g: null, ev: [], at: now });

export const san = n => /(さん|ちゃん|くん|君|様|さま|たん|ママ|パパ|先生)$/.test(n) ? n : n + 'さん';
// ---- 読みとり ----
export const shopsOf = (g, p) => SHOPS.filter(i => g.own[i]?.o === p);
export const countIn = (g, p, a) => inArea(a).filter(i => g.own[i]?.o === p).length;
export const upCost = (i, lv) => Math.round(NODES[i].price * UPC[lv] / 10) * 10;
export const valueAt = (i, lv) => { let v = NODES[i].price; for (let k = 2; k <= lv; k++) v += upCost(i, k); return v; };
export const shopValue = (g, i) => valueAt(i, g.own[i]?.lv || 1);
export const maxLv = (g, i) => Math.min(MAXLV, 2 + countIn(g, g.own[i].o, NODES[i].area));
export const feeAt = (i, lv, n) => Math.round(NODES[i].price * FEE[lv] * SET[n] / 5) * 5;
export const feeOf = (g, i) => { const s = g.own[i]; return s ? feeAt(i, s.lv, countIn(g, s.o, NODES[i].area)) * (s.b > 0 ? 2 : 1) : 0; };
export const kabu = (g, a) => Math.max(3, Math.round(inArea(a).reduce((t, i) => t + shopValue(g, i), 0) / 40 + g.dr[a]));
export const kabuValue = (g, p) => AREAS.reduce((t, a) => t + g.P[p].st[a.id] * kabu(g, a.id), 0);
export const total = (g, p) => g.P[p].c + shopsOf(g, p).reduce((t, i) => t + shopValue(g, i), 0) + kabuValue(g, p);
export const upgradable = (g, p) => shopsOf(g, p).filter(i => g.own[i].lv < maxLv(g, i) && upCost(i, g.own[i].lv + 1) <= g.P[p].c);
export const exits = (g, p) => { const q = g.P[p]; const o = ADJ[q.pos].filter(k => k !== q.from); return o.length ? o : ADJ[q.pos]; };
export const ranking = g => g.P.map((_, i) => i).sort((a, b) => total(g, b) - total(g, a) || a - b);
export const BUY_MAX = 50, buyoutCost = (g, i) => shopValue(g, i) * 5, sellShopPrice = (g, i) => Math.round(shopValue(g, i) * .75 / 5) * 5;
export const salaryOf = (g, p) => 800 + 250 * g.P[p].laps + Math.round(shopsOf(g, p).reduce((t, i) => t + shopValue(g, i), 0) * .25 / 10) * 10;

// ---- お便りカード（文はすべてこのゲームのもの） ----
export const CARDS = [
  { i: '💴', h: '本のあいだから へそくり', x: '古い本をめくったら、お札がはさまっていました。', r: '150万円もらう', f: (s, p) => gain(s, p, 150, 'card') },
  { i: '✍️', h: 'サイン会が大にぎわい', x: '長い列ができました。みんなも並んでくれました。', r: 'ほかの人から40万円ずつもらう', f: (s, p) => each(s, p, 40) },
  { i: '🍡', h: '差し入れのおだんご', x: 'みんなの分も買って帰りました。', r: 'ほかの人に30万円ずつわたす', f: (s, p) => each(s, p, -30) },
  { i: '☔', h: '天井から雨もり', x: '本がぬれる前に、大いそぎで修理です。', r: '80万円はらう', f: (s, p) => lose(s, p, 80) },
  { i: '🌧️', h: '雨の日は読書びより', x: '街じゅうの人が本を読んでいます。', r: '全員が60万円もらう', f: (s, p) => s.g.P.forEach((_, k) => gain(s, k, 60, 'card')) },
  { i: '🚲', h: '銀行まで ひとっ走り', x: '自転車のかごに荷物をのせて、出発です。', r: 'いちばん近い銀行へ行く', f: (s, p) => jump(s, p, nearBank(s.g.P[p].pos)) },
  { i: '🧤', h: '落としものの箱', x: 'さがしていたものが、ここにありました。', r: 'まだ持っていないしるしを1つもらう', f: (s, p) => giveMark(s, p) },
  { i: '🔨', h: '大工さんの気まぐれ', x: '「余った木で、棚を増やしておいたよ」', r: '自分のお店が1つ、ただで大きくなる', f: (s, p) => freeUp(s, p) },
  { i: '🗞️', h: '街の新聞にのりました', x: '「あの通りが、いまおもしろい」と大きな記事に。', r: 'どこかの地域の株が2割ほど上がる', f: (s, p) => swing(s, .2) },
  { i: '🌫️', h: '工事で通りが静かに', x: 'しばらく人通りが減りそうです。', r: 'どこかの地域の株が1割ほど下がる', f: (s, p) => swing(s, -.12) },
  { i: '☕', h: '喫茶店のおさそい', x: '「いつもありがとう」と、券をくれました。', r: 'コーヒー券をもらう（次の買い物料が半分）', f: (s, p) => { s.g.P[p].cp++; ev(s, { k: 'coupon', p }); } },
  { i: '👟', h: '足どりが軽い日', x: 'いい本を読み終えて、もう少し歩きたい気分。', r: 'もう1回サイコロをふる', f: (s, p) => { s.g.again = 1; } },
  { i: '🧧', h: 'お年玉', x: 'いくつになっても、うれしいものです。', r: '200万円もらう', f: (s, p) => gain(s, p, 200, 'card') },
  { i: '📦', h: '棚おろしの日', x: '1冊ずつ数えていたら、夜になりました。', r: '自分のお店1けんにつき20万円はらう', f: (s, p) => lose(s, p, 20 * shopsOf(s.g, p).length) },
  { i: '🎏', h: '読書週間のはじまり', x: 'のぼりを立てたら、お客さんがふえました。', r: '自分のお店ぜんぶの買い物料が、しばらく2倍', f: (s, p) => { shopsOf(s.g, p).forEach(i => s.g.own[i].b = Math.max(s.g.own[i].b, 2)); ev(s, { k: 'boostAll', p }); } },
  { i: '🔔', h: '福引きの鐘がなる', x: 'ガラガラ、ポン。いい色の玉が出ました。', r: '120万円もらう', f: (s, p) => gain(s, p, 120, 'card') },
  { i: '🎁', h: '株主さんへの贈りもの', x: '「これからも街をよろしく」とのことです。', r: 'どこかの地域の株を5株もらう', f: (s, p) => { const a = rnd(s, AREAS.length); s.g.P[p].st[a] += 5; ev(s, { k: 'gift', p, a, n: 5 }); } },
  { i: '🚚', h: '井と丸運送から電話', x: '「いま近くにいるので、すぐ伺います！」', r: '赤い軽トラックが来てくれる', f: (s, p) => { s.g.truck = { at: s.g.P[p].pos, from: null }; ev(s, { k: 'truckTo', n: s.g.P[p].pos }); s.g.q.unshift({ t: 'box' }); } },
  { i: '🤝', h: '街のみんなで助け合い', x: '困ったときは、おたがいさまです。', r: 'いま総資産がいちばん少ない人が150万円もらう', f: (s, p) => { const r = ranking(s.g); gain(s, r[r.length - 1], 150, 'card'); } },
  { i: '🪑', h: '読書いすを新しく', x: 'すわり心地がよくて、だれも帰りません。', r: '60万円はらう', f: (s, p) => lose(s, p, 60) },
  { i: '🏮', h: '夜の読み聞かせ会', x: '提灯をともしたら、ご近所さんが集まりました。', r: 'いちばん高い自分のお店の買い物料が、しばらく2倍', f: (s, p) => { const i = shopsOf(s.g, p).sort((a, b) => feeOf(s.g, b) - feeOf(s.g, a))[0]; if (i === undefined) gain(s, p, 50, 'card'); else { s.g.own[i].b = 3; ev(s, { k: 'boost', p, n: i }); } } },
  { i: '🧹', h: '落ち葉そうじのお礼', x: '店の前をきれいにしたら、ほめられました。', r: '80万円もらう', f: (s, p) => gain(s, p, 80, 'card') },
];
// ---- 井と丸運送のお届けもの ----
export const BOXES = [
  { i: '💰', h: '売上金のお届け', r: '180万円もらう', w: 3, f: (s, p) => gain(s, p, 180, 'box') },
  { i: '🪙', h: 'どっさり小銭の袋', r: '100万円もらう', w: 3, f: (s, p) => gain(s, p, 100, 'box') },
  { i: '🔖', h: 'さがしもの、見つけました', r: 'しるしを1つもらう', w: 4, f: (s, p) => giveMark(s, p) },
  { i: '🧰', h: '新しい本棚のお届け', r: 'お店が1つ、ただで大きくなる', w: 4, f: (s, p) => freeUp(s, p) },
  { i: '📈', h: '株のお届け', r: 'どこかの地域の株を5株もらう', w: 2, f: (s, p) => { const a = rnd(s, AREAS.length); s.g.P[p].st[a] += 5; ev(s, { k: 'gift', p, a, n: 5 }); } },
  { i: '🚚', h: '「乗っていきますか？」', r: '好きなマスまで乗せてもらえる', w: 4, ride: 1, f: (s, p) => { s.g.q.unshift({ t: 'ride' }); } },
];

// ---- 街のイベント（ひとまわりごとに、2回に1回くらい） ----
export const TOWN = [
  { i: '🎆', h: '街の夏まつり', x: '屋台がならんで、どのお店も大にぎわい！', r: '全員が120万円もらう', f: s => s.g.P.forEach((_, k) => gain(s, k, 120, 'town')) },
  { i: '📚', h: '「本の日」がやってきた', x: '街じゅうの人が、本を買いに来ました。', r: 'お店1けんにつき50万円（持っていない人は80万円）もらう', f: s => s.g.P.forEach((_, k) => gain(s, k, shopsOf(s.g, k).length * 50 || 80, 'town')) },
  { i: '💰', h: 'お金のふくろが、街にどっさり', x: 'だれのものかは、ひろった人しだいです。', r: 'お金のふくろが4つふえる', f: s => { for (let k = 0; k < 4; k++) putBag(s); } },
  { i: '🎰', h: '商店街の大福引き', x: 'ガラガラ……カランカラン！ 大当たりが出ました。', r: 'だれか1人が300万円もらう', f: s => gain(s, rnd(s, s.g.P.length), 300, 'town') },
  { i: '🤝', h: '街から応援のお金', x: '「まだまだ、これからですよ！」', r: '総資産がいちばん少ない人が250万円もらう', f: s => { const r = ranking(s.g); gain(s, r[r.length - 1], 250, 'town'); } },
  { i: '🎁', h: '株主さんへの感謝の日', x: '株を持っている人に、お礼がとどきました。', r: '持っている株1株につき5万円（持っていない人は60万円）もらう', f: s => s.g.P.forEach((q, k) => gain(s, k, q.st.reduce((a, b) => a + b, 0) * 5 || 60, 'town')) },
  { i: '📺', h: 'テレビで街の特集', x: '「いま、この街がおもしろい！」', r: 'ぜんぶの地域の株が少し上がる', f: s => AREAS.forEach(a => { s.g.dr[a.id] += Math.max(1, Math.round(kabu(s.g, a.id) * .08)); }) },
  { i: '🧧', h: 'みんなにお年玉', x: '街の長老から、ぽち袋がとどきました。', r: '全員が200万円もらう', f: s => s.g.P.forEach((_, k) => gain(s, k, 200, 'town')) },
];
// 道に落ちているお金のふくろ。通るだけで、ひろえる
function putBag(s) { const g = s.g, c = NODES.filter(n => n.t !== 'bank' && !g.bag[n.i] && !g.P.some(q => q.pos === n.i)); if (!c.length || Object.keys(g.bag).length >= 7) return; const n = c[rnd(s, c.length)].i, d = [80, 100, 120, 150, 200, 300][rnd(s, 6)]; g.bag[n] = d; ev(s, { k: 'bagNew', n, d }); }
// 自分の番のはじめに、持っているお店から入る売上（値打ちの3%）
export const salesOf = (g, p) => Math.round(shopsOf(g, p).reduce((t, i) => t + shopValue(g, i), 0) * .03 / 5) * 5;
export const canWork = (g, p) => g.P[p].c < 350 && g.P[p].bt !== g.P[p].n - 1; // アルバイト（続けてはできない）
// 1回の行き先をぜんぶ調べる：止まるマスと、そこまでの道すじ
export function endsFrom(from, prev, left) { const out = []; (function go(c, b, l, via) { if (l <= 0) { out.push({ n: c, via }); return; } const o = ADJ[c].filter(k => k !== b); for (const k of o.length ? o : ADJ[c]) go(k, c, l - 1, [...via, k]); })(from, prev, left, [from]); return out; }

// ---- 中の道具 ----
const ev = (s, e) => { s.ev.push(e); };
function rnd(s, n) { let t = s.g.seed = (s.g.seed + 0x6D2B79F5) >>> 0; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return Math.floor(((t ^ t >>> 14) >>> 0) / 4294967296 * n); }
const gain = (s, p, n, w) => { if (!n) return; s.g.P[p].c += n; s.g.bank -= n; ev(s, { k: 'cash', p, d: n, w }); };
// 銀行に払う（カードでは手持ちより多くは取らない）
const lose = (s, p, n) => { n = Math.min(n, Math.max(0, s.g.P[p].c)); if (!n) return; s.g.P[p].c -= n; s.g.bank += n; ev(s, { k: 'cash', p, d: -n, w: 'card' }); };
const pay = (s, a, b, n, w, x) => { if (!n) return; s.g.P[a].c -= n; s.g.P[b].c += n; ev(s, { k: 'pay', p: a, to: b, d: n, w, ...x }); };
const each = (s, p, n) => s.g.P.forEach((q, k) => { if (k === p) return; const a = n > 0 ? k : p, b = n > 0 ? p : k; pay(s, a, b, Math.min(Math.abs(n), Math.max(0, s.g.P[a].c)), 'card'); });
function giveMark(s, p) { const q = s.g.P[p], m = [0, 1, 2, 3].filter(k => !q.mk[k]); if (!m.length) return gain(s, p, 100, 'card'); const k = m[rnd(s, m.length)]; q.mk[k] = 1; ev(s, { k: 'mark', p, m: k }); }
function setLv(s, i, lv) { s.g.own[i].lv = lv; ev(s, { k: 'up', p: s.g.own[i].o, n: i, lv }); }
function freeUp(s, p) { const c = shopsOf(s.g, p).filter(i => s.g.own[i].lv < maxLv(s.g, i)).sort((a, b) => upCost(b, s.g.own[b].lv + 1) - upCost(a, s.g.own[a].lv + 1)); const k = c[Math.floor(c.length / 2)]; if (k === undefined) return gain(s, p, 100, 'card'); setLv(s, k, s.g.own[k].lv + 1); }
function swing(s, r) { const a = rnd(s, AREAS.length), v = kabu(s.g, a); s.g.dr[a] += Math.round(v * r) || Math.sign(r) * 2; ev(s, { k: 'swing', a, from: v, to: kabu(s.g, a) }); }
function jump(s, p, n, ride) { const q = s.g.P[p]; q.pos = n; q.from = null; s.g.remain = 0; s.g.landed = 0; s.g.arrive = 1; ev(s, { k: ride ? 'ride' : 'jump', p, n }); }
const walkTo = (s, n) => { const e = s.ev[s.ev.length - 1]; if (e?.k === 'walk' && e.p === s.g.cur) { e.path.push(n); e.left = s.g.remain; } else ev(s, { k: 'walk', p: s.g.cur, path: [n], left: s.g.remain }); };

// マスに着いた・通った（しるし・銀行）
function arrive(s) {
  const g = s.g, p = g.cur, q = g.P[p], n = NODES[q.pos];
  if (g.bag[q.pos]) { const d = g.bag[q.pos]; delete g.bag[q.pos]; ev(s, { k: 'bag', p, n: q.pos, d }); gain(s, p, d, 'bag'); }
  if (n.t === 'mark' && !q.mk[n.m]) { q.mk[n.m] = 1; ev(s, { k: 'mark', p, m: n.m }); gain(s, p, 50, 'mark'); }
  if (n.t === 'bank') {
    if (q.mk.every(Boolean)) {
      const a = salaryOf(g, p); q.mk = [0, 0, 0, 0]; q.laps++; gain(s, p, a, 'salary'); ev(s, { k: 'salary', p, d: a, laps: q.laps }); }
    else if (!g.rode) { const a = 100 + 50 * q.mk.filter(Boolean).length; ev(s, { k: 'pocket', p, d: a }); gain(s, p, a, 'pocket'); }
    if (s.cfg.mode !== 'time' && total(g, p) >= g.target) return finish(s, 'goal', p);
    g.q.push({ t: 'up', w: 'bank' }, { t: 'kabu' });
  }
}
function land(s) {
  const g = s.g, p = g.cur, q = g.P[p], n = NODES[q.pos];
  if (n.t === 'bank') q.from = null;
  if (n.t === 'shop') {
    const o = g.own[n.i];
    if (!o) g.q.push({ t: 'buy', n: n.i });
    else if (o.o === p) g.q.push({ t: 'up', w: 'own' });
    else {
      let f = feeOf(g, n.i), half = 0; if (q.cp > 0 && f > 20) { q.cp--; f = Math.round(f / 2 / 5) * 5; half = 1; }
      pay(s, p, o.o, f, 'fee', { n: n.i, half });
      // 配当：その地域の株を持っている人みんなに、買い物料の2割を銀行から
      const sh = g.P.map(x => x.st[n.area]), all = sh.reduce((a, b) => a + b, 0), D = sh.map(x => all ? Math.floor(f * .2 * x / all) : 0);
      if (D.some(Boolean)) { D.forEach((d, k) => { g.P[k].c += d; g.bank -= d; }); ev(s, { k: 'div', a: n.area, D }); }
      if (o.lv < MAXLV) g.q.push({ t: 'x5', n: n.i });
    }
  }
  if (n.t === 'mark' || n.t === 'card') card(s, p);
  if (n.t === 'cafe') { q.cp++; ev(s, { k: 'coupon', p }); }
  if (n.t === 'fair') { const d = 1 + rnd(s, 6); ev(s, { k: 'fair', p, d, m: d * 30 }); gain(s, p, d * 30, 'fair'); }
  if (n.t === 'eki' && !g.rode) g.q.push({ t: 'eki' });
  if (n.t === 'yu') { q.db = 1; ev(s, { k: 'yu', p }); gain(s, p, 30, 'yu'); }
  if (n.t === 'kuji') { const d = 1 + rnd(s, 6), m = KUJI[d]; ev(s, { k: 'kuji', p, d, m }); gain(s, p, m, 'kuji'); }
  if (n.t === 'zei') { const m = taxOf(g, p); ev(s, { k: 'zei', p, d: m }); lose(s, p, m); }
  if (n.t === 'kabu') g.q.push({ t: 'kabu' });
  if (n.t === 'depot') g.q.push({ t: 'depot' });
  if (g.truck.at === q.pos && !g.rode) g.q.push({ t: 'box' });
}
export const KUJI = [0, 20, 50, 80, 120, 200, 500]; // 福引き：出た目ごとの賞金
export const taxOf = (g, p) => Math.round(Math.max(0, g.P[p].c) * .1 / 5) * 5; // 税金：手持ちのお金の1割
export const stations = i => NODES.filter(n => n.t === 'eki' && n.i !== i).map(n => n.i);
function card(s, p) { const k = rnd(s, CARDS.length); ev(s, { k: 'card', p, c: k }); CARDS[k].f(s, p); }
function openBox(s, p, mine) {
  const L = BOXES.map((b, i) => [b, i]).filter(([b]) => mine || !b.ride); let r = rnd(s, L.reduce((t, [b]) => t + b.w, 0));
  for (const [b, i] of L) { r -= b.w; if (r < 0) { ev(s, { k: 'box', p, c: i }); b.f(s, p); return; } }
}
// 聞く意味のない問いは飛ばす
function askable(s, a) {
  const g = s.g, p = g.cur, c = g.P[p].c;
  if (a.t === 'buy') { if (c >= NODES[a.n].price) return true; ev(s, { k: 'poor', p, n: a.n }); return false; }
  if (a.t === 'up') return upgradable(g, p).length > 0;
  if (a.t === 'x5') return c >= buyoutCost(g, a.n) && g.own[a.n]?.o !== p;
  if (a.t === 'kabu') return c >= Math.min(...AREAS.map(x => kabu(g, x.id)));
  if (a.t === 'eki') return stations(g.P[p].pos).length > 0;
  if (a.t === 'depot') { if (shopsOf(g, p).length) return true; ev(s, { k: 'help', p }); gain(s, p, 100, 'help'); return false; }
  return true;
}
function run(s) {
  const g = s.g;
  for (let guard = 0; guard < 400; guard++) {
    if (s.ph === 'over') return;
    const p = g.cur, q = g.P[p];
    if (q.c < 0) { if (shopsOf(g, p).length || q.st.some(Boolean)) { g.ask = { t: 'debt' }; return; } bust(s, p); continue; }
    if (g.arrive) { g.arrive = 0; arrive(s); continue; }
    if (g.q.length) { const a = g.q[0]; if (askable(s, a)) { g.ask = a; return; } g.q.shift(); continue; }
    if (g.remain > 0) {
      const o = exits(g, p); if (o.length > 1 && g.dir === null) { g.ask = { t: 'way', o, left: g.remain }; return; }
      const n = g.dir !== null ? g.dir : o[0]; g.dir = null; q.from = q.pos; q.pos = n; g.remain--; walkTo(s, n); g.arrive = 1; continue;
    }
    if (!g.landed) { g.landed = 1; land(s); continue; }
    if (g.again) { g.again = 0; g.ask = { t: 'roll', again: 1 }; return; }
    endTurn(s); return;
  }
  throw new Error('進まない');
}
function bust(s, p) { const q = s.g.P[p], n = RESTART - q.c; q.c = RESTART; s.g.bank -= n; q.bk++; s.g.q = []; s.g.remain = 0; s.g.landed = 1; ev(s, { k: 'bust', p, d: RESTART }); }
function endTurn(s) {
  const g = s.g;
  // 赤い軽トラックが街を走る
  const t = g.truck, path = []; for (let k = 2 + rnd(s, 4); k > 0; k--) { const o = ADJ[t.at].filter(x => x !== t.from); const n = o[rnd(s, o.length)]; t.from = t.at; t.at = n; path.push(n); }
  ev(s, { k: 'truck', path }); g.rode = 0;
  const hit = g.P.findIndex(x => x.pos === t.at); if (hit >= 0) openBox(s, hit, false);
  g.P[g.cur].n++; AREAS.forEach(a => { const h = g.hist[a.id]; h.push(kabu(g, a.id)); if (h.length > 40) h.shift(); });
  g.cur = (g.cur + 1) % g.P.length; g.turn++;
  if (g.cur === 0) {
    g.round++; putBag(s); if (!rnd(s, 2)) { const k = rnd(s, TOWN.length); ev(s, { k: 'town', e: k }); TOWN[k].f(s); }
    if (s.cfg.mode !== 'goal' && g.el >= s.cfg.min * 60000) return finish(s, 'time');
    if (s.cfg.mode === 'goal' && g.round > g.cap) return finish(s, 'cap');
  }
  shopsOf(g, g.cur).forEach(i => { if (g.own[i].b > 0) g.own[i].b--; });
  g.ask = { t: 'roll' }; g.remain = 0; g.landed = 0; g.dir = null; g.again = 0; g.q = []; ev(s, { k: 'turn', p: g.cur });
  const a = salesOf(g, g.cur); if (a) { ev(s, { k: 'sales', p: g.cur, d: a }); gain(s, g.cur, a, 'sales'); }
}
function finish(s, why, p) { const r = ranking(s.g); if (why === 'goal') { r.splice(r.indexOf(p), 1); r.unshift(p); } s.ph = 'over'; s.g.ask = null; s.g.end = { why, rank: r, tot: r.map(k => total(s.g, k)) }; ev(s, { k: 'over', p: r[0], why }); }
function sellKabu(s, p, a, n) { const g = s.g, v = kabu(g, a); n = Math.min(n | 0, g.P[p].st[a]); if (n < 1) return false; g.P[p].st[a] -= n; g.P[p].c += v * n; g.bank -= v * n; g.dr[a] -= v * n / 500; ev(s, { k: 'sell', p, a, n, v, to: kabu(g, a) }); return true; }
function sellShop(s, p, i) { const g = s.g; if (g.own[i]?.o !== p) return false; const v = sellShopPrice(g, i); delete g.own[i]; g.P[p].c += v; g.bank -= v; ev(s, { k: 'sellShop', p, n: i, d: v }); return true; }

export const canPlay = (s, dev) => { if (s.ph !== 'play') return false; const t = s.seats[s.g.cur]; return !t.cpu && !t.auto && t.dev === dev; };
const isBot = t => !!(t.cpu || t.auto);

const copy = typeof structuredClone === 'function' ? structuredClone : x => JSON.parse(JSON.stringify(x)); // 古いスマホ用
export function reduce(s0, a) {
  setMap(s0.cfg.map); const s = copy(s0); s.ev = []; const now = a.now;
  const r = room(s, a) ?? (s.ph === 'play' ? play(s, a) : null);
  if (!r) return null;
  if (s0.ph === 'play' && s.g) s.g.el += Math.max(0, Math.min(90000, now - s0.at)); // 休けい（90秒より長い間）は時間に入れない
  s.at = now; return s;
}
// 席・設定など、番に関係のない操作
function room(s, a) {
  const mine = s.seats.some(t => t.dev === a.by), i = a.seat;
  switch (a.t) {
    case 'sit': { // 席にすわる・直す
      if (s.ph !== 'lobby') return null; const name = String(a.name || '').trim().slice(0, 8) || 'プレイヤー';
      let t = s.seats.find(x => x.sid === a.sid); if (t && t.dev !== a.by) return null;
      if (!t) { if (s.seats.length >= 4) return null; t = { sid: a.sid, dev: a.by, cpu: 0, auto: 0, color: [0, 1, 2, 3].find(c => !s.seats.some(x => x.color === c)) }; s.seats.push(t); }
      const used = s.seats.filter(x => x !== t).map(x => x.piece); t.name = name; t.piece = PIECES.includes(a.piece) && !used.includes(a.piece) ? a.piece : t.piece || PIECES.find(x => !used.includes(x));
      if (s.cfg.total < s.seats.length) s.cfg.total = s.seats.length; return true;
    }
    case 'stand': if (s.ph !== 'lobby') return null; { const k = s.seats.findIndex(x => x.sid === a.sid); if (k < 0) return null; s.seats.splice(k, 1); return true; }
    case 'cfg': if (s.ph !== 'lobby') return null; Object.assign(s.cfg, a.cfg); s.cfg.target = s.cfg.target ? Math.max(3000, Math.min(150000, Math.round(s.cfg.target / 100) * 100)) : 0; s.cfg.min = Math.max(5, Math.min(300, s.cfg.min | 0)); s.cfg.total = Math.max(2, s.seats.length, Math.min(4, s.cfg.total)); return true;
    case 'speed': s.cfg.speed = a.v; return true;
    case 'start': if (s.ph !== 'lobby' || !s.seats.length) return null; begin(s, a); return true;
    case 'auto': if (s.ph !== 'play' || !s.seats[i] || s.seats[i].cpu || !!s.seats[i].auto === !!a.on) return null; s.seats[i].auto = a.on ? 1 : 0; s.ev.push({ k: 'auto', p: i, on: a.on ? 1 : 0 }); return true;
    case 'claim': if (s.ph === 'lobby' || !s.seats[i]) return null; if (s.seats[i].cpu) { if (!a.name) return null; s.seats[i].cpu = 0; s.seats[i].sid = 'in' + i; s.seats[i].name = String(a.name).trim().slice(0, 8); } s.seats[i].dev = a.by; s.seats[i].auto = 0; s.ev.push({ k: 'auto', p: i, on: 0 }); return true;
    case 'finish': if (s.ph !== 'play' || !mine) return null; finish(s, 'now'); return true;
    case 'again': if (s.ph !== 'over') return null; s.ph = 'lobby'; s.g = null; s.seats = s.seats.filter(t => !t.cpu); s.seats.forEach(t => t.auto = 0); return true;
  }
}
function begin(s, a) {
  const names = CPU_NAMES.slice();
  while (s.seats.length < s.cfg.total) { const k = s.seats.length; s.seats.push({ sid: 'cpu' + k, cpu: 1, auto: 0, name: names.shift(), color: [0, 1, 2, 3].find(c => !s.seats.some(x => x.color === c)), piece: PIECES.find(x => !s.seats.some(y => y.piece === x)) }); }
  setMap(s.cfg.map); const g = s.g = { seed: (a.seed ?? 1) >>> 0, bag: {}, cur: 0, turn: 0, round: 1, el: 0, bank: 0, own: {}, dr: AREAS.map(() => 0), hist: AREAS.map(() => []), truck: { at: DEPOT, from: null }, q: [], remain: 0, landed: 0, dir: null, arrive: 0, again: 0, rode: 0, dice: null, ask: { t: 'roll' } };
  for (let i = s.seats.length - 1; i > 0; i--) { const j = rnd(s, i + 1);[s.seats[i], s.seats[j]] = [s.seats[j], s.seats[i]]; } // 順番はくじ引き
  const L = LENS[s.cfg.len];
  g.P = s.seats.map((_, k) => ({ c: L.start + 100 * k, pos: 0, from: null, mk: [0, 0, 0, 0], laps: 0, st: AREAS.map(() => 0), cp: 0, bk: 0, n: 0 })); g.bank = -g.P.reduce((t, x) => t + x.c, 0);
  g.target = s.cfg.target || L.target; g.cap = s.cfg.target ? 400 : L.rounds * 3; AREAS.forEach(x => g.hist[x.id].push(kabu(g, x.id)));
  s.ph = 'play'; for (let k = 0; k < 4; k++) putBag(s); s.ev.push({ k: 'start' }, { k: 'turn', p: 0 });
}
function play(s, a) {
  const g = s.g, p = g.cur, t = s.seats[p], q = g.P[p], k = g.ask;
  if (a.turn !== g.turn || !k || a.k !== k.t) return null;            // 古い番・ちがう問いへの答えは受けない
  if (!isBot(t) && t.dev !== a.by) return null;
  if (isBot(t) !== !!a.bot) return null;
  const next = () => { g.q.shift(); run(s); return true; };
  switch (a.t) {
    case 'sellKabu': if (k.t !== 'roll' && k.t !== 'debt') return null; if (!sellKabu(s, p, a.a, a.n)) return null; if (k.t === 'debt') run(s); return true;
    case 'sellShop': if (k.t !== 'debt' || !sellShop(s, p, a.n)) return null; run(s); return true;
    case 'sellAuto': { if (k.t !== 'debt') return null;
      while (q.c < 0) { const st = AREAS.map(x => x.id).filter(x => q.st[x] > 0).sort((x, y) => q.st[y] * kabu(g, y) - q.st[x] * kabu(g, x))[0]; if (st !== undefined) { sellKabu(s, p, st, Math.ceil(-q.c / kabu(g, st))); continue; }
        const sh = shopsOf(g, p).sort((x, y) => sellShopPrice(g, x) - sellShopPrice(g, y)); if (!sh.length) break; sellShop(s, p, sh.find(i => sellShopPrice(g, i) >= -q.c) ?? sh[sh.length - 1]); }
      run(s); return true; }
    case 'roll': { if (k.t !== 'roll') return null; const d = 1 + rnd(s, 6), e = q.db ? 1 + rnd(s, 6) : 0; q.db = 0; g.dice = d + e; g.remain = d + e; g.landed = 0; g.dir = null; s.ev.push({ k: 'roll', p, d, ...(e ? { e } : {}) }); run(s); return true; }
    case 'work': { if (k.t !== 'roll' || k.again || !canWork(g, p)) return null; const d = 1 + rnd(s, 6), m = 100 + 40 * d; q.bt = q.n; ev(s, { k: 'work', p, d, m }); gain(s, p, m, 'work'); g.remain = 0; g.landed = 1; endTurn(s); return true; }
    case 'way': if (k.t !== 'way' || !k.o.includes(a.n)) return null; g.dir = a.n; run(s); return true;
    case 'skip': if (!['buy', 'up', 'x5', 'kabu', 'depot', 'eki'].includes(k.t)) return null; return next();
    case 'buy': { if (k.t !== 'buy') return null; const c = NODES[k.n].price; if (q.c < c) return null; q.c -= c; g.bank += c; g.own[k.n] = { o: p, lv: 1, b: 0 }; const n = countIn(g, p, NODES[k.n].area); s.ev.push({ k: 'buy', p, n: k.n, d: c, set: n }); if (n === 4) s.ev.push({ k: 'mono', p, a: NODES[k.n].area }); return next(); }
    case 'up': { if (k.t !== 'up' || !upgradable(g, p).includes(a.n)) return null; const lv = g.own[a.n].lv + 1, c = upCost(a.n, lv); q.c -= c; g.bank += c; s.ev.push({ k: 'cash', p, d: -c, w: 'up' }); setLv(s, a.n, lv); return next(); }
    case 'x5': { if (k.t !== 'x5') return null; const c = buyoutCost(g, k.n); if (q.c < c) return null; const o = g.own[k.n].o; pay(s, p, o, c, 'x5', { n: k.n }); g.own[k.n].o = p; g.own[k.n].b = 0; const n = countIn(g, p, NODES[k.n].area); s.ev.push({ k: 'take', p, from: o, n: k.n }); if (n === 4) s.ev.push({ k: 'mono', p, a: NODES[k.n].area }); return next(); }
    case 'kabu': { if (k.t !== 'kabu') return null; const v = kabu(g, a.a), n = a.n | 0; if (n < 1 || n > BUY_MAX || v * n > q.c) return null; q.c -= v * n; g.bank += v * n; q.st[a.a] += n; g.dr[a.a] += v * n / 500; s.ev.push({ k: 'kabu', p, a: a.a, n, v, to: kabu(g, a.a) }); return next(); }
    case 'box': if (k.t !== 'box') return null; g.q.shift(); openBox(s, p, true); run(s); return true;
    case 'ride': if (k.t !== 'ride' || !NODES[a.n] || a.n === q.pos) return null; g.q.shift(); g.rode = 1; g.truck = { at: a.n, from: null }; jump(s, p, a.n, 1); run(s); return true;
    case 'train': if (k.t !== 'eki' || !stations(q.pos).includes(a.n)) return null; g.q.shift(); g.rode = 1; q.pos = a.n; q.from = null; g.remain = 0; g.landed = 0; g.arrive = 1; ev(s, { k: 'train', p, n: a.n }); run(s); return true;
    case 'depot': if (k.t !== 'depot' || g.own[a.n]?.o !== p) return null; g.own[a.n].b = 4; s.ev.push({ k: 'boost', p, n: a.n, w: 'depot' }); return next();
  }
  return null;
}
// 勘定が合っているか（確かめ用）
export function audit(s) {
  const g = s.g, bad = []; const sum = g.P.reduce((t, q) => t + q.c, 0) + g.bank;
  if (sum !== 0) bad.push('お金の合計がずれた ' + sum);
  g.P.forEach((q, i) => { if (!Number.isInteger(q.c)) bad.push('お金が整数でない'); if (q.c < 0 && !(i === g.cur && g.ask?.t === 'debt')) bad.push(i + ' がマイナスのまま'); if (q.st.some(x => x < 0 || !Number.isInteger(x))) bad.push('株の数がおかしい'); });
  for (const i in g.own) if (!(g.own[i].o >= 0 && g.own[i].o < g.P.length && g.own[i].lv >= 1 && g.own[i].lv <= 5)) bad.push('お店の持ち主がおかしい');
  AREAS.forEach(a => { if (!(kabu(g, a.id) >= 3)) bad.push('株の値段がおかしい'); }); for (const n in g.bag) if (!NODES[n] || !(g.bag[n] > 0)) bad.push('ふくろがおかしい');
  return bad;
}
