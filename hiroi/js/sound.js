// 音。すべてその場で作って鳴らす短い音で、曲や音のファイルは使わない
let A = null, M = null, on = false, N = null;
const make = () => { if (A) return; const X = window.AudioContext || window.webkitAudioContext; if (!X) return; try { A = new X(); M = A.createGain(); M.gain.value = 1.5; const c = A.createDynamicsCompressor(); M.connect(c).connect(A.destination); N = A.createBuffer(1, A.sampleRate * .5, A.sampleRate); const d = N.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } catch (e) { A = null; } };
export const sound = { get on() { return on; }, set(v) { on = !!v; if (!on) A?.suspend?.()?.catch?.(() => 0); }, wake() { if (!on) return; make(); if (A && A.state !== 'running') A.resume?.()?.catch?.(() => 0); } };
// 音の高さ f（f2 があれば、そこまですべらせる）・はじまり at・長さ d・大きさ g・音色
const t = (f, at, d, g = .16, type = 'triangle', f2) => { const o = A.createOscillator(), v = A.createGain(), n = A.currentTime + at; o.type = type; o.frequency.setValueAtTime(f, n); if (f2) o.frequency.exponentialRampToValueAtTime(f2, n + d); v.gain.setValueAtTime(0.0001, n); v.gain.linearRampToValueAtTime(g, n + .012); v.gain.exponentialRampToValueAtTime(.0008, n + d); o.connect(v).connect(M); o.start(n); o.stop(n + d + .03); };
// ざらっとした音（サイコロのころがり・太鼓・エンジン）
const z = (f, at, d, g = .2, q = 1, type = 'bandpass') => { const s = A.createBufferSource(), b = A.createBiquadFilter(), v = A.createGain(), n = A.currentTime + at; s.buffer = N; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; v.gain.setValueAtTime(g, n); v.gain.exponentialRampToValueAtTime(.0008, n + d); s.connect(b).connect(v).connect(M); s.start(n, Math.random() * .3); s.stop(n + d + .03); };
const S = {
  step: () => { t(330, 0, .09, .24, 'sine', 620); }, // ぴょん
  dice: () => { let a = 0; for (let i = 0; i < 9; i++) { z(1500 + Math.random() * 1400, a, .045, .34, 3); t(170 + Math.random() * 60, a, .04, .1, 'square'); a += .05 + i * .016; } }, // からころ
  turn: () => { t(587, 0, .16, .2); t(880, .13, .34, .2); }, // あなたの番
  pay: () => { [494, 415, 330, 247].forEach((f, i) => t(f, i * .085, .15, .15, 'square')); }, // とほほ
  get: () => { for (let i = 0; i < 6; i++) t(1500 + (i % 3) * 260, i * .065, .13, .1, 'sine'); }, // ちゃりちゃり
  coin: () => { t(1175, 0, .1, .15, 'sine'); t(1568, .08, .26, .15, 'sine'); },
  buy: () => { z(900, 0, .07, .3, 1); t(1760, .09, .55, .15, 'sine'); t(2217, .09, .45, .09, 'sine'); t(440, .09, .2, .1); }, // がちゃ・ちーん
  up: () => { [0, .15, .3].forEach((a, i) => { z(500 + i * 130, a, .07, .4, 2); t(220 + i * 70, a, .09, .16, 'square'); }); t(740, .47, .32, .17); t(988, .47, .32, .12); }, // とん・とん・とん・できた
  card: () => { [784, 988, 1319].forEach((f, i) => t(f, i * .1, .22, .13, 'sine')); },
  horn: () => { for (const a of [0, .26]) { t(349, a, .19, .11, 'sawtooth'); t(440, a, .19, .09, 'sawtooth'); } }, // ぷっぷー
  truck: () => { for (let i = 0; i < 12; i++) { z(110 + i * 8, i * .065, .07, .55, 1, 'lowpass'); t(62 + i * 3, i * .065, .06, .16, 'sawtooth'); } for (const a of [.85, 1.1]) { t(349, a, .2, .12, 'sawtooth'); t(440, a, .2, .1, 'sawtooth'); } }, // ぶろろろ・ぷっぷー
  big: () => { [523, 659, 784, 1047].forEach((f, i) => { t(f, i * .11, .3, .15); t(f / 2, i * .11, .26, .1); }); t(1319, .46, .5, .13); },
  mono: () => { for (const a of [0, .13, .26]) { z(160, a, .16, .8, 1, 'lowpass'); t(110, a, .14, .22, 'sine', 60); } for (const f of [392, 494, 587, 784]) t(f, .42, .95, .11, 'sawtooth'); z(5000, .42, .7, .16, .6, 'highpass'); }, // どん・どん・じゃーん
  win: () => { const L = [[587, 0], [587, .16], [740, .32], [880, .48], [740, .72], [880, .88], [1175, 1.04]]; for (const [f, a] of L) { t(f, a, .3, .16); t(f / 2, a, .26, .11, 'square'); } for (const f of [587, 740, 880, 1175]) t(f, 1.36, 1.3, .1); z(5000, 1.36, .9, .16, .6, 'highpass'); },
  lose: () => { [392, 370, 349, 294].forEach((f, i) => t(f, i * .24, i === 3 ? .8 : .24, .15, 'triangle', i === 3 ? 220 : 0)); },
};
export const play = k => { if (on && A && A.state === 'running' && !document.hidden) try { S[k]?.(); } catch (e) {} };
