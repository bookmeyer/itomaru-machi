// 画面の流れ・操作・対戦の進行
import * as R from './rules.js';
import { View, unpic } from './view.js';
import { SKINS, skinOf } from './skins.js';
import { bot } from './ai.js';
import * as snd from './sound.js';
import { Room, newCode, newId, cleanCode, cleanName, okCode, BROKERS } from './net.js';

const $ = s => document.querySelector(s), body = document.body, ui = $('#ui'), cv = $('#cv');
const el = (t, a = {}, ...k) => { const e = document.createElement(t); for (const [n, v] of Object.entries(a)) if (n.startsWith('on')) e.addEventListener(n.slice(2), v); else if (n === 'class') e.className = v; else if (v === true) e.setAttribute(n, ''); else if (v !== false && v != null) e.setAttribute(n, v); e.append(...k.flat().filter(x => x != null && x !== false)); return e; };
const store = (s, k) => ({ get() { try { return JSON.parse(s().getItem(k)); } catch { return null; } }, set(v) { try { v == null ? s().removeItem(k) : s().setItem(k, JSON.stringify(v)); } catch {} } });
const prefs = store(() => localStorage, 'hanabi.set'), sess = store(() => sessionStorage, 'hanabi.now');
const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname), qs = new URLSearchParams(location.search);
// 試し版の置き場所では、外との通信が止められている
const TRIAL = /claude/.test(location.hostname) || !!globalThis.claude || (local && qs.has('trial'));
const P = { name: '', lv: 1, foe: 1, skin: 'matsuri', sound: true, music: true, btn: true, lite: false, calm: matchMedia('(prefers-reduced-motion:reduce)').matches, best: 0, seen2: false, ...prefs.get() };
P.name = cleanName(P.name); if (!R.LEVELS[P.lv]) P.lv = 1; if (!R.LEVELS[P.foe]) P.foe = 1;
const keep = () => prefs.set(P);

const view = new View(cv);
let M = null;      // いまの勝負
let net = null;    // { room, code, role, dev, peer, heard, ctl, rdy }
let home = true, demoT = 0, last = 0, toastT;

/* ---------- 見た目と設定 ---------- */
const safe = () => parseFloat(getComputedStyle($('#hud')).top) || 0;
function applySet() {
  const s = skinOf(P.skin); P.skin = s.id; body.dataset.skin = s.id; $('meta[name=theme-color]').content = s.theme; body.classList.toggle('btns', P.btn);
  snd.setOn(P.sound); snd.setMusic(P.music); snd.setSkin(s.id); view.lite = P.lite; view.calm = P.calm; view.buzz = true; view.skin = s; relayout(); keep();
}
function relayout() { view.top = safe() + 56; view.foe = !(M && M.mode === 'solo'); view.pad = P.btn && !matchMedia('(max-height:480px) and (orientation:landscape)').matches ? $('#pad').offsetHeight || 104 : 0; view.layout(); }
function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 2400); }
function screen(cls, ...kids) { ui.className = 'on ' + cls; ui.replaceChildren(...kids); ui.scrollTop = 0; }
const hide = () => { ui.className = ''; ui.replaceChildren(); };
const btn = (t, f, c = 'go', a = {}) => el('button', { class: c, onclick: () => { snd.unlock(); snd.play('tap'); f(); }, ...a }, t);
const seg = (id, list, cur, f) => el('div', { class: 'seg', id, role: 'group' }, list.map(([v, t]) => el('button', { 'aria-pressed': String(v === cur), onclick: e => { snd.unlock(); snd.play('tap'); for (const b of e.currentTarget.parentNode.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); f(v); } }, t)));
const lvSeg = (id, cur, f) => seg(id, R.LEVELS.map((l, i) => [i, l.name]), cur, f);

