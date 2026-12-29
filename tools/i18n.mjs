/** Collects every text a player can see, as translation keys. `node tools/i18n.mjs` lists keys that src/i18n/de.js lacks. */
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'acorn';
import { full } from 'acorn-walk';
const root = new URL('..', import.meta.url).pathname;
const files = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(d, e.name)) : e.name.endsWith('.js') ? [path.join(d, e.name)] : []));
const SKIP = /mapdata\.js$|icons\.js$|i18n\//;
/** Numbers the placeholders by position: `{S} asks {N}` and `${a} asks ${b}` both become `{0} asks {1}`. */
export const norm = (s) => { let i = 0; return s.replace(/\u0001|\{[A-Z0-9]+\}/g, () => `{${i++}}`).replace(/\s+/g, ' ').trim(); };
/** Selectors, colours, codes and markup fragments that only look like text. */
const NOISE = [/^[a-z][\w-]*$/, /^[#.\w-]*[{:;=]\S*$/, /^[#.[&(-]/, /^--/, /^[A-Z]{2,4}([ -|][A-Z]{2,4})*$/, /^[A-Z]{2,4}([ -][A-Z]{3})+$/, /\|/, /^(rgba?|var|translate)\(/, /^M\{0\}/, /px Archivo/, /^(dlg|toast|menu|Game speed)\s?\{0\}$/, /^(worldempire\.|Escape|GWh?|exp\$|imp\$|primary big)$/, /^Malformed/, /^data-n=|^translate[XY]\(|^input, select|^toast \{|^world-empire \{|^World Empire, \{/, /^, (until|private) \{0\}$|^, nuclear$|^, \{0\} from/, /^\{0\} \{1\}\{2\} for \{3\}$/];
const readable = (s) => /[A-Za-z]{2}/.test(s.replace(/\{\d+\}/g, '')) && !NOISE.some((r) => r.test(s));
export function collect() {
  const out = new Map();
  const add = (raw, where) => { const k = norm(raw); if (k && readable(k) && !out.has(k)) out.set(k, where); };
  for (const f of files(`${root}src`)) {
    if (SKIP.test(f)) continue;
    const rel = path.relative(root, f), skip = new Set();
    const ast = parse(fs.readFileSync(f, 'utf8'), { ecmaVersion: 2023, sourceType: 'module' });
    full(ast, (n) => { if (n.type === 'ImportDeclaration' || n.type === 'ExportNamedDeclaration') n.source && skip.add(n.source); if (n.type === 'Property' && !n.computed) skip.add(n.key); });
    full(ast, (n) => {
      if (skip.has(n)) return;
      let s = null;
      if (n.type === 'Literal' && typeof n.value === 'string') s = n.value;
      if (n.type === 'TemplateLiteral') s = n.quasis.map((q) => q.value.cooked).join('\u0001');
      if (s === null) return;
      for (const m of s.matchAll(/(?:title|aria-label|placeholder)="([^"]*)"/g)) add(m[1], rel);
      for (const run of s.split(/<[^>]*>|<[^>]*$|^[^<]*>/)) add(run, rel);
    });
  }
  return out;
}
if (process.argv[1].endsWith('i18n.mjs')) {
  const { de, NOUNS } = await import('../src/i18n/de.js');
  const args = (s) => [...new Set([...s.matchAll(/\{(\d+)/g)].map((m) => m[1]))].sort().join();
  const missing = [...collect()].filter(([k]) => !(k in de) && !(k in NOUNS));
  for (const [k, v] of Object.entries(de)) if (args(v).split(',').some((x) => x && !args(k).split(',').includes(x)) || /\{(?!\d+[ngda]?\})/.test(v)) missing.push([`bad placeholder: ${v}`, 'src/i18n/de.js']);
  let last = ''; for (const [k, w] of missing) { if (w !== last) console.log(`\n## ${last = w}`); console.log(k); }
  console.log(`${missing.length} texts without German translation`);
  process.exitCode = missing.length ? 1 : 0;
}
