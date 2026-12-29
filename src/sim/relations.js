/** Relations, treaties, memory. Every other system asks this module how two countries stand to each other. */
import { TENSIONS } from '../data/countries.js';
import { DEMOCRACIES } from '../data/governments.js';
import { clamp, pairKey } from '../core/util.js';
import { DEF, IDS, INDEX, borders, dist } from '../core/geo.js';

const TENSION = {};
for (const [k, v] of Object.entries(TENSIONS)) { const [a, b] = k.split('-'); TENSION[pairKey(a, b)] = v; }
const N = IDS.length, baseCache = new Float64Array(N * N).fill(NaN);

/** Historic starting affinity – deterministic, so it never needs saving. */
export function baseRel(a, b) {
  const at = INDEX[a] * N + INDEX[b];
  if (baseCache[at] === baseCache[at]) return baseCache[at];
  const k = pairKey(a, b);
  let v;
  if (TENSION[k] !== undefined) v = TENSION[k];
  else {
    const A = DEF[a], B = DEF[b];
    const da = DEMOCRACIES.has(A.gov), db = DEMOCRACIES.has(B.gov);
    v = 6 + (da && db ? 9 : da !== db ? -6 : 3);
    if (A.region === B.region) v += 9;
    if (borders(a, b)) v += 3;
    if (A.persona === 'isolationist' || B.persona === 'isolationist') v -= 8;
    if (A.persona === 'diplomat' || B.persona === 'diplomat') v += 4;
    v += ((IDS.indexOf(a) * 31 + IDS.indexOf(b) * 31) % 13) - 6;
    v = clamp(v, -30, 40);
  }
  baseCache[at] = baseCache[INDEX[b] * N + INDEX[a]] = v;
  return v;
}

export function relation(W, a, b) {
  if (a === b) return 100;
  const k = pairKey(a, b);
  const r = W.rel[k];
  let v = baseRel(a, b) + (look(W).orgs.get(k)?.rel || 0);
  if (r) { v += r.d; for (const m of r.mem) v += m.v; }
  return clamp(v, -100, 100);
}
/** Lasting change in goodwill. */
export function shiftRel(W, a, b, v) {
  if (a === b || !v) return;
  const k = pairKey(a, b);
  const r = (W.rel[k] ||= { d: 0, mem: [] });
  r.d = clamp(r.d + v, -160, 160);
}
/** A remembered act: fades at its own pace, and is listed in the diplomacy file. */
export function remember(W, a, b, text, v, decay = 0.96) {
  if (a === b) return;
  const k = pairKey(a, b);
  const r = (W.rel[k] ||= { d: 0, mem: [] });
  const same = r.mem.find((m) => m.t === text);
  if (same) { same.v = clamp(same.v + v * 0.6, -70, 70); same.r = W.round; } else r.mem.push({ t: text, v, k: decay, r: W.round });
  if (r.mem.length > 10) r.mem.sort((x, y) => Math.abs(y.v) - Math.abs(x.v)).pop();
}
export const memories = (W, a, b) => W.rel[pairKey(a, b)]?.mem || [];

const ORG_REL = { alliance: 14, union: 18, trade: 6 };
const ORG_ACCESS = { alliance: 1, union: 2.2, trade: 1.55 };
/** Pair lookup for organisations and treaties, rebuilt only when diplomacy changes (see touchDiplomacy). */
let index = { W: null, rev: -1, orgs: null, treaties: null };
function look(W) {
  if (index.W === W && index.rev === W.dipRev && index.src === W.treaties && index.n === W.treaties.length) return index;
  const orgs = new Map(), treaties = new Map();
  for (const o of W.orgs) for (let i = 0; i < o.members.length; i++) for (let j = 0; j < i; j++) {
    const k = pairKey(o.members[i], o.members[j]);
    const e = orgs.get(k) || { rel: 0, access: 1, list: [] };
    e.rel = Math.max(e.rel, ORG_REL[o.type]); e.access = Math.max(e.access, ORG_ACCESS[o.type]); e.list.push(o);
    orgs.set(k, e);
  }
  for (const t of W.treaties) { const k = pairKey(t.a, t.b); const l = treaties.get(k); if (l) l.push(t); else treaties.set(k, [t]); }
  index = { W, rev: W.dipRev, src: W.treaties, n: W.treaties.length, orgs, treaties };
  return index;
}

export const treatiesOf = (W, id) => W.treaties.filter((t) => t.a === id || t.b === id);
export const treatyBetween = (W, a, b, type) => look(W).treaties.get(pairKey(a, b))?.find((t) => t.type === type);
export const sharedOrg = (W, a, b, type) => (a === b ? W.orgs.find((o) => (!type || o.type === type) && o.members.includes(a)) : look(W).orgs.get(pairKey(a, b))?.list.find((o) => !type || o.type === type));
export const isAlly = (W, a, b) => a !== b && !!(sharedOrg(W, a, b, 'alliance') || treatyBetween(W, a, b, 'alliance') || protectorBetween(W, a, b));
export const protectorBetween = (W, a, b) => W.c[a].overlord === b || W.c[b].overlord === a;
export const sanctions = (W, from, to) => !!look(W).treaties.get(pairKey(from, to))?.some((t) => t.type === 'sanction' && t.a === from);
export const warBetween = (W, a, b) => W.wars.find((w) => (w.att.includes(a) && w.def.includes(b)) || (w.att.includes(b) && w.def.includes(a)));
export const warsOf = (W, id) => W.wars.filter((w) => w.att.includes(id) || w.def.includes(id));
export const alive = (W) => IDS.filter((id) => !W.c[id].owner);

let allyIndex = { W: null, key: '', map: null };
export function alliesOf(W, id) {
  const key = `${W.id}:${W.round}:${W.dipRev}`;
  if (allyIndex.W !== W || allyIndex.key !== key) allyIndex = { W, key, map: new Map() };
  if (!allyIndex.map.has(id)) allyIndex.map.set(id, alive(W).filter((o) => isAlly(W, id, o)));
  return allyIndex.map.get(id);
}
export const touchDiplomacy = (W) => { W.dipRev = (W.dipRev || 0) + 1; };

/** Trade access multiplier between two countries, from treaties, unions, sanctions, war and goodwill. */
export function tradeAccess(W, a, b) {
  if (W.wars.length && warBetween(W, a, b)) return 0;
  const k = pairKey(a, b), ix = look(W), l = ix.treaties.get(k);
  let m = ix.orgs.get(k)?.access || 1;
  if (l) {
    if (m < 1.55 && l.some((t) => t.type === 'trade')) m = 1.55;
    for (const t of l) if (t.type === 'sanction') m *= 0.3;
  }
  return m * (1 + relation(W, a, b) * 0.0025);
}

export function decayRelations(W) {
  for (const k of Object.keys(W.rel)) {
    const r = W.rel[k];
    r.d *= 0.994;
    for (const m of r.mem) m.v *= m.k;
    r.mem = r.mem.filter((m) => Math.abs(m.v) > 0.6);
    if (Math.abs(r.d) < 0.3 && !r.mem.length) delete W.rel[k];
  }
}
export const relWord = (v) => (v >= 70 ? 'Fraternal' : v >= 40 ? 'Friendly' : v >= 15 ? 'Cordial' : v > -15 ? 'Neutral' : v > -40 ? 'Strained' : v > -70 ? 'Hostile' : 'Enemies');
export const closeTo = (a, b) => borders(a, b) || dist(a, b) < 2200;