/* ---------- タイトル ---------- */
function title() {
  M = null; home = true; body.dataset.at = 'title'; $('#big').textContent = ''; snd.stop(); sess.set(null); view.reset(); relayout();
  const s = skinOf(P.skin);
  screen('home', el('div', {}, el('h1', {}, s.title), el('p', {}, s.lead)),
    el('div', { class: 'menu' },
      el('div', { class: 'worlds', role: 'group', 'aria-label': '見た目をえらぶ' }, SKINS.map(k => { const c = el('canvas', { width: 220, height: 108 }); thumb(c, k); return el('button', { 'aria-pressed': String(k.id === P.skin), onclick: () => { P.skin = k.id; applySet(); snd.unlock(); snd.play('tap'); title(); } }, c, k.name); })),
      btn('スマホ2台で対戦', TRIAL ? trialNote : netMenu), btn('コンピューターと対戦', cpuMenu, 'alt'), btn('ひとりでじっくり', soloMenu, 'alt'),
      el('div', { class: 'row' }, btn('遊び方', () => how(title), 'alt'), btn('設定', () => settings(title), 'alt'))));
}
function thumb(cv, k) { const c = cv.getContext('2d'); c.save(); c.scale(.56, .56); k.bg(c, 393, 300); c.restore(); const s = 48, o = document.createElement('canvas'); for (const [v, x, y, z] of [[1, 20, 56, 1], [3, 68, 56, 1], [8, 116, 56, 1], [5, 164, 56, 1], [2, 68, 8, 1]]) { o.width = o.height = s; const q = o.getContext('2d'); v === 8 ? k.bomb(q, s, 0) : k.block(q, s, v); c.drawImage(o, x, y); } }
const trialNote = () => screen('home sheet', el('div', { class: 'card' }, el('h2', {}, 'スマホ2台で対戦'), el('p', {}, 'この試し版の置き場所では、スマホどうしの通信ができません。インターネットに公開すると、部屋を作って、番号・QR・リンクで相手を呼べます。'), btn('コンピューターと対戦', cpuMenu), btn('もどる', title, 'alt')));
const first = go => () => P.seen2 ? go() : how(go, 'はじめる');
function cpuMenu() { screen('home sheet', el('div', { class: 'card' }, el('h2', {}, 'コンピューターと対戦'), el('label', { class: 'f' }, '自分の速さ', lvSeg('myLv', P.lv, v => { P.lv = v; keep(); })), el('p', { class: 'dimtx' }, '「はじめて」は、おじゃまブロックが半分になります。'), el('label', { class: 'f' }, '相手の強さ', lvSeg('foeLv', P.foe, v => { P.foe = v; keep(); })), btn('はじめる', first(() => startLocal('cpu'))), btn('もどる', title, 'alt'))); }
function soloMenu() { screen('home sheet', el('div', { class: 'card' }, el('h2', {}, 'ひとりでじっくり'), el('p', { class: 'c' }, '少しずつ速くなります。どこまで点をのばせるか。'), P.best ? el('p', { class: 'c' }, `いちばんの記録 ${P.best.toLocaleString()}点`) : null, el('label', { class: 'f' }, 'はじめの速さ', lvSeg('soloLv', P.lv, v => { P.lv = v; keep(); })), btn('はじめる', first(() => startLocal('solo'))), btn('もどる', title, 'alt'))); }

function settings(back) {
  const sw = (k, a, b) => seg('s-' + k, [[true, a], [false, b]], P[k], v => { P[k] = v; applySet(); if (k === 'music' && v && M && M.ph === 'play') snd.start(); });
  screen(back === title ? 'home sheet' : 'dim', el('div', { class: 'card' }, el('h2', {}, '設定'), el('div', { class: 'set' },
    '操作のボタン', sw('btn', '出す', '出さない'), '音', sw('sound', '入', '切'), '曲', sw('music', '入', '切'), '動きの重さ', sw('lite', '軽い', 'きれい'), 'ゆれと光', sw('calm', 'ひかえめ', 'しっかり')),
    btn('もどる', back), btn('使った素材と部品', () => credits(back), 'alt')));
}
async function credits(back) { let t = ''; try { t = await (await fetch('LICENSES.txt')).text(); } catch { t = '読みこめませんでした。'; } screen('home sheet', el('div', { class: 'card' }, el('h2', {}, '使った素材と部品'), el('pre', {}, t), btn('もどる', () => settings(back)))); }

/* ---------- 遊び方 ---------- */
const HOW = [
  [['.11......', '.1.......', '.........', '22.3344.5', '22833.445'], ['.........', '.11......', '.1.......', '22.3344.5', '22833.445'], ['.........', '.........', '.........', '2213344.5', '228331445'], '動かす', () => (P.btn ? '下の大きなボタンで動かす。盤面を' : '盤面を') + '指で横になぞっても動き、軽くたたくと回り、下へはらうと一気に落ちる。'],
  [['.........', '.........', '6........', '66.555..1', '2283.3441'], ['.........', '.........', '6........', '66.555..1', '228333441', 'x'], ['.........', '.........', '.........', '6......#1'.replace('#', '.'), '6....3441'], 'そろえて爆発', () => '横1列がそろうと、その列の爆弾が爆発。爆弾がない列は消えずに残り、次の爆発を大きくする。'],
  [['.........', '.88......', '.88.....5', '6653..1.5', '665332115'], ['.........', '.9a......', '.bc.....5', '6653..1.5', '665332115'], ['.........', '.9a......', '.bc.....5', '665344115', '665342115', 'y'], '大玉と連鎖', () => '爆弾を2×2に集めると大玉になり、広く吹き飛ばす。爆風に当たった爆弾も、次々に爆発する。'],
];
function how(back, label = 'わかった') {
  P.seen2 = true; keep(); let t = 0; const cs = [], rows = HOW.map(([a, b, c, h, p]) => { const q = el('canvas', { width: 252, height: 202 }); cs.push([q, [a, b, c]]); return el('div', { class: 'how' }, q, el('p', {}, el('b', {}, h), el('br'), p())); });
  screen('home sheet', el('div', { class: 'card' }, el('h2', {}, '遊び方'), rows, el('p', { class: 'dimtx' }, '対戦では、大きな爆発や連鎖で、相手の下からおじゃまブロックがせり上がる。上まで積もったら負け。先に2本取ったら勝ち。'), btn(label, back)));
  const draw = () => { if (!cs[0][0].isConnected) return; for (const [q, fr] of cs) { const c = q.getContext('2d'), f = fr[t % 3], s = 28; const K = view.skin; c.fillStyle = K.light ? '#ffeee8' : '#1c0d1b'; if (K.id === 'deep') c.fillStyle = '#052a37'; c.fillRect(0, 0, 252, 202); c.save(); c.translate(0, 30); f.slice(0, 5).forEach((r, y) => [...r].forEach((h, x) => { const v = h === '.' ? 0 : parseInt(h, 16); if (v) view.cell(c, v, x * s, y * s, s, view.sp); })); if (f[5]) { c.fillStyle = `rgba(${K.band},.6)`; c.fillRect(0, (f[5] === 'y' ? 3 : 4) * s, 252, s * (f[5] === 'y' ? 2 : 1)); } c.restore(); } t++; setTimeout(draw, 950); }; draw();
}

