/**
 * Display language. The simulation and the saves are always English; text is translated at the moment it is shown,
 * so switching the language also changes old reports, news and treaties.
 *
 * Dictionary values may use: {0} the argument, {0n} {0g} {0d} {0a} the argument as a noun in that case with its article,
 * and [0 singular/plural] to pick a word by the number or grammatical number of an argument.
 */
import { de, NOUNS } from './de.js';

let lang = 'de';
const cache = new Map();
export const missing = new Set(); // texts without a translation, read by the tests
export const getLang = () => lang;
export function setLang(l) { lang = l === 'en' ? 'en' : 'de'; cache.clear(); if (typeof document !== 'undefined') document.documentElement.lang = lang; }

/* ---------- dictionary ---------- */
const exact = new Map(), lower = new Map(), templates = [];
const rx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
for (const [k, v] of Object.entries(de)) {
  if (!/\{\d+\}/.test(k)) { exact.set(k, v); if (!lower.has(k.toLowerCase())) lower.set(k.toLowerCase(), v); continue; }
  const parts = k.split(/\{\d+\}/);
  let re = '^' + rx(parts[0]);
  for (let i = 1; i < parts.length; i++) re += (/[^\s(„“]$/.test(parts[i - 1]) || (i > 1 && !parts[i - 1]) ? '(.*?)' : '(.+?)') + rx(parts[i]);
  templates.push({ re: new RegExp(`${re}$`, 'is'), chunk: parts.reduce((a, b) => (b.length > a.length ? b : a)).toLowerCase(), size: parts.join('').length, v, used: [...v.matchAll(/\{(\d+)[ngda]?\}/g)].map((m) => +m[1]) });
}
templates.sort((a, b) => b.size - a.size);

/* ---------- nouns ---------- */
const ART = { f: ['die', 'der', 'der', 'die'], m: ['der', 'des', 'dem', 'den'], n: ['das', 'des', 'dem', 'das'], p: ['die', 'der', 'den', 'die'] };
const CASES = 'ngda';
const own = new Set();
/** Names typed by the player stay as they are and count as known. */
export function keepName(name) { if (name && !own.has(name) && !Object.hasOwn(NOUNS, name)) { own.add(name); cache.clear(); } }
function noun(s) {
  s = s.replace(/\u00a0/g, ' ');
  if (Object.hasOwn(NOUNS, s)) return NOUNS[s];
  if (own.has(s)) return [s];
  const m = /^(.+)–(.+) Economic Union$/.exec(s);
  return m ? [`Wirtschaftsunion ${base(m[1])}–${base(m[2])}`, 'f'] : null;
}
const base = (s) => noun(s)?.[0] ?? s;
/** One argument in the requested case. ok = false when it is not in the dictionary (for example a name typed by the player). */
function form(arg, c) {
  const n = noun(arg);
  if (!n) {
    const t = /^(\d+) (year|quarter)s?$/.exec(arg);
    if (t && c === 'd') return { t: `${t[1]} ${t[2] === 'year' ? 'Jahr' : 'Quartal'}${t[1] === '1' ? '' : 'en'}`, ok: true };
    const r = tr(arg);
    return c === 'g' && !r.ok && /^[A-ZÄÖÜ]\S*$/.test(arg) ? { t: genitive(arg), ok: false } : r;
  }
  const [name, art, inflected, dative] = n;
  if (!c) return { t: name, ok: true };
  if (!art) return { t: c === 'g' ? genitive(name) : name, ok: true };
  if (c === 'd' && dative) return { t: `\u0003den ${dative}`, ok: true, article: true };
  const s = c === 'g' && !inflected && (art === 'm' || art === 'n') ? 's' : '';
  return { t: `\u0003${ART[art][CASES.indexOf(c)]} ${inflected && !(c === 'n' && art !== 'p') && !(c === 'a' && (art === 'f' || art === 'n')) ? inflected : name}${s}`, ok: true, article: true };
}
const genitive = (name) => (/[sxzß]$/.test(name) ? `von ${name}` : `${name}s`);
const isPlural = (arg) => { const n = noun(arg); if (n) return n[1] === 'p'; const m = /^[+−-]?([\d.,]+)/.exec(arg); return m ? m[1] !== '1' : false; };

/* ---------- translation ---------- */
function fill(v, args) {
  let ok = true;
  const t = v.replace(/\[(\d+) ([^\]/]*)\/([^\]]*)\]/g, (_, i, sg, pl) => (isPlural(args[+i]) ? pl : sg))
    .replace(/\{(\d+)([ngda]?)\}/g, (_, i, c, at, all) => {
      const f = form(args[+i], c);
      ok &&= f.ok;
      return f.article && (at === 0 || /[.!?] $/.test(all.slice(0, at))) ? f.t[1].toUpperCase() + f.t.slice(2) : f.t;
    })
    .replace(/\b(von|zu|in|bei|an) \u0003dem /gi, (_, p) => `${{ von: 'vom', zu: 'zum', in: 'im', bei: 'beim', an: 'am' }[p.toLowerCase()].replace(/^./, (x) => (p[0] < 'a' ? x.toUpperCase() : x))} `)
    .replace(/\bzu \u0003der /g, 'zur ').replace(/\u0003/g, '');
  return { t, ok };
}
const wordless = (s) => !/\p{L}{2}/u.test(s.replace(/[\d.,]+\s?(?:tn|bn|m|k|pt)\b|\bQ[1-4] \d{4}/g, ''));
function tr(s) {
  const lead = /^\s*/.exec(s)[0], tail = /\s*$/.exec(s.slice(lead.length))[0], core = s.slice(lead.length, s.length - tail.length);
  if (!core || wordless(core)) return { t: s, ok: true };
  const r = core2(core);
  return { t: lead + r.t + tail, ok: r.ok };
}
function core2(s) {
  if (exact.has(s)) return { t: exact.get(s), ok: true };
  if (/^[A-Z]{1,9}$/.test(s) && !Object.hasOwn(NOUNS, s)) return { t: s, ok: true }; // country codes and credit ratings
  const n = noun(s);
  if (n) return { t: n[0], ok: true };
  const low = s.toLowerCase();
  if (lower.has(low)) return { t: lower.get(low), ok: true };
  let first = null;
  for (const p of templates) {
    if (!low.includes(p.chunk)) continue;
    const m = p.re.exec(s);
    if (!m) continue;
    const r = fill(p.v, m.slice(1));
    if (r.ok) return r;
    first ||= p.size > 5 ? r : null;
  }
  const parts = s.split(/(?<=[.!?…]) /); // several sentences: the longest known run of them at a time
  if (parts.length > 1) {
    for (let k = parts.length - 1; k > 0; k--) {
      const a = tr(parts.slice(0, k).join(' '));
      if (!a.ok && k > 1) continue;
      const b = tr(parts.slice(k).join(' '));
      if (a.ok || b.ok) return { t: `${a.t} ${b.t}`, ok: a.ok && b.ok };
    }
  }
  for (const glue of [' · ', ', ', ': ']) { // a list
    const l = s.split(glue);
    if (l.length > 1) { const r = l.map(tr); if (r.every((x) => x.ok)) return { t: r.map((x) => x.t).join(glue), ok: true }; }
  }
  if (first) return first;
  if (/[^.]\.$/.test(s)) { const r = tr(s.slice(0, -1)); if (r.ok) return { t: `${r.t}.`, ok: true }; }
  return { t: s, ok: false };
}
/** Numbers are produced in English notation everywhere and converted once, at the very end. */
const UNIT = { tn: '\u00a0Bio.', bn: '\u00a0Mrd.', m: '\u00a0Mio.', k: '\u00a0Tsd.' };
const NUMBER = '(?<![\\d.,\\p{L}])(\\d{1,3}(?:,\\d{3})+|\\d+)(\\.\\d+)?';
const deNum = (a, b) => a.replace(/,/g, '.') + (b ? `,${b.slice(1)}` : '');
const MONEY = new RegExp(`\\$${NUMBER.replace('(?<![\\d.,\\p{L}])', '')}(tn|bn|m|k)?(?!\\p{L})`, 'gu');
const PLAIN = new RegExp(`${NUMBER}(tn|bn|m|k)?(?![\\d\\p{L}]|[.,]\\d)`, 'gu');
const numbers = (s) => s.replace(MONEY, (_, a, b, u) => `\u0002${deNum(a, b)}${u ? UNIT[u] : ''}\u00a0$`)
  .replace(/(\d)\s?pt\b/g, '$1\u00a0Pkt.').replace(PLAIN, (_, a, b, u) => deNum(a, b) + (u ? UNIT[u] : ''))
  .replace(/\u0002/g, '').replace(/(\d)\s?%/g, '$1\u00a0%').replace(/\.\.$/, '.');

