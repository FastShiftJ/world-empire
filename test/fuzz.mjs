/** Plays like an impatient person: random commands in random order, rules checked after every one. node test/fuzz.mjs [seeds] [rounds] */
import { createWorld } from '../src/core/world.js';
import { nextRound, openGame } from '../src/sim/turn.js';
import * as A from '../src/sim/player.js';
import { viewEvent } from '../src/sim/events.js';
import { alive, relation, warsOf } from '../src/sim/relations.js';
import { PROJECTS, SIZES, FUNDING } from '../src/data/projects.js';
import { BUDGET, budgetPreview, growthFactors, approvalFactors } from '../src/sim/economy.js';
import { COUNTRIES } from '../src/data/countries.js';
import { DIFFICULTIES, GOVERNMENTS } from '../src/data/governments.js';
import { OPS, WAR_GOALS } from '../src/sim/military.js';

const seeds = +(process.argv[2] || 12), rounds = +(process.argv[3] || 40), first = +(process.argv[4] || 1);
const problems = new Map();
const flag = (t, where) => { if (!problems.has(t)) problems.set(t, where); };
console.error = (...a) => flag(a.join(' ').slice(0, 160), 'console');

for (let s = first; s < first + seeds; s++) {
  let x = s * 7919; const R = () => { x = (x * 1103515245 + 12345) & 0x7fffffff; return x / 0x7fffffff; }; const pick = (l) => l[Math.floor(R() * l.length)];
  const player = pick(COUNTRIES).id;
  const W = createWorld({ player, name: '', gov: pick(Object.keys(GOVERNMENTS)), difficulty: pick(Object.keys(DIFFICULTIES)), startYear: pick([2000, 2010, 2025, 2035]), speed: 'manual', seed: s });
  openGame(W);
  const me = () => W.c[W.player], other = () => pick(alive(W).filter((i) => i !== W.player)), foe = () => alive(W).filter((i) => i !== W.player).sort((a, b) => relation(W, W.player, a) - relation(W, W.player, b))[Math.floor(R() * 4)];
  const CMD = {
    tax: () => A.setPolicy(W, 'tax', pick(['inc', 'corp', 'vat', 'tar']), R() * 60, 45),
    bud: () => { const k = pick(Object.keys(BUDGET)); A.setPolicy(W, 'bud', k, R() * BUDGET[k].max, BUDGET[k].max); },
    maint: () => A.setPolicy(W, 'bud', 'maint', R() * 160, 160),
    build: () => A.build(W, pick(Object.keys(PROJECTS)), pick(Object.keys(SIZES)), pick(Object.keys(FUNDING))),
    cancel: () => me().projects.length && A.cancel(W, pick(me().projects).uid),
    bonds: () => A.sellBonds(W, me().gdp * R() * 0.05), pay: () => A.payDebt(W, me().gdp * R() * 0.02), res: () => A.moveReserves(W, me().gdp * (R() - 0.5) * 0.02),
    stance: () => A.setStance(W, Math.floor(R() * 3) - 1), auto: () => A.setAutoBonds(W, R() < 0.6), road: () => A.roadshow(W),
    propose: () => A.propose(W, other(), pick(['trade', 'alliance', 'military', 'nap', 'union'])),
    loan: () => A.propose(W, other(), 'loan', { amount: me().gdp * 0.02 * R(), rate: 4, years: 5 }), fund: () => A.fundLoan(W),
    energy: () => { const o = other(); A.propose(W, o, 'energy', { seller: R() < 0.5 ? o : W.player, twh: me().en.demand * 0.03, price: 70, years: 5 }); },
    visit: () => A.visit(W, other()), aid: () => A.aid(W, other()), condemn: () => A.condemn(W, foe()), sanction: () => R() < 0.2 && A.sanction(W, foe()),
    treaty: () => { const t = W.treaties.filter((t) => t.a === W.player || t.b === W.player); if (t.length && R() < 0.3) A.endTreaty(W, pick(t).uid); },
    org: () => { const o = pick(W.orgs); if (o.members.includes(W.player)) { if (R() < 0.1) A.quitOrg(W, o.id); } else A.joinOrg(W, o.id); },
    mob: () => A.setMobilisation(W, Math.floor(R() * 3)), justify: () => A.justify(W, foe()), attack: () => R() < 0.4 && A.attack(W, foe(), pick(Object.keys(WAR_GOALS))),
    war: () => { const w = pick(warsOf(W, W.player)); if (w) pick([() => A.setWarStance(W, w.uid, pick(['offensive', 'balanced', 'defensive'])), () => A.askAllies(W, w.uid), () => A.offerPeace(W, w.uid, pick(['white', 'pay', 'reparations', 'disarm', 'protectorate', 'annex'].filter((k) => k === 'white' || k === 'pay' || WAR_GOALS[k])))])(); },
    covert: () => A.covert(W, foe(), pick(Object.keys(OPS))), contract: () => { const k = pick(me().contracts); if (k && R() < 0.3) A.endContract(W, k.uid); },
    decide: () => { const e = pick(W.events); if (!e) return; const v = viewEvent(W, e), o = pick(v.options); if (o.special === 'negotiate') A.investOffer(W, e.uid, { holiday: Math.floor(R() * 10), grant: Math.floor(R() * 30), local: 50, years: 10 }); else A.choose(W, e.uid, o.i); },
    ...(A.setResearch ? { research: () => A.setResearch(W, pick(Object.keys(A.TECHS))), funding: () => A.setResearchFunding?.(W, Math.floor(R() * 3)) } : {}),
  };
  let last = 'start';
  const check = () => {
    const seen = new Set();
    const walk = (o, path) => { if (typeof o === 'number') { if (!Number.isFinite(o)) flag(`not a number: ${path.replace(/\.[A-Z]{3}\b/, '.*').replace(/\d+/g, '#')}`, `seed ${s} ${player} round ${W.round} after ${last}`); } else if (o && typeof o === 'object' && !seen.has(o)) { seen.add(o); for (const k in o) walk(o[k], `${path}.${k}`); } };
    walk(W.c[W.player], 'me');
    const c = me(), sum = W.ledger.reduce((a, e) => a + e.amt, 0);
    if (Math.abs(W.openTreasury + sum - c.treasury) > 1e-6 * Math.max(1, Math.abs(c.treasury), Math.abs(sum))) flag('books do not balance', `seed ${s} after ${last}`);
    if (c.bonds < -1e-6) flag('negative debt', `seed ${s} after ${last}`);
    if (c.reserves < -1e-6) flag('negative reserves', `seed ${s} after ${last}`);
    if (c.jobs > c.wf + 1e-9 || c.jobs < 0) flag('jobs outside the workforce', `seed ${s} after ${last}`);
    if (W.envoys < 0 || W.agents < 0) flag('negative envoys', `seed ${s} after ${last}`);
    for (const t of W.treaties) if (W.c[t.a].owner || W.c[t.b].owner) flag(`treaty ${t.type} with an annexed state`, `seed ${s} after ${last}`);
    for (const w of W.wars) if (w.att.some((i) => w.def.includes(i)) || !w.att.length || !w.def.length || [...w.att, ...w.def].some((i) => W.c[i].owner)) flag('broken war', `seed ${s} after ${last}`);
    for (const l of W.loans) if (W.c[l.to].owner || (l.from !== 'FUND' && W.c[l.from].owner)) flag('loan with an annexed state', `seed ${s} after ${last}`);
    if (budgetPreview(W, c).rev !== budgetPreview(W, c).rev) flag('budget preview', last);
  };
  for (let r = 0; r < rounds; r++) {
    for (let i = 0, n = 2 + Math.floor(R() * 9); i < n; i++) {
      last = pick(Object.keys(CMD));
      try { CMD[last](); } catch (e) { flag(`${last}: ${e.message}`, `${(e.stack || '').split('\n')[1]?.trim()} seed ${s} ${player}`); }
      check();
    }
    last = 'round';
    try { if (W.over) { if (!W.over.again) break; A.carryOn(W); } nextRound(W); growthFactors(W, me()); approvalFactors(W, me()); } catch (e) { flag(`round: ${e.message}`, `${(e.stack || '').split('\n').slice(1, 4).join(' ')} seed ${s} ${player}`); break; }
    for (const id of alive(W)) for (const k of ['gdp', 'pop', 'growth', 'infl', 'treasury', 'bonds', 'approval', 'stability', 'jobs', 'reserves']) if (!Number.isFinite(W.c[id][k])) flag(`not a number: world.${k}`, `seed ${s} ${id}`);
    check();
  }
}
for (const [k, w] of problems) console.log(`PROBLEM ${k}\n   ${w}`);
console.log(problems.size ? `FAILED: ${problems.size} problems` : `${seeds} random campaigns, no problem found.`);
process.exit(problems.size ? 1 : 0);