/* ---------- 勝負（コンピューター・ひとり） ---------- */
const seedOf = () => crypto.getRandomValues(new Uint32Array(1))[0] >>> 1;
function begin(mode) { home = false; body.dataset.at = 'play'; hide(); view.reset(); relayout(); requestAnimationFrame(relayout); }
function startLocal(mode) { M = { mode, w: [0, 0], r: 0 }; begin(); nextRound(); }
function nextRound(seed = seedOf()) {
  M.r++; M.g = R.create({ seed, lv: P.lv, junkSeed: seed ^ 0x55aa }); M.took = 0; M.res = null; M.ph = 'count'; M.t = 2400; M.cn = 4; M.grace = 0;
  if (M.mode === 'cpu') { M.f = R.create({ seed, lv: P.foe, junkSeed: seed ^ 0x1234 }); M.bot = bot(P.foe); M.ftook = 0; }
  view.reset(); view.offs.clear(); hudDraw(); save();
}
function hudDraw() {
  if (!M) return; const st = n => [0, 1].map(i => { const s = document.createElement('s'); if (i < n) s.className = 'on'; return s; });
  $('#me b').textContent = P.name || 'あなた'; $('#me i').replaceChildren(...(M.mode === 'solo' ? [] : st(M.w[0]))); $('#you').style.visibility = M.mode === 'solo' ? 'hidden' : ''; $('#you b').textContent = M.mode === 'net' ? net?.peer?.n || 'あいて' : '相手'; $('#you i').replaceChildren(...st(M.w[1]));
}
const clock = ms => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
function bigText(t, sub) { const b = $('#big'); b.replaceChildren(); if (t) { const s = el('span', {}, t); if (sub) s.append(el('small', {}, sub)); b.append(s); } }
function events(g) { for (const e of g.ev) { view.on(e, g); if (e.t === 'boom') { const big = e.bombs.some(b => b.big); snd.play('boom', .2 + e.n * .13 + e.gone.length / 100 + (big ? .3 : 0)); } else if (e.t !== 'dead' && e.t !== 'done' && e.t !== 'settle') snd.play(e.t); } g.ev.length = 0; }
const act = a => { if (M && M.ph === 'play' && !M.hold) { R.input(M.g, a); } };

function step(dt) {
  if (!M || M.hold) return; const g = M.g;
  if (M.ph === 'count') { M.t -= dt; const n = Math.ceil(M.t / 700); if (n !== M.cn && n >= 0) { M.cn = n; if (n > 0) { bigText(n > 3 ? 3 : n, M.mode === 'solo' ? '' : `${M.r}本目`); snd.play('count'); } } if (M.t <= 0) { M.ph = 'play'; bigText('はじめ!'); snd.play('go'); snd.setHeat(0); snd.start(); setTimeout(() => { if (M?.ph === 'play') bigText(); }, 600); } return; }
  if (M.ph === 'res') { M.t -= dt; if (M.t <= 0) afterRes(); return; }
  if (M.ph !== 'play') return;
  const was = g.phase; R.tick(g, dt); if (M.mode === 'cpu') { M.bot(M.f, dt, a => R.input(M.f, a)); R.tick(M.f, dt); for (const e of M.f.ev) if (e.t === 'boom') view.foeBoom(1); M.f.ev.length = 0; let d = g.atk - M.took; if (d > 0) { M.took = g.atk; R.receive(M.f, d); } d = M.f.atk - M.ftook; if (d > 0) { M.ftook = M.f.atk; R.receive(g, d); } }
  const sig = `${g.pieces}|${g.phase}|${g.p?.x}|${g.p?.y}|${g.inc}|${g.atk}`; if (sig !== M.sig) { M.sig = sig; if (M.mode === 'net') net.room.send(); if (g.pieces !== M.saved) { M.saved = g.pieces; save(); } }
  let h = 0; for (let y = 0; y < 10; y++) for (let x = 0; x < R.W; x++) if (g.b[y * R.W + x]) { h = 1; y = 99; break; } if (h !== M.hot) { M.hot = h; snd.setHeat(h); }
  if (M.mode === 'solo') { if (g.phase === 'dead') soloEnd(); return; }
  if (M.mode === 'cpu') { const j = R.judge(g.phase === 'dead', M.f.phase === 'dead'); if (j) roundEnd(j === 'draw' ? 'draw' : j === 'A' ? 'me' : 'you'); return; }
  if (g.phase === 'dead' && was !== 'dead') { net.room.send(true); setTimeout(() => net?.room.send(true), 200); bigText('', ''); }
  netJudge(dt);
}
// who: me / you / draw
function roundEnd(who) {
  M.res = who; if (who === 'me') M.w[0]++; if (who === 'you') M.w[1]++; showRes(who);
}
function showRes(who) { M.ph = 'res'; M.t = 2600; snd.stop(); snd.play(who === 'me' ? 'win' : who === 'you' ? 'lose' : 'big'); bigText(who === 'draw' ? '引き分け' : who === 'me' ? 'やった!' : 'ざんねん', who === 'draw' ? 'もう1本' : `${M.w[0]} 対 ${M.w[1]}`); hudDraw(); save(); }
function afterRes() { if (M.mode === 'net') return hostNext(); if (Math.max(...M.w) >= 2) final(); else nextRound(); }
const facts = g => el('div', { class: 'facts' }, [[g.boomed, '吹き飛ばした数'], [g.chainMax, 'いちばんの連鎖'], [clock(g.t), '時間']].map(([b, s]) => el('div', {}, el('b', {}, String(b)), el('small', {}, s))));
function final() { M.ph = 'fin'; bigText(); sess.set(null); const win = M.w[0] > M.w[1]; screen('dim', el('div', { class: 'card' }, el('h2', {}, win ? '勝ち!' : '負け'), el('div', { class: 'score' }, `${M.w[0]} 対 ${M.w[1]}`), facts(M.g), btn('もう一度', () => startLocal('cpu')), btn('強さを変える', () => { title(); cpuMenu(); }, 'alt'), btn('タイトルへ', title, 'alt'))); }
function soloEnd() { M.ph = 'fin'; snd.stop(); snd.play('lose'); sess.set(null); const s = M.g.score, rec = s > P.best; if (rec) { P.best = s; keep(); } screen('dim', el('div', { class: 'card' }, el('h2', {}, rec ? '新記録!' : 'おしまい'), el('div', { class: 'score' }, s.toLocaleString() + '点'), rec ? null : el('p', { class: 'c' }, `いちばんの記録 ${P.best.toLocaleString()}点`), facts(M.g), btn('もう一度', () => startLocal('solo')), btn('タイトルへ', title, 'alt'))); }
function pause() {
  if (!M || M.ph === 'fin') return; const on = M.mode !== 'net'; if (on) { M.hold = true; snd.stop(); }
  screen('dim', el('div', { class: 'card' }, el('h2', {}, on ? 'ひと休み' : 'メニュー'), on ? null : el('p', { class: 'c' }, '対戦中は、時間は止まりません。'), btn('つづける', resume), btn('遊び方', () => how(pause), 'alt'), btn('設定', () => settings(pause), 'alt'), btn(M.mode === 'net' ? '部屋を出る' : 'やめる', () => { leave(); title(); }, 'alt')));
}
function resume() { hide(); relayout(); if (M && M.mode !== 'net') { M.hold = false; if (M.ph === 'play') snd.start(); } }