/** Translates plain text. */
export function T(s) {
  if (lang === 'en' || !s) return s;
  s = String(s);
  let out = cache.get(s);
  if (out === undefined) {
    const r = tr(s.replace(/Trinidad and Tobago|Bosnia and Herzegovina/g, (m) => m.replace(/ /g, '\u00a0'))); // one name, not two
    if (!r.ok) missing.add(s);
    out = numbers(r.t);
    if (cache.size > 6000) cache.clear();
    cache.set(s, out);
  }
  return out;
}
const decode = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const encode = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Translates the text and the readable attributes of a piece of HTML. */
export function H(html) {
  if (lang === 'en') return html;
  let raw = false;
  return html.replace(/<[^>]*>|[^<]+/g, (part) => {
    if (part[0] !== '<') return raw || !/[\p{L}\d]/u.test(part) ? part : encode(T(decode(part.replace(/\s+/g, ' '))));
    if (/^<\/?textarea/.test(part)) raw = part[1] !== '/';
    return part.replace(/ (title|aria-label|placeholder)="([^"]+)"/g, (_, a, v) => ` ${a}="${encode(T(decode(v)))}"`);
  });
}
/** True if a country name contains the search text in English or in the display language. */
export const nameHas = (name, q) => name.toLowerCase().includes(q) || T(name).toLowerCase().includes(q);
