/** Canvas world map: pan, zoom, pinch, labels, thematic modes and animated relation lines. */
import { T } from '../i18n/index.js';
import { MAP } from '../data/mapdata.js';
import { DEF } from '../core/geo.js';
import { COUNTRIES } from '../data/countries.js';
import { perHead, clamp, pairKey, money, num } from '../core/util.js';
import { relation, alliesOf, sharedOrg, sanctions, treatiesOf, alive } from '../sim/relations.js';
import { partners, gdppc } from '../sim/economy.js';
import { milScore } from '../sim/military.js';

/** Colour schemes for the political map. The later ones are rewards for achievements (data/achievements.js). */
export const STYLES = {
  atlas: { name: 'Atlas', hues: ['#4a6472', '#625a78', '#71604c', '#486d60', '#725160', '#5a6a48', '#425f7e', '#796842'], sea: ['#121a21', '#18242e', '#10171d'], coast: 'rgba(130,175,205,.13)', border: '#0d1114', me: '#e76624', land: '#2a2f35' },
  night: { name: 'Night flight', hues: ['#20384e', '#2a3357', '#1f4150', '#2c3f5e', '#243048', '#1c3a45', '#303a62', '#254a5c'], sea: ['#070b12', '#0a111c', '#060a10'], coast: 'rgba(90,150,235,.2)', border: '#5f86ad', me: '#ff8a3d', land: '#161d27' },
  gold: { name: 'Old gold', hues: ['#7a6338', '#6b5230', '#8a7245', '#5e4c33', '#7d5b36', '#6f6640', '#93794a', '#5b5538'], sea: ['#16130e', '#1d1912', '#12100b'], coast: 'rgba(220,180,105,.16)', border: '#1b150c', me: '#e8622a', land: '#2e2a22' },
  signal: { name: 'Signal', hues: ['#333a41', '#3b434b', '#2e353b', '#434b53', '#383e45', '#30383f', '#3f474f', '#363d44'], sea: ['#0b0d0f', '#0f1215', '#090b0d'], coast: 'rgba(231,102,36,.2)', border: '#0b0d0f', me: '#ff6a1f', land: '#1d2125' },
};
const HUES = ['#47606e', '#5e5673', '#6d5c49', '#45685c', '#6d4d58', '#566545', '#3f5a78', '#74643f'];
/** Neighbouring countries never share a hue (greedy colouring, largest first). */
export const MAP_COLOURS = (() => {
  const out = {}, ids = COUNTRIES.map((c) => c.id).sort((a, b) => MAP.shapes[b].a - MAP.shapes[a].a);
  ids.forEach((id, i) => {
    const used = new Set((MAP.neighbours[id] || []).map((n) => out[n]));
    const shift = (i * 5) % HUES.length;
    out[id] = [...HUES.slice(shift), ...HUES.slice(0, shift)].find((h) => !used.has(h)) || HUES[shift];
  });
  return out;
})();
const HUE = Object.fromEntries(Object.entries(MAP_COLOURS).map(([id, c]) => [id, HUES.indexOf(c)]));
const mix = (a, b, t) => { const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); const x = p(a), y = p(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join()})`; };
const ramp = (stops, t) => { const k = clamp(t, 0, 0.9999) * (stops.length - 1), i = Math.floor(k); return mix(stops[i], stops[i + 1], k - i); };
const BLUES = ['#17324f', '#1c5494', '#338ced', '#84b9f3', '#cce3fd'];
export const BLOC_COLOURS = { NATO: '#338ced', CSTO: '#eb6263', EU: '#6aabf1', ASEAN: '#00a888', MERCOSUR: '#0aac23', USMCA: '#9887ef', GCC: '#d28e05', EAEU: '#b86a5f', ECOWAS: '#e24d8b', EAC: '#6fa86b', SADC: '#a58a4a' };
export const MODES = {
  political: { name: 'Political' }, relations: { name: 'Relations' }, blocs: { name: 'Blocs' }, wealth: { name: 'Wealth' }, military: { name: 'Military' }, stability: { name: 'Stability' },
};

const shapes = Object.entries(MAP.shapes).map(([id, s]) => ({ id, ...s, path: s.d ? new Path2D(s.d) : null }));
const byId = Object.fromEntries(shapes.map((s) => [s.id, s]));
const COARSE = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const REST = COARSE ? 180 : 110; // ms without movement before the map is drawn sharply again
const EDGE = 0.18; // the base picture is drawn larger than the window, so it can be moved without redrawing
const spherePath = new Path2D(MAP.sphere), gratPath = new Path2D(MAP.graticule);

export class WorldMap {
  constructor(host, o = {}) {
    this.host = host; this.o = o; this.k = 1; this.x = 0; this.y = 0; this.mode = 'political';
    this.layers = { trade: true, alliances: false, conflicts: true, names: true };
    this.style = 'atlas'; this.pad = { t: 0, r: 0, b: 0 }; this.pins = []; this.cost = 0; this.touched = 0;
    this.base = document.createElement('canvas'); this.over = document.createElement('canvas');
    this.over.tabIndex = 0; this.over.setAttribute('role', 'application'); this.over.setAttribute('aria-label', T('World map. Arrow keys pan, plus and minus zoom. Use the country search to select by name.'));
    host.append(this.base, this.over);
    this.ptr = new Map(); this.moved = 0; this.t = 0;
    if (!o.still) this.bind();
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(host);
    this.resize(true);
    const loop = (t) => { if (!this.dead) { this.frame(t); requestAnimationFrame(loop); } };
    requestAnimationFrame(loop);
  }
  destroy() { this.dead = true; this.ro.disconnect(); this.base.remove(); this.over.remove(); }
  resize(first) {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (!w || !h) return;
    const cx = this.w ? (this.w / 2 - this.x) / this.k : 0, cy = this.w ? (this.h / 2 - this.y) / this.k : 0;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.ex = this.o.still ? 0 : Math.round(w * EDGE); this.ey = this.o.still ? 0 : Math.round(h * EDGE);
    const size = (c, W, H) => { c.width = W * dpr; c.height = H * dpr; c.style.width = `${W}px`; c.style.height = `${H}px`; };
    size(this.base, w + 2 * this.ex, h + 2 * this.ey); size(this.over, w, h); this.base.style.transformOrigin = '0 0'; this.shot = null;
    const had = !!this.w;
    this.w = w; this.h = h; this.dpr = dpr;
    this.min = Math.min(w / MAP.w, h / MAP.h); this.fill = Math.max(w / MAP.w, Math.min(h / MAP.h, (w / MAP.w) * 2.2));
    if (first || !had) this.fit(); else { this.k = clamp(this.k, this.min, 40); this.x = w / 2 - cx * this.k; this.y = h / 2 - cy * this.k; this.limit(); }
    if (this.pending) { const p = this.pending; this.pending = null; this.focus(...p); }
    this.dirty = true;
  }
  fit() { this.k = this.o.zoom ? this.fill * this.o.zoom : this.fill; this.x = (this.w - MAP.w * this.k) / 2 + (this.o.dx || 0) * this.w; this.y = (this.h - MAP.h * this.k) / 2 + (this.o.dy ?? 0.03) * this.h; this.limit(); this.dirty = true; }
  limit() {
    if (this.o.still) return;
    const m = 60, W = MAP.w * this.k, H = MAP.h * this.k;
    this.x = W < this.w ? (this.w - W) / 2 : clamp(this.x, this.w - W - m, m); this.y = H < this.h ? (this.h - H) / 2 : clamp(this.y, this.h - H - m, m);
  }
  /** The view moved but its content did not: the finished picture can be shifted until the movement ends. */
  shift() { this.moved_ = true; this.touched = performance.now(); }
  /** Smooth zoom for buttons, the mouse wheel and the keyboard. */
  glide(f, px = this.w / 2, py = this.h / 2) {
    if (this.motion === false) { this.zoom(f, px, py); return; }
    this.anim = null; this.kin = null;
    this.want = { k: clamp((this.want?.k || this.k) * f, this.min, 40), px, py };
  }
  zoom(f, px = this.w / 2, py = this.h / 2) { const k = clamp(this.k * f, this.min, 40); this.x = px - ((px - this.x) / this.k) * k; this.y = py - ((py - this.y) / this.k) * k; this.k = k; this.anim = null; this.limit(); this.shift(); }
  focus(id, tight = 1) {
    const s = byId[id];
    if (!s) return;
    if (!this.w) { this.pending = [id, tight]; return; }
    const span = Math.max(s.w, s.h * 1.6, 26);
    const k = clamp((Math.min(this.w, 900) / span) * 0.3 * tight, this.fill * 1.1, 14);
    const p = this.pad, to = { k, x: (this.w - p.r) * 0.5 - s.x * k, y: p.t + (this.h - p.t - p.b) * 0.5 - s.y * k };
    this.want = null; this.kin = null;
    if (this.motion === false) { Object.assign(this, to); this.limit(); this.dirty = true; return; }
    this.anim = { from: { k: this.k, x: this.x, y: this.y }, to, t0: performance.now(), d: 650 };
  }
  at(px, py) {
    const x = (px - this.x) / this.k, y = (py - this.y) / this.k;
    let dot = null, best = 11 / this.k;
    for (const s of shapes) if (s.id[0] !== '_' && (!s.path || s.a * this.k * this.k < 60)) { const d = Math.hypot(s.x - x, s.y - y); if (d < best) { best = d; dot = s.id; } }
    if (dot) return dot;
    const g = this.base.getContext('2d'); g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
    let hit = null;
    for (const s of shapes) if (s.path && s.id[0] !== '_' && g.isPointInPath(s.path, x, y)) { hit = s.id; break; }
    g.restore();
    return hit;
  }
  bind() {
    const c = this.over, pos = (e) => { const b = c.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    c.addEventListener('wheel', (e) => { e.preventDefault(); const dy = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaY, f = Math.exp(-clamp(dy, -120, 120) * (e.ctrlKey ? 0.009 : 0.0024)); if (Math.abs(dy) >= 40) this.glide(f, ...pos(e)); else this.zoom(f, ...pos(e)); }, { passive: false });
    c.addEventListener('pointerdown', (e) => { c.setPointerCapture?.(e.pointerId); this.ptr.set(e.pointerId, pos(e)); this.moved = this.ptr.size > 1 ? 99 : 0; this.anim = null; this.want = null; this.kin = null; this.trail = []; });
    c.addEventListener('pointermove', (e) => {
      const p = pos(e), was = this.ptr.get(e.pointerId);
      if (!was) { if (e.pointerType === 'mouse') this.hoverAt(p); return; }
      if (this.ptr.size === 1) { this.x += p[0] - was[0]; this.y += p[1] - was[1]; this.moved += Math.abs(p[0] - was[0]) + Math.abs(p[1] - was[1]); this.limit(); this.shift(); const t = performance.now(); this.trail.push([t, ...p]); while (this.trail.length > 2 && t - this.trail[0][0] > 90) this.trail.shift(); } else {
        const other = [...this.ptr].find(([id]) => id !== e.pointerId)[1];
        const d0 = Math.hypot(was[0] - other[0], was[1] - other[1]), d1 = Math.hypot(p[0] - other[0], p[1] - other[1]);
        if (d0 > 5) this.zoom(d1 / d0, (p[0] + other[0]) / 2, (p[1] + other[1]) / 2);
      }
      this.ptr.set(e.pointerId, p);
      this.hint(null);
    });
    const up = (e) => {
      const p = pos(e);
      if (!this.ptr.delete(e.pointerId) || e.type !== 'pointerup') return;
      if (this.moved < (e.pointerType === 'mouse' ? 7 : 12)) {
        const pin = this.pins.find((q) => q.at && Math.hypot(q.at[0] - p[0], q.at[1] - p[1]) < (e.pointerType === 'mouse' ? 13 : 22));
        if (pin) { this.o.onPin?.(pin); return; }
        const id = this.at(...p); this.o.onPick?.(id ? this.owner(id) : null, id); return;
      }
      const a = this.trail?.[0], b = this.trail?.[this.trail.length - 1];
      if (!this.ptr.size && this.motion !== false && a && b && b[0] - a[0] > 10 && performance.now() - b[0] < 90) { const dt = b[0] - a[0], vx = (b[1] - a[1]) / dt, vy = (b[2] - a[2]) / dt; if (Math.hypot(vx, vy) > 0.15) this.kin = { vx: clamp(vx, -4, 4), vy: clamp(vy, -4, 4) }; }
    };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.addEventListener('pointerleave', () => { this.hint(null); if (this.hover) { this.hover = null; this.lines = true; } });
    c.addEventListener('dblclick', (e) => this.glide(1.8, ...pos(e)));
    c.addEventListener('keydown', (e) => {
      const s = 60, m = { ArrowLeft: [s, 0], ArrowRight: [-s, 0], ArrowUp: [0, s], ArrowDown: [0, -s] }[e.key];
      if (m) { this.x += m[0]; this.y += m[1]; this.limit(); this.shift(); e.preventDefault(); } else if (e.key === '+' || e.key === '=') this.glide(1.3); else if (e.key === '-') this.glide(1 / 1.3);
    });
    this.tip = document.createElement('div'); this.tip.className = 'maptip'; this.tip.hidden = true; this.host.append(this.tip);
  }
  owner(id) { return this.W?.c[id]?.owner || id; }
  hoverAt(p) { const pin = this.pins.find((q) => q.at && Math.hypot(q.at[0] - p[0], q.at[1] - p[1]) < 13), id = pin ? pin.id : this.at(...p); this.over.style.cursor = id ? 'pointer' : 'grab'; if (id !== this.hover) { this.hover = id; this.lines = true; } this.hint(id, p); }
  hint(id, p) {
    if (!this.tip) return;
    if (!id || !this.W) { this.tip.hidden = true; return; }
    const W = this.W, o = this.owner(id), c = W.c[o];
    const line = { political: `GDP ${money(c.gdp)}`, blocs: W.orgs.filter((x) => x.members.includes(o)).map((x) => x.id.startsWith('U') ? x.name : x.id).join(', ') || 'No bloc', wealth: `${perHead(gdppc(c))} per person`, military: `Strength ${num(milScore(c), 0)}`, stability: `Stability ${num(c.stability, 0)}`, relations: o === W.player ? 'Your country' : `Relations ${num(relation(W, W.player, o), 0, true)}` }[this.mode];
    this.tip.hidden = false; this.tip.innerHTML = ''; const b = document.createElement('b'), s = document.createElement('span');
    b.textContent = id === o ? T(c.name) : `${T(W.c[id].name)} (${T(c.name)})`; s.textContent = T(line); this.tip.append(b, s);
    this.tip.style.transform = `translate(${clamp(p[0] + 14, 0, this.w - 190)}px,${clamp(p[1] + 16, 0, this.h - 56)}px)`;
  }
  set(W, sel) { this.W = W; this.sel = sel; this.dirty = true; this.lines = true; this.cache = null; }

  colour(id) {
    const W = this.W;
    const st = STYLES[this.style] || STYLES.atlas;
    if (id[0] === '_') return st.land;
    if (!W) return id === this.sel ? '#e76624' : st.hues[HUE[id]];
    const o = this.owner(id), c = W.c[o], P = W.player;
    if (this.mode === 'relations') { if (o === P) return '#e76624'; const r = relation(W, P, o); return r >= 0 ? mix('#3c4046', '#338ced', Math.min(1, r / 75)) : mix('#3c4046', '#d64545', Math.min(1, -r / 75)); }
    if (this.mode === 'wealth') return ramp(BLUES, (Math.log10(gdppc(c)) - 2.7) / 2.3);
    if (this.mode === 'military') return ramp(BLUES, Math.sqrt(milScore(c)) / 42);
    if (this.mode === 'stability') return ramp(BLUES, (c.stability - 10) / 80);
    if (this.mode === 'blocs') { const g = W.orgs.find((x) => x.type === 'alliance' && x.members.includes(o)) || W.orgs.find((x) => x.members.includes(o)); return g ? mix(BLOC_COLOURS[g.id] || '#c8783c', '#14181c', 0.28) : '#33383e'; }
    if (o === P) return id === P ? st.me : mix(st.me, '#3a1c0c', 0.28);
    if (c.overlord === P) return '#8f4c25';
    return st.hues[HUE[o]];
  }
  frame(now) {
    if (!this.w) return;
    if (this.anim) {
      const a = this.anim, t = clamp((now - a.t0) / a.d, 0, 1), e = 1 - (1 - t) ** 3;
      const k = Math.exp(Math.log(a.from.k) + (Math.log(a.to.k) - Math.log(a.from.k)) * e);
      const cx = (f) => (this.w / 2 - f.x) / f.k, cy = (f) => (this.h / 2 - f.y) / f.k;
      const X = cx(a.from) + (cx(a.to) - cx(a.from)) * e, Y = cy(a.from) + (cy(a.to) - cy(a.from)) * e;
      this.k = k; this.x = this.w / 2 - X * k; this.y = this.h / 2 - Y * k; this.limit(); this.shift();
      if (t >= 1) this.anim = null;
    }
    const dt = Math.min(50, now - (this.last || now)); this.last = now;
    if (this.kin) {
      const v = this.kin, x = this.x, y = this.y, f = Math.exp(-dt / 260);
      this.x += v.vx * dt; this.y += v.vy * dt; this.limit(); v.vx *= f; v.vy *= f; this.shift();
      if (Math.hypot(v.vx, v.vy) < 0.02 || (this.x === x && this.y === y)) this.kin = null;
    }
    if (this.want) {
      const q = this.want, r = q.k / this.k, near = Math.abs(Math.log(r)) < 0.004, keep = this.want;
      this.zoom(near ? r : r ** (1 - Math.exp(-dt / 75)), q.px, q.py); this.want = near ? null : keep;
    }
    let redraw = this.dirty || this.moved_;
    if (redraw) {
      const busy = this.ptr.size || this.anim || this.kin || this.want || now - this.touched < REST;
      if (!this.dirty && busy && (COARSE || this.cost > 5) && this.covers()) { this.place(); this.moved_ = false; this.late = true; } else { this.dirty = this.moved_ = this.late = false; this.drawBase(); }
    } else if (this.late && now - this.touched > REST && !this.ptr.size && !this.anim && !this.kin && !this.want) { this.late = false; redraw = true; this.drawBase(); }
    if (redraw || this.lines || (this.motion !== false && now - this.t > 40 && this.moving)) { this.t = now; this.lines = false; this.drawOver(now); }
  }
  /** Is the finished picture still large and sharp enough for the current view? */
  covers() {
    const s = this.shot; if (!s) return false;
    const r = this.k / s.k, l = this.x - (s.x + this.ex) * r, t = this.y - (s.y + this.ey) * r;
    return r > 0.55 && r < 2.6 && l <= 1 && t <= 1 && l + (this.w + 2 * this.ex) * r >= this.w - 1 && t + (this.h + 2 * this.ey) * r >= this.h - 1;
  }
  place() { const s = this.shot, r = this.k / s.k; this.base.style.transform = `translate(${this.x - (s.x + this.ex) * r}px,${this.y - (s.y + this.ey) * r}px) scale(${r})`; }
  /** Draws with the origin moved by the extra margin, then puts it back. */
  drawBase() {
    const t0 = performance.now(), { x, y, w, h } = this;
    this.shot = { k: this.k, x, y };
    Object.assign(this, { x: x + this.ex, y: y + this.ey, w: w + 2 * this.ex, h: h + 2 * this.ey });
    this.paint();
    Object.assign(this, { x, y, w, h });
    this.place();
    this.cost = this.cost * 0.6 + (performance.now() - t0) * 0.4;
  }
  paint() {
    const g = this.base.getContext('2d'), { k, dpr } = this, st = STYLES[this.style] || STYLES.atlas;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.base.width, this.base.height);
    g.setTransform(dpr * k, 0, 0, dpr * k, dpr * this.x, dpr * this.y);
    const o = g.createLinearGradient(0, 0, 0, MAP.h); o.addColorStop(0, st.sea[0]); o.addColorStop(0.5, st.sea[1]); o.addColorStop(1, st.sea[2]);
    g.fillStyle = o; g.fill(spherePath);
    g.strokeStyle = 'rgba(255,255,255,.035)'; g.lineWidth = 1 / k; g.stroke(gratPath);
    g.lineJoin = 'round';
    const inView = (s) => { const r = Math.max(s.w, s.h) * 0.9 + 60; return s.x + r > -this.x / k && s.x - r < (this.w - this.x) / k && s.y + r > -this.y / k && s.y - r < (this.h - this.y) / k; };
    const vis = shapes.filter((s) => s.id === 'USA' || s.id === 'RUS' || s.id === 'FRA' || inView(s));
    g.strokeStyle = st.coast; g.lineWidth = Math.min(9, 2.5 + k * 0.9) / k; for (const s of vis) if (s.path) g.stroke(s.path); // soft shore line
    for (const s of vis) if (s.path) { g.fillStyle = this.colour(s.id); g.fill(s.path); }
    g.strokeStyle = st.border; g.lineWidth = Math.min(1.1, 0.5 + k * 0.12) / k * (this.style === 'night' ? 0.7 : 1);
    for (const s of vis) if (s.path) g.stroke(s.path);
    for (const s of vis) if (s.id[0] !== '_' && (!s.path || s.a * k * k < 26)) { g.beginPath(); g.arc(s.x, s.y, 3.2 / k, 0, 7); g.fillStyle = this.colour(s.id); g.fill(); g.lineWidth = 1 / k; g.strokeStyle = 'rgba(255,255,255,.55)'; g.stroke(); }
    if (this.layers.names && !this.o.nolabels) this.labels(g, vis);
  }
  labels(g, vis) {
    const { k, dpr } = this, boxes = [], W = this.W;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.textAlign = 'center'; g.textBaseline = 'middle';
    const list = vis.filter((s) => s.id[0] !== '_' && !(W && W.c[s.id].owner)).sort((a, b) => (b.id === this.sel) - (a.id === this.sel) || (W ? (b.id === W.player) - (a.id === W.player) : 0) || b.a - a.a);
    for (const s of list) {
      const name = T(W ? W.c[s.id].name : DEF[s.id]?.name ?? s.n), main = s.id === this.sel || (W && s.id === W.player);
      const room = s.w * k * 0.86;
      let size = clamp(room / name.length * 1.55, 0, 19);
      if (main) size = Math.max(size, 13);
      if (size < 10.5) { if (k < 5 && !main) continue; size = 11; if (s.w * k < 14 && k < 8 && !main) continue; }
      g.font = `600 ${size.toFixed(1)}px Archivo, "Helvetica Neue", Arial, sans-serif`;
      const w = g.measureText(name).width, x = s.x * k + this.x, y = s.y * k + this.y + (s.a * k * k < 26 ? 13 : 0);
      if (x < -w || x > this.w + w || y < -20 || y > this.h + 20) continue;
      const b = [x - w / 2 - 3, y - size / 2 - 2, x + w / 2 + 3, y + size / 2 + 2];
      if (boxes.some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])) continue;
      boxes.push(b);
      g.lineWidth = 3; g.strokeStyle = 'rgba(10,13,16,.6)'; g.lineJoin = 'round'; g.strokeText(name, x, y);
      g.fillStyle = main ? '#fff' : 'rgba(238,238,235,.86)'; g.fillText(name, x, y);
    }
  }
  routes() {
    if (this.cache) return this.cache;
    const W = this.W, out = [];
    if (!W) return (this.cache = this.o.demo || []);
    const f = this.sel && !W.c[this.sel].owner ? this.sel : W.player;
    if (this.layers.trade) for (const p of partners(W, f, 9)) out.push({ a: f, b: p.id, t: 'trade', w: 1 + p.share * 16 });
    if (this.layers.alliances) {
      for (const x of alliesOf(W, f)) out.push({ a: f, b: x, t: 'ally', w: 1.4 });
      for (const t of treatiesOf(W, f)) if (t.type === 'military') out.push({ a: t.a, b: t.b, t: 'mil', w: 1.2 });
    }
    if (this.layers.conflicts) {
      for (const w of W.wars) for (const a of w.att) for (const d of w.def) if (a === w.att[0] || d === w.def[0]) out.push({ a, b: d, t: 'war', w: a === w.att[0] && d === w.def[0] ? 3 : 1.4 });
      for (const c of W.casus) out.push({ a: c.a, b: c.d, t: 'tension', w: 2 });
      const seen = new Set();
      for (const t of W.treaties) if (t.type === 'sanction' && (t.a === f || t.b === f)) { const k = pairKey(t.a, t.b); if (!seen.has(k)) { seen.add(k); out.push({ a: t.a, b: t.b, t: 'sanction', w: 1.3 }); } }
    }
    return (this.cache = out);
  }
  drawOver(now) {
    const g = this.over.getContext('2d'), { k, dpr } = this;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.over.width, this.over.height);
    g.setTransform(dpr * k, 0, 0, dpr * k, dpr * this.x, dpr * this.y);
    const outline = (id, col, w) => { for (const s of shapes) if (s.path && (s.id === id || (this.W?.c[s.id]?.owner === id))) { g.strokeStyle = col; g.lineWidth = w / k; g.lineJoin = 'round'; g.stroke(s.path); } };
    if (this.hover && this.hover !== this.sel) outline(this.owner(this.hover), 'rgba(255,255,255,.6)', 1.2);
    if (this.W && this.mode !== 'political') outline(this.W.player, '#ff9a55', 1.6);
    if (this.sel) outline(this.sel, '#fff', 1.8);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const R = this.routes(), still = this.motion === false;
    this.moving = R.length > 0 || this.pins.length > 0;
    const C = { trade: ['rgba(255,176,120,.75)', [1, 9]], ally: ['rgba(106,171,241,.85)', []], mil: ['rgba(106,171,241,.6)', [6, 5]], war: ['rgba(235,85,85,.95)', [10, 6]], tension: ['rgba(235,150,60,.9)', [3, 5]], sanction: ['rgba(214,90,90,.7)', [2, 4]] };
    for (const r of R) {
      const a = byId[r.a], b = byId[r.b];
      if (!a || !b) continue;
      const x1 = a.x * k + this.x, y1 = a.y * k + this.y, x2 = b.x * k + this.x, y2 = b.y * k + this.y, d = Math.hypot(x2 - x1, y2 - y1);
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2 - Math.min(d * 0.22, 140) * (r.t === 'war' ? 0.4 : 1);
      g.beginPath(); g.moveTo(x1, y1); g.quadraticCurveTo(mx, my, x2, y2);
      const [col, dash] = C[r.t];
      g.lineCap = 'round';
      if (r.t === 'trade') { g.setLineDash([]); g.strokeStyle = 'rgba(240,140,70,.22)'; g.lineWidth = Math.min(5, r.w); g.stroke(); }
      g.strokeStyle = col; g.lineWidth = r.t === 'trade' ? Math.min(3, 1 + r.w * 0.4) : r.w; g.setLineDash(dash); g.lineDashOffset = still ? 0 : -(now / 1000) * (r.t === 'trade' ? 14 : r.t === 'war' ? 20 : 0);
      g.stroke(); g.setLineDash([]);
      if (r.t === 'war' && r.w > 2) { const cx = (x1 + 2 * mx + x2) / 4, cy = (y1 + 2 * my + y2) / 4; g.beginPath(); g.arc(cx, cy, 10, 0, 7); g.fillStyle = '#b73333'; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(cx - 4, cy - 4); g.lineTo(cx + 4, cy + 4); g.moveTo(cx + 4, cy - 4); g.lineTo(cx - 4, cy + 4); g.stroke(); }
      if (r.t !== 'war') { g.beginPath(); g.arc(x2, y2, 2.6, 0, 7); g.fillStyle = col; g.fill(); }
    }
    for (const p of this.pins) { // open decisions
      const s = byId[p.id]; if (!s) continue;
      const x = s.x * k + this.x, y = s.y * k + this.y - 22;
      p.at = [x, y];
      if (!still) { const t = (now / 1600) % 1; g.beginPath(); g.arc(x, y, 10 + t * 11, 0, 7); g.strokeStyle = `rgba(255,154,85,${0.55 * (1 - t)})`; g.lineWidth = 1.6; g.stroke(); }
      g.beginPath(); g.moveTo(x - 5, y + 7); g.lineTo(x, y + 15); g.lineTo(x + 5, y + 7); g.closePath(); g.fillStyle = '#ff9a55'; g.fill();
      g.beginPath(); g.arc(x, y, 9.5, 0, 7); g.fill(); g.strokeStyle = '#170a03'; g.lineWidth = 1.2; g.stroke();
      g.fillStyle = '#170a03'; g.font = '700 12px Archivo, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(p.n > 1 ? String(p.n) : '!', x, y + 0.5);
    }
  }
}
export { sharedOrg, sanctions, alive };