/* ---------- 途中の控え（読みこみ直しても続けられる） ---------- */
const pack = () => M && M.ph !== 'fin' ? { mode: M.mode, g: M.g, f: M.f, w: M.w, r: M.r, took: M.took, ftook: M.ftook, ph: M.ph, key: M.key, lv: P.lv, foe: P.foe, net: net && { code: net.code, role: net.role, dev: net.dev, ctl: net.ctl, rdy: net.rdy } } : net ? { mode: 'net', net: { code: net.code, role: net.role, dev: net.dev, ctl: net.ctl, rdy: net.rdy } } : null;
const save = () => sess.set(pack());
function restore(s) {
  try {
    if (!s) return false;
    if (s.mode === 'net') { if (TRIAL || !okCode(s.net?.code)) return false; openRoom(s.net.code, s.net.role, s.net); if (s.g) { M = { mode: 'net', g: s.g, w: s.w, r: s.r, took: s.took, key: s.key, ph: s.ph === 'count' ? 'play' : s.ph, t: 2600 }; begin(); hudDraw(); } else lobby(); return true; }
    P.lv = s.lv; P.foe = s.foe; M = { mode: s.mode, g: s.g, f: s.f, w: s.w, r: s.r, took: s.took, ftook: s.ftook, ph: s.ph, t: 2400, cn: 4, bot: s.mode === 'cpu' ? bot(s.foe) : null }; begin(); hudDraw(); pause(); return true;
  } catch { M = null; return false; }
}

