import { NODES, AREAS, MARKS, SHOPS, ADJ, inArea, dirOf } from './board.js?v=3';
import * as R from './rules.js?v=3';
import { think } from './ai.js?v=3';
import { Room, MqttLink, BROKERS, findRoom, randId, randCode } from './net.js?v=3';
import { View } from './view.js?v=3';
import { sound, play as snd } from './sound.js?v=3';

const $ = s => document.querySelector(s), esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const K = 'itomaru-'; // ほかのアプリと保存場所を分けるための頭文字
const mem = {}; const ls = { get(k, d) { try { const v = localStorage.getItem(K + k); return v === null ? (mem[k] ?? d) : JSON.parse(v); } catch (e) { return mem[k] ?? d; } }, set(k, v) { mem[k] = v; try { localStorage.setItem(K + k, JSON.stringify(v)); } catch (e) {} }, del(k) { delete mem[k]; try { localStorage.removeItem(K + k); } catch (e) {} } };
const dev = ls.get('dev') || randId(10); ls.set('dev', dev);
const opt = Object.assign({ light: false, sound: false }, ls.get('opt', {})); const saveOpt = () => ls.set('opt', opt);
const yen = n => Math.round(n).toLocaleString('ja-JP');
const man = n => yen(n) + '万円';
const store = { load: rid => ls.get('room-' + rid, null), save: (rid, s) => { ls.set('room-' + rid, s); ls.set('last', { rid, at: Date.now(), ph: s.ph, local: !!room?.local, code: s.code }); } };
// 3日より古い部屋の控えだけ片づける（このゲームの分だけ）
try { for (const k of Object.keys(localStorage)) if (k.startsWith(K + 'room-')) { const s = JSON.parse(localStorage.getItem(k)); if (!s || Date.now() - s.at > 3 * 864e5) localStorage.removeItem(k); } } catch (e) {}

let room = null, view = null, shown = null, queue = [], working = false, disp = null, modal = null, sel = null, askKey = '', pend = 0;
const G = () => shown?.g, seatOf = i => shown.seats[i], colOf = i => R.COLORS[seatOf(i).color], nameOf = i => seatOf(i).name;
const iSit = () => room?.state?.seats.some(t => t.dev === dev && !t.cpu);

// ================= 画面の向き =================
const app = $('#app'); let rot = false;
function layout() {
  const w = window.innerWidth, h = window.innerHeight; rot = h > w; if (!document.body.classList.contains('play')) return;
  app.style.width = (rot ? h : w) + 'px'; app.style.height = (rot ? w : h) + 'px'; app.style.transform = rot ? `translate(${w}px,0) rotate(90deg)` : 'none'; app.classList.toggle('rot', rot); app.classList.toggle('low', Math.min(w, h) < 372); window.scrollTo(0, 0);
}
const appXY = (cx, cy) => rot ? [cy, window.innerWidth - cx] : [cx, cy];
function toLocal(cx, cy, el) { let [x, y] = appXY(cx, cy); for (let e = el; e && e !== app; e = e.offsetParent) { x -= e.offsetLeft - (e.parentElement?.scrollLeft || 0); y -= e.offsetTop; } return [x, y]; }
addEventListener('resize', layout); addEventListener('orientationchange', () => { layout(); setTimeout(layout, 350); }); window.visualViewport?.addEventListener('resize', layout);
for (const t of ['gesturestart', 'gesturechange']) document.addEventListener(t, e => e.preventDefault(), { passive: false });
let lastTap = 0; document.addEventListener('touchend', e => { const n = Date.now(); if (n - lastTap < 320 && document.body.classList.contains('play') && !e.target.closest('button,input')) e.preventDefault(); lastTap = n; }, { passive: false });
// 90度まわした画面でもずれないよう、送る動きは自分で計算する
let drag = null;
app.addEventListener('pointerdown', e => { const s = e.target.closest('.scroll'); drag = s && { s, y: appXY(e.clientX, e.clientY)[1], t: s.scrollTop, moved: false }; });
app.addEventListener('pointermove', e => { if (!drag) return; const d = appXY(e.clientX, e.clientY)[1] - drag.y; if (Math.abs(d) > 7) drag.moved = true; if (drag.moved) drag.s.scrollTop = drag.t - d; });
app.addEventListener('pointerup', () => { const d = drag; setTimeout(() => { if (drag === d) drag = null; }, 30); }); app.addEventListener('pointercancel', () => { drag = null; });
app.addEventListener('click', e => { if (drag?.moved) { e.stopPropagation(); e.preventDefault(); } }, true);

// ================= はじめの画面 =================
const base = () => location.href.split('#')[0].split('?')[0];
const linkOf = rid => base() + '#r=' + rid;
function toMenu(html) { document.body.className = 'menu'; if (view) view.off = true; app.style.transform = ''; $('#mbox').innerHTML = html; window.scrollTo(0, 0); }
const hero = `<div class="hero"><img src="img/title.jpg" alt=""><div><h1><span>井と丸</span>の街</h1><p>本屋さんの陣とりすごろく・1〜4人</p></div></div>`;
function home(msg) {
  leave(); if (location.hash) history.replaceState(null, '', base());
  const last = ls.get('last'), s = last && store.load(last.rid), ok = s && s.ph !== 'over' && Date.now() - last.at < 3 * 864e5;
  toMenu(`<div class="wide"><div class="col">${hero}</div><div class="col">${msg ? `<div class="panel"><p>${msg}</p></div>` : ''}
   ${ok ? `<button class="b ok" id="hCont">つづきから遊ぶ<small>${last.local ? '（この1台）' : '（部屋 ' + esc(s.code || '') + '）'}</small></button>` : ''}
   <button class="b go" id="hNew" style="min-height:64px;font-size:21px">部屋をつくる<small>みんなのスマホで</small></button>
   <button class="b" id="hJoin">部屋の番号で入る</button><button class="b" id="hOne">この1台をまわして遊ぶ</button>
   <div class="panel"><p class="note">サイコロをふって街をめぐり、本屋さんを買って大きくするゲームです。アプリもログインもいりません。遊ぶときは、スマホを横に持ってください。</p></div></div></div>`);
  if (ok) $('#hCont').onclick = () => enter(last.rid, { local: last.local, code: s.code });
  $('#hNew').onclick = () => who('あなたの名前', async me => { const rid = randId(22), code = randCode(); const s = R.newRoom({ rid, dev, now: Date.now() }); s.code = code; await enter(rid, { code, init: s }); sit(me); });
  $('#hJoin').onclick = joinByCode;
  $('#hOne').onclick = () => who('1人目の名前', async me => { const rid = 'one-' + randId(12); const s = R.newRoom({ rid, dev, now: Date.now() }); await enter(rid, { local: true, init: s }); sit(me); });
}
function who(title, done, { used = [], back = home, name } = {}) {
  const last = ls.get('me', {}); let piece = [last.piece, ...R.PIECES].find(p => p && !used.includes(p));
  toMenu(`<div class="panel col" id="who"><h2>${title}</h2><input class="t" id="wName" maxlength="8" placeholder="呼び名（8文字まで）" autocomplete="off" enterkeyhint="done" value="${esc(name ?? last.name ?? '')}">
   <div><div class="lab" style="margin-top:0">コマをえらぶ</div><div class="pieces">${R.PIECES.map(p => `<button data-p="${p}" ${used.includes(p) ? 'disabled' : ''} aria-label="${R.PIECE_NAME[p]}">${R.PIECE_ICON[p]}</button>`).join('')}</div><p class="note" id="wP"></p></div>
   <button class="b go" id="wOk">これではじめる</button><button class="b" id="wBack">もどる</button></div>`);
  const mark = () => { document.querySelectorAll('.pieces button').forEach(b => b.classList.toggle('on', b.dataset.p === piece)); $('#wP').textContent = R.PIECE_NAME[piece] + (piece === 'truck' ? '（井と丸運送）' : ''); }; mark();
  $('.pieces').onclick = e => { const b = e.target.closest('button'); if (b && !b.disabled) { piece = b.dataset.p; mark(); } };
  $('#wName').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };
  $('#wOk').onclick = async e => { const n = $('#wName').value.trim(); if (!n) { $('#wName').focus(); $('#wP').textContent = '呼び名を入れてください'; return; } e.target.disabled = true; const me = { name: n, piece, sid: randId(6) }; if (name === undefined) ls.set('me', { name: n, piece }); await done(me); };
  $('#wBack').onclick = () => back();
}
function joinByCode() {
  toMenu(`<div class="panel col"><h2>部屋の番号で入る</h2><p>部屋をつくった人の画面に出ている、6文字の番号を入れてください。</p><input class="t code" id="jc" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" inputmode="text"><p class="note" id="jm">大文字・小文字はどちらでも大丈夫です。</p><button class="b go" id="jg">入る</button><button class="b" id="jb">もどる</button></div>`);
  $('#jb').onclick = () => home(); $('#jc').onkeydown = e => { if (e.key === 'Enter') $('#jg').click(); };
  $('#jg').onclick = async () => {
    const c = $('#jc').value.normalize('NFKC').toUpperCase().replace(/[^A-Z0-9]/g, ''); if (c.length !== 6) { $('#jm').textContent = '6文字の番号を入れてください。'; return; }
    $('#jg').disabled = true; $('#jm').textContent = '部屋をさがしています…'; const r = await findRoom(c, mqtt); if (!$('#jg')) return;
    if (r.rid) return enter(r.rid, { code: c }); $('#jg').disabled = false; $('#jm').textContent = r.err === 'net' ? 'ネットにつながりませんでした。電波を確かめて、もう一度押してください。' : 'その番号の部屋が見つかりません。番号を確かめて、もう一度押してください。';
  };
}
async function enter(rid, { local = false, code, init } = {}) {
  leave(); document.body.className = 'menu'; toMenu('<div class="panel"><h2>部屋に入っています…</h2><p>つながるまで、少しお待ちください。</p></div>');
  if (!local) history.replaceState(null, '', base() + '#r=' + rid);
  room = new Room({ rid, code, dev, links: local ? [] : BROKERS.map(u => new MqttLink(u, mqtt)), reduce: R.reduce, store, onState, onNet });
  const my = room; await room.open(init || null);
  if (!room.state) { const t0 = Date.now(); const t = setInterval(() => { if (room !== my || my.state) return clearInterval(t); if (Date.now() - t0 > 20000) { clearInterval(t); home('部屋が見つかりませんでした。リンクが古いか、電波が弱いかもしれません。部屋をつくった人の画面を開いたまま、もう一度お試しください。'); } }, 500); }
}
function leave() { if (room) { room.close(); room = null; } queue = []; shown = null; working = false; closeModal(); lobbyKey = ''; sitting = false; view?.ways(0, null); view?.mark(null); lock(false); }
let sitting = false;
function sit(me) { const go = n => { if (!room) return; if (!room.submit({ t: 'sit', ...me }) && n < 20) setTimeout(() => go(n + 1), 400); }; go(0); sitting = false; lobbyKey = ''; menuFor(room?.state); }

