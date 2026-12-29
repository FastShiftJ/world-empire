/** All sounds are synthesised in the browser: no files, no downloads. Nothing plays before the first tap or key press. */
let ctx = null, out = null, level = 2, music = false, pad = null, last = {};
const GAIN = [0, 0.35, 0.8];

function ready() {
  if (ctx) return ctx.state === 'running';
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  try {
    ctx = new AC();
    const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -14; lim.connect(ctx.destination);
    out = ctx.createGain(); out.gain.value = GAIN[level]; out.connect(lim);
  } catch { ctx = null; return false; }
  return true;
}
/** Browsers unlock audio only inside a user gesture. */
export function wake() {
  if (!level && !music) return;
  if (!ready() && !ctx) return;
  if (ctx.state !== 'running') ctx.resume?.().catch?.(() => {});
  if (music && !pad) startPad();
}
export function setSound(l, m) {
  level = Math.max(0, Math.min(2, +l || 0)); music = !!m;
  if (out) out.gain.setTargetAtTime(GAIN[level], ctx.currentTime, 0.05);
  if (!music) stopPad(); else if (ctx) startPad();
}
/** One note. slide = frequency at the end. */
function tone(f, at = 0, dur = 0.2, o = {}) {
  const t = ctx.currentTime + at, osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(f, t);
  if (o.slide) osc.frequency.exponentialRampToValueAtTime(o.slide, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.g || 0.12, t + (o.a || 0.008)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g); g.connect(out); osc.start(t); osc.stop(t + dur + 0.02);
}
let hiss = null;
function noise(at, dur, freq, g, o = {}) {
  if (!hiss) { hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const t = ctx.currentTime + at, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), v = ctx.createGain();
  s.buffer = hiss; f.type = o.type || 'bandpass'; f.Q.value = o.q || 0.8; f.frequency.setValueAtTime(freq, t); if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + dur);
  v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(g, t + dur * (o.a || 0.1)); v.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(v); v.connect(out); s.start(t, Math.random() * 0.4); s.stop(t + dur + 0.02);
}
const chord = (list, at, dur, o) => list.forEach((f) => tone(f, at, dur, o));
const SOUNDS = {
  tap: () => { tone(1500, 0, 0.03, { type: 'triangle', g: 0.03 }); noise(0, 0.02, 3800, 0.025); },
  open: () => { tone(430, 0, 0.09, { g: 0.045, slide: 640 }); },
  next: () => { noise(0, 0.42, 260, 0.09, { to: 2100, a: 0.6 }); tone(196, 0.02, 0.3, { type: 'triangle', g: 0.09 }); tone(294, 0.16, 0.4, { type: 'triangle', g: 0.09 }); },
  good: () => { tone(587, 0, 0.14, { type: 'triangle' }); tone(880, 0.09, 0.26, { type: 'triangle' }); },
  bad: () => { tone(330, 0, 0.2, { type: 'triangle' }); tone(247, 0.13, 0.36, { type: 'triangle' }); },
  deny: () => { tone(190, 0, 0.1, { type: 'triangle', g: 0.11 }); tone(160, 0.09, 0.14, { type: 'triangle', g: 0.1 }); },
  build: () => { for (const t of [0, 0.13]) { noise(t, 0.09, 420, 0.22, { type: 'lowpass' }); tone(140, t, 0.09, { type: 'square', g: 0.04 }); } tone(660, 0.27, 0.2, { type: 'triangle', g: 0.07 }); },
  sign: () => { noise(0, 0.16, 3200, 0.05, { to: 5200 }); chord([392, 494, 587], 0.15, 0.5, { type: 'triangle', g: 0.06 }); },
  tech: () => { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.07, 0.34, { type: 'sine', g: 0.085 })); noise(0, 0.5, 5200, 0.018, { to: 9000 }); },
  award: () => { [392, 523, 659].forEach((f, i) => tone(f, i * 0.12, 0.2, { type: 'triangle', g: 0.12 })); chord([523, 659, 784, 1047], 0.37, 0.9, { type: 'triangle', g: 0.07 }); },
  star: (n = 0) => { tone([659, 831, 988][n % 3], 0, 0.5, { type: 'triangle', g: 0.14 }); tone([1319, 1661, 1976][n % 3], 0.03, 0.4, { g: 0.05 }); },
  war: () => { for (const t of [0, 0.24, 0.48]) { tone(92, t, 0.26, { slide: 44, g: 0.38 }); noise(t, 0.12, 180, 0.16, { type: 'lowpass' }); } chord([147, 156], 0.5, 0.9, { type: 'sawtooth', g: 0.028 }); },
  peace: () => { chord([440, 554, 659], 0, 1.1, { g: 0.07, a: 0.05 }); tone(880, 0.25, 1.1, { g: 0.05 }); },
};
export function play(name, arg) {
  if (!level || !SOUNDS[name] || document.hidden) return;
  if (!ready() || ctx.state !== 'running') return;
  if (ctx.currentTime - (last[name] ?? -1) < 0.06) return;
  last[name] = ctx.currentTime;
  try { SOUNDS[name](arg); } catch { /* sound is never worth an error */ }
}

/* ---- quiet background: four slow chords ---- */
const CHORDS = [[110, 164.8, 220, 277.2], [98, 146.8, 196, 246.9], [87.3, 130.8, 174.6, 220], [98, 146.8, 220, 293.7]];
function startPad() {
  if (pad || !ctx) return;
  const g = ctx.createGain(), f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 520;
  g.gain.value = 0.0001; g.gain.setTargetAtTime(0.05, ctx.currentTime, 2); f.connect(g); g.connect(ctx.destination);
  const osc = CHORDS[0].flatMap((x, i) => [-4, 4].map((d) => { const o = ctx.createOscillator(); o.type = i < 2 ? 'sine' : 'triangle'; o.frequency.value = x; o.detune.value = d; o.connect(f); o.start(); return o; }));
  let n = 0;
  const timer = setInterval(() => { if (document.hidden) return; n = (n + 1) % CHORDS.length; osc.forEach((o, i) => o.frequency.setTargetAtTime(CHORDS[n][i >> 1], ctx.currentTime, 1.6)); }, 11000);
  pad = { g, osc, timer };
}
function stopPad() {
  if (!pad) return;
  const p = pad; pad = null; clearInterval(p.timer);
  p.g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.4); p.osc.forEach((o) => o.stop(ctx.currentTime + 2.5));
}
if (typeof document !== 'undefined') {
  for (const e of ['pointerdown', 'keydown', 'touchend']) document.addEventListener(e, wake, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend?.(); else ctx.resume?.().catch?.(() => {}); });
}