/* ---------- スマホ2台で対戦 ---------- */
const nameBox = () => el('label', { class: 'f' }, '呼び名（8文字まで。本名でなくて大丈夫）', el('input', { id: 'nm', maxlength: 8, autocomplete: 'off', value: P.name, placeholder: 'あなた', oninput: e => { P.name = cleanName(e.target.value); keep(); } }));
function netMenu(code = '') {
  const inp = el('input', { id: 'code', maxlength: 8, autocomplete: 'off', autocapitalize: 'characters', inputmode: 'latin', placeholder: '番号', value: typeof code === 'string' ? code : '', 'aria-label': '部屋の番号' });
  const join = () => { const c = cleanCode(inp.value); if (!okCode(c)) return toast('番号は6文字です。0・1・I・L・Oは使いません'); enter(c, 'g'); };
  const has = typeof code === 'string' && code;
  screen('home sheet', el('div', { class: 'card' }, el('h2', {}, 'スマホ2台で対戦'), nameBox(), el('label', { class: 'f' }, '自分の速さ', lvSeg('netLv', P.lv, v => { P.lv = v; keep(); })), has ? null : btn('部屋を作る', () => enter(newCode(), 'h')), el('p', { class: 'c dimtx' }, has ? 'この部屋に入ります' : '相手の部屋に入るときは、番号を入れる'), inp, btn('部屋に入る', join, has ? 'go' : 'alt'), btn('もどる', () => { clearHash(); title(); }, 'alt')));
}
const clearHash = () => { try { history.replaceState(null, '', location.pathname + location.search); } catch {} };
function enter(code, role) { if (!globalThis.mqtt || !crypto.subtle) return toast('この画面では通信が使えません'); openRoom(code, role); lobby(); }
function openRoom(code, role, old) {
  leave(); net = { code, role, dev: old?.dev || newId(), peer: null, heard: 0, rdy: old?.rdy || 0, full: false, ctl: role === 'h' ? old?.ctl || { m: 0, r: 0, seed: 0, ph: 'lobby', w: [0, 0], last: '', to: '' } : null, t0: performance.now() };
  const brokers = local && qs.get('broker') ? qs.get('broker').split(',') : BROKERS;
  net.room = new Room({ code, dev: net.dev, role, mqtt: globalThis.mqtt, brokers, state: netState, onPeer, onNet: () => { if (!M) lobbyDraw(); } }); net.room.open().catch(() => toast('通信の準備ができませんでした')); save();
}
function leave() { if (net) { net.room.close(); net = null; } sess.set(null); }
const keyOf = c => `${c.m}.${c.r}`;
const netState = () => ({ n: P.name || (net.role === 'h' ? 'あなた' : 'おきゃく'), lv: P.lv, rdy: net.rdy, rk: M?.key || '0.0', atk: M?.g?.atk || 0, inc: M?.g?.inc || 0, dead: M?.g?.phase === 'dead' ? 1 : 0, pic: M?.g && (M.ph === 'play' || M.ph === 'res') ? R.picture(M.g) : '', away: document.hidden ? 1 : 0, ctl: net.role === 'h' ? net.ctl : null });
function onPeer(m) {
  if (!net) return; const now = performance.now();
  if (m.bye) { if (net.peer?.d === m.d) { net.bye = now; } return; }
  if (net.role === 'h') { if (m.role !== 'g') return; if (!net.ctl.to) { net.ctl.to = m.d; save(); net.room.send(true); } if (m.d !== net.ctl.to) { if (now - net.heard > 25000 && (!M || M.ph === 'fin')) { net.ctl.to = m.d; net.room.send(true); } else return; } }
  else { if (m.role !== 'h' || !m.ctl) return; net.full = m.ctl.to && m.ctl.to !== net.dev; if (net.full) return lobbyDraw(); }
  const fresh = !net.peer || net.peer.d !== m.d; net.peer = m; net.heard = now; net.bye = 0; if (fresh) { snd.play('big'); hudDraw(); }
  if (net.role === 'g') follow(m.ctl); else maybeStart();
  if (M && m.rk === M.key) { const d = m.atk - M.took; if (d > 0 && M.ph !== 'fin') { M.took = m.atk; R.receive(M.g, Math.min(40, d)); } const p = M.pic; M.pic = m.pic ? unpic(m.pic) : []; if (p && p.filter(Boolean).length - M.pic.filter(Boolean).length > 6) view.foeBoom(1); M.finc = m.inc; M.fdead = m.dead; }
  if (!M || M.ph === 'fin') lobbyDraw();
}
function maybeStart() { const c = net.ctl, n = c.m + 1; if ((c.ph === 'lobby' || c.ph === 'fin') && net.rdy === n && net.peer?.rdy === n) { Object.assign(c, { m: n, r: 1, seed: seedOf(), ph: 'play', w: [0, 0], last: '' }); playNet(c); net.room.send(true); } }
function playNet(c) { const k = keyOf(c); if (M?.key === k) return; M = { mode: 'net', w: net.role === 'h' ? c.w.slice() : [c.w[1], c.w[0]], r: c.r - 1, key: k, pic: [] }; begin(); nextRound(c.seed); }
// 入った側は、部屋を作った側の進行に合わせる
function follow(c) {
  net.ctl = c; const k = keyOf(c), mine = c.last === 'B' ? 'me' : c.last === 'A' ? 'you' : 'draw';
  if (c.ph === 'play') playNet(c);
  else if (c.ph === 'res' && M && M.key === k && M.ph !== 'res') { M.w = [c.w[1], c.w[0]]; showRes(mine); M.t = 1e9; }
  else if (c.ph === 'fin' && M && M.ph !== 'fin' && M.key === k) { M.w = [c.w[1], c.w[0]]; netFinal(); }
  else if (c.ph === 'fin' && !M && ui.dataset.lob !== '1') lobby();
}
function netJudge(dt) {
  if (net.role !== 'h') return; const c = net.ctl, a = M.g.phase === 'dead', b = net.peer?.rk === M.key && net.peer.dead; if (!a && !b) return;
  M.grace += dt; if (!(a && b) && M.grace < 700) return; // ほぼ同時の負けは引き分けにするため、少し待つ
  c.last = a && b ? 'draw' : a ? 'B' : 'A'; if (c.last === 'A') c.w[0]++; if (c.last === 'B') c.w[1]++; c.ph = 'res'; M.w = c.w.slice(); showRes(c.last === 'A' ? 'me' : c.last === 'B' ? 'you' : 'draw'); net.room.send(true);
}
function hostNext() { if (net.role !== 'h') return; const c = net.ctl; if (Math.max(...c.w) >= 2) { c.ph = 'fin'; netFinal(); } else { c.r++; c.seed = seedOf(); c.ph = 'play'; playNet(c); } net.room.send(true); }
function netFinal() { M.ph = 'fin'; bigText(); snd.stop(); save(); const win = M.w[0] > M.w[1]; screen('dim', el('div', { class: 'card' }, el('h2', {}, win ? '勝ち!' : '負け'), el('div', { class: 'score' }, `${M.w[0]} 対 ${M.w[1]}`), facts(M.g), el('p', { class: 'c', id: 'again' }), el('label', { class: 'f' }, '自分の速さ', lvSeg('reLv', P.lv, v => { P.lv = v; keep(); net.room.send(); })), btn('もう一度', ready, 'go', { id: 'rdy' }), btn('部屋を出る', () => { leave(); clearHash(); title(); }, 'alt'))); lobbyDraw(); }
function ready() { if (!net?.ctl) return; net.rdy = net.ctl.m + 1; save(); net.room.send(true); if (net.role === 'h') maybeStart(); lobbyDraw(); }
function lobby() {
  M = null; home = true; body.dataset.at = 'title'; snd.stop(); view.reset(); relayout(); const host = net.role === 'h', url = location.origin + location.pathname + '#r-' + net.code;
  let qr = null; if (host && globalThis.qrcode) { const q = globalThis.qrcode(0, 'M'); q.addData(url); q.make(); const n = q.getModuleCount(), c = el('canvas', { width: n * 6, height: n * 6, role: 'img', 'aria-label': '部屋に入るQR' }), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, n * 6, n * 6); x.fillStyle = '#000'; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (q.isDark(i, j)) x.fillRect(j * 6, i * 6, 6, 6); qr = el('div', { class: 'qr' }, c); }
  const copy = async () => { try { await navigator.clipboard.writeText(url); toast('リンクをコピーしました'); } catch { toast('番号を伝えてください： ' + net.code); } };
  screen('home sheet', el('div', { class: 'card' }, el('h2', {}, '対戦の部屋'), el('div', { class: 'code' }, net.code), host ? el('div', { id: 'inv', style: 'display:grid;gap:10px' }, qr, el('div', { class: 'row' }, btn('リンクをコピー', copy, 'alt'), navigator.share ? btn('送る', () => navigator.share({ title: skinOf(P.skin).title, text: '対戦しよう。部屋の番号は ' + net.code, url }).catch(() => {}), 'alt') : null)) : null,
    el('div', { class: 'vs' }, el('div', { id: 'pA' }), '対', el('div', { id: 'pB' })), el('p', { class: 'c', id: 'again' }), el('label', { class: 'f' }, '自分の速さ', lvSeg('lobLv', P.lv, v => { P.lv = v; keep(); net.room.send(true); lobbyDraw(); })), btn('準備OK', ready, 'go', { id: 'rdy' }), btn('部屋を出る', () => { leave(); clearHash(); title(); }, 'alt'))); lobbyDraw();
}
const here = () => net?.peer && !net.bye && performance.now() - net.heard < 6000;
function lobbyDraw() {
  const t = $('#again'); if (!t || !net) return; const on = here(), n = (net.ctl?.m || 0) + 1, me = net.rdy === n, you = on && net.peer.rdy === n, r = $('#rdy');
  const box = (q, nm, lv, ok) => { const e = $(q); if (!e) return; e.className = ok ? 'ok' : ''; e.replaceChildren(el('b', {}, nm), el('small', {}, lv)); };
  box('#pA', P.name || 'あなた', R.LEVELS[P.lv].name + (me ? '・準備OK' : ''), me); box('#pB', on ? net.peer.n : '待っています', on ? R.LEVELS[net.peer.lv].name + (you ? '・準備OK' : '') : '…', you);
  const inv = $('#inv'); if (inv) inv.style.display = on ? 'none' : 'grid';
  const s = net.full ? 'この部屋は、もう2人そろっています' : !net.room.online ? (performance.now() - net.t0 > 12000 ? 'つながりにくいようです。電波を確かめてください' : 'つないでいます…') : !on ? (net.peer ? '相手の電波を待っています' : net.role === 'h' ? '相手が入るのを待っています' : performance.now() - net.t0 > 9000 ? '部屋が見つかりません。番号と、相手の画面を確かめてください' : '部屋をさがしています…') : me && !you ? '相手の準備を待っています' : you && !me ? '相手は準備OKです' : '2人とも準備OKで、はじまります';
  if (t.textContent !== s) t.textContent = s; r.disabled = !on || me; r.style.display = !M && !on ? 'none' : '';
}
// 相手の電波が切れたら、2人とも止めて待つ
function linkWatch() {
  if (!net) return; if (!M || M.ph === 'fin') { lobbyDraw(); return; } const now = performance.now(), lost = net.bye ? now - net.bye > 1500 : !net.heard || now - net.heard > 3500 || net.peer.away;
  if (lost && !M.wait) { M.wait = now; M.hold = true; snd.stop(); waitCard(); } else if (!lost && M.wait) { M.wait = 0; M.hold = false; hide(); if (M.ph === 'play') { snd.start(); bigText('再開!'); setTimeout(() => { if (M?.ph === 'play') bigText(); }, 700); } }
}
function waitCard() { screen('dim', el('div', { class: 'card' }, el('h2', {}, net.bye ? '相手が席を外しました' : '電波を待っています'), el('p', { class: 'c' }, 'いまのところで止めています。もどったら、続きから始まります。'), btn('待つのをやめて、タイトルへ', () => { leave(); clearHash(); title(); }, 'alt'))); }