// ---- 待ち合わせの画面 ----
let lobbyKey = '';
function menuFor(s) {
  if (!s) return;
  const mine = s.seats.filter(t => t.dev === dev && !t.cpu);
  if (s.ph !== 'lobby') { if (mine.length || watching) return startPlay(); return claimScreen(s); }
  watching = false; if (document.body.className !== 'menu') { document.body.className = 'menu'; if (view) view.off = true; }
  if (mine.length && sitting === 'join') sitting = false;
  if (!mine.length) { if (sitting || room.lost().length) return; if (s.seats.length >= 4) { toMenu(`<div class="panel col"><h2>席がいっぱいです</h2><p>4人までのゲームです。</p><button class="b" id="x1">最初の画面へ</button></div>`); $('#x1').onclick = () => home(); return; } sitting = 'join'; return who('あなたの名前', async me => { sit(me); }, { used: s.seats.map(t => t.piece) }); }
  if (sitting) return; lobby(s);
}
function lobby(s) {
  const key = JSON.stringify([s.seats, s.cfg, s.code, room.links.map(l => l.up), s.seats.map(t => room.isOn(t.dev))]); if (key === lobbyKey && $('#lGo')) return; lobbyKey = key;
  const c = s.cfg, y = window.scrollY, online = !room.local;
  toMenu(`<div class="wide"><div class="col">${online ? `<div class="panel"><h2>みんなを呼ぶ</h2><div class="codebox"><div class="qr" id="qr"></div><div><p class="note" style="margin:0">カメラでQRを読むか、番号を入れます</p><b class="n">${esc(s.code || room.code || '')}</b></div></div><button class="b ok" id="lShare" style="margin-top:10px">リンクを送る</button><p class="note" id="lNet">${room.online ? 'つながっています' : 'つないでいます…'}</p></div>` : ''}
   <div class="panel"><h2>遊ぶ人</h2>${s.seats.map(t => `<div class="seat" style="--c:${R.COLORS[t.color]}"><i>${R.PIECE_ICON[t.piece]}</i>${esc(t.name)}<em>${t.dev === dev ? (online ? 'この端末' : '') : room.isOn(t.dev) ? '接続中' : 'はなれています'}</em>${t.dev === dev ? `<button data-e="${t.sid}">直す</button>` : ''}${t.dev !== dev || mineCount(s) > 1 ? `<button data-x="${t.sid}">外す</button>` : ''}</div>`).join('')}
   ${s.seats.length < 4 ? `<button class="b" id="lAdd" style="font-size:16px;min-height:46px">${online ? 'この端末でもう1人ふやす' : '遊ぶ人をふやす'}</button>` : ''}</div></div>
   <div class="col"><div class="panel"><h2>遊び方をきめる</h2><div class="lab">人数<span class="note">（足りない分はコンピューター）</span></div><div class="seg" id="sN">${[2, 3, 4].map(n => `<button data-v="${n}" class="${c.total === n ? 'on' : ''}" ${n < s.seats.length ? 'disabled style="opacity:.35"' : ''}>${n}人<small>${n - s.seats.length > 0 ? 'コンピューター' + (n - s.seats.length) : 'みんな人'}</small></button>`).join('')}</div>
   <div class="lab">終わり方</div><div class="seg" id="sM"><button data-v="goal" class="${c.mode === 'goal' ? 'on' : ''}">目標の金額<small>ためて銀行に着いたら勝ち</small></button><button data-v="time" class="${c.mode === 'time' ? 'on' : ''}">時間で区切る<small>いちばん多い人が勝ち</small></button></div>
   <div class="lab">長さ</div><div class="seg" id="sL">${c.mode === 'goal' ? Object.entries(R.LENS).map(([k, l]) => `<button data-v="${k}" class="${c.len === k ? 'on' : ''}">${l.name}<small>約${l.min}分（4人）</small><small>${man(l.target)}</small></button>`).join('') : [30, 60, 90].map(m => `<button data-v="${m}" class="${c.min === m ? 'on' : ''}">${m}分</button>`).join('')}</div></div>
   <button class="b go" id="lGo" style="min-height:60px;font-size:22px;position:sticky;bottom:10px;z-index:3">${c.total > s.seats.length ? `はじめる（人${s.seats.length}＋コンピューター${c.total - s.seats.length}）` : s.seats.length + '人ではじめる'}</button><p class="note" style="text-align:center;margin:0">順番はくじ引きです。はじまったら、スマホを横に持ってください。</p><button class="b" id="lOut" style="min-height:46px;font-size:16px">最初の画面へもどる</button></div></div>`);
  window.scrollTo(0, y);
  if (online) { $('#qr').innerHTML = qr(linkOf(s.rid)); $('#lShare').onclick = share; }
  $('#sN').onclick = e => pick(e, v => ({ total: +v })); $('#sM').onclick = e => pick(e, v => ({ mode: v })); $('#sL').onclick = e => pick(e, v => c.mode === 'goal' ? { len: v } : { min: +v });
  function pick(e, f) { const b = e.target.closest('button'); if (b && !b.disabled) room.submit({ t: 'cfg', cfg: f(b.dataset.v) }); }
  if ($('#lAdd')) $('#lAdd').onclick = () => { sitting = true; who('ふやす人の名前', async me => sit(me), { used: room.state.seats.map(t => t.piece), name: '', back: () => { sitting = false; lobbyKey = ''; menuFor(room.state); } }); };
  document.querySelectorAll('[data-e]').forEach(b => b.onclick = () => { const t = room.state.seats.find(x => x.sid === b.dataset.e); sitting = true; who('名前とコマを直す', async me => sit({ ...me, sid: t.sid }), { used: room.state.seats.filter(x => x !== t).map(x => x.piece), name: t.name, back: () => { sitting = false; lobbyKey = ''; menuFor(room.state); } }); });
  document.querySelectorAll('[data-x]').forEach(b => b.onclick = () => room.submit({ t: 'stand', sid: b.dataset.x }));
  $('#lGo').onclick = e => { e.target.disabled = true; setTimeout(() => { if (e.target.isConnected) e.target.disabled = false; }, 3000); room.submit({ t: 'start', seed: crypto.getRandomValues(new Uint32Array(1))[0] }); }; $('#lOut').onclick = () => home();
}
const mineCount = s => s.seats.filter(t => t.dev === dev).length;
const qr = t => { const q = qrcode(0, 'M'); q.addData(t); q.make(); return q.createSvgTag({ scalable: true, margin: 0 }); };
async function share(e) {
  const url = linkOf(room.rid), d = { title: '井と丸の街', text: `「井と丸の街」で遊ぼう（部屋の番号 ${room.state.code || room.code || ''}）`, url }; const b = e?.target?.closest('button');
  try { if (navigator.share) { await navigator.share(d); return; } } catch (x) { if (x.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(url); if (b) b.textContent = 'リンクを写しました。LINEなどに貼ってください'; } catch (x) { prompt('このリンクを送ってください', url); }
}
// 途中から来た人・別のブラウザで開き直した人は、自分の席をえらぶ
let watching = false, claimKey = '';
function claimScreen(s) {
  const key = JSON.stringify(s.seats.map(t => [t.name, t.dev, room.isOn(t.dev)])); if (claimKey === key && $('#cW')) return; claimKey = key;
  toMenu(`<div class="panel col"><h2>もうゲームがはじまっています</h2><p>続きを遊ぶ方は、自分の名前を押してください。コンピューターの席に、途中から入ることもできます。</p>${s.seats.map((t, i) => `<button class="b" data-c="${i}" style="border-left:10px solid ${R.COLORS[t.color]}">${R.PIECE_ICON[t.piece]} ${esc(t.name)}<small>${t.cpu ? 'の代わりに入る' : room.isOn(t.dev) ? '（いま遊んでいます）' : '（はなれています）'}</small></button>`).join('')}<button class="b ok" id="cW">見るだけ</button><button class="b" id="cB">最初の画面へ</button></div>`);
  document.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { const t = room.state.seats[+b.dataset.c], i = +b.dataset.c; if (t.cpu) { const n = (prompt('あなたの呼び名（8文字まで）', ls.get('me', {}).name || '') || '').trim(); if (n) room.submit({ t: 'claim', seat: i, name: n }); return; } if (room.isOn(t.dev) && !confirm(`${R.san(t.name)}は、いまほかのスマホで遊んでいるようです。このスマホに移しますか？`)) return; room.submit({ t: 'claim', seat: +b.dataset.c }); });
  $('#cW').onclick = () => { watching = true; startPlay(); }; $('#cB').onclick = () => home();
}

