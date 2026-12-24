/** Small shared helpers: maths, seeded randomness and number formatting. */
export const clamp = (v, lo = 0, hi = 100) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const sum = (arr, f = (x) => x) => arr.reduce((s, x) => s + f(x), 0);
export const approach = (v, target, rate) => v + (target - v) * rate;
export const pairKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** Seeded generator whose state lives in the save game, so a loaded campaign continues identically. */
export function rand(W) {
  W.seed = (W.seed + 0x6d2b79f5) | 0;
  let t = Math.imul(W.seed ^ (W.seed >>> 15), 1 | W.seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const chance = (W, p) => rand(W) < p;
export const range = (W, lo, hi) => lo + rand(W) * (hi - lo);
export const pick = (W, arr) => arr[Math.floor(rand(W) * arr.length)];
export function pickWeighted(W, items, weightOf) {
  const total = sum(items, weightOf);
  if (total <= 0) return null;
  let r = rand(W) * total;
  for (const it of items) { r -= weightOf(it); if (r <= 0) return it; }
  return items[items.length - 1];
}

const trim = (n, d) => n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
/** Money is stored in billions of dollars everywhere. */
/** Plain dollars, for amounts per person. */
export const perHead = (v) => `$${v >= 10000 ? `${(v / 1000).toFixed(1)}k` : (Math.round(v / 10) * 10).toLocaleString('en-US')}`;
export function money(bn, signed = false) {
  if (!Number.isFinite(bn)) return '–';
  const a = Math.abs(bn);
  let s;
  if (a >= 1000) s = `${trim(a / 1000, a >= 10000 ? 1 : 2)}tn`;
  else if (a >= 1) s = `${trim(a, a >= 100 ? 0 : a >= 10 ? 1 : 2)}bn`;
  else if (a >= 0.0005) s = `${trim(a * 1000, a >= 0.01 ? 0 : 1)}m`;
  else s = '0';
  const sign = s === '0' ? '' : bn < 0 ? '−' : signed ? '+' : '';
  return `${sign}$${s}`;
}
/** People are stored in millions. */
export function people(m, signed = false) {
  const a = Math.abs(m);
  const s = a >= 1000 ? `${trim(a / 1000, 2)}bn` : a >= 1 ? `${trim(a, a >= 100 ? 0 : 1)}m` : a >= 0.001 ? `${trim(a * 1000, a >= 0.01 ? 0 : 1)}k` : `${Math.round(a * 1e6)}`;
  return `${m < 0 ? '−' : signed && a > 0 ? '+' : ''}${s}`;
}
export const num = (v, d = 1, signed = false) => (Number.isFinite(v) ? `${v < -1e-9 && +Math.abs(v).toFixed(d) !== 0 ? '−' : signed && +Math.abs(v).toFixed(d) !== 0 ? '+' : ''}${trim(Math.abs(v), d)}` : '–');
export const pct = (v, d = 1, signed = false) => `${num(v, d, signed)}%`;
export const dateOf = (W, round = W.round) => ({ year: W.startYear + Math.floor((round - 1) / 4), q: ((round - 1) % 4) + 1 });
export const dateStr = (W, round = W.round) => { const d = dateOf(W, round); return `Q${d.q} ${d.year}`; };
export const quarters = (q) => (q >= 8 && q % 4 === 0 ? `${q / 4} years` : q === 4 ? '1 year' : q === 1 ? '1 quarter' : `${q} quarters`);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