/* ---------- 操作 ---------- */
// なぞる：横は少し動かすだけで1マス。下は、さっと動かせば指を離す前でも一気に落ちる。ゆっくりなら1段ずつ
let tch = null;
const FLICK = 32, FIRST = 9;
for (const n of ['touchstart', 'touchmove']) for (const e of [cv, $('#pad')]) e.addEventListener(n, v => { if (v.cancelable) v.preventDefault(); }, { passive: false }); // 画面のほうが動いてしまうのを防ぐ
cv.addEventListener('pointerdown', e => { snd.unlock(); if (tch && e.timeStamp - tch.last < 3000) return; const t = e.timeStamp; tch = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t, n: M?.g?.pieces, last: t, mv: 0, far: 0, hx: -1e9, tr: [[t, e.clientX, e.clientY]] }; try { cv.setPointerCapture(e.pointerId); } catch {} });
// 直前 0.15秒の動きが、下向きのはらいか
const flick = t => { const a = t.tr[0], b = t.tr[t.tr.length - 1], dy = b[2] - a[2]; return dy >= FLICK && dy > Math.abs(b[1] - a[1]) * 1.3; };
function drag(e) {
  const t = tch, now = t.last = e.timeStamp, x = e.clientX, y = e.clientY; t.far = Math.max(t.far, Math.hypot(x - t.x0, y - t.y0)); t.tr.push([now, x, y]); while (t.tr.length > 2 && now - t.tr[0][0] > 170) t.tr.shift();
  if (t.done || !M?.g || M.ph !== 'play') return;
  if (t.n !== M.g.pieces) { t.n = M.g.pieces; t.x = x; t.y = y; t.wait = now + 120; t.tr = [[now, x, y]]; return; } // 次のブロックに変わった直後は、はらいの続きを数えない
  if (!(now < t.wait) && M.g.phase === 'play' && flick(t)) { act('H'); t.done = 1; return; }
  const s = Math.max(15, Math.min(30, view.L.cell * .72)); let dx = x - t.x; const dy = y - t.y;
  for (let need = t.mv ? s : FIRST; Math.abs(dx) >= need && Math.abs(x - t.x0) + (t.mv ? 99 : 0) > Math.abs(y - t.y0) * .8; need = s) { act(dx < 0 ? 'L' : 'R'); t.x += Math.sign(dx) * need; dx = x - t.x; t.mv = 1; t.hx = now; t.y = y; }
  if (dy >= s && dy > Math.abs(dx) * 1.3 && now - t.t > 260 && now - t.hx > 160) { act('D'); t.y = y; t.mv ||= 2; t.x = x; }
}
cv.addEventListener('pointermove', e => { if (tch && e.pointerId === tch.id) drag(e); });
const up = e => {
  const t = tch; if (!t || e.pointerId !== t.id) return; if (e.type === 'pointerup') drag(e); tch = null; snd.unlock(); if (t.done || !M?.g || M.ph !== 'play') return; const now = e.timeStamp, dy = t.tr[t.tr.length - 1][2] - t.y0;
  if (e.type === 'pointerup' && !t.mv && t.far < 12 && now - t.t < 450) act('T');
  else if (t.mv !== 1 && !(now < t.wait) && dy >= 26 && now - t.t < 420) act('H'); // 最後に指がゆるんでも、短い下向きなら落とす
};
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
for (const b of document.querySelectorAll('#pad button')) { let h; const k = b.dataset.k, off = () => { clearTimeout(h); b.classList.remove('on'); }; b.addEventListener('pointerdown', e => { e.preventDefault(); snd.unlock(); try { b.setPointerCapture(e.pointerId); } catch {} b.classList.add('on'); act(k); clearTimeout(h); if ('LRD'.includes(k)) { const f = () => { act(k); h = setTimeout(f, 60); }; clearTimeout(h); h = setTimeout(f, 200); } }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, off); b.addEventListener('click', e => { if (!e.detail) act(k); }); b.addEventListener('contextmenu', e => e.preventDefault()); }
const KEY = { ArrowLeft: 'L', ArrowRight: 'R', ArrowDown: 'D', ArrowUp: 'T', KeyX: 'T', KeyA: 'L', KeyD: 'R', KeyS: 'D', KeyW: 'T', Space: 'H' }, held = {};
addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; snd.unlock(); if (e.code === 'Escape' || e.code === 'KeyP') { if (M && !e.repeat) ui.classList.contains('on') ? (M.ph !== 'fin' && !M.wait && resume()) : pause(); return; } const k = KEY[e.code]; if (!k || !M || ui.classList.contains('on')) return; e.preventDefault(); if (e.repeat) return; act(k); if ('LRD'.includes(k)) { clearTimeout(held[e.code]); const f = () => { act(k); held[e.code] = setTimeout(f, 45); }; held[e.code] = setTimeout(f, 160); } });
addEventListener('keyup', e => { clearTimeout(held[e.code]); }); addEventListener('blur', () => { for (const k in held) clearTimeout(held[k]); });
$('#bPause').addEventListener('click', () => { snd.unlock(); pause(); });
addEventListener('contextmenu', e => { if (e.target.tagName !== 'INPUT') e.preventDefault(); }); document.addEventListener('gesturestart', e => e.preventDefault()); document.addEventListener('dblclick', e => e.preventDefault());
document.addEventListener('visibilitychange', () => { snd.sleep(document.hidden); if (document.hidden) { if (M && M.mode !== 'net' && (M.ph === 'play' || M.ph === 'count') && !M.hold) pause(); save(); net?.room.send(true); net && (net.hid = performance.now()); } else if (net) { if (performance.now() - (net.hid || 0) > 3000 || !net.room.online) net.room.revive(); net.room.send(true); } });
addEventListener('pagehide', save); addEventListener('resize', () => relayout()); addEventListener('pointerdown', () => snd.unlock(), { capture: true });