// ================= 遊ぶ画面 =================
function startPlay() {
  if (document.body.className !== 'play') { document.body.className = 'play'; layout(); lock(true); }
  if (!view) { try { view = new View($('#stage'), { light: opt.light, toLocal, onPick: pickTile }); view.onFrame = placePops; view.onPan = () => $('#bBack').hidden = false; window.__view = view; } catch (e) { console.error(e); alert('このスマホでは立体の街を描けませんでした。ブラウザを新しくして、もう一度お試しください。'); return; } }
  view.off = false; view.size();
  if (!shown || shown.ph === 'lobby') { shown = room.state; fresh(shown); }
  pump();
}
function fresh(s) { shown = s; disp = null; $('#card').className = ''; view.ways(0, null); view.mark(null); view.sync(s); closeModalIfStale(); paint(true); if (s.ph === 'over') result(); }
function onState(s, how) {
  if (s.code && room && !room.local && !room.code) room.makeDoor(s.code);
  if (s.ph === 'lobby') { queue = []; working = false; shown = s; disp = null; $('#card').className = ''; closeModal(); return menuFor(s); }
  if (document.body.className !== 'play') { if (!s.seats.some(t => t.dev === dev && !t.cpu) && !watching) return claimScreen(s); queue = []; if (how === 'next' && view) { shown = null; } shown = null; return startPlay(); }
  if (how === 'next' && !document.hidden) queue.push(s); else { queue = [s]; s = null; queue.jump = true; }
  pump();
}
const lag = () => queue.length;
async function pump() {
  if (working || !view) return; working = true; const my = room;
  try {
    while (queue.length && room === my) {
      if (queue.jump || lag() > 7) { const s = queue[queue.length - 1]; queue = []; fresh(s); continue; }
      const s = queue.shift(), prev = shown; if (prev && s.v <= prev.v && prev.ph === s.ph) { shown = s; continue; }
      if (s.v !== prev.v + 1) { fresh(s); continue; }
      view.speed = s.cfg.speed * (lag() > 3 ? 4 : lag() > 1 ? 2 : 1);
      try { await animate(s, prev); } catch (e) { console.error('動き', e); }
      if (room !== my || queue.jump) continue;
      shown = s; disp = null; view.sync(s); closeModalIfStale(); paint(true); if (s.ph === 'over') await result(true);
    }
  } catch (e) { console.error('進行', e); } finally { working = false; }
  if (room === my && queue.length) return pump(); shownAt = Date.now(); if (room === my && shown) paint(true);
}
let shownAt = 0;
function onNet() {
  if (!room) return; const s = room.state; if (s?.ph === 'lobby' && document.body.className === 'menu') menuFor(s);
  if (s && s.ph !== 'lobby' && document.body.className === 'menu') menuFor(s);
  if (document.body.className === 'play') { netChip(); paint(); }
}
function netChip() { const n = $('#net'), b = room.local ? '' : !room.online ? 'つなぎ直しています…' : ''; if (n.textContent !== b) { n.textContent = b; n.className = b ? 'bad' : ''; } }

let botNg = 0;
// ---- コンピューターの番：つながっている端末のうち1台が動かす。その1台が抜けたら、次の端末が代わる ----
setInterval(() => {
  const s = room?.state; if (!s || s.ph !== 'play' || shown !== s || working || document.hidden || !room.online || (!iSit() && !watching)) return;
  const t = s.seats[s.g.cur]; if (!t.cpu && !t.auto) return; if (modal?.hold) return;
  const rank = Math.max(0, room.members().indexOf(dev)), wait = Math.max(room.local ? 0 : 650, 350 / s.cfg.speed) + rank * 4500; // 続けて書きすぎると、ほかの人の操作が割りこめない
  if (Date.now() - shownAt < wait || (!room.settled && Date.now() - shownAt < 6000)) return; const a = think(s); if (!room.submit(a) && room.state === s && ++botNg > 5) { botNg = 0; console.error('コンピューターの手が通らない', JSON.stringify(a)); room.submit({ t: 'skip', k: s.g.ask.t, turn: s.g.turn, bot: 1 }); }
}, 180);

