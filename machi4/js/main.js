import { NODES, AREAS, MARKS, SHOPS, ADJ, EDGES, MAP, MAPS, setMap, wayOf, inArea, dirOf } from './board.js?v=32';
import * as R from './rules.js?v=32';
import { think } from './ai.js?v=32';
import { Room, MqttLink, BROKERS, findRoom, randId, randCode } from './net.js?v=32';
import { View, POP } from './view.js?v=32';
import { sound, bgm, play as snd } from './sound.js?v=32';

const $ = s => document.querySelector(s), esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const K = 'itomaru-'; // ほかのアプリと保存場所を分けるための頭文字
const GEN = 'm5'; // 地図やルールの形を変えたら上げる（net.js の itomaru2 も）。前の版の部屋とまざらない
const mem = {}; const ls = { get(k, d) { try { const v = localStorage.getItem(K + k); return v === null ? (mem[k] ?? d) : JSON.parse(v); } catch (e) { return mem[k] ?? d; } }, set(k, v) { mem[k] = v; try { localStorage.setItem(K + k, JSON.stringify(v)); } catch (e) {} }, del(k) { delete mem[k]; try { localStorage.removeItem(K + k); } catch (e) {} } };
const dev = ls.get('dev') || randId(10); ls.set('dev', dev);
const opt = Object.assign({ light: false, snd: true }, ls.get('opt', {})); sound.set(opt.snd); sound.bgm = opt.bgm !== false; const saveOpt = () => ls.set('opt', opt);
const yen = n => Math.round(n).toLocaleString('ja-JP');
const man = n => yen(n) + '万円';
const store = { load: rid => ls.get(GEN + 'room-' + rid, null), save: (rid, s) => { ls.set(GEN + 'room-' + rid, s); ls.set(GEN + 'last', { rid, at: Date.now(), ph: s.ph, local: !!room?.local, code: s.code }); } };
// 3日より古い部屋の控えだけ片づける（このゲームの分だけ）
try { for (const k of Object.keys(localStorage)) if (/^itomaru-(m\d+)?room-/.test(k)) { const s = JSON.parse(localStorage.getItem(k)); if (!s || Date.now() - s.at > 3 * 864e5) localStorage.removeItem(k); } } catch (e) {}

