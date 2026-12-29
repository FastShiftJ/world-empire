/** Small HTML builders, dialogs and toasts shared by every screen. */
import { esc, num, pct, clamp } from '../core/util.js';
import { icon } from './icons.js';
import { H } from '../i18n/index.js';
import { MAP_COLOURS } from './map.js';

const attrs = (o = {}) => Object.entries(o).map(([k, v]) => ` data-${k}="${esc(v)}"`).join('');
export const btn = (label, act, data, o = {}) => `<button type="button" class="btn ${o.cls || ''}" data-act="${act}"${attrs(data)}${o.off ? ' disabled' : ''}${o.title ? ` title="${esc(o.title)}"` : ''}>${o.icon ? icon(o.icon, 18) : ''}<span>${label}</span></button>`;
export const iconBtn = (ic, label, act, data, cls = '') => `<button type="button" class="ibtn ${cls}" data-act="${act}"${attrs(data)} aria-label="${esc(label)}" title="${esc(label)}">${icon(ic)}</button>`;
/** Country marker: its map colour and three-letter code. */
export const flag = (W, id) => `<i class="flag" style="--f:${W && id === W.player ? 'var(--accent)' : MAP_COLOURS[id] || '#555'}">${id}</i>`;
export const cname = (W, id, link = true) => (link ? `<button type="button" class="clink" data-act="country" data-id="${id}">${flag(W, id)}<span>${esc(W.c[id].name)}</span></button>` : `<span class="clink">${flag(W, id)}<span>${esc(W.c[id].name)}</span></span>`);
/** good: 1 = higher is better, -1 = lower is better, 0 = neutral */
export const delta = (v, d = 1, unit = '', good = 1) => { if (!Number.isFinite(v)) return ''; const z = +Math.abs(v).toFixed(d) === 0; const s = z || !good ? 'flat' : v * good > 0 ? 'good' : 'bad'; return `<em class="d ${s}">${z ? '±0' : num(v, d, true)}${unit}</em>`; };
export const stat = (label, value, sub = '', o = {}) => `<div class="stat ${o.cls || ''}"${o.title ? ` title="${esc(o.title)}"` : ''}><span>${label}</span><b>${value}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;
export const meter = (v, o = {}) => `<div class="meter ${o.cls || ''}" role="meter" aria-valuenow="${Math.round(v)}" aria-valuemin="0" aria-valuemax="${o.max || 100}" aria-label="${esc(o.label || '')}"><i style="width:${clamp((v / (o.max || 100)) * 100, 0, 100)}%"></i>${o.mark !== undefined ? `<u style="left:${clamp((o.mark / (o.max || 100)) * 100, 0, 100)}%"></u>` : ''}</div>`;
export const level = (label, v, o = {}) => `<div class="level"><span>${label}</span><b>${num(v, o.d ?? 0)}${o.unit || ''}</b>${meter(v, { ...o, label })}</div>`;
/** Relation gauge from -100 to 100 with a centre line. */
export const gauge = (v) => `<div class="gauge" title="${num(v, 0, true)}"><i class="${v < 0 ? 'neg' : 'pos'}" style="${v < 0 ? `right:50%;width:${-v / 2}%` : `left:50%;width:${v / 2}%`}"></i></div>`;
/** Signed contributions as diverging bars. */
export function factors(rows, o = {}) {
  const list = rows.map((r) => (Array.isArray(r) ? { label: r[0], v: r[1] } : r)).filter((r) => Math.abs(r.v) >= (o.min || 0.01));
  const top = Math.max(...list.map((r) => Math.abs(r.v)), 0.01);
  const flip = o.good === -1;
  return `<div class="factors">${list.map((r) => `<div><span>${esc(r.label)}</span><div class="fb"><i class="${(r.v < 0) !== flip ? 'neg' : 'pos'}" style="${r.v < 0 ? 'right:50%' : 'left:50%'};width:${(Math.abs(r.v) / top) * 50}%"></i></div><b>${num(r.v, o.d ?? 1, true)}${o.unit || ''}</b></div>`).join('')}</div>`;
}
export const slider = (label, act, data, v, min, max, step, unit, hint = '') => {
  const id = `s-${act}-${Object.values(data).join('-')}`;
  const d = step < 1 ? 1 : 0;
  return `<div class="slider"><label for="${id}">${label}</label><output id="${id}-o">${num(v, d)}${unit}</output><input type="range" id="${id}" data-in="${act}"${attrs(data)} data-unit="${unit}" data-d="${d}" min="${min}" max="${max}" step="${step}" value="${v}">${hint ? `<small>${hint}</small>` : ''}</div>`;
};
export const panel = (title, body, o = {}) => `<section class="panel ${o.cls || ''}">${title ? `<header><h3>${title}</h3>${o.aside || ''}</header>` : ''}${body}</section>`;
export const empty = (t) => `<p class="empty">${t}</p>`;
export const seg = (act, list, cur, data = {}, label = '') => `<div class="seg" role="group" aria-label="${esc(label)}">${list.map(([k, t]) => `<button type="button" data-act="${act}" data-v="${k}"${attrs(data)} aria-pressed="${String(k) === String(cur)}">${t}</button>`).join('')}</div>`;
export const impactList = (imp) => `<ul class="impact">${imp.map((x) => `<li class="${x.s > 0 ? 'good' : x.s < 0 ? 'bad' : 'flat'}">${esc(x.t)}</li>`).join('')}</ul>`;
export { esc, num, pct };

/* ---------- dialogs ---------- */
const stack = [];
/** view() returns {title, body, foot, wide}; it runs again on every refresh so dialogs never show stale data. */
export function openDialog(view, o = {}) {
  const el = document.createElement('dialog');
  el.className = `dlg ${o.cls || ''}`;
  const item = { el, view, o };
  el.addEventListener('cancel', (e) => { e.preventDefault(); if (!o.modal) closeDialog(item); });
  el.addEventListener('pointerdown', (e) => { if (e.target === el && !o.modal) closeDialog(item); });
  document.body.append(el);
  stack.push(item);
  paint(item);
  el.showModal();
  moveToasts(document.body.querySelector(':scope > .toasts'));
  el.querySelector('.dlg-body')?.scrollTo(0, 0);
  return item;
}
function paint(item) {
  const v = item.view();
  if (!v) { closeDialog(item); return; }
  const y = item.el.querySelector('.dlg-body')?.scrollTop || 0;
  const f = document.activeElement?.id;
  const box = item.el.querySelector(':scope > .toasts');
  item.el.innerHTML = H(`<div class="dlg-in"><header><h2>${v.title}</h2>${item.o.modal ? '' : iconBtn('close', 'Close', 'dlg-close', {})}</header><div class="dlg-body">${v.body}</div>${v.foot ? `<footer>${v.foot}</footer>` : ''}</div>`);
  if (box) item.el.append(box); // a message must survive the repaint it caused
  item.el.querySelector('.dlg-body').scrollTop = y;
  if (f) item.el.querySelector(`#${CSS.escape(f)}`)?.focus({ preventScroll: true });
}
export function closeDialog(item = stack[stack.length - 1]) {
  if (!item) return;
  const i = stack.indexOf(item);
  if (i < 0) return;
  stack.splice(i, 1);
  const box = item.el.querySelector(':scope > .toasts');
  item.el.close(); item.el.remove();
  moveToasts(box);
  item.o.onClose?.();
}
export const closeAll = () => { while (stack.length) closeDialog(); };
export const dialogOpen = () => stack.length > 0;
export const repaintDialogs = () => [...stack].forEach(paint);
export function confirmBox(title, body, label, fn, danger = true) {
  let run = false;
  const item = openDialog(() => ({ title, body: `<p>${body}</p>`, foot: `${btn('Cancel', 'dlg-close', {})}${btn(label, 'dlg-ok', {}, { cls: danger ? 'danger' : 'primary' })}` }), { cls: 'small', onClose: () => { if (run) fn(); } });
  item.ok = () => { run = true; closeDialog(item); };
  return item;
}
export const topDialog = () => stack[stack.length - 1];

/** Messages live in the top layer: when a dialog opens or closes they move with it. */
function moveToasts(box) {
  if (!box?.children.length) return;
  const host = topDialog()?.el || document.body, there = host.querySelector(':scope > .toasts');
  if (there === box) return;
  if (there) there.append(...box.children); else host.append(box);
}
export function toast(msg, ok = true, ic = '') {
  const host = topDialog()?.el || document.body;
  let box = host.querySelector(':scope > .toasts');
  if (!box) { box = document.createElement('div'); box.className = 'toasts'; box.setAttribute('role', 'status'); host.append(box); }
  const t = document.createElement('div');
  t.className = `toast ${ok ? 'ok' : 'no'}${ic ? ' award' : ''}`;
  t.addEventListener('click', () => t.remove());
  t.innerHTML = H(`${icon(ic || (ok ? 'check' : 'alert'), 18)}<span>${esc(msg)}</span>`);
  box.append(t);
  while (box.children.length > (innerWidth < 641 ? 2 : 3)) box.firstChild.remove();
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, ic ? 6000 : 4200);
}