// ---- 右側：持ち金と、いま何をするか ----
function paint(force) {
  if (!shown?.g || document.body.className !== 'play') return; const s = shown, g = s.g, d = disp || g.P.map(q => ({ c: q.c, mk: q.mk }));
  $('#goal').textContent = s.cfg.mode === 'goal' ? `目標 ${man(g.target)}` : `あと ${Math.max(0, Math.ceil(s.cfg.min - g.el / 60000))}分`;
  const h = `<div class="ph"><span></span><span style="text-align:left">${g.round}まわり目</span><span>しるし</span><span>お金</span><span>総資産</span></div>` + s.seats.map((t, i) => `<div class="p ${i === (disp?.cur ?? g.cur) && s.ph === 'play' ? 'on' : ''} ${!t.cpu && !t.auto && !room.isOn(t.dev) ? 'off' : ''}" style="--c:${R.COLORS[t.color]}"><span class="i">${R.PIECE_ICON[t.piece]}</span><span class="nm" ${t.name.length > 5 ? 'style="font-size:12px;letter-spacing:-.08em"' : ''}>${esc(t.name)}${t.auto ? '🤖' : ''}</span><span class="mk">${MARKS.map((m, k) => d[i].mk[k] ? m.icon : `<s>${m.icon}</s>`).join('')}</span><span class="c ${d[i].c < 0 ? 'neg' : ''} ${Math.abs(d[i].c) > 9999 ? 'lg' : ''}">${yen(d[i].c)}</span><span class="t ${R.total(g, i) > 9999 ? 'lg' : ''}">${yen(R.total(g, i) + d[i].c - g.P[i].c)}</span></div>`).join('');
  if ($('#hud').__h !== h) { $('#hud').__h = h; $('#hud').innerHTML = h; }
  const k = room.state?.seats.findIndex(t => t.dev === dev && t.auto), b = $('#bMe'); b.hidden = !(k >= 0 && room.state.ph === 'play'); if (k >= 0) b.textContent = `${s.seats.filter(x => x.dev === dev && !x.cpu).length > 1 ? R.san(s.seats[k].name) + 'を' : ''}自分にもどす`;
  askPanel(force);
}
$('#bMe').onclick = () => { const k = room.state.seats.findIndex(t => t.dev === dev && t.auto); if (k >= 0) room.submit({ t: 'auto', seat: k, on: 0 }); $('#bMe').hidden = true; };
const act = a => { // 自分の操作。送ってから次が出るまで、二度押しを受けない
  const s = room.state; if (shown !== s || working || Date.now() < pend) return; pend = Date.now() + 250; sound.wake();
  const ok = room.submit({ ...a, k: s.g.ask?.t, turn: s.g.turn }); if (ok) { closeModal(); sel = null; } return ok;
};
function whereTo(n, from, left) { // その道を行くと、どこに着くか（分かれ道に来たらそこまで）
  const pass = []; let prev = from, cur = n; for (let l = left - 1; ; l--) { if (l <= 0) return { end: cur, pass }; const o = ADJ[cur].filter(k => k !== prev); pass.push(cur); if (o.length > 1) return { end: null, at: cur, pass }; prev = cur; cur = o[0]; }
}
const tileNote = (g, i, p) => { const n = NODES[i], o = g.own[i]; if (n.t !== 'shop') return [{ bank: '銀行', mark: 'しるしとおたより', card: 'おたより', kabu: '株が買える', cafe: 'コーヒー券', fair: 'お金がもらえる', depot: '配達をたのめる' }[n.t], 'g']; if (!o) return [`空き店 ${yen(n.price)}万円`, '']; if (o.o === p) return ['自分のお店', 'g']; return [`買い物料 ${yen(R.feeOf(g, i))}万円`, 'r']; };
function askPanel(force) {
  const s = shown, g = s.g, a = g.ask, el = $('#ask'), busy = working || room.state !== s; let t = s.seats[g.cur], p = g.cur;
  if (s.ph !== 'play') { el.className = ''; el.innerHTML = s.ph === 'over' ? '<h3>おつかれさまでした</h3><button class="b go" id="aR">結果を見る</button>' : ''; if ($('#aR')) $('#aR').onclick = () => result(); askKey = 'over'; return; }
  const mine = R.canPlay(s, dev), meAuto = s.seats.findIndex(x => x.dev === dev && x.auto), off = !room.online, quiet = !t.cpu && !t.auto && !mine && (!room.isOn(t.dev) || Date.now() - shownAt > 60000);
  const key = [s.v, busy, mine, meAuto, off, quiet, sel].join(); if (busy || (key === askKey && !force)) return; askKey = key; const H = (c, h) => { el.className = c; el.innerHTML = h; $('#right').classList.toggle('many', mine && a.t === 'way' && a.o.length > 2); };
  const many = s.seats.filter(x => x.dev === dev && !x.cpu).length > 1, you = many || room.local ? esc(R.san(t.name)) : 'あなた';
  if (!mine) {
    H('', `<h3>${R.PIECE_ICON[t.piece]} ${esc(R.san(t.name))}の番</h3><p>${meAuto >= 0 ? 'あなたの番は、コンピューターが代わりに遊んでいます。' : t.cpu || t.auto ? 'コンピューターが考えています…' : quiet ? 'スマホから離れているようです。' : 'えらび終わるまで、少しお待ちください。'}</p>${(quiet && (iSit()) ? '<button class="b" id="aTake">コンピューターに代わってもらう</button>' : '')}`);
    if ($('#aTake')) $('#aTake').onclick = () => room.submit({ t: 'auto', seat: p, on: 1 }); view.ways(0, null); view.mark(null); return;
  }
  if (off) { H('me', '<h3>電波をさがしています…</h3><p>つながったら、そのまま続きから遊べます。</p>'); view.ways(0, null); return; }
  const c = g.P[p].c; view.ways(0, null); if (a.t !== 'ride') view.mark(null);
  if (a.t === 'roll') {
    const full = g.P[p].mk.every(Boolean), rich = s.cfg.mode === 'goal' && R.total(g, p) >= g.target, has = g.P[p].st.some(Boolean);
    H('me', `<h3>${you}の番です</h3><p>${a.again ? 'もう1回ふれます！' : rich ? '目標達成！ 銀行に着けば勝ちです。' : full ? 'しるしが4つ。銀行へ行くとお給料！' : g.round === 1 ? 'サイコロをふって、街を進みましょう。' : 'サイコロをふりましょう。'}</p><div class="row two"><button class="b go big" id="aRoll">🎲 サイコロをふる</button>${has ? '<button class="b" id="aSell">株を<br>売る</button>' : ''}</div>`);
    $('#aRoll').onclick = () => act({ t: 'roll' }); if (has) $('#aSell').onclick = () => sellWin();
  }
  if (a.t === 'way') {
    H('me', `<h3>どちらへ行く？ <span style="color:#d96a00">あと${a.left}マス</span></h3>` + a.o.map(n => { const w = whereTo(n, g.P[p].pos, a.left), bank = w.pass.some(i => NODES[i].t === 'bank') ? '銀行を通って ' : '', [x, k] = w.end === null ? [`${NODES[w.at].name}で また分かれ道`, ''] : tileNote(g, w.end, p); return `<button class="b way" data-n="${n}"><u>${dirOf(g.P[p].pos, n)}</u><span>${w.end === null ? NODES[n].name.replace(' 営業所', '') + 'のほうへ' : NODES[w.end].icon + NODES[w.end].name + 'に止まる'}<small class="${k}">${bank}${x}</small></span></button>`; }).join(''));
    el.querySelectorAll('[data-n]').forEach(b => b.onclick = () => act({ t: 'way', n: +b.dataset.n })); view.ways(g.P[p].pos, a.o); view.wayOf = a.o;
  }
  if (a.t === 'buy') { const n = NODES[a.n], k = R.countIn(g, p, n.area); H('me', `<h3>${n.icon}${n.name}を買う？</h3><p>${k ? `${AREAS[n.area].name}の${k + 1}けん目。` : 'ほかの人が止まると '}${k === 3 ? 'これで独占です！' : `買い物料 <b>${R.feeAt(a.n, 1, k + 1)}万円</b>がもらえます。`}</p><div class="row two"><button class="b go" id="a1">買う ${man(n.price)}</button><button class="b" id="a0">買わない</button></div>`); $('#a1').onclick = () => act({ t: 'buy' }); $('#a0').onclick = () => act({ t: 'skip' }); }
  if (a.t === 'x5') { const n = NODES[a.n], o = g.own[a.n].o; H('me', `<h3>5倍買いしますか？</h3><p>${esc(R.san(s.seats[o].name))}の「${n.name}」を、値打ちの5倍で買い取れます。</p><div class="row two"><button class="b go" id="a1">買い取る<br>${man(R.buyoutCost(g, a.n))}</button><button class="b" id="a0">やめる</button></div>`); $('#a1').onclick = () => act({ t: 'x5' }); $('#a0').onclick = () => act({ t: 'skip' }); }
  if (a.t === 'box') { H('me', `<h3>🚚 井と丸運送です！</h3><p>${you}にお届けものです。中身は、開けてのお楽しみ。</p><button class="b go big" id="a1">📦 箱をあける</button>`); $('#a1').onclick = () => act({ t: 'box' }); }
  if (a.t === 'ride') { H('me', `<h3>🚚 どこまで行きますか？</h3>${sel === null ? '<p>左の地図で、行きたいマスを押してください。</p>' : `<p>${NODES[sel].icon}<b>${NODES[sel].name}</b><br>${tileNote(g, sel, p)[0]}</p><button class="b go" id="a1">ここまで乗る</button>`}`); if (view.mode !== 'all') { view.setMode('all'); view.pz = 0; } view.mark(sel); if (sel !== null) $('#a1').onclick = () => act({ t: 'ride', n: sel }); } else if (view.mode === 'all' && !allOn) view.setMode('follow');
  const win = (h, x, f, skip) => { H('me', `<h3>${h}</h3><p>${x}</p><div class="row two"><button class="b go" id="a1">えらぶ</button>${skip ? `<button class="b" id="a0">${skip}</button>` : ''}</div>`); $('#a1').onclick = f; if (skip) $('#a0').onclick = () => act({ t: 'skip' }); if (force && !modal) f(); };
  if (a.t === 'up') win('お店を大きくできます', '大きくすると、もらえる買い物料がふえます。', upWin, 'しない');
  if (a.t === 'kabu') win('株を買えます', `お金 ${man(c)}`, () => buyWin(), '買わない');
  if (a.t === 'depot') win('🚚 配達をたのめます', '好きなお店に本を届けて、買い物料をしばらく2倍に。', depotWin, 'たのまない');
  if (a.t === 'debt') win('お金が足りません', `あと <b style="color:#c4231a">${man(-c)}</b>。株かお店を売って用意しましょう。`, debtWin);
}
let allOn = false;
$('#bAll').onclick = () => { allOn = !allOn; view.pan = null; view.pz = 0; view.setMode(allOn ? 'all' : 'follow'); $('#bAll').innerHTML = allOn ? '<b>🔍</b>近くへ' : '<b>🗺️</b>全体'; $('#bBack').hidden = true; };
$('#bBack').onclick = () => { view.unpan(); $('#bBack').hidden = true; };
let tipT = 0; function pickTile(i) {
  const s = shown, g = s?.g; if (!g) return; const mine = R.canPlay(s, dev) && !working;
  if (mine && g.ask?.t === 'way' && g.ask.o.includes(i)) return act({ t: 'way', n: i });
  if (mine && g.ask?.t === 'ride' && i !== g.P[g.cur].pos) { sel = i; askKey = ''; paint(); return; }
  const n = NODES[i], o = g.own[i], X = { bank: '4つのしるしを集めて通ると、お給料がもらえます。株も買えます。', mark: `通ると「${MARKS[n.m]?.name}」がもらえます。止まると、おたよりも届きます。`, card: '止まると、おたよりが1通届きます。', kabu: '止まると、株が買えます。', cafe: '止まると、コーヒー券をもらえます。次の買い物料が半分になります。', fair: '止まると、サイコロの目×30万円がもらえます。', depot: '止まると、自分のお店に配達をたのめます。買い物料がしばらく2倍。' };
  $('#tip').innerHTML = `<b>${n.icon} ${n.name}</b>` + (n.t === 'shop' ? `<p>${AREAS[n.area].icon}${AREAS[n.area].name}</p><p>${o ? `${esc(R.san(nameOf(o.o)))}のお店・大きさ${o.lv}<br>買い物料 ${man(R.feeOf(g, i))}${o.b > 0 ? '（いま2倍）' : ''}` : `空き店　${man(n.price)}`}</p>` : `<p>${X[n.t]}</p>`); view.mark(i); clearTimeout(tipT); tipT = setTimeout(() => { $('#tip').innerHTML = ''; if (shown?.g?.ask?.t !== 'ride') view.mark(null); }, 4500);
}