let room = null, view = null, shown = null, queue = [], working = false, disp = null, modal = null, sel = null, askKey = '', pend = 0;
const fontOK = Promise.race([document.fonts?.load?.(`900 40px ItoPop`, '井あ1').catch(() => 0), new Promise(r => setTimeout(r, 9000))]); fontOK.then(() => view?.refont());
const pic = (t, ex, type) => { try { return view.portrait(t.piece, t.color, ex, type); } catch (e) { return ''; } }, faceImg = (t, ex) => { const u = pic(t, ex, 'face'); return u ? `<img src="${u}" alt="">` : `<span class="i">${R.PIECE_ICON[t.piece]}</span>`; };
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
const CREDIT = '地図：<a href="https://maps.gsi.go.jp/vector/" target="_blank" rel="noopener">国土地理院 最適化ベクトルタイル</a>、<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>、<a href="https://geoshape.ex.nii.ac.jp/ka/" target="_blank" rel="noopener">令和2年国勢調査町丁・字等別境界データ（e-Stat）</a>、<a href="https://geoshape.ex.nii.ac.jp/city/" target="_blank" rel="noopener">国土数値情報 行政区域データ（NII加工）</a>を加工して作成／<a href="lib/LICENSES.txt" target="_blank">音と絵の素材</a>';
const base = () => location.href.split('#')[0].split('?')[0];
const linkOf = rid => base() + `#${GEN}=` + rid, ridOf = () => new RegExp(`[#&]${GEN}=([\\w-]+)`).exec(location.hash)?.[1], OLD = '前の版の部屋です。街もルールも新しくなったので、新しい部屋をつくってください。';
function toMenu(html) { document.body.className = 'menu'; if (view) view.off = true; app.style.transform = ''; $('#mbox').innerHTML = html; window.scrollTo(0, 0); }
const hero = `<div class="hero"><img src="img/title.jpg" alt=""><div><h1><span>井と丸</span>の街</h1><p>本物の街で、本屋さんの陣とりすごろく・1〜4人</p></div></div>`;
function home(msg) {
  leave(); if (location.hash) history.replaceState(null, '', base());
  const last = ls.get(GEN + 'last'), s = last && store.load(last.rid), ok = s && s.ph !== 'over' && Date.now() - last.at < 3 * 864e5;
  toMenu(`<div class="wide"><div class="col">${hero}</div><div class="col">${msg ? `<div class="panel"><p>${msg}</p></div>` : ''}
   ${ok ? `<button class="b ok" id="hCont">つづきから遊ぶ<small>${last.local ? '（この1台）' : '（部屋 ' + esc(s.code || '') + '）'}</small></button>` : ''}
   <button class="b go" id="hNew" style="min-height:64px;font-size:21px">部屋をつくる<small>みんなのスマホで</small></button>
   <button class="b" id="hJoin">部屋の番号で入る</button><button class="b" id="hOne">この1台をまわして遊ぶ</button><button class="b" id="hGuide">📖 遊び方を見る<small>（絵で5枚・1分）</small></button>
   <div class="panel"><p class="note">サイコロをふって街をめぐり、本屋さんを買って大きくするゲームです。アプリもログインもいりません。遊ぶときは、スマホを横に持ってください。</p><p class="note cr">${CREDIT}</p></div></div></div>`);
  if (ok) $('#hCont').onclick = () => enter(last.rid, { local: last.local, code: s.code });
  $('#hNew').onclick = () => who('あなたの名前', async me => { const rid = randId(22), code = randCode(); const s = R.newRoom({ rid, dev, now: Date.now() }); s.code = code; await enter(rid, { code, init: s }); sit(me); });
  $('#hJoin').onclick = joinByCode;
  $('#hGuide').onclick = () => guide(); $('#hOne').onclick = () => who('1人目の名前', async me => { const rid = 'one-' + randId(12); const s = R.newRoom({ rid, dev, now: Date.now() }); await enter(rid, { local: true, init: s }); sit(me); });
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
  if (!local) history.replaceState(null, '', linkOf(rid));
  room = new Room({ rid, code, dev, links: local ? [] : BROKERS.map(u => new MqttLink(u, mqtt)), reduce: R.reduce, store, onState, onNet });
  const my = room; await room.open(init || null);
  if (!room.state) { const t0 = Date.now(); const t = setInterval(() => { if (room !== my || my.state) return clearInterval(t); if (Date.now() - t0 > 20000) { clearInterval(t); home('部屋が見つかりませんでした。リンクが古いか、電波が弱いかもしれません。部屋をつくった人の画面を開いたまま、もう一度お試しください。'); } }, 500); }
}
function leave() { if (room) { room.close(); room = null; } queue = []; shown = null; working = false; closeModal(); lobbyKey = ''; sitting = false; view?.ways(0, null); view?.ends(null); view?.mark(null); view?.here(null); lock(false); bgm(null); }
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
let myMin = false;
// 自分で決める数：＋−のボタンと、じかに打つ欄
const sen = n => n >= 1000 ? n / 1000 + '千' : n;
const numBox = (id, v, u, D) => `<div class="num" id="${id}">${D.slice(0, 2).map(d => `<button data-d="${d}">−${sen(-d)}</button>`).join('')}<label><input inputmode="numeric" autocomplete="off" value="${v}" maxlength="7">${u}</label>${D.slice(2).map(d => `<button data-d="${d}">＋${sen(d)}</button>`).join('')}</div>`;
function numOn(id, get, f, lo, hi, st) { const e = $('#' + id); if (!e) return; const set = v => { v = Math.max(lo, Math.min(hi, Math.round(v / st) * st)); lobbyKey = ''; if (v === get() || !room.submit({ t: 'cfg', cfg: f(v) })) lobby(room.state); }; e.onclick = x => { const b = x.target.closest('button'); if (b) set(get() + +b.dataset.d); }; const n = e.querySelector('input'); n.onfocus = () => n.select(); n.onkeydown = x => { if (x.key === 'Enter') n.blur(); }; n.onchange = () => { const v = +n.value.normalize('NFKC').replace(/[^0-9]/g, '') || get(); setTimeout(() => { n.blur(); set(v); }, 0); }; }
function lobby(s) {
  if (['INPUT'].includes(document.activeElement?.tagName) && document.activeElement.closest('.num')) return; const key = JSON.stringify([s.seats, s.cfg, s.code, room.links.map(l => l.up), s.seats.map(t => room.isOn(t.dev))]); if (key === lobbyKey && $('#lGo')) return; lobbyKey = key;
  const c = s.cfg, y = window.scrollY, online = !room.local;
  toMenu(`<div class="wide"><div class="col">${online ? `<div class="panel"><h2>みんなを呼ぶ</h2><div class="codebox"><div class="qr" id="qr"></div><div><p class="note" style="margin:0">カメラでQRを読むか、番号を入れます</p><b class="n">${esc(s.code || room.code || '')}</b></div></div><button class="b ok" id="lShare" style="margin-top:10px">リンクを送る</button><p class="note" id="lNet">${room.online ? 'つながっています' : 'つないでいます…'}</p></div>` : ''}
   <div class="panel"><h2>遊ぶ人</h2>${s.seats.map(t => `<div class="seat" style="--c:${R.COLORS[t.color]}"><i>${R.PIECE_ICON[t.piece]}</i>${esc(t.name)}<em>${t.dev === dev ? (online ? 'この端末' : '') : room.isOn(t.dev) ? '接続中' : 'はなれています'}</em>${t.dev === dev ? `<button data-e="${t.sid}">直す</button>` : ''}${t.dev !== dev || mineCount(s) > 1 ? `<button data-x="${t.sid}">外す</button>` : ''}</div>`).join('')}
   ${s.seats.length < 4 ? `<button class="b" id="lAdd" style="font-size:16px;min-height:46px">${online ? 'この端末でもう1人ふやす' : '遊ぶ人をふやす'}</button>` : ''}</div></div>
   <div class="col"><div class="panel"><h2>街をえらぶ</h2><div class="maps" id="sP">${MAPS.map(m => `<button data-v="${m.id}" class="${c.map === m.id ? 'on' : ''}"><i style="background-image:url(img/map/${m.id}_s.jpg?v=32)"></i><b>${m.name}</b><small>${m.sub}</small></button>`).join('')}</div></div><div class="panel"><h2>遊び方をきめる</h2><div class="lab">人数<span class="note">（足りない分はコンピューター）</span></div><div class="seg" id="sN">${[2, 3, 4].map(n => `<button data-v="${n}" class="${c.total === n ? 'on' : ''}" ${n < s.seats.length ? 'disabled style="opacity:.35"' : ''}>${n}人<small>${n - s.seats.length > 0 ? 'コンピューター' + (n - s.seats.length) : 'みんな人'}</small></button>`).join('')}</div>
   <div class="lab">終わり方</div><div class="seg" id="sM">${[['goal', '目標の金額', 'ためて銀行へ着いたら勝ち'], ['time', '時間', 'いちばん多い人が勝ち'], ['both', '両方', '早くきたほうで終わり']].map(([k, a, b]) => `<button data-v="${k}" class="${c.mode === k ? 'on' : ''}">${a}<small>${b}</small></button>`).join('')}</div>
   ${c.mode !== 'time' ? `<div class="lab">目標の金額<span class="note">（お金＋お店＋株）</span></div><div class="seg" id="sL">${Object.entries(R.LENS).map(([k, l]) => `<button data-v="${k}" class="${!c.target && c.len === k ? 'on' : ''}">${l.name}<small>${man(l.target)}</small><small>約${l.min}分</small></button>`).join('')}<button data-v="my" class="${c.target ? 'on' : ''}">自分で<small>${c.target ? man(c.target) : '金額を決める'}</small>${c.target ? `<small>約${R.aboutMin(c.target)}分</small>` : ''}</button></div>${c.target ? numBox('nT', c.target, '万円', [-5000, -1000, 1000, 5000]) : ''}` : ''}
   ${c.mode !== 'goal' ? `<div class="lab">時間</div><div class="seg" id="sT">${[15, 30, 60, 90].map(m => `<button data-v="${m}" class="${c.min === m && !myMin ? 'on' : ''}">${m}分</button>`).join('')}<button data-v="my" class="${myMin || ![15, 30, 60, 90].includes(c.min) ? 'on' : ''}">自分で<small>${c.min}分</small></button></div>${myMin || ![15, 30, 60, 90].includes(c.min) ? numBox('nM', c.min, '分', [-10, -5, 5, 10]) : ''}` : ''}</div>
   <button class="b go" id="lGo" style="min-height:60px;font-size:22px;position:sticky;bottom:10px;z-index:3">${c.total > s.seats.length ? `はじめる<small>（${s.seats.length}人＋コンピューター${c.total - s.seats.length}）</small>` : s.seats.length + '人ではじめる'}</button><p class="note" style="text-align:center;margin:0">順番はくじ引きです。はじまったら、スマホを横に持ってください。</p><button class="b ok" id="lGuide" style="min-height:50px">📖 遊び方を見る<small>（絵で5枚・1分）</small></button><button class="b" id="lOut" style="min-height:46px;font-size:16px">最初の画面へもどる</button></div></div>`);
  window.scrollTo(0, y);
  if (online) { $('#qr').innerHTML = qr(linkOf(s.rid)); $('#lShare').onclick = share; }
  $('#sN').onclick = e => pick(e, v => ({ total: +v })); $('#sP').onclick = e => pick(e, v => ({ map: v })); $('#sM').onclick = e => pick(e, v => ({ mode: v }));
  if ($('#sL')) $('#sL').onclick = e => pick(e, v => v === 'my' ? { target: c.target || R.LENS[c.len].target } : { len: v, target: 0 }); if ($('#sT')) $('#sT').onclick = e => { const b = e.target.closest('button'); if (!b) return; myMin = b.dataset.v === 'my'; lobbyKey = ''; if (myMin) lobby(room.state); else room.submit({ t: 'cfg', cfg: { min: +b.dataset.v } }); };
  numOn('nT', () => c.target, v => ({ target: v }), 3000, 150000, 100); numOn('nM', () => c.min, v => ({ min: v }), 5, 300, 1);
  function pick(e, f) { const b = e.target.closest('button'); if (b && !b.disabled) room.submit({ t: 'cfg', cfg: f(b.dataset.v) }); }
  if ($('#lAdd')) $('#lAdd').onclick = () => { sitting = true; who('ふやす人の名前', async me => sit(me), { used: room.state.seats.map(t => t.piece), name: '', back: () => { sitting = false; lobbyKey = ''; menuFor(room.state); } }); };
  document.querySelectorAll('[data-e]').forEach(b => b.onclick = () => { const t = room.state.seats.find(x => x.sid === b.dataset.e); sitting = true; who('名前とコマを直す', async me => sit({ ...me, sid: t.sid }), { used: room.state.seats.filter(x => x !== t).map(x => x.piece), name: t.name, back: () => { sitting = false; lobbyKey = ''; menuFor(room.state); } }); });
  document.querySelectorAll('[data-x]').forEach(b => b.onclick = () => room.submit({ t: 'stand', sid: b.dataset.x }));
  $('#lGo').onclick = e => { e.target.disabled = true; setTimeout(() => { if (e.target.isConnected) e.target.disabled = false; }, 3000); room.submit({ t: 'start', seed: crypto.getRandomValues(new Uint32Array(1))[0] }); }; $('#lOut').onclick = () => home(); $('#lGuide').onclick = () => guide();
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
let viewMap = '';
function startPlay() { guideOff();
  if (document.body.className !== 'play') { document.body.className = 'play'; layout(); lock(true); }
  setMap(room.state.cfg.map); if (view && viewMap !== MAP.id) { view.off = true; try { view.r.dispose(); } catch (e) {} $('#stage').innerHTML = ''; view = null; shown = null; } viewMap = MAP.id; miniSet();
  if (!view) { try { view = new View($('#stage'), { light: opt.light, toLocal, onPick: pickTile }); view.onFrame = placePops; view.onReady = () => { $('#hud').__h = ''; if (shown?.g && !working) paint(); }; view.onPan = () => $('#bBack').hidden = false; window.__view = view; fontOK.then(() => view?.refont()); } catch (e) { console.error(e); alert('このスマホでは立体の街を描けませんでした。ブラウザを新しくして、もう一度お試しください。'); return; } }
  view.off = false; view.size();
  if (!shown || shown.ph === 'lobby') { shown = room.state; fresh(shown); }
  pump();
}
function fresh(s) { shown = s; disp = null; $('#card').className = ''; mangaOff(); noBubs(); view.ways(0, null); view.mark(null); view.sync(s); view.bags(s.g?.bag || {}); closeModalIfStale(); paint(true); if (s.ph === 'over') result(); }
function onState(s, how) {
  setMap(s.cfg.map); if (s.g && (!s.g.bag || s.g.hist.length !== AREAS.length)) { ls.del(GEN + 'last'); return setTimeout(() => home(OLD), 0); }
  if (s.code && room && !room.local && !room.code) room.makeDoor(s.code);
  if (s.ph === 'lobby') { queue = []; working = false; shown = s; disp = null; $('#card').className = ''; mangaOff(); noBubs(); closeModal(); return menuFor(s); }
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
      shown = s; disp = null; view.sync(s); view.bags(s.g.bag); closeModalIfStale(); paint(true); if (s.ph === 'over') await result(true);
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
  $('#goal').textContent = [s.cfg.mode !== 'time' && `目標 ${man(g.target)}`, s.cfg.mode !== 'goal' && `あと ${Math.max(0, Math.ceil(s.cfg.min - g.el / 60000))}分`].filter(Boolean).join('・'); view.here(s.ph === 'play' ? disp?.cur ?? g.cur : null); $('#rnd').textContent = `${g.round}まわり目`;
  const on = disp?.cur ?? g.cur, h = s.seats.map((t, i) => `<div class="p ${i === on && s.ph === 'play' ? 'on' : ''} ${!t.cpu && !t.auto && !room.isOn(t.dev) ? 'off' : ''}" data-p="${i}" style="--c:${R.COLORS[t.color]}">${faceImg(t, d[i].c < 0 ? 'shock' : undefined)}<div class="nm">${esc(t.name)}${t.auto ? '🤖' : ''}</div><div class="c ${d[i].c < 0 ? 'neg' : ''}">${yen(d[i].c)}</div><div class="t">総資産 <b>${yen(R.total(g, i) + d[i].c - g.P[i].c)}</b></div><div class="mk">${MARKS.map((m, k) => d[i].mk[k] ? m.icon : '').join('')}</div></div>`).join('');
  miniMap(g, d); if ($('#hud').__h !== h) { $('#hud').__h = h; $('#hud').innerHTML = h; }
  const k = room.state?.seats.findIndex(t => t.dev === dev && t.auto), b = $('#bMe'); b.hidden = !(k >= 0 && room.state.ph === 'play'); if (k >= 0) b.textContent = `${s.seats.filter(x => x.dev === dev && !x.cpu).length > 1 ? R.san(s.seats[k].name) + 'を' : ''}自分にもどす`;
  askPanel(force); music();
}
$('#bMe').onclick = () => { const k = room.state.seats.findIndex(t => t.dev === dev && t.auto); if (k >= 0) room.submit({ t: 'auto', seat: k, on: 0 }); $('#bMe').hidden = true; };
const act = a => { // 自分の操作。送ってから次が出るまで、二度押しを受けない
  const s = room.state; if (shown !== s || working || Date.now() < pend) return; pend = Date.now() + 250; sound.wake();
  const ok = room.submit({ ...a, k: s.g.ask?.t, turn: s.g.turn }); if (ok) { closeModal(); sel = null; } return ok;
};
const WAY_COL = ['#ff3d6e', '#1e9bff', '#19b85a', '#a24bff']; let plan = null, planT = 0;
// 分かれ道の先で止まりうるマスを、道（A・B・C）ごとに。同じマスは1つにまとめる
const waysOut = (g, p, a) => { const pos = g.P[p].pos, seen = {}, L = []; a.o.forEach((n, k) => R.endsFrom(n, pos, a.left - 1).forEach(x => { const id = k + '-' + x.n; if (!seen[id]) { seen[id] = 1; L.push({ k, n: x.n, via: [pos, ...x.via] }); } })); return L; };
// 行き先が多いときは、同じマスを1つにまとめ、線と字をへらして見やすく
const endsOf = L => { const U = L.filter((x, i) => L.findIndex(y => y.n === x.n) === i), many = U.length > 9; return U.map(x => ({ n: x.n, col: WAY_COL[x.k], label: many ? '' : 'ABCD'[x.k], via: many ? undefined : x.via })); };
function whereTo(n, from, left) { // その道を行くと、どこに着くか（分かれ道に来たらそこまで）
  const pass = []; let prev = from, cur = n; for (let l = left - 1; ; l--) { if (l <= 0) return { end: cur, pass }; const o = ADJ[cur].filter(k => k !== prev); pass.push(cur); if (o.length > 1) return { end: null, at: cur, pass }; prev = cur; cur = o[0]; }
}
const tileNote = (g, i, p) => { const n = NODES[i], o = g.own[i]; if (n.t !== 'shop') return [{ bank: '銀行', mark: 'しるしとおたより', card: 'おたより', kabu: '株が買える', cafe: 'コーヒー券', fair: 'お金がもらえる', depot: '配達をたのめる', eki: '電車に乗れる', yu: '次はサイコロ2こ', kuji: '福引きができる', zei: `税金 ${yen(R.taxOf(g, p))}万円` }[n.t], 'g']; if (!o) return [`空き店 ${yen(n.price)}万円`, '']; if (o.o === p) return ['自分のお店', 'g']; return [`買い物料 ${yen(R.feeOf(g, i))}万円`, 'r']; };
let tipIn = '';
function askPanel(force) {
  tipIn = '';
  const s = shown, g = s.g, a = g.ask, el = $('#ask'), busy = working || room.state !== s; let t = s.seats[g.cur], p = g.cur;
  if (s.ph !== 'play') { el.className = 'me'; side(); el.innerHTML = s.ph === 'over' ? '<h3>おつかれさまでした</h3><button class="b go" id="aR">結果を見る</button>' : ''; if ($('#aR')) $('#aR').onclick = () => result(); askKey = 'over'; return; }
  const mine = R.canPlay(s, dev), meAuto = s.seats.findIndex(x => x.dev === dev && x.auto), off = !room.online, quiet = !t.cpu && !t.auto && !mine && (!room.isOn(t.dev) || Date.now() - shownAt > 60000);
  const key = [s.v, busy, mine, meAuto, off, quiet, sel].join(); if (busy || (key === askKey && !force)) return; askKey = key; noBubs(); const H = (c, h) => { el.className = c || 'wt'; el.innerHTML = h; side(); app.classList.toggle('pk', mine && a.t === 'ride' || a.t === 'eki'); app.classList.toggle('ms', mine && a.t === 'way' && a.o.length > 2); };
  const many = s.seats.filter(x => x.dev === dev && !x.cpu).length > 1, you = many || room.local ? esc(R.san(t.name)) : 'あなた';
  if (!mine) {
    H('', `<h3>${esc(R.san(t.name))}の番${t.cpu || t.auto ? '' : '…'}</h3>${meAuto >= 0 ? '<p>あなたの番は、コンピューターが代わりに遊んでいます。</p>' : quiet ? '<p>スマホから離れているようです。</p>' : ''}${(quiet && (iSit()) ? '<button class="b" id="aTake">コンピューターに代わってもらう</button>' : '')}`);
    if ($('#aTake')) $('#aTake').onclick = () => room.submit({ t: 'auto', seat: p, on: 1 }); view.ways(0, null); view.mark(null); flags(); if (a.t === 'way') view.ends(endsOf(waysOut(g, p, a))); else view.ends(null); if (!allOn) view.setMode(a.t === 'way' ? 'plan' : 'follow'); return;
  }
  if (off) { H('me', '<h3>電波をさがしています…</h3><p>つながったら、そのまま続きから遊べます。</p>'); view.ways(0, null); return; }
  const c = g.P[p].c; view.ways(0, null); view.ends(null); flags(); if (a.t !== 'ride' && a.t !== 'eki') view.mark(null); mode(a.t === 'ride' || a.t === 'eki' ? 'map' : a.t === 'roll' || a.t === 'box' ? 'follow' : 'plan');
  if (a.t === 'roll') {
    const full = g.P[p].mk.every(Boolean), rich = s.cfg.mode !== 'time' && R.total(g, p) >= g.target, has = g.P[p].st.some(Boolean);
    H('me', `<h3>${you}の番です</h3><p>${a.again ? 'もう1回ふれます！' : rich ? '目標達成！ 銀行に着けば勝ちです。' : full ? 'しるしが4つ。銀行へ行くとお給料！' : g.round === 1 ? 'サイコロをふって、街を進みましょう。' : 'サイコロをふりましょう。'}</p><div class="row two"><button class="b go big" id="aRoll">🎲 サイコロをふる</button>${has ? '<button class="b" id="aSell">株を<br>売る</button>' : ''}</div>${!a.again && R.canWork(g, p) ? '<button class="b ok" id="aWork">💪 アルバイトをする<small>（進まずに 140〜340万円）</small></button>' : ''}`); if ($('#aWork')) $('#aWork').onclick = () => act({ t: 'work' });
    $('#aRoll').onclick = () => act({ t: 'roll' }); if (has) $('#aSell').onclick = () => sellWin();
  }
  if (a.t === 'way') {
    if (plan && plan[0] === g.turn) { const k = plan.length - 1 - a.left, n = plan[k + 1]; if (plan[k] !== g.P[p].pos) plan = []; if (k > 0 && a.o.includes(n)) { H('', ''); clearTimeout(planT); planT = setTimeout(function go() { if (shown !== s || room.state !== s) return; if (working || Date.now() < pend) planT = setTimeout(go, 80); else if (!act({ t: 'way', n })) { plan = null; askKey = ''; paint(true); } }, 60); return; } plan = null; } // 光るマスを押したときは、そこまで自動で進む
    const L = waysOut(g, p, a), br = a.o.map((n, k) => L.filter(x => x.k === k)); H('me', `<h3>どちらへ行く？ <span style="color:#d3261b">あと${a.left}マス</span></h3>` + a.o.map((n, k) => { const E = br[k], bank = E.every(x => x.via.slice(1, -1).some(i => NODES[i].t === 'bank')) ? '銀行を通る・' : '', bag = E.length === 1 ? E[0].via.reduce((t, i) => t + (g.bag[i] || 0), 0) : 0; return `<button class="b way" data-n="${n}" style="--w:${WAY_COL[k]}"><u>${'ABCD'[k]}</u><span>${E.length > 1 ? `${NODES[n].name}のほうへ` : `${NODES[E[0].n].icon}${NODES[E[0].n].name}に止まる`}<small class="${E.length > 1 ? '' : tileNote(g, E[0].n, p)[1]}">${bank}${bag ? `💰＋${bag}・` : ''}${E.length > 1 ? `${E.length}か所のどれかに止まる` : tileNote(g, E[0].n, p)[0]}</small></span></button>`; }).join('') + (a.o.length < 4 ? '<p class="hn">光っているマスを押しても、行けます</p>' : ''));
    el.querySelectorAll('[data-n]').forEach(b => b.onclick = () => act({ t: 'way', n: +b.dataset.n })); view.ways(g.P[p].pos, a.o.map((n, k) => ({ n, col: WAY_COL[k], label: br[k].length > 1 ? 'ABCD'[k] : '' }))); view.ends(endsOf(L));
  }
  if (a.t === 'buy') { const n = NODES[a.n], k = R.countIn(g, p, n.area); H('me', `<h3>${n.icon}${n.name}を買う？</h3><p>${k ? `${AREAS[n.area].name}の${k + 1}けん目。` : 'ほかの人が止まると '}${k === 3 ? 'これで独占です！' : `買い物料 <b>${R.feeAt(a.n, 1, k + 1)}万円</b>がもらえます。`}</p><div class="row two"><button class="b go" id="a1">買う ${man(n.price)}</button><button class="b" id="a0">買わない</button></div>`); $('#a1').onclick = () => act({ t: 'buy' }); $('#a0').onclick = () => act({ t: 'skip' }); }
  if (a.t === 'x5') { const n = NODES[a.n], o = g.own[a.n].o; H('me', `<h3>5倍買いしますか？</h3><p>${esc(R.san(s.seats[o].name))}の「${n.name}」を、値打ちの5倍で買い取れます。</p><div class="row two"><button class="b go" id="a1">買い取る<br>${man(R.buyoutCost(g, a.n))}</button><button class="b" id="a0">やめる</button></div>`); $('#a1').onclick = () => act({ t: 'x5' }); $('#a0').onclick = () => act({ t: 'skip' }); }
  if (a.t === 'box') { H('me', `<h3>🚚 井と丸運送です！</h3><p>${you}にお届けものです。中身は、開けてのお楽しみ。</p><button class="b go big" id="a1">📦 箱をあける</button>`); $('#a1').onclick = () => act({ t: 'box' }); }
  if (a.t === 'ride') { H('me', `<h3>🚚 どこまで行く？</h3>${sel === null ? '<p>地図で、行きたいマスを押してください。</p>' : `<p>${NODES[sel].icon}<b>${NODES[sel].name}</b><br>${tileNote(g, sel, p)[0]}</p><button class="b go" id="a1">ここまで乗る</button>`}`); view.mark(sel); if (sel !== null) $('#a1').onclick = () => act({ t: 'ride', n: sel }); }
  if (a.t === 'eki') { const L = R.stations(g.P[p].pos); if (sel !== null && !L.includes(sel)) sel = null; H('me', `<h3>🚃 電車に乗りますか？</h3><div class="ek">${L.map(n => `<button data-e="${n}" class="${n === sel ? 'on' : ''}">${NODES[n].name.replace(/駅$/, '')}</button>`).join('')}</div><div class="row two"><button class="b go" id="a1" ${sel === null ? 'disabled' : ''}>乗る</button><button class="b" id="a0">乗らない</button></div>`); view.ends(L.map(n => ({ n, col: n === sel ? '#ff5a3c' : '#2f7fe6', label: '🚃' }))); el.querySelectorAll('[data-e]').forEach(b => b.onclick = () => { const q = el.querySelector('.ek').scrollTop; sel = +b.dataset.e; askKey = ''; paint(); const r = el.querySelector('.ek'); if (r) r.scrollTop = q; }); view.mark(sel); $('#a1').onclick = () => sel !== null && act({ t: 'train', n: sel }); $('#a0').onclick = () => act({ t: 'skip' }); }
  const win = (h, x, f, skip) => { if (tipIn) x = '💡' + tipIn; H('me', `<h3>${h}</h3><p>${x}</p><div class="row two"><button class="b go" id="a1">えらぶ</button>${skip ? `<button class="b" id="a0">${skip}</button>` : ''}</div>`); $('#a1').onclick = f; if (skip) $('#a0').onclick = () => act({ t: 'skip' }); if (force && !modal) f(); };
  if (['roll', 'box'].includes(a.t) && !allOn) { const h = hint(a.t); if (h) bubble(view.P[p], `<small>${h}</small>`, 0); }
  if (['buy', 'x5', 'up', 'depot'].includes(a.t)) tipIn = hint(a.t); if (tipIn && ['buy', 'x5'].includes(a.t)) el.querySelector('.row').insertAdjacentHTML('beforebegin', `<p class="hn">💡${tipIn.replace('<br>', '')}</p>`);
  if (a.t === 'up') win('お店を大きくできます', '大きくすると、もらえる買い物料がふえます。', upWin, 'しない');
  if (a.t === 'kabu') win('株を買えます', `お金 ${man(c)}`, () => buyWin(), '買わない');
  if (a.t === 'depot') win('🚚 配達をたのめます', '好きなお店に本を届けて、買い物料をしばらく2倍に。', depotWin, 'たのまない');
  if (a.t === 'debt') win('お金が足りません', `あと <b style="color:#c4231a">${man(-c)}</b>。株かお店を売って用意しましょう。`, debtWin);
}
let allOn = false;
const side = () => { if (view) { const e = $('#ask'); view.side = e.className === 'me' && e.innerHTML ? e.offsetWidth + 12 : 0; view.wake(600); } };
const mode = m => { m = allOn ? 'map' : m; view.setMode(m); app.classList.toggle('map', m === 'map'); $('#bAll').innerHTML = allOn ? '<b>🔍</b>近くへ' : '<b>🗺️</b>街を見る'; };
$('#bAll').onclick = () => { allOn = !allOn; noBubs(); view.pan = null; view.pz = 0; $('#bBack').hidden = true; if (allOn) mode('map'); else { const a = shown?.g?.ask?.t, mine = shown && R.canPlay(shown, dev) && !working; mode(!mine || a === 'roll' || a === 'box' ? 'follow' : a === 'ride' || a === 'eki' ? 'map' : 'plan'); } };
$('#bBack').onclick = () => { view.unpan(); $('#bBack').hidden = true; };
const a0 = e => e.via[1]; let tipT = 0; function pickTile(i) {
  const s = shown, g = s?.g; if (!g) return; const mine = R.canPlay(s, dev) && !working;
  if (mine && g.ask?.t === 'way') { const L = waysOut(g, g.cur, g.ask), e = L.find(x => x.n === i); if (e) { plan = [g.turn, ...e.via]; return act({ t: 'way', n: a0(e) }); } if (g.ask.o.includes(i)) return act({ t: 'way', n: i }); }
  if (mine && g.ask?.t === 'eki' && R.stations(g.P[g.cur].pos).includes(i)) { sel = i; askKey = ''; paint(); return; }
  if (mine && g.ask?.t === 'ride' && i !== g.P[g.cur].pos) { sel = i; askKey = ''; paint(); return; }
  const n = NODES[i], o = g.own[i], X = { bank: '通るたびに、おこづかい（100万円〜）。4つのしるしを集めて通ると、お給料！ 株も買えます。', mark: `通ると「${MARKS[n.m]?.name}」と50万円がもらえます。止まると、おたよりも届きます。`, card: '止まると、おたよりが1通届きます。', kabu: '止まると、株が買えます。', cafe: '止まると、コーヒー券をもらえます。次の買い物料が半分になります。', fair: '止まると、サイコロの目×30万円がもらえます。', depot: '止まると、自分のお店に配達をたのめます。買い物料がしばらく2倍。', eki: '止まると、電車で好きな駅へ行けます。乗らなくてもかまいません。', yu: '止まると、ひと休み。30万円がもらえて、次の番はサイコロを2こふれます。', kuji: '止まると、福引きができます。6が出たら特賞の500万円！', zei: '止まると、手持ちのお金の1割を払います。' };
  $('#tip').innerHTML = `<b>${n.icon} ${n.long || n.name}</b>${g.bag[i] ? `<p>💰 お金のふくろ ${man(g.bag[i])}</p>` : ''}` + (n.t === 'shop' ? `<p>${AREAS[n.area].icon}${AREAS[n.area].name}</p><p>${o ? `${esc(R.san(nameOf(o.o)))}のお店・大きさ${o.lv}<br>買い物料 ${man(R.feeOf(g, i))}${o.b > 0 ? '（いま2倍）' : ''}` : `空き店　${man(n.price)}`}</p>` : `<p>${X[n.t]}</p>`); $('#toast').innerHTML = ''; view.mark(i); clearTimeout(tipT); tipT = setTimeout(() => { $('#tip').innerHTML = ''; if (shown?.g?.ask?.t !== 'ride' && shown?.g?.ask?.t !== 'eki') view.mark(null); }, 4500);
}

// ---- 大きな窓 ----
function openWin(title, body, foot, o = {}) { modal = { v: shown?.v, ...o }; const m = $('#modal'); m.hidden = false; const w = o.who === undefined ? '' : `<div class="who"><div>${o.say}</div><img src="${pic(seatOf(o.who), o.ex, 'body')}" alt=""></div>`; m.innerHTML = `${w}<div class="win"><header><h2>${title}</h2>${o.noX ? '' : `<button class="x" id="mX">${o.x || '閉じる'}</button>`}</header><div class="body ${o.scroll ? 'scroll' : ''}">${body}</div>${foot ? `<footer>${foot}</footer>` : ''}</div>`; if (!o.noX) $('#mX').onclick = () => closeModal(); m.onclick = e => { if (e.target === m && !o.noX) closeModal(); }; }
function closeModal() { modal = null; const m = $('#modal'); m.hidden = true; m.innerHTML = ''; }
const closeModalIfStale = () => { if (modal?.ask && modal.v !== shown.v) closeModal(); };
const line = (h, c) => { const a = h.slice(-16), lo = Math.min(...a), hi = Math.max(...a), W = 100, H = 38, f = (v, i) => [a.length < 2 ? W : i / (a.length - 1) * (W - 8) + 4, H - 6 - (hi === lo ? .5 : (v - lo) / (hi - lo)) * (H - 12)]; const P = a.map(f); if (P.length < 2) P.unshift([4, P[0][1]]); const L = P[P.length - 1]; return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><path d="M${P.map(p => p.map(x => x.toFixed(1)).join()).join('L')}" fill="none" stroke="${c}" stroke-width="4" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>`; };
const chg = (g, a) => { const h = g.hist[a], v = R.kabu(g, a); return v - (h[Math.max(0, h.length - 1 - g.P.length)] ?? v); }, dz = d => `<span class="${d > 0 ? 'u' : d < 0 ? 'd' : ''}" style="font-size:16px">${d > 0 ? '▲' + d : d < 0 ? '▼' + -d : '―'}</span>`;
function kabuRows(g, p, on) { if (AREAS.length > 5) return `<div class="k2">${AREAS.map(a => { const d = chg(g, a.id), v = R.kabu(g, a.id); return `<button class="kc ${on === a.id ? 'on' : ''}" data-a="${a.id}" style="--a:${a.col}"><span class="n"><i></i>${a.name}</span><span class="v">${v}</span>${dz(d)}${line([...g.hist[a.id], v], d < 0 ? '#2f7fe6' : '#ef2f22')}<span class="h">持ち株 <b>${g.P[p].st[a.id]}</b></span><span class="h">店 <b>${R.countIn(g, p, a.id)}</b></span></button>`; }).join('')}</div>`; return `<div class="kt"><div class="kb hd"><span></span><span class="n">地域</span><span>動き</span><span>ねだん</span><span></span><span>持ち株</span><span>お店</span></div>${AREAS.map(a => { const d = chg(g, a.id), v = R.kabu(g, a.id); return `<button class="kb ${on === a.id ? 'on' : ''}" data-a="${a.id}" style="--a:${a.col}"><i></i><span class="n">${a.name}</span>${line([...g.hist[a.id], v], d < 0 ? '#2f7fe6' : '#ef2f22')}<span class="v">${v}</span>${dz(d)}<span>${g.P[p].st[a.id]}株</span><span>${R.countIn(g, p, a.id)}けん</span></button>`; }).join('')}</div>`; }
const stepper = (n, max) => `<div class="step"><button data-d="-10">−10</button><button data-d="-1">−1</button><output>${n}株</output><button data-d="1">＋1</button><button data-d="10">＋10</button><button data-d="999">最大</button></div>`;
const stepOn = (get, set, max) => document.querySelectorAll('.step button').forEach(b => b.onclick = () => { const d = +b.dataset.d; set(Math.max(1, Math.min(max, d === 999 ? max : get() === 1 && d === 10 ? 10 : get() + d))); });
const buySay = (g, p, a) => { const n = R.countIn(g, p, a), d = chg(g, a), top = shown.seats.findIndex((_, i) => i !== p && R.countIn(g, i, a) > 1); return n > 1 ? `${AREAS[a].name}は<br>わたしの街！` : d > 0 ? `${AREAS[a].name}、<br>上がってる！` : top >= 0 ? `${esc(R.san(nameOf(top)))}の街に<br>のっかる？` : `${AREAS[a].name}、<br>どうかな…`; };
let kTop = 0; const kKeep = f => { const q = $('.body.scroll'); kTop = q ? q.scrollTop : 0; f(); const r = $('.body.scroll'); if (r) r.scrollTop = kTop; };
function buyWin(a, n = 10) {
  const s = shown, g = s.g, p = g.cur, c = g.P[p].c; if (a === undefined) a = AREAS.map(x => x.id).filter(x => R.kabu(g, x) <= c).sort((x, y) => R.countIn(g, p, y) - R.countIn(g, p, x) || R.kabu(g, x) - R.kabu(g, y))[0];
  const v = R.kabu(g, a), max = Math.min(R.BUY_MAX, Math.floor(c / v)); n = Math.max(1, Math.min(max, n));
  openWin(`株を買う<small>お金 ${yen(c)}</small>`, kabuRows(g, p, a), max < 1 ? '<b>お金が足りません</b>' : stepper(n, max) + `<button class="b go" id="mGo" style="flex:1"><span style="white-space:nowrap">${yen(v * n)}で買う</span></button>`, { ask: 1, x: 'もどる', who: p, scroll: AREAS.length > 8, say: hint('kabu') || buySay(g, p, a) });
  document.querySelectorAll('button.kb,.kc').forEach(b => b.onclick = () => kKeep(() => buyWin(+b.dataset.a, n))); stepOn(() => n, x => kKeep(() => buyWin(a, x)), max); if (max > 0) $('#mGo').onclick = () => act({ t: 'kabu', a, n });
}
function sellWin(a, n) {
  const g = shown.g, p = g.cur, own = g.P[p].st; if (a === undefined || !own[a]) a = own.findIndex(Boolean); if (a < 0) return closeModal(); const v = R.kabu(g, a), max = own[a]; n = Math.max(1, Math.min(max, n ?? max)); const debt = g.ask.t === 'debt';
  openWin(`株を売る<small>お金 ${yen(g.P[p].c)}</small>`, kabuRows(g, p, a), stepper(n, max) + `<button class="b go" id="mGo" style="flex:1">${yen(v * n)} で売る</button>`, { ask: 1, x: 'もどる', who: p, scroll: AREAS.length > 8, ex: debt ? 'shock' : undefined, say: debt ? `あと ${yen(-g.P[p].c)}<br>足りない…` : 'たくさん売ると、<br>少し下がるよ' });
  document.querySelectorAll('button.kb,.kc').forEach(b => b.onclick = () => own[+b.dataset.a] && kKeep(() => sellWin(+b.dataset.a))); stepOn(() => n, x => kKeep(() => sellWin(a, x)), max); $('#mGo').onclick = () => act({ t: 'sellKabu', a, n }); if (debt) $('#mX').onclick = () => debtWin();
}
function pickWin(title, note, list, card, go, foot = '') {
  let on = null; const draw = () => { openWin(title, `<p style="margin:0 2px 7px;font-size:15px">${note}</p><div class="g4">${list.map(i => `<button class="pick ${on === i ? 'on' : ''}" data-i="${i}" style="--a:${AREAS[NODES[i].area].col}"><b>${NODES[i].icon}${NODES[i].name}</b>${card(i)}</button>`).join('')}</div>`, `${foot}<button class="b go" id="mGo" style="flex:1" ${on === null ? 'disabled' : ''}>${on === null ? (foot ? 'お店をえらぶ' : 'お店をえらんでください') : go(on)[0]}</button>`, { ask: 1, x: 'もどる', scroll: 1 }); const sc = $('.body.scroll'); sc.scrollTop = top; document.querySelectorAll('.pick').forEach(b => b.onclick = () => { top = sc.scrollTop; on = +b.dataset.i; draw(); }); $('#mGo').onclick = () => on !== null && go(on)[1](); pickWin.after?.(); }; let top = 0; if (list.length === 1) on = list[0]; draw();
}
const star = n => '★'.repeat(n);
function upWin() { const g = shown.g, p = g.cur; pickWin(`お店を大きくする<small>お金 ${man(g.P[p].c)}</small>`, '赤い字は、大きくしたあとの買い物料（万円）です。', R.upgradable(g, p), i => { const o = g.own[i], n = R.countIn(g, p, NODES[i].area); return `大きさ ${o.lv} → ${o.lv + 1}<br>料 ${yen(R.feeAt(i, o.lv, n))} → <em>${yen(R.feeAt(i, o.lv + 1, n))}</em>`; }, i => [`大きくする ${man(R.upCost(i, g.own[i].lv + 1))}`, () => act({ t: 'up', n: i })]); }
function depotWin() { const g = shown.g, p = g.cur; pickWin('🚚 どのお店に本を届けますか？', '届けたお店は、自分の番が3回まわるまで、買い物料が2倍になります。', R.shopsOf(g, p).sort((a, b) => R.feeOf(g, b) - R.feeOf(g, a)), i => `大きさ ${g.own[i].lv}${g.own[i].b > 0 ? '（いま2倍）' : ''}<br>買い物料 <em>${yen(R.feeOf(g, i))}</em>`, i => ['ここに届けてもらう', () => act({ t: 'depot', n: i })]); }
function debtWin() {
  const g = shown.g, p = g.cur, L = R.shopsOf(g, p).sort((a, b) => R.sellShopPrice(g, a) - R.sellShopPrice(g, b)), st = g.P[p].st.some(Boolean); pickWin.after = () => { $('#dA').onclick = () => act({ t: 'sellAuto' }); if (st) $('#dK').onclick = () => sellWin(); };
  pickWin(`あと ${man(-g.P[p].c)} 足りません`, 'まよったら「おまかせ」で大丈夫です。お店は、値打ちの7割5分で銀行が引き取ります。', L, i => `大きさ ${g.own[i].lv}<br>売ると <em>＋${yen(R.sellShopPrice(g, i))}</em>`, i => [`このお店を売る`, () => act({ t: 'sellShop', n: i })], `<button class="b ok" id="dA" style="flex:1">おまかせで売る</button>${st ? '<button class="b" id="dK" style="flex:1">株を売る</button>' : ''}`); pickWin.after = null;
}
const sndBtn = () => { $('#bSnd').innerHTML = sound.on ? '<b>🔊</b>音あり' : '<b>🔇</b>音なし'; }; const setSnd = v => { opt.snd = v; saveOpt(); sound.set(v); sound.wake(); sndBtn(); if (v) setTimeout(() => snd('coin'), 60); }; $('#bSnd').onclick = () => setSnd(!sound.on); sndBtn();
$('#tabs').onclick = e => { const k = e.target.closest('button')?.dataset.m; if (!k || !shown?.g) return; ({ kabu: kabuInfo, shops: shopsInfo, help, menu })[k](); };
const meSeat = () => { const i = shown.seats.findIndex((t, k) => t.dev === dev && !t.cpu && (!room.local || k === shown.g.cur)); return i < 0 ? shown.g.cur : i; };
function kabuInfo() { const g = shown.g; openWin('株のようす', `<div class="kt all ${AREAS.length > 5 ? 'sm' : ''}" style="--n:${g.P.length}"><div class="kb hd"><span></span><span class="n">地域</span><span>動き</span><span>ねだん</span><span></span>${shown.seats.map((t, i) => `<span style="color:${colOf(i)}">${esc(t.name.slice(0, 5))}</span>`).join('')}</div>${AREAS.map(a => { const d = chg(g, a.id), v = R.kabu(g, a.id); return `<div class="kb" style="--a:${a.col}"><i></i><span class="n">${a.name}</span>${line([...g.hist[a.id], v], d < 0 ? '#2f7fe6' : '#ef2f22')}<span class="v">${v}</span>${dz(d)}${g.P.map(q => `<span>${q.st[a.id]}株</span>`).join('')}</div>`; }).join('')}</div><p style="margin:5px 2px 0;font-size:14.5px;font-weight:600">買えるのは、銀行か「株のまど口」に来たとき。売れるのは、自分の番のはじめです。地域のお店が大きくなると株も上がり、買い物があるとお礼も出ます。</p>`, '', { scroll: 1 }); }
function shopsInfo() { const g = shown.g; openWin('街のお店<small>★は大きさ・赤い字は買い物料（万円）</small>', `<div class="g5" ${AREAS.length > 5 ? 'style="grid-template-columns:repeat(4,1fr);row-gap:10px"' : ''}>${AREAS.map(a => `<div style="display:flex;flex-direction:column;gap:4px;min-width:0"><div class="ah" style="--a:${a.col}">${a.icon}${a.name}</div>${inArea(a.id).map(i => { const o = g.own[i]; return `<div class="sh" style="${o ? `--c:${colOf(o.o)}` : ''}"><b>${NODES[i].name}</b>${o ? `${esc(nameOf(o.o))}<br><span class="s">${star(o.lv)}</span> <em>${yen(R.feeOf(g, i))}</em>` : `空き店<br>${yen(NODES[i].price)}万円`}</div>`; }).join('')}</div>`).join('')}</div>`, '', { scroll: 1 }); }
// ---- はじめての人向けの「遊び方」5枚（絵は img/asobi1〜5.jpg）。押すと次へ。いつでもとばせる ----
const GUIDE = () => [
  ['お店を買って、ふやす', '空き店に止まったら、買えます。ほかの人がそこに止まると、<b>買い物料</b>がもらえます。', `お金＋お店＋株＝<b>総資産</b>。目標をこえて、<b>銀行</b>に着いた人の勝ち！`],
  ['同じ色を集めて、大きく', '同じ色の街のお店を多く持つほど、買い物料が上がります。4けんそろえば<b>独占</b>！', '自分のお店に止まるか、銀行を通ると、お店を1つ<b>大きく</b>できます。'],
  ['お金は、こまめに入る', `お店の<b>売上</b>は毎回。銀行を通ると<b>おこづかい</b>。道の<b>お金のふくろ</b>は、通るだけでひろえます。<br>さらに、しるし4つ（<b>${MARKS.map(m => m.icon).join('')}</b>）を集めると…`, 'そろえて銀行へ行くと、<b>お給料</b>！ 回るたびに、金額がふえます。'],
  ['株は、街の応援券', '銀行か「株のまど口」で買えます。お店が育つと、その街の株も<b>上がります</b>。', '<b>ほかの人の街</b>の株でもOK。強い街に、いっしょに乗れます。'],
  ['軽トラと、5倍買い', '<b>井と丸運送</b>のトラックと同じマスになると、お届けものがもらえます。', '人のお店に止まったとき、値打ちの<b>5倍</b>をはらうと買い取れます。一発逆転！'],
];
let gEl = null; function guideOff() { gEl?.remove(); gEl = null; }
function guide(i = 0) {
  const G = GUIDE(); if (i >= G.length) return guideOff(); i = Math.max(0, i); const [h, a, b] = G[i], play = document.body.className === 'play';
  if (!gEl) { gEl = document.createElement('div'); gEl.id = 'guide'; (play ? app : document.body).append(gEl); } gEl.className = play ? 'in' : '';
  gEl.innerHTML = `<button class="b" id="gX">${i === G.length - 1 ? '閉じる' : 'とばす'}</button><div class="pic"><img src="img/asobi${i + 1}.jpg${new URL(import.meta.url).search}" alt=""></div><div class="tx"><h2><i>${i + 1}</i>${h}</h2><p>${a}</p><p>${b}</p><div class="nv"><button class="b" id="gP" ${i ? '' : 'style="visibility:hidden"'}>もどる</button><span>${G.map((_, k) => `<u class="${k === i ? 'on' : ''}"></u>`).join('')}</span><button class="b go" id="gN">${i === G.length - 1 ? 'わかった' : 'つぎへ'}</button></div></div>`;
  $('#gX').onclick = e => { e.stopPropagation(); guideOff(); }; $('#gP').onclick = e => { e.stopPropagation(); guide(i - 1); }; gEl.onclick = () => guide(i + 1);
}
// はじめてその場面になったとき、キャラクターがひとこと（1人1回だけ）
const HINT = { roll: 'サイコロで進もう！<br>止まったお店を買えるよ', buy: '止まった人からお金がもらえるよ', x5: '街をそろえるチャンスかも！', box: '何がとどいたかな？', kabu: 'お店が育つと<br>上がるよ！<br>人の街でもOK', up: '買い物料がぐんとふえるよ', depot: 'よく人が止まるお店がおすすめだよ' };
function hint(k) { const id = room.local ? shown.seats[shown.g.cur].name + k : k, h = ls.get('hint', {}); if (h[id] === room.rid + shown.v) return HINT[k]; if (h[id]) return ''; h[id] = room.rid + shown.v; ls.set('hint', h); return HINT[k]; }
function help() {
  openWin('遊び方', `<div class="hp"><div><b>🏁 勝ち方</b>お金・お店・株を合わせた「総資産」をふやします。${shown.cfg.mode !== 'time' ? `${man(shown.g.target)}をこえて銀行に着いた人の勝ちです。` : ''}${shown.cfg.mode === 'goal' ? '' : `${shown.cfg.min}分たったとき、いちばん多い人の勝ちです。`}</div><div><b>🎲 自分の番</b>サイコロをふって進みます。分かれ道では、止まれるマスが光ります。行きたいマスか道を押してください。</div><div><b>🏠 お店</b>空き店に止まると買えます。ほかの人が止まると、買い物料がもらえます。同じ地域をふやすほど高くなり、4けんそろえば独占です。</div><div><b>🔨 大きくする</b>自分のお店に止まるか、銀行を通ると、お店を1つ大きくできます。</div><div><b>🔖✏️👓💡 お給料</b>街のあちこちにある4つのしるし（${NODES.filter(n => n.t === 'mark').length > 4 ? '同じしるしが、あちこちにあります' : MARKS.map((m, k) => NODES.find(n => n.t === 'mark' && n.m === k).name).join('・')}）を集めて銀行へ。回るたびに、お給料がふえます。</div><div><b>💰 こまめに入るお金</b>お店の売上は、自分の番のはじめに毎回入ります。銀行を通るとおこづかい、しるしを取ると50万円。道に落ちているお金のふくろは、通るだけでひろえます。お金が少ないときは、アルバイトもできます。</div><div><b>🚃 そのほかのマス</b>🚃駅＝電車で、ほかの駅へ行けます。♨️温泉＝30万円もらえて、次はサイコロ2こ。🎉福引き＝6が出たら500万円。🎪朝市＝サイコロの目×30万円。☕喫茶＝次の買い物料が半分。🧾税務署＝手持ちのお金の1割をはらいます。</div><div><b>📈 株</b>株は「その地域を応援する券」です。地域のお店が大きくなると上がります。ほかの人の地域の株を買うのも、いい作戦です。</div><div><b>5倍買い</b>ほかの人のお店に止まったとき、値打ちの5倍をはらうと買い取れます。お金は持ち主へ行きます。</div><div><b>🚚 井と丸運送</b>赤い軽トラックと同じマスになると、お届けものがもらえます。営業所では、配達をたのめます。</div><div><b>💴 お金が足りないとき</b>株やお店を売ってはらいます。何もなくなっても、応援のお金${man(R.RESTART)}でもう一度はじめられます。</div></div>`, '<button class="b go" id="hG" style="flex:1">絵で見る（5枚・1分）</button>', { scroll: 1 }); $('#hG').onclick = () => { closeModal(); guide(); };
}
function menu() {
  const s = shown, c = s.cfg, me = s.seats.findIndex(t => t.dev === dev && !t.cpu), seg = (id, L, v) => `<div class="seg" id="${id}">${L.map(([k, n]) => `<button data-v="${k}" class="${String(k) === String(v) ? 'on' : ''}" style="min-height:44px">${n}</button>`).join('')}</div>`;
  openWin(`メニュー<small>${room.local ? 'この1台で遊んでいます' : '部屋の番号 ' + esc(s.code || room.code || '')}</small>`, `<div class="mn"><div><div class="lab">動きの速さ（全員）</div>${seg('o1', [[1, 'ふつう'], [1.8, '早い'], [3.2, 'とても早い']], c.speed)}</div><div><div class="lab">音（この端末）</div>${seg('o2', [[0, '出さない'], [1, '出す']], +sound.on)}</div><div><div class="lab">音楽（この端末）</div>${seg('o4', [[0, '出さない'], [1, '流す']], +(opt.bgm !== false))}</div><div><div class="lab">絵（この端末）</div>${seg('o3', [[0, 'きれい'], [1, '軽い']], +opt.light)}</div>${room.local ? '<div></div>' : '<div><div class="lab">みんなを呼ぶ</div><button class="b" id="oQ" style="min-height:44px;font-size:16px">QRとリンクを出す</button></div>'}
   ${me >= 0 && s.ph === 'play' ? `<button class="b" id="oA" style="font-size:16px">${s.seats[me].auto ? '自分にもどす' : '少しはなれる（コンピューターに代わる）'}</button><button class="b" id="oF" style="font-size:16px">ここで終わりにして順位を見る</button>` : ''}<button class="b" id="oH" style="font-size:16px">最初の画面へ（あとで続きから）</button><p class="note cr" style="grid-column:1/-1">${CREDIT}</p></div>`, '', { scroll: 1 });
  const on = (id, f) => { $(id).onclick = e => { const b = e.target.closest('button'); if (b) { f(+b.dataset.v); menu(); } }; }; on('#o1', v => { room.submit({ t: 'speed', v }); shown.cfg.speed = v; }); on('#o2', v => setSnd(!!v)); on('#o4', v => { opt.bgm = sound.bgm = !!v; saveOpt(); music(); }); on('#o3', v => { if (opt.light === !!v) return; opt.light = !!v; saveOpt(); $('#stage').innerHTML = ''; view.off = true; view.r.dispose(); view = null; shown = room.state; startPlay(); });
  if ($('#oQ')) $('#oQ').onclick = () => { openWin(`みんなを呼ぶ<small>番号 ${esc(s.code || room.code || '')}</small>`, `<div style="display:flex;gap:18px;align-items:center;justify-content:center"><div class="qr" style="width:190px;height:190px;background:#fff;padding:9px;border-radius:12px">${qr(linkOf(s.rid))}</div><div style="max-width:300px"><p style="font-size:16px">カメラで読むと、同じ部屋に入れます。スマホを替えた方も、ここから自分の席にもどれます。</p><button class="b ok" id="oS">リンクを送る</button></div></div>`); $('#oS').onclick = share; };
  if ($('#oA')) $('#oA').onclick = () => { room.submit({ t: 'auto', seat: me, on: !s.seats[me].auto }); closeModal(); };
  if ($('#oF')) $('#oF').onclick = () => { openWin('ここで終わりにしますか？', '<p style="font-size:18px;margin:6px">いまの総資産で順位がきまります。全員のゲームが終わります。</p>', '<button class="b" id="n0">つづける</button><button class="b go" id="n1">終わりにする</button>'); $('#n0').onclick = closeModal; $('#n1').onclick = () => { closeModal(); room.submit({ t: 'finish' }); }; };
  $('#oH').onclick = () => home();
}
async function result(first) {
  const s = shown, e = s.g?.end; if (!e) return; const w = e.rank[0]; if (first) { bgm(null); snd('win'); setTimeout(() => { snd('crowd'); snd('firework'); }, 1500); view.focus(w); view.fireworks(s.g.P[w].pos, colOf(w), 9); await manga({ bg: ['#ffd21f', '#fff6b8'], who: w, ex: 'joy', big: '優勝!!', col: '#ef2f22', sub: `${R.san(nameOf(w))}、おめでとう！`, rest: e.rank.slice(1), cry: 'おみごと〜', rex: 'joy', ms: 3200 }); if (shown !== s) return; }
  const why = { goal: `${esc(R.san(nameOf(w)))}が目標をこえて銀行に着きました！`, time: '時間になりました。総資産のいちばん多い人の勝ちです。', now: 'いまの総資産で順位をきめました。', cap: '長い勝負になったので、総資産で順位をきめました。' }[e.why];
  openWin(`🎉 ${esc(R.san(nameOf(w)))}の勝ち！`, `<p style="margin:0 2px 7px;font-size:16px">${why}</p>${e.rank.map((i, k) => `<div class="rank" style="--c:${colOf(i)}"><span>${k + 1}位</span>${faceImg(seatOf(i), k ? undefined : 'joy')}${esc(nameOf(i))}<small>お店${R.shopsOf(s.g, i).length}けん・株${man(R.kabuValue(s.g, i))}</small><span class="z">${man(e.tot[k])}</span></div>`).join('')}`, `<button class="b go" id="rA">もう1回 遊ぶ</button><button class="b" id="rH">最初の画面へ</button>`, { x: '街を見る', scroll: 1 });
  $('#rA').onclick = () => room.submit({ t: 'again' }); $('#rH').onclick = () => home();
}

function music() { const s = shown, g = s?.g; bgm(!g || s.ph !== 'play' ? null : (s.cfg.mode !== 'time' && g.P.some((_, i) => R.total(g, i) >= g.target * .85)) || (s.cfg.mode !== 'goal' && s.cfg.min * 60000 - g.el < 180000) ? 'last' : 'normal'); }
// ---- できごとを、動きと言葉にする ----
// ---- 小さな全体図（いつも左上に出す。押すと街ぜんぶ） ----
let mBox = [0, 0, 1, 1], mRoad = '', mImg = '';
function miniSet() { const X = NODES.map(n => n.x), Y = NODES.map(n => n.y), x = Math.min(...X) - .9, y = Math.min(...Y) - .9; mBox = [x, y, Math.max(...X) + .9 - x, Math.max(...Y) + .9 - y]; mRoad = EDGES.map(([a, b]) => 'M' + wayOf(a, b).map(p => p.map(v => v.toFixed(2)).join()).join('L')).join(''); const e = MAP.ext; mImg = MAP.photo ? `<image href="img/map/${MAP.id}_s.jpg?v=32" x="${e[0]}" y="${e[1]}" width="${e[2] - e[0]}" height="${e[3] - e[1]}" preserveAspectRatio="none" opacity=".75"/>` : ''; $('#mini').__h = ''; $('#mini').style.width = Math.max(92, Math.min(126, 126 * Math.sqrt(mBox[2] / mBox[3]))) + 'px'; }
function miniMap(g, d) { const cur = disp?.cur ?? g.cur, z = Math.max(mBox[2], mBox[3]) / 13, h = `<svg viewBox="${mBox.join(' ')}">${mImg}<path d="${mRoad}" stroke="#1d1430" stroke-width="${.34 * z}" fill="none"/><path d="${mRoad}" stroke="#fff" stroke-width="${.16 * z}" fill="none"/>${NODES.map(n => { const o = g.own[n.i], w = .78 * z; return `<rect x="${n.x - w / 2}" y="${n.y - w / 2}" width="${w}" height="${w}" rx="${.12 * z}" fill="${o ? colOf(o.o) : n.t === 'bank' ? '#ffcf33' : n.t === 'shop' ? '#fff' : '#d8d2e2'}" stroke="#1d1430" stroke-width="${.12 * z}"/>${n.t === 'mark' && !d[cur].mk[n.m] ? `<circle cx="${n.x}" cy="${n.y}" r="${.28 * z}" fill="#ff8a00"/>` : g.bag[n.i] ? `<circle cx="${n.x}" cy="${n.y}" r="${.24 * z}" fill="#e6a800" stroke="#1d1430" stroke-width="${.06 * z}"/>` : ''}`; }).join('')}${g.P.map((q, i) => i).sort((a, b) => (a === cur) - (b === cur)).map(i => { const p = view?.P[i]?.n ?? -1, n = NODES[p < 0 ? g.P[i].pos : p]; return `<circle class="${i === cur ? 'me' : ''}" cx="${n.x}" cy="${n.y}" r="${(i === cur ? .74 : .42) * z}" fill="${colOf(i)}" stroke="${i === cur ? '#ffe02e' : '#fff'}" stroke-width="${.24 * z}"/>`; }).join('')}</svg>`; const e = $('#mini'); if (e.__h !== h) { e.__h = h; e.innerHTML = h; } }
$('#mini').onclick = () => $('#bAll').click();
let steps = null; const pops = [], W0 = () => $('#left').clientWidth, H0 = () => $('#left').clientHeight;
function pop(i, txt, mi) { const d = document.createElement('div'); d.className = 'pop' + (mi ? ' mi' : ''); d.textContent = txt; $('#pops').append(d); const o = { d, i, up: pops.filter(x => x.i === i && !x.step).length * 32 }; pops.push(o); placePops(); setTimeout(() => { d.remove(); pops.splice(pops.indexOf(o), 1); }, 1300); }
function placePops() {
  for (const o of pops) { let x, y; if (o.tile !== undefined) { [x, y] = view.screen(view.xy(o.tile, 0, 3)); y += 26; if (x < 10 || y < 20 || x > W0() - 10) { o.d.style.display = 'none'; continue; } o.d.style.display = ''; } else { const p = view.P[o.i]; if (!p) continue; [x, y] = view.headOf(p.o, p.kind).top; y -= 4 + (o.up || 0); } o.d.style.left = Math.max(44, Math.min(W0() - 44, x)) + 'px'; o.d.style.top = Math.max(44, Math.min(H0() - 76, y)) + 'px'; }
  for (const b of bubs) placeBub(b);
  const me = shown?.g && view.mode === 'map' ? view.P[meSeat()] : null, m = $('#mine'); m.hidden = !me; if (me) { const [x, y] = view.headOf(me.o, me.kind).top; m.style.left = x + 'px'; m.style.top = Math.max(20, y) + 'px'; m.textContent = room.local ? R.san(nameOf(meSeat())) : 'あなた'; }
}
function flags(L = []) { for (const o of pops.filter(x => x.tile !== undefined)) { o.d.remove(); pops.splice(pops.indexOf(o), 1); } for (const [i, t] of L) { const q = pops.find(x => x.tile === i); if (q) { q.d.textContent = t[0] + q.d.textContent; continue; } const d = document.createElement('div'); d.className = 'pop fl'; d.textContent = t; $('#pops').append(d); pops.push({ d, tile: i }); } }
function stepNo(i, n) { if (!n) { if (steps) { steps.d.remove(); pops.splice(pops.indexOf(steps), 1); steps = null; } return; } if (!steps) { const d = document.createElement('div'); d.className = 'pop steps'; $('#pops').append(d); steps = { d, i, step: 1 }; pops.push(steps); } steps.i = i; steps.d.textContent = n; placePops(); }
let toastN = 0; function toast(t, c) { const n = ++toastN; $('#toast').innerHTML = `<div style="--c:${c || '#888'}">${t}</div>`; setTimeout(() => { if (n === toastN) $('#toast').innerHTML = ''; }, 2800); }
function cardShow(h, cls, col, ms) { const c = $('#card'); c.innerHTML = `<div class="cd ${cls}" style="--c:${col}">${h}</div>`; c.className = 'on'; return new Promise(r => { let d = 0; const f = () => { if (d) return; d = 1; c.className = ''; c.onclick = null; r(); }; const t0 = Date.now(); c.onclick = () => Date.now() - t0 > 350 && f(); setTimeout(f, ms / view.speed); }); }
// ---- ふき出し：しっぽは、いつも話しているコマの頭へ向ける ----
let bubs = [];
function bubble(p, html, ms) { if (!p) return; const d = document.createElement('div'); d.className = 'bub'; d.innerHTML = `<svg width="1" height="1"><path fill="#fff" stroke="#1d1430" stroke-width="4" stroke-linejoin="round"/></svg><div>${html}</div>`; bubs.filter(b => b.p === p).forEach(offBub); $('#bubs').append(d); const t = d.lastChild, b = { d, p, w: t.offsetWidth, h: t.offsetHeight }; bubs.push(b); placeBub(b); if (ms) setTimeout(() => offBub(b), ms / view.speed); return b; }
function offBub(b) { b.d.remove(); bubs = bubs.filter(x => x !== b); } function noBubs() { bubs.forEach(b => b.d.remove()); bubs = []; view?.noGuest(); stepNo(); }
function placeBub(b) {
  const q = view.headOf(b.p.o, b.p.kind), [cx, cy] = q.c, w = b.w, h = b.h, L = 10, T = 54, Rt = W0() - 10 - (view.side || 0), B = H0() - 84, cl = (v, a, z) => Math.max(a, Math.min(z, v)), rab = b.p.kind === 'rabbit';
  const C = { b: () => { const x = cl(cx - w * .32, L, Rt - w), y = Math.max(T, q.top[1] - h - 18); return [x, y, [cl(cx + 4, x - 20, x + w + 20), q.top[1] - 1]]; }, l: () => [cl(cx + q.r + 16, L, Rt - w), cl(cy - h * .8, T, B - h), [cx + q.r + 2, cy]], r: () => [cl(cx - q.r - 16 - w, L, Rt - w), cl(cy - h * .8, T, B - h), [cx - q.r - 2, cy]] };
  if (!b.ed || Date.now() - b.t0 < 260) { // ほかのコマの顔や、自分の顔をかくさない側をえらぶ
    b.t0 = b.t0 || Date.now(); const H = [b.p, view.P[view.cur], view.gu].filter(Boolean).map(p => { const o = view.headOf(p.o, p.kind); return [o.c[0] - o.r, (p.kind === 'rabbit' ? o.top[1] : o.c[1] - o.r), o.c[0] + o.r, o.c[1] + o.r]; }); let best = 1e9;
    for (const k of ['b', 'l', 'r']) { const [x, y] = C[k](), v = H.reduce((a, e) => a + Math.max(0, Math.min(x + w, e[2]) - Math.max(x, e[0])) * Math.max(0, Math.min(y + h, e[3]) - Math.max(y, e[1])), 0) + (k === 'r' ? 3 : k === 'l' ? 1 : 0); if (v < best) { best = v; b.ed = k; } }
  }
  const ed = b.ed, [x, y, tip] = C[ed]();
  const r = 15, X = x + w, Y = y + h, m = cl(tip[0], x + r + 12, X - r - 12), n = cl(tip[1], y + r + 9, Y - r - 9);
  b.d.querySelector('path').setAttribute('d', `M${x + r} ${y}H${X - r}Q${X} ${y} ${X} ${y + r}${ed === 'r' ? `V${n - 9}L${tip}L${X} ${n + 9}` : ''}V${Y - r}Q${X} ${Y} ${X - r} ${Y}${ed === 'b' ? `H${m + 11}L${tip}L${m - 9} ${Y}` : ''}H${x + r}Q${x} ${Y} ${x} ${Y - r}${ed === 'l' ? `V${n + 9}L${tip}L${x} ${n - 9}` : ''}V${y + r}Q${x} ${y} ${x + r} ${y}Z`); b.d.lastChild.style.transform = `translate(${x}px,${y}px)`;
}
// ---- 手書き風の大きな字 ----
const bigT = (t, x, y, z, col = '#ffe02e', rot = -7, w = z * .17) => { const k = Math.min(H0() / 390, W0() / 760); return `<svg class="bt" style="left:${x}%;top:${y}%"><text font-size="${z * k}" stroke-width="${w * k}" fill="${col}" transform="rotate(${rot})">${esc(t)}</text></svg>`; };
function boom(h, ms) { const d = document.createElement('div'); d.innerHTML = h; $('#pops').append(d); setTimeout(() => d.remove(), ms / view.speed); }
// ---- 買い物料のコイン：はらう人の帯から、もらう人の帯へ ----
function coins(a, b) { const at = i => { let e = document.querySelector(`#hud [data-p="${i}"]`); if (!e) return null; let x = e.offsetWidth / 2, y = 0; for (; e && e !== app; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; } return [x, y]; }, p = at(a), q = at(b); if (!p || !q) return; for (let i = 0; i < 6; i++) { const c = document.createElement('div'); c.className = 'coin'; c.style.left = p[0] + 'px'; c.style.top = p[1] + 'px'; $('#pops').append(c); setTimeout(() => { c.style.transform = `translate(${q[0] - p[0] + (i - 2.5) * 7}px,${q[1] - p[1]}px)`; c.style.marginTop = '-64px'; setTimeout(() => { c.style.marginTop = '0'; }, 300); }, 30 + i * 70); setTimeout(() => c.remove(), 760 + i * 70); } }
// ---- 画面いっぱいのマンガの場面。タップで飛ばせる ----
const rnd = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
function rays(a, b, x, y, seed = 7) { const q = rnd(seed), L = []; let t = 0; while (t < 358) { const g = 3 + q() * 7, w = 1.2 + q() * 4.5; L.push(`${a} ${t.toFixed(1)}deg ${(t + g).toFixed(1)}deg`, `${b} ${(t + g).toFixed(1)}deg ${Math.min(360, t + g + w).toFixed(1)}deg`); t += g + w; } return `radial-gradient(ellipse 30% 42% at ${x}% ${y}%,${a} 55%,transparent 100%),conic-gradient(from 0deg at ${x}% ${y}%,${L.join(',')})`; }
const speedL = (a, b) => { const q = rnd(11); return `url('data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 844 390" preserveAspectRatio="none"><rect width="844" height="390" fill="${a}"/>${Array.from({ length: 34 }, () => `<path d="M${(q() * 800 - 120) | 0} ${(q() * 390) | 0}h${(160 + q() * 380) | 0}l-40 ${3 + q() * 5 | 0}h-120z" fill="${b}"/>`).join('')}</svg>`)}') center/100% 100%`; };
let mDone = null; const mangaOff = () => { mDone?.(); };
function mangaHtml(o) {
  const S = shown.seats, im = (i, ex, st, cls) => `<img class="${cls || ''}" src="${pic(S[i], ex, 'body')}" style="${st}" alt="">`;
  if (o.duo) { const [a, b] = o.duo; return `<div class="pn" style="background:${rays('#6a4fd0', '#9a86ee', 24, 62, 5)};clip-path:polygon(0 0,52% 0,44% 100%,0 100%)">${im(a, 'shock', 'left:5%;bottom:-20%;height:102%', 'sh')}${bigT(o.cry, 24, 24, o.cry.length > 5 ? 58 : 66, '#ffe02e', -9)}</div><div class="pn" style="background:${rays('#ffd21f', '#fff6b8', 76, 62, 9)};clip-path:polygon(53.2% 0,100% 0,100% 100%,45.2% 100%)">${im(b, 'joy', 'right:3%;bottom:-20%;height:102%', 'hp1')}${bigT(o.hey, 77, 19, 46, '#fff', 5)}</div>${bigT(o.big, 50, 92, 74, '#ef2f22', -4, 17).replace('stroke-width', 'style="stroke:#fff" stroke-width') + bigT(o.big, 50, 92, 74, '#ef2f22', -4, 5)}`; }
  if (o.truck) return `<div class="pn" style="background:${speedL('#58c3f2', '#c9f0ff')}"><img class="in" src="${view.portrait('truck', 0, undefined, 'truck')}" style="left:-1%;bottom:2%;height:92%" alt="">${im(o.who, 'joy', 'right:3%;bottom:-16%;height:80%', 'hp1')}</div>${bigT('ブロロロ…！', 22, 15, 44, '#fff', -5)}${bigT('井と丸運送です！', 69, 15, 40, '#ffe02e', 3)}${bigT('お届けもので〜す！', 71, 29, 33, '#fff', 3)}${bigT('やった〜！', 87, 93, 40, '#ffe02e', -5)}`;
  return `<div class="pn" style="background:${rays(o.bg[0], o.bg[1], 30, 55, o.big.length + 4)}">${im(o.who, o.ex, 'left:4%;bottom:-17%;height:112%', o.ex === 'shock' ? 'sh' : 'hp1')}${(o.rest || []).slice(0, 3).map((i, k) => im(i, o.rex || 'shock', `right:${k * 12}%;bottom:-15%;height:46%`, o.rex ? 'hp1' : 'sh')).join('')}</div>${bigT(o.big, 66, 41, o.big.length > 5 ? 84 : o.big.length > 4 ? 104 : 126, o.col || '#ef2f22', -6, 21)}${bigT(o.sub, 67, 57, o.sub.length > 20 ? 21 : o.sub.length > 15 ? 26 : 31, '#fff', -3, 9)}${o.sub2 ? bigT(o.sub2, 61, 71, 36, '#ffe02e', -3, 11) : ''}${o.cry ? bigT(o.cry, (o.rest || []).length > 2 ? 46 : 52, 92, 28, '#fff', -4, 9) : ''}`;
}
function manga(o) { mangaOff(); if (!view || document.hidden) return Promise.resolve(); const m = $('#manga'); try { m.innerHTML = mangaHtml(o); } catch (e) { console.error('場面', e); return Promise.resolve(); } m.className = 'on'; return new Promise(r => { const t0 = Date.now(), f = () => { if (mDone !== f) return; mDone = null; m.className = ''; m.innerHTML = ''; m.onclick = null; r(); }; mDone = f; m.onclick = () => Date.now() - t0 > 200 && f(); setTimeout(f, (o.ms || 1700) / view.speed); }); }
const pickOf = (L, n) => L[n % L.length]; // 全員のスマホで同じせりふになるように、版の番号からえらぶ
async function animate(s, prev) {
  const g = s.g; disp = prev.g.P.map(q => ({ c: q.c, mk: q.mk.slice() })); disp.cur = prev.g.cur; shownAnim(); view.unpan(); $('#bBack').hidden = true;
  const N = i => esc(R.san(s.seats[i].name)), T = i => R.san(s.seats[i].name), C = i => R.COLORS[s.seats[i].color], cash = (i, d) => { disp[i].c += d; pop(i, (d > 0 ? '＋' : '−') + yen(Math.abs(d)), d < 0); paint(); }, say = (t, i) => toast(t, i === undefined ? null : C(i)), talk = (i, t, ms = 1500) => bubble(view.P[i], t, ms), shop = (i, n, lv) => { view.setShop(n, i < 0 ? -1 : s.seats[i].color, lv, true); view.tiles(g); };
  for (const e of s.ev) {
    if (queue.jump) return; const W = ms => view.wait(ms);
    switch (e.k) {
      case 'turn': noBubs(); disp.cur = e.p; view.focus(e.p); view.stack(); view.face(e.p); view.here(e.p); paint(); if (R.canPlay(s, dev)) snd('turn'); if (s.seats[e.p].piece === 'cat' && s.v % 3 === 0) setTimeout(() => snd('cat'), 350); say(`${N(e.p)}の番`, e.p); await W(600); break;
      case 'start': snd('gameStart'); say('順番がきまりました。ゲームスタート！'); boom(bigT('はじまり！', 50, 42, 92), 1300); await W(1300); break;
      case 'sales': snd('coin'); say(`🏠 お店の売上 ＋${man(e.d)}`, e.p); break;
      case 'bag': view.bagGet(e.n); snd('big'); talk(e.p, `💰 ひろった！<br><em>＋${man(e.d)}</em>`, 1000); break;
      case 'bagNew': view.bags({ ...view.bagNow, [e.n]: e.d }); break;
      case 'pocket': snd('happy'); talk(e.p, '🏦 銀行からおこづかい！', 1100); break;
      case 'work': snd('happy'); say(`💪 ${N(e.p)}は、本屋さんでアルバイト！`, e.p); view.face(e.p, 'joy'); await view.roll(e.d, n => boom(bigT(`＋${e.m}`, 82, 42, 92, '#ffe02e', 6, 15), 680)); view.face(e.p); break;
      case 'town': { const c = R.TOWN[e.e]; snd('event'); await cardShow(`<div class="w">📣 街のできごと</div><i>${c.i}</i><h3>${c.h}</h3><p>${c.x}</p><div class="r">${c.r}</div>`, 'town', '#ff9d2e', 3400); break; }
      case 'roll': snd('dice'); boom(bigT('えいっ！', 31, 36, 58), 1500); if (e.e) { await view.roll(e.d, n => boom(bigT('1こ目は ' + n, 84, 42, 70, '#ffe02e', 6, 14), 620)); snd('dice'); await view.roll(e.e, n => boom(bigT(`${e.d}＋${n}＝${e.d + n}`, 82, 40, 84, '#ffe02e', 6, 16) + bigT('すすむ！', 84, 53, 36, '#fff', 6, 10), 900)); } else await view.roll(e.d, n => boom(bigT(n, 84, 40, 138, '#ffe02e', 6, 18) + bigT('すすむ！', 84, 53, 36, '#fff', 6, 10), 680)); { const q = prev.g.P[e.p], E = R.endsFrom(q.pos, q.from, e.d + (e.e || 0)), U = E.filter((x, i) => E.findIndex(y => y.n === x.n) === i); view.ends(U.map(x => ({ n: x.n, col: U.length > 1 ? '#ffe02e' : C(e.p), label: U.length > 1 ? '' : 'ここ', via: x.via }))); await W(U.length > 1 ? 500 : 800); } break;
      case 'walk': await view.walk(e.p, e.path, e.left, n => { snd('step'); stepNo(e.p, n); miniMap(g, disp); }); if (!e.left) { stepNo(); view.stack(); } break;
      case 'mark': disp[e.p].mk[e.m] = 1; snd('mark'); paint(); talk(e.p, disp[e.p].mk.every(Boolean) ? `${MARKS[e.m].icon} しるしが4つ！<br>銀行へ行こう！` : `${MARKS[e.m].icon}「${MARKS[e.m].name}」ゲット！`, 1100); await W(950); break;
      case 'salary': disp[e.p].mk = [0, 0, 0, 0]; snd('salary'); paint(); await manga({ bg: ['#3ccf7a', '#b8ffd0'], who: e.p, ex: 'joy', big: 'お給料!!', col: '#ffe02e', sub: `${T(e.p)}、${e.laps}回目のお給料`, sub2: `＋${man(e.d)}`, ms: 1500 }); break;
      case 'cash': cash(e.p, e.d); if (!['sales', 'bag', 'pocket'].includes(e.w)) snd(e.d > 0 ? 'get' : e.w === 'card' ? 'bad' : 'pay'); await W({ up: 200, sales: 500, town: 260, mark: 300 }[e.w] || 650); break;
      case 'pay': {
        if (e.w === 'fee') {
          const big = e.d >= 400 || e.d > disp[e.p].c * .4; view.face(e.p, 'shock'); const gu = view.guest(e.to, e.n); await W(180); bubble(gu, `いらっしゃいませ！<br>お会計は <em>${yen(e.d)}</em> です`, 1500); say(`${N(e.p)}が「${NODES[e.n]?.name}」で買い物${e.half ? '（コーヒー券で半額）' : ''}`, e.to); await W(1350);
          if (big) { snd('pay'); await manga({ duo: [e.p, e.to], cry: pickOf(['ひえぇ〜！', 'うそ〜ん！', 'お財布が〜！'], s.v), hey: pickOf(['まいどあり〜！', 'ありがとう！', 'もうかった！'], s.v), big: man(e.d), ms: 1700 }); }
          cash(e.p, -e.d); cash(e.to, e.d); coins(e.p, e.to); snd('get'); await W(1000); noBubs(); view.face(e.p); break;
        }
        if (e.w === 'x5') say(`${N(e.p)}が ${N(e.to)}に ${man(e.d)}をはらいました`, e.to); cash(e.p, -e.d); cash(e.to, e.d); coins(e.p, e.to); snd('pay'); await W(e.w === 'card' ? 350 : 1100); break; }
      case 'div': { e.D.forEach((d, i) => d && cash(i, d)); say(`📈 ${AREAS[e.a].name}の株のお礼：${e.D.map((d, i) => d ? `${N(i)} ＋${d}` : '').filter(Boolean).join('　')}`); await W(1000); break; }
      case 'buy': cash(e.p, -e.d); snd('buy'); shop(e.p, e.n, 1); view.face(e.p, 'joy'); say(`${NODES[e.n].icon} ${N(e.p)}が「${NODES[e.n].name}」を買いました`, e.p); talk(e.p, pickOf(['ここ、わたしのお店！', '今日から店長です！', '本、ならべるぞ〜！'], s.v), 1300); await W(1250); view.face(e.p); break;
      case 'mono': snd('mono'); snd('firework'); view.fireworks(inArea(e.a)[1], C(e.p), 5); await manga({ bg: ['#ffd21f', '#fff6b8'], who: e.p, ex: 'joy', big: '独占!!', sub: `${AREAS[e.a].name}の本屋さん、ぜんぶ ${T(e.p)}のもの！`, sub2: '買い物料が 大はばアップ', rest: s.seats.map((_, i) => i).filter(i => i !== e.p), cry: 'うそでしょ〜', ms: 2400 }); break;
      case 'up': snd('up'); shop(e.p, e.n, e.lv); say(`🔨 ${N(e.p)}の「${NODES[e.n].name}」が大きさ${e.lv}になりました`, e.p); talk(e.p, e.lv > 3 ? 'りっぱなお店になった！' : 'お店が大きくなったよ！', 1300); await W(1250); break;
      case 'take': snd('x5'); { const o = prev.g.own[e.n]?.o; await manga({ bg: ['#ff6a4d', '#ffd0a8'], who: e.p, ex: 'joy', big: '5倍買い!!', col: '#ffe02e', sub: `「${NODES[e.n].name}」は ${T(e.p)}のお店に！`, rest: o === undefined || o === e.p ? [] : [o], cry: o === undefined || o === e.p ? '' : 'とられた〜！', ms: 2000 }); } shop(e.p, e.n, g.own[e.n]?.lv || 1); await W(900); break;
      case 'kabu': cash(e.p, -e.n * e.v); say(`📈 ${N(e.p)}が ${AREAS[e.a].name}の株を${e.n}株 買いました${e.to > e.v ? `（${e.v}→${e.to}万円）` : ''}`, e.p); await W(1100); break;
      case 'sell': cash(e.p, e.n * e.v); say(`📉 ${N(e.p)}が ${AREAS[e.a].name}の株を${e.n}株 売りました`, e.p); await W(1000); break;
      case 'sellShop': cash(e.p, e.d); shop(-1, e.n, 0); view.face(e.p, 'shock'); say(`${N(e.p)}が「${NODES[e.n].name}」を手ばなしました`, e.p); await W(1100); view.face(e.p); break;
      case 'card': { const c = R.CARDS[e.c]; snd('card'); await cardShow(`<div class="w">💌 ${N(e.p)}に おたより</div><i>${c.i}</i><h3>${c.h}</h3><p>${c.x}</p><div class="r">${c.r}</div>`, '', '#ff8fb4', 3600); break; }
      case 'box': { const c = R.BOXES[e.c]; snd('horn'); await cardShow(`<div class="w">🚚 井と丸運送から ${N(e.p)}へ</div><i>${c.i}</i><h3>${c.h}</h3><div class="r">${c.r}</div>`, 'truck', '#ef4136', 2600); break; }
      case 'truck': { const near = g.P.some(q => q.pos === e.path[e.path.length - 1]); await view.drive(e.path, near); break; }
      case 'truckTo': snd('horn'); await view.drive([e.n]); break;
      case 'ride': snd('horn'); say(`🚚 ${N(e.p)}を「${NODES[e.n].name}」まで乗せていきます`, e.p); await view.jump(e.p, e.n, true); break;
      case 'train': snd('horn'); say(`🚃 ${N(e.p)}は電車で「${NODES[e.n].name}」へ`, e.p); await view.jump(e.p, e.n); break;
      case 'yu': snd('coin'); talk(e.p, '♨️ いい湯だな〜<br>次はサイコロを2こふれるよ', 1600); await W(1500); break;
      case 'kuji': say('🎉 福引き！6が出たら特賞の500万円', e.p); snd('dice'); await view.roll(e.d, n => { boom(bigT(e.d === 6 ? '特賞!!' : e.d === 1 ? '残念！' : '当たり！', 82, 30, 52, '#fff', 6, 12) + bigT(`＋${e.m}`, 82, 46, e.d === 6 ? 110 : 88, '#ffe02e', 6, 15), e.d === 6 ? 1300 : 800); if (e.d === 6) { snd('firework'); view.fireworks?.(prev.g.P[e.p].pos, C(e.p), 4); } }); break;
      case 'zei': say(`🧾 ${N(e.p)}は税金を払います（手持ちの1割）`, e.p); await W(900); break;
      case 'jump': say(`${N(e.p)}は「${NODES[e.n].name}」へ`, e.p); await view.jump(e.p, e.n); break;
      case 'coupon': snd('coin'); talk(e.p, '☕ コーヒー券をもらった！<br>次の買い物料が半分だ', 1500); await W(1400); break;
      case 'fair': say(`🎪 古本市！サイコロの目×30万円`, e.p); await view.roll(e.d, n => boom(bigT(`＋${n * 30}`, 82, 42, 92, '#ffe02e', 6, 15), 680)); break;
      case 'help': talk(e.p, '🚚 配達のお手伝い、<br>お礼をもらったよ', 1100); await W(1000); break;
      case 'boost': view.tiles(g); say(`🚚 「${NODES[e.n].name}」の買い物料が、しばらく2倍！`, e.p); await W(1300); break;
      case 'boostAll': view.tiles(g); say(`${N(e.p)}のお店ぜんぶが、しばらく2倍！`, e.p); await W(1300); break;
      case 'gift': say(`📈 ${N(e.p)}が ${AREAS[e.a].name}の株を${e.n}株もらいました`, e.p); await W(1200); break;
      case 'swing': snd(e.to > e.from ? 'kabuUp' : 'kabuDown'); say(`${e.to > e.from ? '📈' : '📉'} ${AREAS[e.a].name}の株が ${e.from}→${e.to}万円`); await W(1500); break;
      case 'poor': talk(e.p, `「${NODES[e.n].name}」、<br>お金が足りない…`, 1100); await W(1000); break;
      case 'bust': snd('lose'); SHOPS.forEach(i => { if (!g.own[i]) view.setShop(i, -1, 0); }); await manga({ bg: ['#7d86b8', '#a9b2dc'], who: e.p, ex: 'shock', big: '店じまい…', col: '#fff', sub: '応援のお金で、もう一度！', sub2: `＋${man(e.d)}`, ms: 2400 }); break;
      case 'auto': say(e.on ? `🤖 ${N(e.p)}の番は、コンピューターが代わります` : `${N(e.p)}が もどってきました`, e.p); await W(700); break;
    }
  }
  if (s.cfg.mode !== 'time' && !queue.jump && g.P.some((_, i) => R.total(g, i) >= g.target && R.total(prev.g, i) < prev.g.target)) { const i = g.P.findIndex((_, i) => R.total(g, i) >= g.target && R.total(prev.g, i) < prev.g.target); snd('near'); say(`🏁 ${N(i)}が目標をこえた！ 銀行に着けば勝ち！`, i); await view.wait(1500); }
  // 井と丸運送と同じマスになったとき、箱をあける前に登場する
  if (g.ask?.t === 'box' && prev.g.ask?.t !== 'box' && !queue.jump) { snd('truck'); await manga({ truck: 1, who: g.cur, ms: 1800 }); }
}
function shownAnim() { view.ways(0, null); view.ends(null); view.mark(null); flags(); noBubs(); askKey = ''; const el = $('#ask'); el.className = ''; el.innerHTML = ''; side(); app.classList.remove('ms', 'pk'); mode('follow'); }

// ================= 画面が消える・もどる =================
let wl = null; async function lock(on) { try { if (on) { if (!wl && navigator.wakeLock && !document.hidden) { wl = await navigator.wakeLock.request('screen'); wl.addEventListener('release', () => { wl = null; }); } } else if (wl) { const w = wl; wl = null; await w.release(); } } catch (e) { wl = null; } }
function awake() { if (!room) return; room.setAway(false); sound.wake(); if (document.body.className === 'play') { lock(true); layout(); if (shown !== room.state) { queue = [room.state]; queue.jump = true; pump(); } view?.wake(900); } shownAt = Date.now(); }
document.addEventListener('visibilitychange', () => { if (document.hidden) room?.setAway(true); else awake(); });
addEventListener('pageshow', e => { if (e.persisted) awake(); }); addEventListener('online', () => room?.links.forEach(l => { if (!l.up) l.revive(); })); addEventListener('pagehide', () => room?.beat(true));
document.addEventListener('click', e => { if (e.target.closest?.('button') && !e.target.closest('#aRoll')) snd('tick'); }, true);
document.addEventListener('pointerdown', () => { sound.wake(); if (!wl && document.body.className === 'play') lock(true); }, { passive: true });
addEventListener('hashchange', () => { const r = ridOf(); if (r && r !== room?.rid) enter(r); });
window.__game = () => ({ ekis: () => NODES.filter(n => n.t === 'eki').map(n => n.i), room, shown, working, queue: queue.length, view, manga, bubble });

// ================= はじまり =================
const r0 = ridOf();
if (r0) { const last = ls.get(GEN + 'last'); enter(r0, { code: last?.rid === r0 ? last.code : undefined }); } else home(/^#(r|m\d+)=/.test(location.hash) ? OLD : undefined);
