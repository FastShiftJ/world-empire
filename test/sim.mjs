/** Headless soak test: node test/sim.mjs – checks invariants over long campaigns with several countries. */
import { createWorld } from '../src/core/world.js';
import { nextRound, openGame } from '../src/sim/turn.js';
import { unemployment } from '../src/sim/economy.js';
import { debtPct } from '../src/core/ledger.js';
import { alive } from '../src/sim/relations.js';
import { viewEvent, resolveEvent } from '../src/sim/events.js';
import { startProject, quote, SECTORS } from '../src/sim/projects.js';
import { PROJECTS } from '../src/data/projects.js';
import { EVENTS } from '../src/data/events.js';
/** A sensible but unremarkable player: takes the decision with the best balance and keeps building. */
function play(W) {
  const c = W.c[W.player];
  for (const ev of [...W.events]) { const v = viewEvent(W, ev); const best = v.options.filter((o) => !['negotiate', 'joinwar'].includes(o.special)).map((o) => ({ i: o.i, s: o.impact.reduce((s, x) => s + x.s, 0) })).sort((a, b) => b.s - a.s)[0]; resolveEvent(W, ev.uid, best.i, { news() {} }); }
  const keys = ['road', 'school', 'factory', 'power', 'hospital', 'techpark', 'logistics', 'rail', 'smbfund', 'solar', 'wind', 'housing', 'zone'];
  const key = keys[W.round % keys.length];
  if (c.projects.length < 5 && c.balancePct > -5) startProject(W, c, key, 'm', c.conf > 45 && ['factory', 'zone', 'logistics', 'solar', 'wind', 'techpark'].includes(key) ? 'private' : 'public');
}
let bad = 0;
/** Timed effects must be written as [size, quarters]; a bare number would turn a statistic into NaN. */
const TIMED = ['growth', 'infl', 'unemp', 'migr', 'death', 'trade', 'conf', 'appr', 'stabil', 'energyPrice', 'per'];
const lint = (fx, where) => { for (const k of TIMED) if (fx?.[k] !== undefined && !(Array.isArray(fx[k]) && fx[k].length === 2)) { bad++; console.log(`BAD EFFECT ${where}: ${k}`); } for (const l of [].concat(fx?.later || [])) lint(l.fx, `${where} later`); };
for (const [k, p] of Object.entries(PROJECTS)) lint(p.fx, k);
for (const [k, e] of Object.entries(EVENTS)) e.o.forEach((o, i) => lint(o[2], `${k} option ${i}`));
for (const [k, s] of Object.entries(SECTORS)) lint(s.fx, k);
const errs = []; console.error = (...a) => { bad++; if (errs.length < 5) errs.push(a.join(' ')); };
const runs = process.argv[2] ? process.argv[2].split(',') : ['DEU', 'USA', 'NGA', 'SAU', 'BRA', 'IND', 'MLT', 'UKR', 'JPN', 'AFG'];
const N = +(process.argv[3] || 80), PICK = process.argv[4] || 'passive'; // passive | active | log
for (const [i, p] of runs.entries()) {
  const W = createWorld({ player: p, name: '', gov: '', difficulty: ['normal', 'hard', 'easy'][i % 3], startYear: [2025, 2000, 2010, 2035][i % 4], speed: 'manual', seed: 1000 + i }); openGame(W);
  const t0 = Date.now(), c0 = JSON.parse(JSON.stringify(W.c[p]));
  const row = (c) => `gdp ${c.gdp.toPrecision(4)} gr ${c.growth.toFixed(1)} inf ${c.infl.toFixed(1)} un ${unemployment(c).toFixed(1)} debt ${debtPct(W, c).toFixed(0)} bal ${(c.balancePct).toFixed(1)} appr ${c.approval.toFixed(0)} stab ${c.stability.toFixed(0)} conf ${c.conf.toFixed(0)} short ${c.en.shortage.toFixed(1)} marg ${c.en.margin.toFixed(0)} pow ${c.en.price.toFixed(0)} y ${c.rate.toFixed(1)}`;
  console.log(`\n${p} ${W.startYear} start: ${row(W.c[p])}`);
  for (let r = 0; r < N && !W.over; r++) {
    if (PICK === 'active') play(W);
    const rep = nextRound(W);
    const s = rep.ledger.reduce((a, e) => a + e.amt, 0);
    if (Math.abs(rep.opening + s - rep.closing) > 1e-6 * Math.max(1, rep.closing)) console.error('ledger', r);
    for (const id of alive(W)) { const c = W.c[id]; for (const k of ['gdp', 'pop', 'growth', 'infl', 'treasury', 'bonds', 'approval', 'stability', 'jobs', 'reserves', 'conf']) if (!Number.isFinite(c[k])) { console.error('NaN', id, k, r); } if (c.treasury < -1e-6) console.error('neg treasury', id, r, c.treasury); }
    if (PICK === 'log') console.log(r, row(W.c[p]));
  }
  console.log(`  end ${W.round}: ${row(W.c[p])}`, W.over ? `OVER ${W.over.t}` : '');
  const A = alive(W).map((id) => W.c[id]);
  const q = (f) => { const v = A.map(f).sort((a, b) => a - b); return [0.02, 0.1, 0.5, 0.9, 0.98].map((x) => v[Math.floor(x * (v.length - 1))].toFixed(1)).join('/'); };
  console.log(`  world: growth ${q((c) => c.growth)} infl ${q((c) => c.infl)} unemp ${q((c) => unemployment(c))} debt ${q((c) => debtPct(W, c))} appr ${q((c) => c.approval)} stab ${q((c) => c.stability)} short ${q((c) => c.en.shortage)} conf ${q((c) => c.conf)}`);
  console.log(`  wars ${W.warLog.length}+${W.wars.length} treaties ${W.treaties.length} news ${W.news.length} loans ${W.loans.length} mem ${Object.keys(W.rel).length} save ${(JSON.stringify(W).length / 1024).toFixed(0)}KB ${(Date.now() - t0) / N}ms/round`);
  console.log('  ' + W.warLog.map((w) => `${w.name}:${w.outcome}(${w.end - w.start})`).slice(0, 6).join('; '));
}
console.log(bad ? `\nFAILED: ${bad} problems\n${errs.join('\n')}` : '\nAll invariants hold.');
process.exit(bad ? 1 : 0);