/* ---------- タイトルの絵 ---------- */
function hero(dt) {
  const L = view.L, c = view.c; if (!L) return; c.setTransform(view.d, 0, 0, view.d, 0, 0); c.globalAlpha = 1; view.skin.bg && c.drawImage(heroBg(), 0, 0, L.w, L.h);
  if (!ui.classList.contains('sheet')) { const top = ui.querySelector('h1')?.parentNode.getBoundingClientRect().bottom || 150, bot = ui.querySelector('.menu')?.getBoundingClientRect().top || L.h * .5, h = bot - top - 20; if (h > 60) { const s = Math.min(L.w / 7.6, h / 4.2), x0 = (L.w - s * 7) / 2, y0 = bot - s * 4 - 2, bob = Math.sin(demoT / 600) * s * .05; const A = ['..99...', '..99.5.', '1.338.6', '1133466'].map(r => [...r]); A.forEach((r, y) => r.forEach((v, x) => { if (v !== '.' && v !== '9') c.drawImage(view.sp[+v], x0 + x * s, y0 + y * s, s, s); })); c.drawImage(view.sp[9], x0 + 2 * s, y0 + bob - s * .04, s * 2, s * 2); } }
  demoT += dt; if (!P.calm && Math.floor(demoT / 1700) !== Math.floor((demoT - dt) / 1700)) { const s = view.L.cell, x = L.w * (.15 + Math.random() * .7), y = L.h * (.1 + Math.random() * .3), n = view.skin.sparks.length, i0 = Math.random() * n | 0, m = P.lite ? 12 : 44; for (let i = 0; i < m; i++) { const a = i / m * 6.283, v = s * (9 + Math.random() * 3) * (i % 2 ? 1 : .6); view.ps.push({ k: view.skin.style, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 0, m: .9 + Math.random() * .6, r: s * .16, i: (i0 + i % 2) % n, h: [] }); } }
  view.parts(c, dt / 1000);
}
let hb = null; function heroBg() { const k = P.skin + cv.width + 'x' + cv.height; if (hb?.k !== k) { const e = document.createElement('canvas'); e.width = cv.width; e.height = cv.height; const c = e.getContext('2d'); c.scale(view.d, view.d); view.skin.bg(c, view.w, view.h); e.k = k; hb = e; } return hb; }