// ---- 大きな窓 ----
function openWin(title, body, foot, o = {}) { modal = { v: shown?.v, ...o }; const m = $('#modal'); m.hidden = false; m.innerHTML = `<div class="win"><header><h2>${title}</h2>${o.noX ? '' : `<button class="x" id="mX">${o.x || '閉じる'}</button>`}</header><div class="body ${o.scroll ? 'scroll' : ''}">${body}</div>${foot ? `<footer>${foot}</footer>` : ''}</div>`; if (!o.noX) $('#mX').onclick = () => closeModal(); m.onclick = e => { if (e.target === m && !o.noX) closeModal(); }; }
function closeModal() { modal = null; const m = $('#modal'); m.hidden = true; m.innerHTML = ''; }
const closeModalIfStale = () => { if (modal?.ask && modal.v !== shown.v) closeModal(); };
const line = (h, c) => { const a = h.slice(-24), lo = Math.min(...a), hi = Math.max(...a), W = 100, H = 38, f = (v, i) => [a.length < 2 ? W : i / (a.length - 1) * (W - 8) + 4, H - 6 - (hi === lo ? .5 : (v - lo) / (hi - lo)) * (H - 12)]; const P = a.map(f); if (P.length < 2) P.unshift([4, P[0][1]]); const L = P[P.length - 1]; return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><path d="M${P.map(p => p.map(x => x.toFixed(1)).join()).join('L')}" fill="none" stroke="${c}" stroke-width="2.6" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>`; };
function kabuCards(g, p, on) { return `<div class="g5">${AREAS.map(a => { const v = R.kabu(g, a.id), h = g.hist[a.id], b = h[Math.max(0, h.length - 1 - g.P.length)] ?? v, d = v - b, n = R.countIn(g, p, a.id); return `<button class="kb ${on === a.id ? 'on' : ''}" data-a="${a.id}" style="--a:${a.col}"><div class="n">${a.icon}${a.name}</div><div class="v">${v}<small>万円</small></div><div class="h ${d > 0 ? 'u' : d < 0 ? 'd' : ''}">${d > 0 ? '▲' + d : d < 0 ? '▼' + -d : '―'}</div>${line([...h, v], a.deep)}<div class="h">持ち株 <b>${g.P[p].st[a.id]}</b></div><div class="h" style="color:#6b6270;font-size:13px">自分の店 ${n}けん</div></button>`; }).join('')}</div>`; }
const stepper = (n, max) => `<div class="step"><button data-d="-10">−10</button><button data-d="-1">−1</button><output>${n}株</output><button data-d="1">＋1</button><button data-d="10">＋10</button><button data-d="999">最大</button></div>`;
const stepOn = (get, set, max) => document.querySelectorAll('.step button').forEach(b => b.onclick = () => { const d = +b.dataset.d; set(Math.max(1, Math.min(max, d === 999 ? max : get() === 1 && d === 10 ? 10 : get() + d))); });
function buyWin(a, n = 10) {
  const s = shown, g = s.g, p = g.cur, c = g.P[p].c; if (a === undefined) a = AREAS.map(x => x.id).filter(x => R.kabu(g, x) <= c).sort((x, y) => R.countIn(g, p, y) - R.countIn(g, p, x) || R.kabu(g, x) - R.kabu(g, y))[0];
  const v = R.kabu(g, a), max = Math.min(R.BUY_MAX, Math.floor(c / v)); n = Math.max(1, Math.min(max, n));
  openWin(`株を買う<small>お金 ${man(c)}・1回に1つの地域、50株まで</small>`, `${kabuCards(g, p, a)}<p style="margin:7px 2px 0;font-size:15px">地域のお店が大きくなると株も上がり、買い物があるとお礼（配当）も出ます。</p>`, max < 1 ? '<b>お金が足りません</b>' : stepper(n, max) + `<button class="b go" id="mGo" style="flex:1">買う ${man(v * n)}</button>`, { ask: 1, x: 'もどる' });
  document.querySelectorAll('.kb').forEach(b => b.onclick = () => buyWin(+b.dataset.a, n)); stepOn(() => n, x => buyWin(a, x), max); if (max > 0) $('#mGo').onclick = () => act({ t: 'kabu', a, n });
}
function sellWin(a, n) {
  const g = shown.g, p = g.cur, own = g.P[p].st; if (a === undefined || !own[a]) a = own.findIndex(Boolean); if (a < 0) return closeModal(); const v = R.kabu(g, a), max = own[a]; n = Math.max(1, Math.min(max, n ?? max)); const debt = g.ask.t === 'debt';
  openWin(`株を売る<small>お金 ${man(g.P[p].c)}</small>`, `${kabuCards(g, p, a)}<p style="margin:7px 2px 0;font-size:15px">たくさん売ると、その地域の株は少し下がります。</p>`, stepper(n, max) + `<button class="b go" id="mGo" style="flex:1">売る ＋${man(v * n)}</button>`, { ask: 1, x: 'もどる' });
  document.querySelectorAll('.kb').forEach(b => b.onclick = () => own[+b.dataset.a] && sellWin(+b.dataset.a)); stepOn(() => n, x => sellWin(a, x), max); $('#mGo').onclick = () => act({ t: 'sellKabu', a, n }); if (debt) $('#mX').onclick = () => debtWin();
}
function pickWin(title, note, list, card, go, foot = '') {
  let on = null; const draw = () => { openWin(title, `<p style="margin:0 2px 7px;font-size:15px">${note}</p><div class="g4">${list.map(i => `<button class="pick ${on === i ? 'on' : ''}" data-i="${i}" style="--a:${AREAS[NODES[i].area].col}"><b>${NODES[i].icon}${NODES[i].name}</b>${card(i)}</button>`).join('')}</div>`, `${foot}<button class="b go" id="mGo" style="flex:1" ${on === null ? 'disabled' : ''}>${on === null ? (foot ? 'お店をえらぶ' : 'お店をえらんでください') : go(on)[0]}</button>`, { ask: 1, x: 'もどる', scroll: 1 }); const sc = $('.body.scroll'); sc.scrollTop = top; document.querySelectorAll('.pick').forEach(b => b.onclick = () => { top = sc.scrollTop; on = +b.dataset.i; draw(); }); $('#mGo').onclick = () => on !== null && go(on)[1](); pickWin.after?.(); }; let top = 0; if (list.length === 1) on = list[0]; draw();
}
const star = n => '★'.repeat(n);
function upWin() { const g = shown.g, p = g.cur; pickWin(`お店を大きくする<small>お金 ${man(g.P[p].c)}</small>`, '赤い字は、大きくしたあとの買い物料（万円）。同じ地域に自分のお店がふえると、もっと大きくできます。', R.upgradable(g, p), i => { const o = g.own[i], n = R.countIn(g, p, NODES[i].area); return `大きさ ${o.lv} → ${o.lv + 1}<br>料 ${yen(R.feeAt(i, o.lv, n))} → <em>${yen(R.feeAt(i, o.lv + 1, n))}</em>`; }, i => [`大きくする ${man(R.upCost(i, g.own[i].lv + 1))}`, () => act({ t: 'up', n: i })]); }
function depotWin() { const g = shown.g, p = g.cur; pickWin('🚚 どのお店に本を届けますか？', '届けたお店は、自分の番が3回まわるまで、買い物料が2倍になります。', R.shopsOf(g, p).sort((a, b) => R.feeOf(g, b) - R.feeOf(g, a)), i => `大きさ ${g.own[i].lv}${g.own[i].b > 0 ? '（いま2倍）' : ''}<br>買い物料 <em>${yen(R.feeOf(g, i))}</em>`, i => ['ここに届けてもらう', () => act({ t: 'depot', n: i })]); }
function debtWin() {
  const g = shown.g, p = g.cur, L = R.shopsOf(g, p).sort((a, b) => R.sellShopPrice(g, a) - R.sellShopPrice(g, b)), st = g.P[p].st.some(Boolean); pickWin.after = () => { $('#dA').onclick = () => act({ t: 'sellAuto' }); if (st) $('#dK').onclick = () => sellWin(); };
  pickWin(`あと ${man(-g.P[p].c)} 足りません`, 'まよったら「おまかせ」で大丈夫です。お店は、値打ちの7割5分で銀行が引き取ります。', L, i => `大きさ ${g.own[i].lv}<br>売ると <em>＋${yen(R.sellShopPrice(g, i))}</em>`, i => [`このお店を売る`, () => act({ t: 'sellShop', n: i })], `<button class="b ok" id="dA" style="flex:1">おまかせで売る</button>${st ? '<button class="b" id="dK" style="flex:1">株を売る</button>' : ''}`); pickWin.after = null;
}
$('#tabs').onclick = e => { const k = e.target.closest('button')?.dataset.m; if (!k || !shown?.g) return; ({ kabu: kabuInfo, shops: shopsInfo, help, menu })[k](); };
const meSeat = () => { const i = shown.seats.findIndex((t, k) => t.dev === dev && !t.cpu && (!room.local || k === shown.g.cur)); return i < 0 ? shown.g.cur : i; };
function kabuInfo() { const g = shown.g, p = meSeat(); openWin(`株のようす<small>${esc(R.san(nameOf(p)))}の株は、ぜんぶで ${man(R.kabuValue(g, p))}</small>`, kabuCards(g, p) + `<table style="width:100%;font-size:15px;margin-top:6px;border-collapse:collapse;text-align:center;font-weight:700">${shown.seats.map((t, i) => `<tr style="border-top:1px solid #e6dcc8"><td style="text-align:left;width:20%;white-space:nowrap">${R.PIECE_ICON[t.piece]}${esc(t.name)}</td>${g.P[i].st.map(n => `<td>${n}株</td>`).join('')}</tr>`).join('')}</table><p style="margin:5px 2px 0;font-size:14.5px">買えるのは、銀行か「株のまど口」に来たとき。売れるのは、自分の番のはじめです。</p>`, '', { scroll: 1 }); }
function shopsInfo() { const g = shown.g; openWin('街のお店<small>★は大きさ・赤い字は買い物料（万円）</small>', `<div class="g5">${AREAS.map(a => `<div style="display:flex;flex-direction:column;gap:4px;min-width:0"><div class="ah" style="--a:${a.col}">${a.icon}${a.name}</div>${inArea(a.id).map(i => { const o = g.own[i]; return `<div class="sh" style="${o ? `--c:${colOf(o.o)}` : ''}"><b>${NODES[i].name}</b>${o ? `${esc(nameOf(o.o))}<br><span class="s">${star(o.lv)}</span> <em>${yen(R.feeOf(g, i))}</em>` : `空き店<br>${yen(NODES[i].price)}万円`}</div>`; }).join('')}</div>`).join('')}</div>`, '', { scroll: 1 }); }
function help() {
  openWin('遊び方', `<div class="hp"><div><b>🏁 勝ち方</b>お金・お店・株を合わせた「総資産」をふやします。${shown.cfg.mode === 'goal' ? `${man(shown.g.target)}をこえて銀行に着いた人の勝ちです。` : `${shown.cfg.min}分たったとき、いちばん多い人の勝ちです。`}</div><div><b>🎲 自分の番</b>サイコロをふって進みます。分かれ道では、行きたいほうをえらびます。</div><div><b>🏠 お店</b>空き店に止まると買えます。ほかの人が止まると、買い物料がもらえます。同じ地域をふやすほど高くなり、4けんそろえば独占です。</div><div><b>🔨 大きくする</b>自分のお店に止まるか、銀行を通ると、お店を1つ大きくできます。</div><div><b>🔖✏️👓💡 お給料</b>街の四すみで4つのしるしを集めて銀行へ。回るたびに、お給料がふえます。</div><div><b>📈 株</b>株は「その地域を応援する券」です。地域のお店が大きくなると上がります。ほかの人の地域の株を買うのも、いい作戦です。</div><div><b>5倍買い</b>ほかの人のお店に止まったとき、値打ちの5倍をはらうと買い取れます。お金は持ち主へ行きます。</div><div><b>🚚 井と丸運送</b>赤い軽トラックと同じマスになると、お届けものがもらえます。営業所では、配達をたのめます。</div><div><b>💴 お金が足りないとき</b>株やお店を売ってはらいます。何もなくなっても、応援のお金${man(R.RESTART)}でもう一度はじめられます。</div></div>`, '', { scroll: 1 });
}
function menu() {
  const s = shown, c = s.cfg, me = s.seats.findIndex(t => t.dev === dev && !t.cpu), seg = (id, L, v) => `<div class="seg" id="${id}">${L.map(([k, n]) => `<button data-v="${k}" class="${String(k) === String(v) ? 'on' : ''}" style="min-height:44px">${n}</button>`).join('')}</div>`;
  openWin(`メニュー<small>${room.local ? 'この1台で遊んでいます' : '部屋の番号 ' + esc(s.code || room.code || '')}</small>`, `<div class="mn"><div><div class="lab">動きの速さ（全員）</div>${seg('o1', [[1, 'ふつう'], [1.8, '早い'], [3.2, 'とても早い']], c.speed)}</div><div><div class="lab">音（この端末）</div>${seg('o2', [[0, '出さない'], [1, '出す']], +sound.on)}</div><div><div class="lab">絵（この端末）</div>${seg('o3', [[0, 'きれい'], [1, '軽い']], +opt.light)}</div>${room.local ? '<div></div>' : '<div><div class="lab">みんなを呼ぶ</div><button class="b" id="oQ" style="min-height:44px;font-size:16px">QRとリンクを出す</button></div>'}
   ${me >= 0 && s.ph === 'play' ? `<button class="b" id="oA" style="font-size:16px">${s.seats[me].auto ? '自分にもどす' : '少しはなれる（コンピューターに代わる）'}</button><button class="b" id="oF" style="font-size:16px">ここで終わりにして順位を見る</button>` : ''}<button class="b" id="oH" style="font-size:16px">最初の画面へ（あとで続きから）</button></div>`, '', { scroll: 1 });
  const on = (id, f) => { $(id).onclick = e => { const b = e.target.closest('button'); if (b) { f(+b.dataset.v); menu(); } }; }; on('#o1', v => { room.submit({ t: 'speed', v }); shown.cfg.speed = v; }); on('#o2', v => { opt.sound = !!v; sound.set(!!v); snd('coin'); }); on('#o3', v => { if (opt.light === !!v) return; opt.light = !!v; saveOpt(); $('#stage').innerHTML = ''; view.off = true; view.r.dispose(); view = null; shown = room.state; startPlay(); });
  if ($('#oQ')) $('#oQ').onclick = () => { openWin(`みんなを呼ぶ<small>番号 ${esc(s.code || room.code || '')}</small>`, `<div style="display:flex;gap:18px;align-items:center;justify-content:center"><div class="qr" style="width:190px;height:190px;background:#fff;padding:9px;border-radius:12px">${qr(linkOf(s.rid))}</div><div style="max-width:300px"><p style="font-size:16px">カメラで読むと、同じ部屋に入れます。スマホを替えた方も、ここから自分の席にもどれます。</p><button class="b ok" id="oS">リンクを送る</button></div></div>`); $('#oS').onclick = share; };
  if ($('#oA')) $('#oA').onclick = () => { room.submit({ t: 'auto', seat: me, on: !s.seats[me].auto }); closeModal(); };
  if ($('#oF')) $('#oF').onclick = () => { openWin('ここで終わりにしますか？', '<p style="font-size:18px;margin:6px">いまの総資産で順位がきまります。全員のゲームが終わります。</p>', '<button class="b" id="n0">つづける</button><button class="b go" id="n1">終わりにする</button>'); $('#n0').onclick = closeModal; $('#n1').onclick = () => { closeModal(); room.submit({ t: 'finish' }); }; };
  $('#oH').onclick = () => home();
}
async function result(first) {
  const s = shown, e = s.g?.end; if (!e) return; const w = e.rank[0]; if (first) { snd('big'); view.focus(w); view.fireworks(s.g.P[w].pos, colOf(w), 9); await view.wait(2400); if (shown !== s) return; }
  const why = { goal: `${esc(R.san(nameOf(w)))}が目標をこえて銀行に着きました！`, time: '時間になりました。総資産のいちばん多い人の勝ちです。', now: 'いまの総資産で順位をきめました。', cap: '長い勝負になったので、総資産で順位をきめました。' }[e.why];
  openWin(`🎉 ${esc(R.san(nameOf(w)))}の勝ち！`, `<p style="margin:0 2px 7px;font-size:16px">${why}</p>${e.rank.map((i, k) => `<div class="rank" style="--c:${colOf(i)}"><span>${k + 1}位</span><i>${R.PIECE_ICON[seatOf(i).piece]}</i>${esc(nameOf(i))}<small>お店${R.shopsOf(s.g, i).length}けん・株${man(R.kabuValue(s.g, i))}</small><span class="z">${man(e.tot[k])}</span></div>`).join('')}`, `<button class="b go" id="rA">もう1回 遊ぶ</button><button class="b" id="rH">最初の画面へ</button>`, { x: '街を見る', scroll: 1 });
  $('#rA').onclick = () => room.submit({ t: 'again' }); $('#rH').onclick = () => home();
}

// ---- できごとを、動きと言葉にする ----
let steps = null; const pops = [];
function pop(i, txt, col) { const d = document.createElement('div'); d.className = 'pop'; d.textContent = txt; d.style.color = col; $('#pops').append(d); const o = { d, i, y: 3.6, up: pops.filter(x => x.i === i && !x.step).length * 27 }; pops.push(o); placePops(); setTimeout(() => { d.remove(); pops.splice(pops.indexOf(o), 1); }, 1300); }
function placePops() { for (const o of pops) { const p = view.P[o.i]?.o; if (!p) continue; const v = p.position.clone(); v.y += o.y; const [x, y] = view.screen(v); o.d.style.left = Math.max(40, Math.min($('#left').clientWidth - 40, x)) + 'px'; o.d.style.top = Math.max(34, y - (o.up || 0)) + 'px'; } }
function stepNo(i, n) { if (!n) { if (steps) { steps.d.remove(); pops.splice(pops.indexOf(steps), 1); steps = null; } return; } if (!steps) { const d = document.createElement('div'); d.className = 'pop steps'; $('#pops').append(d); steps = { d, i, y: 3.4, step: 1 }; pops.push(steps); } steps.i = i; steps.d.textContent = n; placePops(); }
let toastN = 0; const logs = []; const logHtml = () => `<div id="log">${logs.map(x => `<div style="--c:${x[1]}">${x[0]}</div>`).join('')}</div>`; function toast(t, c, quiet) { const n = ++toastN; if (!quiet) { logs.push([t, c || '#bbb']); if (logs.length > 6) logs.shift(); } if ($('#log')) $('#log').outerHTML = logHtml(); $('#toast').innerHTML = `<div style="--c:${c || '#888'}">${t}</div>`; setTimeout(() => { if (n === toastN) $('#toast').innerHTML = ''; }, 2600); }
function cardShow(h, cls, col, ms) { const c = $('#card'); c.innerHTML = `<div class="cd ${cls}" style="--c:${col}">${h}</div>`; c.className = 'on'; return new Promise(r => { let d = 0; const f = () => { if (d) return; d = 1; c.className = ''; c.onclick = null; r(); }; const t0 = Date.now(); c.onclick = () => Date.now() - t0 > 350 && f(); setTimeout(f, ms / view.speed); }); }
async function animate(s, prev) {
  const g = s.g; disp = prev.g.P.map(q => ({ c: q.c, mk: q.mk.slice() })); disp.cur = prev.g.cur; shownAnim(prev); view.unpan(); $('#bBack').hidden = true;
  const N = i => esc(R.san(s.seats[i].name)), C = i => R.COLORS[s.seats[i].color], cash = (i, d) => { disp[i].c += d; pop(i, (d > 0 ? '＋' : '−') + yen(Math.abs(d)), d > 0 ? '#1f7a4f' : '#cf2f22'); paint(); }, say = (t, i, q) => toast(t, i === undefined ? null : C(i), q);
  for (const e of s.ev) {
    if (queue.jump) return; const W = ms => view.wait(ms);
    switch (e.k) {
      case 'turn': disp.cur = e.p; view.focus(e.p); paint(); if (R.canPlay(s, dev)) snd('turn'); say(`${N(e.p)}の番`, e.p, 1); await W(450); break;
      case 'start': say('順番がきまりました。ゲームスタート！'); await W(900); break;
      case 'roll': snd('dice'); say(`${N(e.p)}がサイコロをふりました`, e.p, 1); await view.roll(e.d); break;
      case 'walk': await view.walk(e.p, e.path, e.left, n => { snd('step'); stepNo(e.p, n); }); if (!e.left) { stepNo(); view.stack(); } break;
      case 'mark': disp[e.p].mk[e.m] = 1; snd('coin'); say(`${MARKS[e.m].icon} ${N(e.p)}が「${MARKS[e.m].name}」をもらいました${disp[e.p].mk.every(Boolean) ? '。4つそろった！' : ''}`, e.p); paint(); await W(750); break;
      case 'salary': say(`🏦 ${N(e.p)}、${e.laps}回目のお給料 ${man(e.d)}！`, e.p); disp[e.p].mk = [0, 0, 0, 0]; snd('big'); paint(); await W(1300); break;
      case 'cash': cash(e.p, e.d); snd(e.d > 0 ? 'coin' : 'pay'); await W(e.w === 'up' ? 200 : 650); break;
      case 'pay': { const t = { fee: `${N(e.p)}が「${NODES[e.n]?.name}」で買い物。${N(e.to)}に ${man(e.d)}${e.half ? '（コーヒー券で半額）' : ''}`, x5: `${N(e.p)}が ${N(e.to)}に ${man(e.d)}をはらいました` }[e.w]; if (t) say(t, e.to); cash(e.p, -e.d); cash(e.to, e.d); snd('pay'); await W(e.w === 'card' ? 350 : 1300); break; }
      case 'div': { e.D.forEach((d, i) => d && cash(i, d)); say(`📈 ${AREAS[e.a].name}の株のお礼：${e.D.map((d, i) => d ? `${N(i)} ＋${d}` : '').filter(Boolean).join('　')}`); await W(1000); break; }
      case 'buy': cash(e.p, -e.d); snd('up'); view.setShop(e.n, s.seats[e.p].color, 1, true); view.tiles(g); say(`${NODES[e.n].icon} ${N(e.p)}が「${NODES[e.n].name}」を買いました`, e.p); await W(1000); break;
      case 'mono': snd('big'); view.fireworks(inArea(e.a)[1], C(e.p), 7); say(`🎆 ${N(e.p)}が ${AREAS[e.a].name}を独占！買い物料が大きく上がります`, e.p); await W(2300); break;
      case 'up': snd('up'); view.setShop(e.n, s.seats[e.p].color, e.lv, true); view.tiles(g); say(`🔨 ${N(e.p)}の「${NODES[e.n].name}」が大きさ${e.lv}になりました`, e.p); await W(1150); break;
      case 'take': snd('big'); view.setShop(e.n, s.seats[e.p].color, g.own[e.n]?.lv || 1, true); view.tiles(g); say(`5倍買い！「${NODES[e.n].name}」は ${N(e.p)}のお店になりました`, e.p); await W(1700); break;
      case 'kabu': cash(e.p, -e.n * e.v); say(`📈 ${N(e.p)}が ${AREAS[e.a].name}の株を${e.n}株 買いました${e.to > e.v ? `（${e.v}→${e.to}万円）` : ''}`, e.p); await W(1100); break;
      case 'sell': cash(e.p, e.n * e.v); say(`📉 ${N(e.p)}が ${AREAS[e.a].name}の株を${e.n}株 売りました`, e.p); await W(1000); break;
      case 'sellShop': cash(e.p, e.d); view.setShop(e.n, -1, 0, true); view.tiles(g); say(`${N(e.p)}が「${NODES[e.n].name}」を手ばなしました`, e.p); await W(1100); break;
      case 'card': { const c = R.CARDS[e.c]; snd('card'); await cardShow(`<div class="w">💌 ${N(e.p)}に おたより</div><i>${c.i}</i><h3>${c.h}</h3><p>${c.x}</p><div class="r">${c.r}</div>`, '', '#e9a5ab', 3600); break; }
      case 'box': { const c = R.BOXES[e.c]; snd('horn'); await cardShow(`<div class="w">🚚 井と丸運送から ${N(e.p)}へ</div><i>${c.i}</i><h3>${c.h}</h3><div class="r">${c.r}</div>`, 'truck', '#e23b2e', 2800); break; }
      case 'truck': { const near = g.P.some(q => q.pos === e.path[e.path.length - 1]); await view.drive(e.path, near); break; }
      case 'truckTo': snd('horn'); await view.drive([e.n]); break;
      case 'ride': snd('horn'); say(`🚚 ${N(e.p)}を「${NODES[e.n].name}」まで乗せていきます`, e.p); if (view.mode === 'all' && !allOn) view.setMode('follow'); await view.jump(e.p, e.n, true); break;
      case 'jump': say(`${N(e.p)}は「${NODES[e.n].name}」へ`, e.p); await view.jump(e.p, e.n); break;
      case 'coupon': snd('coin'); say(`☕ ${N(e.p)}がコーヒー券をもらいました（次の買い物料が半分）`, e.p); await W(1200); break;
      case 'fair': say(`🎪 古本市！サイコロの目×30万円`, e.p); await view.roll(e.d); break;
      case 'help': say(`🚚 ${N(e.p)}は配達をお手伝い。お礼をもらいました`, e.p); await W(900); break;
      case 'boost': view.tiles(g); say(`🚚 「${NODES[e.n].name}」の買い物料が、しばらく2倍！`, e.p); await W(1300); break;
      case 'boostAll': view.tiles(g); say(`${N(e.p)}のお店ぜんぶが、しばらく2倍！`, e.p); await W(1300); break;
      case 'gift': say(`📈 ${N(e.p)}が ${AREAS[e.a].name}の株を${e.n}株もらいました`, e.p); await W(1200); break;
      case 'swing': say(`${e.to > e.from ? '📈' : '📉'} ${AREAS[e.a].name}の株が ${e.from}→${e.to}万円`); await W(1500); break;
      case 'poor': say(`「${NODES[e.n].name}」を買うには、お金が足りません`, e.p); await W(900); break;
      case 'bust': say(`${N(e.p)}は いちど店じまい。応援のお金${man(e.d)}で もう一度！`, e.p); SHOPS.forEach(i => { if (!g.own[i]) view.setShop(i, -1, 0); }); await W(2200); break;
      case 'auto': say(e.on ? `🤖 ${N(e.p)}の番は、コンピューターが代わります` : `${N(e.p)}が もどってきました`, e.p); await W(700); break;
    }
  }
}
function shownAnim(prev) { view.ways(0, null); view.mark(null); const t = prev.seats[prev.g.cur], el = $('#ask'); askKey = ''; el.className = ''; el.innerHTML = `<h3>${R.PIECE_ICON[t.piece]} ${esc(R.san(t.name))}の番</h3>${logHtml()}`; }

// ================= 画面が消える・もどる =================
let wl = null; async function lock(on) { try { if (on) { if (!wl && navigator.wakeLock && !document.hidden) { wl = await navigator.wakeLock.request('screen'); wl.addEventListener('release', () => { wl = null; }); } } else if (wl) { const w = wl; wl = null; await w.release(); } } catch (e) { wl = null; } }
function awake() { if (!room) return; room.setAway(false); sound.wake(); if (document.body.className === 'play') { lock(true); layout(); if (shown !== room.state) { queue = [room.state]; queue.jump = true; pump(); } view?.wake(900); } shownAt = Date.now(); }
document.addEventListener('visibilitychange', () => { if (document.hidden) room?.setAway(true); else awake(); });
addEventListener('pageshow', e => { if (e.persisted) awake(); }); addEventListener('online', () => room?.links.forEach(l => { if (!l.up) l.revive(); })); addEventListener('pagehide', () => room?.beat(true));
document.addEventListener('pointerdown', () => { sound.wake(); if (!wl && document.body.className === 'play') lock(true); }, { passive: true });
addEventListener('hashchange', () => { const r = /r=([\w-]+)/.exec(location.hash)?.[1]; if (r && r !== room?.rid) enter(r); });
window.__game = () => ({ room, shown, working, queue: queue.length, view });

// ================= はじまり =================
const r0 = /r=([\w-]+)/.exec(location.hash)?.[1];
if (r0) { const last = ls.get('last'); enter(r0, { code: last?.rid === r0 ? last.code : undefined }); } else home();
