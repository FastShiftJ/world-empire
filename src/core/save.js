/** Saves in localStorage: one rolling autosave, manual slots, settings and career record. */
import { upgrade } from './world.js';

const PRE = 'worldempire.';
const mem = new Map(); // used when the browser blocks storage
export let persistent = true;
try { localStorage.setItem(`${PRE}t`, '1'); localStorage.removeItem(`${PRE}t`); } catch { persistent = false; }
const get = (k) => { try { return persistent ? localStorage.getItem(PRE + k) : mem.get(k) ?? null; } catch { return mem.get(k) ?? null; } };
const set = (k, v) => { if (persistent) localStorage.setItem(PRE + k, v); else mem.set(k, v); };
const del = (k) => { try { localStorage.removeItem(PRE + k); } catch { /* ignore */ } mem.delete(k); };
const json = (k, d) => { try { return JSON.parse(get(k)) ?? d; } catch { return d; } };

export const readStore = json;
export const writeStore = (k, v) => { try { set(k, v); } catch { mem.set(k, v); } };

/** Seven significant digits are plenty and cut the size by more than half. */
const compact = (_, v) => (typeof v === 'number' && !Number.isInteger(v) ? +v.toPrecision(7) : v);
export const strip = (W) => JSON.stringify(W, compact);

async function pipe(bytes, stream) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer()); }
export async function encode(W) {
  const text = strip(W);
  if (typeof CompressionStream === 'undefined') return `J${text}`;
  const z = await pipe(new TextEncoder().encode(text), new CompressionStream('gzip'));
  let s = '';
  for (let i = 0; i < z.length; i += 0x8000) s += String.fromCharCode.apply(null, z.subarray(i, i + 0x8000));
  return `Z${btoa(s)}`;
}
export async function decode(code) {
  const t = code.trim();
  let text;
  if (t[0] === 'J') text = t.slice(1);
  else if (t[0] === 'Z') { const s = atob(t.slice(1).replace(/\s+/g, '')); text = new TextDecoder().decode(await pipe(Uint8Array.from(s, (c) => c.charCodeAt(0)), new DecompressionStream('gzip'))); } else throw new Error('This is not a World Empire save.');
  const W = JSON.parse(text);
  if (!W || W.v !== 2 || !W.c || !W.c[W.player]) throw new Error('This save is damaged or from another version.');
  W.openTreasury = W.ledger.length ? W.c[W.player].treasury - W.ledger.reduce((s, e) => s + e.amt, 0) : W.c[W.player].treasury;
  return upgrade(W);
}
export const MAX_SLOTS = 10;
export const listSaves = () => json('index', []).sort((a, b) => b.t - a.t);
export async function save(W, meta, slot, name) {
  const data = await encode(W);
  try { set(`save.${slot}`, data); } catch { throw new Error('The browser’s storage is full. Delete an old save and try again.'); }
  const list = json('index', []).filter((x) => x.slot !== slot);
  list.push({ slot, name, t: Date.now(), ...meta });
  set('index', JSON.stringify(list));
  return data.length;
}
export async function load(slot) { const d = get(`save.${slot}`); if (!d) throw new Error('This save no longer exists.'); return decode(d); }
export function removeSave(slot) { del(`save.${slot}`); set('index', JSON.stringify(json('index', []).filter((x) => x.slot !== slot))); }

export const DEFAULTS = { lang: 'de', autosave: true, report: true, motion: true, scale: 100, pauseOnDecision: true, labels: true, confirm: true, sound: 2, music: false, style: 'atlas' };
export const loadSettings = () => ({ ...DEFAULTS, ...json('settings', {}) });
export const saveSettings = (s) => { try { set('settings', JSON.stringify(s)); } catch { /* not critical */ } };
export const career = () => json('career', []);
export function recordCareer(row) {
  try { const l = career().filter((x) => x.id !== row.id); l.push(row); set('career', JSON.stringify(l.sort((a, b) => b.t - a.t).slice(0, 40))); } catch { /* not critical */ }
}
export function wipe() { for (const s of listSaves()) del(`save.${s.slot}`); for (const k of ['index', 'career', 'settings', 'profile']) del(k); }
