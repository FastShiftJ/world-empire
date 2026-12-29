/** SVG charts with crosshair tooltips and a table view. Colours were checked for colour-blind separation on the panel surface. */
import { esc, clamp } from '../core/util.js';
import { H, T as text } from '../i18n/index.js';
export const SERIES = ['#e76624', '#338ced', '#d28e05', '#9887ef', '#00a888'];
export const ENERGY = { fossil: ['Fossil fuels', '#8a8f96'], nuclear: ['Nuclear', '#9887ef'], wind: ['Wind', '#00a888'], hydro: ['Hydro', '#338ced'], solar: ['Solar', '#d28e05'], fusion: ['Fusion', '#d9469c'], imp: ['Imports', '#e76624'] };
const specs = new Map();
let n = 0;
const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver((es) => es.forEach((e) => draw(e.target))) : null;

/**
 * spec: { title, note, x: [labels], series: [{name, color, v: []}], f: formatter, h, zero, stack, bars, ref: {v, name} }
 */
export function chart(spec) {
  const id = `c${++n}`;
  specs.set(id, spec);
  const many = spec.series.length > 1;
  return `<figure class="chart" id="${id}"><figcaption><div><b>${spec.title}</b>${spec.note ? `<small>${spec.note}</small>` : ''}</div><button type="button" class="mini" data-act="chart-table" data-id="${id}" aria-pressed="false">Table</button></figcaption>${many ? `<div class="legend">${spec.series.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join('')}</div>` : ''}<div class="plot" data-chart="${id}" style="height:${spec.h || 190}px"></div><div class="ctable" hidden></div></figure>`;
}
export function hydrate(root) {
  if (specs.size > 400) for (const k of [...specs.keys()]) if (!document.getElementById(k)) specs.delete(k);
  root.querySelectorAll('.plot[data-chart]').forEach((el) => { if (el.dataset.on) return; el.dataset.on = '1'; draw(el); ro?.observe(el); hover(el); });
}
export function toggleTable(id, button) {
  const fig = document.getElementById(id), t = fig.querySelector('.ctable'), p = fig.querySelector('.plot'), s = specs.get(id);
  const show = t.hidden;
  if (show) t.innerHTML = H(`<table><thead><tr><th>Quarter</th>${s.series.map((x) => `<th>${esc(x.name)}</th>`).join('')}</tr></thead><tbody>${s.x.map((l, i) => `<tr><td>${esc(l)}</td>${s.series.map((x) => `<td>${s.f(x.v[i])}</td>`).join('')}</tr>`).reverse().join('')}</tbody></table>`);
  t.hidden = !show; p.hidden = show;
  button.setAttribute('aria-pressed', show); button.textContent = text(show ? 'Chart' : 'Table');
  if (!show) draw(p);
}
function ticks(lo, hi, k = 4) {
  const span = hi - lo || 1, raw = span / k, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw);
  const out = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + step * 1e-6; v += step) out.push(+v.toPrecision(10));
  return out;
}
function layout(el) {
  const s = specs.get(el.dataset.chart), w = Math.max(200, el.clientWidth), h = el.clientHeight || s.h || 190;
  const all = s.stack ? s.x.map((_, i) => s.series.reduce((a, b) => a + Math.max(0, b.v[i]), 0)) : s.series.flatMap((x) => x.v);
  if (s.ref) all.push(s.ref.v);
  let lo = Math.min(...all), hi = Math.max(...all);
  if (s.zero || s.stack || s.bars) { lo = Math.min(0, lo); hi = Math.max(0, hi); }
  if (hi - lo < 1e-9) { hi += Math.abs(hi) * 0.1 || 1; lo -= s.zero ? 0 : Math.abs(lo) * 0.1 || 1; }
  const pad = (hi - lo) * 0.08; hi += pad; if (!(s.zero || s.stack || s.bars) || lo < 0) lo -= pad;
  const T = ticks(lo, hi);
  const ml = 14 + Math.max(...T.map((t) => text(s.f(t)).length)) * 7.1, mr = 14, mt = 10, mb = 24;
  const m = s.x.length, bw = (w - ml - mr) / Math.max(1, m);
  const X = s.bars ? (i) => ml + bw * (i + 0.5) : (i) => (m < 2 ? (ml + w - mr) / 2 : ml + ((w - ml - mr) * i) / (m - 1));
  const Y = (v) => mt + (h - mt - mb) * (1 - (v - lo) / (hi - lo));
  return { s, w, h, T, ml, mr, mt, mb, X, Y, lo, hi, m, bw };
}
function draw(el) {
  if (!specs.has(el.dataset.chart) || !el.clientWidth) return;
  const L = layout(el), { s, w, h, T, ml, mr, mb, X, Y, m, bw } = L;
  let g = '';
  for (const t of T) g += `<line class="${t === 0 ? 'ax0' : 'ax'}" x1="${ml}" x2="${w - mr}" y1="${Y(t)}" y2="${Y(t)}"/><text x="${ml - 6}" y="${Y(t) + 4}" text-anchor="end">${s.f(t)}</text>`;
  const every = Math.max(1, Math.ceil(m / Math.max(2, Math.floor((w - ml) / 78))));
  for (let i = m - 1; i >= 0; i -= every) if (X(i) > ml + 18 || m < 3) g += `<text x="${clamp(X(i), ml + 16, w - 26)}" y="${h - 7}" text-anchor="middle">${esc(s.x[i])}</text>`;
  if (s.bars) {
    const k = s.series.length, bar = Math.min(24, Math.max(1.5, (bw - 3) / k - 1));
    s.series.forEach((r, j) => r.v.forEach((v, i) => {
      const x = X(i) + (j - (k - 1) / 2) * (bar + 2) - bar / 2, y0 = Y(0), y = Y(v), top = Math.min(y, y0), hh = Math.max(0.6, Math.abs(y - y0)), rad = Math.min(4, bar / 2, hh);
      const up = v >= 0;
      g += `<path fill="${v < 0 && s.negColor ? s.negColor : r.color}" d="${up ? `M${x} ${y0}V${top + rad}q0 ${-rad} ${rad} ${-rad}h${bar - 2 * rad}q${rad} 0 ${rad} ${rad}V${y0}z` : `M${x} ${y0}V${y0 + hh - rad}q0 ${rad} ${rad} ${rad}h${bar - 2 * rad}q${rad} 0 ${rad} ${-rad}V${y0}z`}"/>`;
    }));
  } else if (s.stack) {
    const base = s.x.map(() => 0);
    s.series.forEach((r) => {
      const lo = [...base]; r.v.forEach((v, i) => { base[i] += Math.max(0, v); });
      if (Math.max(...r.v) <= 0) return;
      g += `<path fill="${r.color}" stroke="var(--panel-solid)" stroke-width="1.5" d="M${base.map((v, i) => `${X(i)} ${Y(v)}`).join('L')}L${lo.map((v, i) => `${X(i)} ${Y(v)}`).reverse().join('L')}z"/>`;
    });
  } else {
    if (s.series.length === 1 && m > 1) g += `<path fill="${s.series[0].color}" opacity=".1" d="M${s.series[0].v.map((v, i) => `${X(i)} ${Y(v)}`).join('L')}L${X(m - 1)} ${Y(L.lo)}L${X(0)} ${Y(L.lo)}z"/>`;
    if (s.ref) g += `<line class="ref" x1="${ml}" x2="${w - mr}" y1="${Y(s.ref.v)}" y2="${Y(s.ref.v)}"/><text class="reft" x="${ml + 6}" y="${Y(s.ref.v) - 5}">${esc(s.ref.name)}</text>`;
    s.series.forEach((r) => {
      g += `<path fill="none" stroke="${r.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" d="M${r.v.map((v, i) => `${X(i)} ${Y(v)}`).join('L')}"/>`;
      g += `<circle cx="${X(m - 1)}" cy="${Y(r.v[m - 1])}" r="4" fill="${r.color}" stroke="var(--panel-solid)" stroke-width="2"/>`;
    });
  }
  el.innerHTML = H(`<svg width="${w}" height="${h}" role="img" aria-label="${esc(s.title)}">${g}<line class="cross" y1="${L.mt}" y2="${h - mb}" x1="-9" x2="-9"/></svg><div class="tip" hidden></div>`);
}
function hover(el) {
  const move = (e) => {
    const L = layout(el), { s, X, m } = L, box = el.getBoundingClientRect(), px = e.clientX - box.left;
    let i = 0, best = 1e9;
    for (let k = 0; k < m; k++) { const d = Math.abs(X(k) - px); if (d < best) { best = d; i = k; } }
    const c = el.querySelector('.cross'), tip = el.querySelector('.tip');
    if (!c) return;
    c.setAttribute('x1', X(i)); c.setAttribute('x2', X(i));
    tip.hidden = false;
    const total = s.stack ? `<div><span>Total</span><b>${s.f(s.series.reduce((a, r) => a + r.v[i], 0))}</b></div>` : '';
    tip.innerHTML = H(`<strong>${esc(s.x[i])}</strong>${s.series.map((r) => `<div><i style="background:${r.color}"></i><span>${esc(r.name)}</span><b>${s.f(r.v[i])}</b></div>`).join('')}${total}`);
    const tw = tip.offsetWidth;
    tip.style.left = `${clamp(X(i) + (X(i) > L.w / 2 ? -tw - 12 : 12), 0, L.w - tw)}px`;
  };
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerdown', move);
  el.addEventListener('pointerleave', () => { const t = el.querySelector('.tip'); if (t) t.hidden = true; el.querySelector('.cross')?.setAttribute('x1', -9); el.querySelector('.cross')?.setAttribute('x2', -9); });
}
/** Horizontal ranked bars in plain HTML. */
export const hbars = (rows, f, color = 'var(--accent)') => { const top = Math.max(...rows.map((r) => Math.abs(r.v)), 1e-9); return `<div class="hbars">${rows.map((r) => `<div${r.t ? ` title="${esc(r.t)}"` : ''}><span>${r.html || esc(r.label)}</span><div><i style="width:${(Math.abs(r.v) / top) * 100}%;background:${r.color || color}"></i></div><b>${f(r.v)}</b></div>`).join('')}</div>`; };
/** One segmented bar with legend and values. */
export const mixbar = (rows, f) => { const tot = rows.reduce((s, r) => s + r.v, 0) || 1; return `<div class="mix"><div class="mixb">${rows.filter((r) => r.v / tot > 0.002).map((r) => `<i style="flex:${r.v / tot};background:${r.color}" title="${esc(r.label)} ${f(r.v)}"></i>`).join('')}</div><div class="legend">${rows.filter((r) => r.v / tot > 0.002).map((r) => `<span><i style="background:${r.color}"></i>${esc(r.label)} <b>${Math.round((r.v / tot) * 100)}%</b></span>`).join('')}</div></div>`; };
export const spark = (v, color = 'var(--accent)') => { if (v.length < 2) return ''; const lo = Math.min(...v), hi = Math.max(...v), w = 120, h = 30; return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><path fill="none" stroke="${color}" stroke-width="2" vector-effect="non-scaling-stroke" d="M${v.map((x, i) => `${(i / (v.length - 1)) * w} ${h - 3 - ((x - lo) / (hi - lo || 1)) * (h - 6)}`).join('L')}"/></svg>`; };
