// 音はすべて、その場で計算して鳴らす（録音した素材は使わない）。曲もこのゲームのためのオリジナル
let A = null, out, mus, noise, on = true, music = true, skin = 'matsuri', step = 0, next = 0, tm = 0, heat = 0;
const C = globalThis.AudioContext || globalThis.webkitAudioContext;
export function unlock() {
  if (!C) return; try {
    if (!A) { A = new C(); const k = A.createDynamicsCompressor(); k.threshold.value = -14; k.ratio.value = 6; k.connect(A.destination); out = A.createGain(); out.gain.value = on ? .8 : 0; out.connect(k); mus = A.createGain(); mus.gain.value = 0; mus.connect(out); const b = noise = A.createBuffer(1, A.sampleRate * 1.5, A.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    if (A.state !== 'running') A.resume();
  } catch { A = null; }
}
export const setOn = v => { on = v; if (A) out.gain.setTargetAtTime(v ? .8 : 0, A.currentTime, .02); };
export const setMusic = v => { music = v; if (!v) stop(); };
export const setSkin = s => { skin = s; };
export const setHeat = v => { heat = v; };
export const sleep = v => { if (A) v ? A.suspend() : A.resume(); };
function tone(f, t, d, { type = 'triangle', g = .2, to, dst = out, a = .004 } = {}) { const o = A.createOscillator(), v = A.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d); v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + a); v.gain.exponentialRampToValueAtTime(.0008, t + d); o.connect(v).connect(dst); o.start(t); o.stop(t + d + .03); }
function hiss(t, d, { f = 1200, to, q = .7, g = .3, type = 'lowpass', dst = out } = {}) { const s = A.createBufferSource(), b = A.createBiquadFilter(), v = A.createGain(); s.buffer = noise; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (to) b.frequency.exponentialRampToValueAtTime(to, t + d); v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(.0008, t + d); s.connect(b).connect(v).connect(dst); s.start(t, Math.random() * .4); s.stop(t + d); }
const S = {
  move: t => tone(skin === 'deep' ? 520 : 680, t, .045, { g: .07, type: 'sine' }),
  turn: t => { tone(560, t, .07, { g: .1, to: 840 }); },
  drop: t => { tone(170, t, .13, { g: .4, to: 55, type: 'sine' }); hiss(t, .07, { f: 1600, g: .16 }); },
  lock: t => { tone(240, t, .07, { g: .16, to: 130 }); },
  fuse: t => hiss(t, .2, { f: 3500, to: 8000, type: 'bandpass', q: 2, g: .2 }),
  big: t => [0, 4, 7, 12].forEach((n, i) => tone(520 * 2 ** (n / 12), t + i * .05, .2, { g: .14 })),
  warn: t => { tone(330, t, .12, { g: .13, type: 'square' }); tone(262, t + .12, .16, { g: .13, type: 'square' }); },
  rise: t => { hiss(t, .32, { f: 260, to: 120, g: .6 }); tone(75, t, .3, { g: .4, type: 'sine' }); },
  count: t => tone(660, t, .14, { g: .2 }), go: t => tone(1320, t, .4, { g: .22 }),
  win: t => [0, 4, 7, 12, 7, 12, 16].forEach((n, i) => tone(523 * 2 ** (n / 12), t + i * .1, .3, { g: .2 })),
  lose: t => [0, -2, -5, -9].forEach((n, i) => tone(392 * 2 ** (n / 12), t + i * .18, .4, { g: .18 })),
  tap: t => tone(880, t, .06, { g: .09, type: 'sine' }),
};
export function play(k, n = 1) {
  if (!A || !on || A.state !== 'running') return; const t = A.currentTime;
  if (k !== 'boom') return S[k]?.(t);
  const p = Math.min(1, n); // 爆発：低い衝撃 + 破裂 + 余韻。世界ごとに音色を足す
  tone(150 + p * 40, t, .35 + p * .5, { g: .55 + p * .35, to: 32, type: 'sine' }); hiss(t, .25 + p * .6, { f: 2600 + p * 2600, to: 140, g: .5 + p * .4 }); hiss(t, .05, { f: 6000, type: 'highpass', g: .35 });
  if (skin === 'matsuri') for (let i = 0; i < 6 + p * 16; i++) hiss(t + .18 + Math.random() * (.4 + p * .7), .03, { f: 4000 + Math.random() * 4000, type: 'bandpass', q: 6, g: .22 });
  if (skin === 'sweets') for (let i = 0; i < 5 + p * 9; i++) tone(700 + Math.random() * 1100, t + .05 + Math.random() * (.25 + p * .4), .05, { g: .1, type: 'sine', to: 300 });
  if (skin === 'deep') for (let i = 0; i < 5 + p * 9; i++) tone(260 + Math.random() * 500, t + .08 + Math.random() * (.4 + p * .5), .1, { g: .1, type: 'sine', to: 900 + Math.random() * 500 });
}
/* ---- 曲：8小節のくり返し ---- */
const SONG = {
  matsuri: { bpm: 132, base: 293.66, mel: [0, , 2, 3, , 7, , 8, 7, , 3, , 2, , 0, , 7, , 8, 7, , 12, , 8, 7, , 3, 2, , 3, , , 0, , 2, 3, , 7, , 12, 8, , 7, , 3, , 7, , 3, , 2, , 0, , -4, , 0, , , , 0, , , ,], bas: [0, 0, 8, 7, 0, 0, -4, 0], drum: [1, 0, 0, 2, 1, 0, 2, 0, 1, 0, 1, 2, 1, 0, 2, 2], type: 'triangle' },
  sweets: { bpm: 126, base: 523.25, mel: [0, , 4, , 7, , 4, , 9, , 7, , 4, , , , 2, , 5, , 9, , 5, , 7, , , , 4, , , , 0, , 4, , 7, , 12, , 11, , 9, , 7, , , , 5, , 4, , 2, , 7, , 0, , , , , , , ,], bas: [0, 0, 2, 7, 0, 9, 5, 0], drum: [1, 0, 3, 0, 2, 0, 3, 0, 1, 0, 3, 3, 2, 0, 3, 0], type: 'sine' },
  deep: { bpm: 96, base: 220, mel: [0, , 7, , 12, , 15, , 14, , , 10, , , 7, , 3, , 10, , 15, , 19, , 17, , , 14, , , 10, , 5, , 12, , 17, , 20, , 19, , , 15, , , 12, , 7, , 14, , 11, , 14, , 7, , , , , , , ,], bas: [0, 0, 3, 3, 5, 5, 7, 7], drum: [1, 0, 0, 0, 3, 0, 0, 0, 1, 0, 0, 3, 3, 0, 0, 0], type: 'sine' },
};
export function start() { if (!A || !music || tm) return; step = 0; next = A.currentTime + .08; mus.gain.setTargetAtTime(.5, A.currentTime, .2); tm = setInterval(sched, 60); }
export function stop() { clearInterval(tm); tm = 0; if (A) mus.gain.setTargetAtTime(0, A.currentTime, .1); }
function sched() {
  if (!A || A.state !== 'running') return; const s = SONG[skin]; if (next < A.currentTime - .3) next = A.currentTime + .05;
  while (next < A.currentTime + .2) {
    const i = step % 128, sub = i % 16, b = (i >> 4), q = 15 / (s.bpm * (1 + heat * .22)), t = next, o = { dst: mus };
    if (i % 2 === 0) { const n = s.mel[i / 2]; if (n !== undefined) { tone(s.base * 2 ** (n / 12), t, q * 3.4, { ...o, g: .17, type: s.type, a: .008 }); if (skin === 'deep') tone(s.base * 2 ** (n / 12), t + q * 3, q * 4, { ...o, g: .06, type: 'sine' }); } }
    if (sub % 4 === 0 || sub === 6) tone(s.base / 4 * 2 ** (s.bas[b] / 12) * (sub === 6 ? 1.5 : 1), t, q * 2.6, { ...o, g: .26 });
    const d = s.drum[sub]; if (d === 1) tone(skin === 'matsuri' ? 120 : 105, t, .17, { ...o, g: .5, to: 42, type: 'sine' }); if (d === 2) hiss(t, .08, { ...o, f: 1900, type: 'bandpass', q: 1, g: .22 }); if (d === 3) hiss(t, .035, { ...o, f: 7000, type: 'highpass', g: .1 });
    step++; next += q;
  }
}