/* ---------- まわす ---------- */
let watchT = 0, slow = 0, auto = false;
// なめらかに動かない端末では、自動で軽い表示にする
function gauge(dt) { if (P.lite || auto || document.hidden || dt > 240) return; slow = dt > 30 ? slow + dt : Math.max(0, slow - dt * 1.5); if (slow > 2500) { auto = true; view.lite = true; view.layout(); toast('なめらかに動くよう、軽い表示にしました'); } }
function loop(t) {
  requestAnimationFrame(loop); let dt = Math.min(250, t - last || 16); last = t; if (!view.L) return relayout(); if (t - watchT > 250) { watchT = t; linkWatch(); }
  if (home || !M?.g) return hero(Math.min(50, dt));
  if (M.ph === 'play') gauge(dt);
  for (let d = dt; d > 0; d -= 33) step(Math.min(33, d)); if (!M?.g) return; events(M.g);
  const foe = M.mode === 'cpu' ? { pic: pic(M.f), dead: M.f.phase === 'dead', inc: M.f.inc } : M.mode === 'net' ? { pic: M.pic || [], dead: M.fdead, inc: M.finc } : null;
  view.frame(M.g, foe, Math.min(50, dt)); const a = M.mode === 'solo' ? M.g.score.toLocaleString() + '点' : clock(M.g.t), m = $('#mid b'); if (m.textContent !== a) m.textContent = a;
}
function pic(g) { const b = g.b.slice(); if (g.p) R.put(b, g.p); return b.slice(R.HID * R.W); }

function boot(hot) {
  applySet(); const hash = () => { const m = location.hash.match(/^#r-([A-Za-z0-9]{6})$/); return m && okCode(cleanCode(m[1])) ? cleanCode(m[1]) : ''; }, c = hash(), s = hot?.now || sess.get();
  if (c && !TRIAL && s?.net?.code !== c) netMenu(c); else if (!restore(s)) title();
  addEventListener('hashchange', () => { const c = hash(); if (c && !TRIAL && net?.code !== c) { leave(); M = null; home = true; netMenu(c); } });
  requestAnimationFrame(loop);
}
const hot = globalThis.claude?.hot; hot?.snapshot?.(() => ({ now: pack() }));
Promise.race([document.fonts.load('20px ' + { matsuri: 'Dela', sweets: 'Mochiy', deep: 'Antique' }[P.skin], 'つぎ連鎖'), new Promise(r => setTimeout(r, 1500))]).catch(() => {}).then(() => hot?.ready ? hot.ready(boot) : boot(hot?.data));
if (local) globalThis.__t = { get M() { return M; }, get net() { return net; }, P, view, act, R, bot };
