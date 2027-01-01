// 音。本物の楽器・道具の録音（CC0 とパブリックドメインだけ。出どころは lib/LICENSES.txt）から組み立てた効果音と、オリジナルのBGM
//
// 【使い方】
//   import { sound, play, bgm } from './sound.js';
//   画面にさわった時     sound.wake()            … 音を鳴らせるようにして、効果音のファイルを読む（何回呼んでもよい）
//   効果音               play('step')            … 読み込みが終わるまでや、知らない名前の時は、何も起きない
//   BGM                  bgm('normal') / bgm('last') / bgm(null) … ふだん用／終盤用／止める。なめらかに入れかわる。同じ名前を何回呼んでもよい
//   音ぜんぶ 入/切       sound.set(true/false)   いまの状態は sound.on    （切ると BGM も止まる）
//   BGMだけ 入/切        sound.bgm = true/false  いまの状態は sound.bgm   （はじめは true）
//   効果音だけ 入/切     sound.sfx = true/false  いまの状態は sound.sfx   （はじめは true）
//   名前の一覧           sound.names
//
// 【名前】step コマが1マス進む（4つをまぜる） dice turn pay get coin buy up card horn truck big mono win lose
//   tick 選ぶ salary お給料 event お祭り happy 小さなごほうび bad 悪いカード kabuUp kabuDown x5 5倍買い firework 花火（2つ）
//   train 電車 mark しるしを取った near 目標が近い gameStart はじまり crowd 拍手と歓声 cat ねこ（にゃー）
const V = '?v=1', at = f => new URL('../snd/' + f + V, import.meta.url).href;
// まとめファイル se.mp3 の中の [はじまり, 長さ]（秒）
const T = { step1: [0.4, 0.22], step2: [0.75, 0.22], step3: [1.1, 0.22], step4: [1.45, 0.22], tick: [1.8, 0.08], dice1: [2.01, 1.22], dice2: [3.36, 1.26], turn: [4.75, 1.26], pay: [6.14, 0.8], get: [7.07, 0.98], coin: [8.18, 0.82], buy: [9.13, 1.3], up: [10.56, 1.8], card: [12.49, 1.16], horn: [13.78, 0.56], truck: [14.47, 1.64], big: [16.24, 2.06], mono: [18.43, 3.28], win: [21.84, 6.46], lose: [28.43, 2.62], salary: [31.18, 3.24], event: [34.55, 2.02], happy: [36.7, 1.04], bad: [37.87, 1.48], kabuUp: [39.48, 0.98], kabuDown: [40.59, 1.08], x5: [41.8, 3.3], firework1: [45.23, 1.58], firework2: [46.94, 1.52], train: [48.59, 2.48], mark: [51.2, 1.2], near: [52.53, 2.3], gameStart: [54.96, 3.68], crowd: [58.77, 3.26], cat: [62.16, 0.8] };
const ALT = { step: ['step1', 'step2', 'step3', 'step4'], dice: ['dice1', 'dice2'], firework: ['firework1', 'firework2'] };
// BGMのくり返しの長さ（秒）。ファイルは前に .25秒・後ろに .5秒 のつながりを余分に持っているので、切れ目に空白が出ない
const B = { normal: ['bgm_normal.mp3', 54.339615, .3], last: ['bgm_last.mp3', 45.000000, .32] }, PRE = .25, MARK = .15;
const QUIET = { step: 1, tick: 1 }; // 何度も鳴る音では、BGMを下げない
let A = null, seG = null, bgG = null, duck = null, se = null, off = 0, loading = false, on = false, sfxOn = true, bgmOn = true, want = null, cur = null, last = {}, duckEnd = 0;
const bufs = {}, busy = {}, hush = p => { try { p?.catch?.(() => 0); } catch (e) {} };
function make() {
  if (A) return; const X = window.AudioContext || window.webkitAudioContext; if (!X) return;
  try {
    A = new X(); const c = A.createDynamicsCompressor(); c.threshold.value = -6; c.knee.value = 4; c.ratio.value = 12; c.attack.value = .002; c.release.value = .15; c.connect(A.destination); // 重なっても割れないように
    seG = A.createGain(); seG.gain.value = .82; seG.connect(c); duck = A.createGain(); bgG = A.createGain(); bgG.connect(duck).connect(c);
    A.onstatechange = () => { if (A.state === 'running') tune(); };
  } catch (e) { A = null; }
}
const read = async f => { const r = await fetch(at(f)); if (!r.ok) throw 0; const b = await r.arrayBuffer(); return new Promise((ok, ng) => { const p = A.decodeAudioData(b, ok, ng); p?.then?.(ok, ng); }); };
async function loadSe() {
  if (se || loading || !A) return; loading = true;
  try { // mp3 の頭の空白はスマホごとに違うので、目じるしの音の位置で測って直す
    const b = await read('se.mp3'), d = b.getChannelData(0), n = Math.min(d.length, b.sampleRate * .36 | 0); let i = 0; while (i < n && Math.abs(d[i]) < .2) i++; off = i < n ? i / b.sampleRate - MARK : 0; se = b;
  } catch (e) {} loading = false;
}
const awake = () => A && A.state === 'running' && !document.hidden;
// BGMを、いまの望み（want・入/切）に合わせる
async function tune() {
  const k = on && bgmOn && B[want] ? want : null; if (cur && cur.k !== k) { const o = cur; cur = null; const n = A.currentTime; o.g.gain.cancelScheduledValues(n); o.g.gain.setTargetAtTime(0, n, .25); try { o.s.stop(n + 1.5); } catch (e) {} }
  if (!k || cur || !awake()) return; const [f, len, vol] = B[k];
  if (!bufs[k]) { if (busy[k]) return; busy[k] = true; try { bufs[k] = await read(f); } catch (e) {} busy[k] = false; if (bufs[k]) tune(); return; }
  const s = A.createBufferSource(), g = A.createGain(), n = A.currentTime; s.buffer = bufs[k]; s.loop = true; s.loopStart = PRE; s.loopEnd = PRE + len; g.gain.setValueAtTime(0.0001, n); g.gain.linearRampToValueAtTime(vol, n + .8); s.connect(g).connect(bgG); s.start(n, PRE); cur = { k, s, g };
}
export const bgm = k => { want = B[k] ? k : null; if (A) hush(tune()); };
export const sound = {
  names: [...Object.keys(ALT), ...Object.keys(T).filter(k => !/^(step|dice|firework)\d$/.test(k))],
  get on() { return on; }, set(v) { on = !!v; if (!A) return; hush(tune()); if (!on) hush(A.suspend?.()); },
  get bgm() { return bgmOn; }, set bgm(v) { bgmOn = !!v; if (A) hush(tune()); },
  get sfx() { return sfxOn; }, set sfx(v) { sfxOn = !!v; },
  get ready() { return !!se; },
  wake() { if (!on) return; make(); if (!A) return; if (A.state !== 'running') hush(A.resume?.()); loadSe(); hush(tune()); },
};
// 画面を見ていない間は休む（もどったら続きから）
document.addEventListener('visibilitychange', () => { if (!A || !on) return; if (document.hidden) hush(A.suspend?.()); else hush(A.resume?.()); });
export const play = k => {
  if (!on || !sfxOn || !se || !awake()) return;
  try {
    let n = k; const a = ALT[k]; if (a) { do n = a[Math.random() * a.length | 0]; while (n === last[k]); last[k] = n; } if (!T[n]) return;
    const [p, d] = T[n], s = A.createBufferSource(), now = A.currentTime; s.buffer = se; s.connect(seG); s.start(now, Math.max(0, p + off), d + .02);
    if (!QUIET[k] && now + d > duckEnd) { duckEnd = now + d; const g = duck.gain; g.cancelScheduledValues(now); g.setTargetAtTime(d > 1.4 ? .3 : .55, now, .04); g.setTargetAtTime(1, now + d * .85, .3); } // 効果音の間は、BGMを小さく
  } catch (e) {}
};
