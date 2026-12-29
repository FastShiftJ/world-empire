/** Advances the world by one quarter in the fixed order described in the design. */
import { GOVERNMENTS, DEMOCRACIES } from '../data/governments.js';
import { clamp, chance, range, rand, approach, money, pct, num } from '../core/util.js';
import { debtOf, debtPct, FINANCING } from '../core/ledger.js';
import { budgetPreview, stepEconomy, stepPopulation, stepSociety, stepBudget, stepDebt, stepLoans, closeQuarter, stepMods, computeTrade, aiBudget, unemployment, infraIdx, creditScore, rating, marketYield } from './economy.js';
import { stepEnergy, aiEnergy } from './energy.js';
import { stepProjects, stepContracts } from './projects.js';
import { stepMilitary, stepWar, milScore, power, makeProtectorate } from './military.js';
import { stepTreaties } from './diplomacy.js';
import { decayRelations, alive, warsOf, alliesOf, treatiesOf, relation } from './relations.js';
import { aiAct, reactToPlayer } from './ai.js';
import { drawEvents, pushEvent, resolveEvent, runQueue } from './events.js';
import { EVENTS } from '../data/events.js';
import { stepResearch } from './research.js';
import { checkScenario } from './scenario.js';
import { perk, envoyMax } from './perks.js';
import { rankOf, checkObjectives, objectiveState, powerIndex, totalScore } from './score.js';

export function snapshot(W) {
  const c = W.c[W.player], p = power(c);
  return {
    r: W.round, gdp: c.gdp, growth: c.growth, infl: c.infl, unemp: unemployment(c), jobs: c.jobs, wf: c.wf, pop: c.pop, birth: c.birth, death: c.death, migr: c.migr,
    treasury: c.treasury, debt: debtOf(W, c), debtPct: debtPct(W, c), rev: c.fl.rev, exp: c.fl.exp, reserves: c.reserves, approval: c.approval, stability: c.stability,
    edu: c.edu, health: c.health, housing: c.housing, tech: c.tech, infra: infraIdx(c), conf: c.conf, price: c.en.price, demand: c.en.demand, shortage: c.en.shortage,
    en: { ...c.en.out, imp: c.en.imp + c.en.spot }, army: p.army, navy: p.navy, air: p.air, mil: p.total, rank: rankOf(W, c.id), power: powerIndex(W, c.id), exp$: c.trade.exp, imp$: c.trade.imp, priv: (c.gdp * c.privPct) / 400, allies: alliesOf(W, c.id).length, treaties: treatiesOf(W, c.id).length,
  };
}
const c0 = (W) => W.c[W.player];
/** Remembers the settings at the start of the quarter: reforms are limited to a realistic step per round. */
export function anchorPolicy(W) { const c = W.c[W.player]; W.anchor = { tax: { ...c.tax }, bud: { ...c.bud } }; }
export const newsFn = (W) => (type, t, d, ids = []) => { W.news.unshift({ r: W.round, type, t, d, ids }); if (W.news.length > 260) W.news.length = 260; };

export function nextRound(W) {
  if (W.over) return null;
  const news = newsFn(W), api = { news };
  const P = W.player, me = W.c[P];
  const push = (key, subj, extra) => pushEvent(W, key, subj, extra);

  // Undecided matters are settled by the cabinet.
  const lapsed = [];
  for (const ev of [...W.events]) if (ev.due <= W.round) { const r = resolveEvent(W, ev.uid, defaultOption(ev), api, true); if (r) lapsed.push(r.rec); }

  const electionNow = W.pendingElection;
  const before = W.hist[W.hist.length - 1] || snapshot(W);
  const opening = W.openTreasury;
  W.alerts = [];
  for (const id of alive(W)) W.c[id].fl = id === P ? W.c[id].fl : { rev: 0, exp: 0 };
  W.round += 1;

  // World prices and the business cycle move slowly and mean-revert.
  W.priceIdx *= 1.005;
  W.cycle = clamp(W.cycle * 0.86 + range(W, -0.16, 0.16) - W.wars.filter((w) => W.c[w.att[0]].gdp + W.c[w.def[0]].gdp > 1500).length * 0.08, -2.4, 1.2);
  W.fuelIdx = clamp(approach(W.fuelIdx, 1, 0.09) + range(W, -0.035, 0.035), 0.6, 2.5);
  W.worldRate = approach(W.worldRate, W.cycle * 0.5, 0.2);
  W.worldInfl = (W.fuelIdx - 1) * 1.4;

  const ids = alive(W);
  const report = { r: W.round, done: [], ended: [], notes: [] };
  computeTrade(W);
  // 1. Economy (energy first: it feeds prices and growth)
  for (const id of ids) { const c = W.c[id]; stepEnergy(W, c); if (id !== P) aiEnergy(W, c); }
  for (const id of ids) stepEconomy(W, W.c[id]);
  // 2. Population and employment
  for (const id of ids) { stepPopulation(W, W.c[id]); stepSociety(W, W.c[id]); }
  stepProjects(W, me, report);
  for (const k of stepContracts(W, me)) report.ended.push(`${k.name} (${W.c[k.investor].name})`);
  // 3. Taxes and expenditure
  for (const id of ids) { if (id !== P) aiBudget(W, W.c[id]); stepBudget(W, W.c[id]); }
  // 4. Interest and repayments
  for (const id of ids) stepDebt(W, W.c[id]);
  stepLoans(W);
  // 5. Diplomacy
  decayRelations(W); stepTreaties(W, news);
  for (const x of W.casus) x.q -= 1;
  // Armed forces and wars
  for (const id of ids) stepMilitary(W, W.c[id]);
  const warEnds = [];
  for (const w of [...W.wars]) { const mine = w.att[0] === P || w.def[0] === P; const e = stepWar(W, w, news); if (e && mine) warEnds.push(e); }
  for (const e of warEnds) { if (e.winner !== 'none') { W.stats[e.win === P ? 'warsWon' : 'warsLost'] += 1; if (e.winner === 'def' && e.win === P) W.stats.defended = (W.stats.defended || 0) + 1; } W.alerts.push({ lvl: e.win === P && e.winner !== 'none' ? 'good' : 'warn', t: 'The war is over', d: e.text, go: 'military' }); }
  stepResearch(W, news);
  // 6. AI governments
  for (const id of alive(W)) if (id !== P) aiAct(W, id, news, push);
  reactToPlayer(W, news);
  runQueue(W, api);
  // Close every set of books
  for (const id of alive(W)) { closeQuarter(W, W.c[id]); }
  for (const id of alive(W)) stepMods(W.c[id]);

  // Domestic politics of the player
  if (electionNow) runElection(W, news);
  const g = GOVERNMENTS[me.gov];
  if (g.elections && (W.round - 1) % g.elections === g.elections - 1) { push('election'); W.pendingElection = true; }
  if (me.stability < 15) { W.unrest = (W.unrest || 0) + 1; push('uprising'); } else W.unrest = Math.max(0, (W.unrest || 0) - 1);
  if (me.noCredit >= 2) push('default');
  // 7. New events
  drawEvents(W);
  alerts(W);

  // Ambitions
  for (const o of checkObjectives(W)) { if (!o.hold) me.approval = clamp(me.approval + 3); W.alerts.push({ lvl: 'good', t: W.scn && !W.scn.end ? 'Goal reached. Now hold it' : 'Ambition fulfilled', d: objectiveState(W, o).text, go: 'dashboard' }); }

  // Reconcile and report
  const flow = W.ledger.reduce((s, e) => s + e.amt, 0);
  const closing = me.treasury;
  if (Math.abs(opening + flow - closing) > 1e-6 * Math.max(1, Math.abs(closing))) console.error('Ledger mismatch', opening, flow, closing);
  const after = snapshot(W);
  W.hist.push(after);
  if (W.hist.length > 400) W.hist.shift();
  Object.assign(report, {
    before, after, opening, closing, ledger: W.ledger, priv: W.privLedger, lapsed, balance: after.rev - after.exp,
    financing: W.ledger.filter((e) => FINANCING.has(e.cat)).reduce((s, e) => s + e.amt, 0),
    news: W.news.filter((n) => n.r === W.round).slice(0, 14), alerts: [...W.alerts], rating: rating(creditScore(W, me)), yield: marketYield(W, me),
  });
  W.reports.push(report);
  if (W.reports.length > 60) W.reports.shift();
  // Older reports keep their totals but drop detail to keep saves small.
  const old = W.reports[W.reports.length - 25]; if (old) { old.news = old.news.slice(0, 3); old.priv = old.priv.slice(0, 3); }
  W.ledger = []; W.privLedger = []; W.openTreasury = closing; me.fl = { rev: 0, exp: 0 };
  if ((W.round - 1) % 4 === 0) for (const id of alive(W)) { const c = W.c[id]; (c.yr ||= []).push(+c.gdp.toPrecision(4)); if (c.yr.length > 60) c.yr.shift(); }
  anchorPolicy(W);
  W.envoys = envoyMax(W); W.agents = (me.mil.intel > 60 ? 2 : 1) + perk(me, 'agents');
  W.score = totalScore(W);
  if (c0(W).balance >= 0) W.stats.surplus = (W.stats.surplus || 0) + 1; else W.stats.surplus = 0;
  W.stats.peace = warsOf(W, P).length ? 0 : (W.stats.peace || 0) + 1;
  checkEnd(W, news);
  checkScenario(W);
  return report;
}
/** The first quarter starts with matters already on the desk. */
export function openGame(W) {
  anchorPolicy(W);
  for (let i = 0; i < 4 && W.events.length < 2; i++) drawEvents(W);
  const b = budgetPreview(W, W.c[W.player]); // charts start from the position you inherit
  W.hist.push({ ...snapshot(W), rev: b.rev / 4, exp: b.exp / 4 });
  alerts(W);
}
const defaultOption = (ev) => EVENTS[ev.key].def;

function runElection(W, news) {
  const c = W.c[W.player];
  W.pendingElection = false;
  const votes = clamp(c.approval + range(W, -4, 4), 5, 92);
  const won = votes >= 44;
  c.stability = clamp(c.stability + (won ? 5 : 2));
  if (won) { W.lostElections = 0; c.approval = clamp(c.approval + 3); W.stats.electionsWon = (W.stats.electionsWon || 0) + 1; W.alerts.push({ lvl: 'good', t: `Election won with ${num(votes, 0)}%`, d: 'Your mandate is renewed for four years.', go: 'dashboard' }); } else {
    W.lostElections = (W.lostElections || 0) + 1; // two defeats in a row end the campaign
    c.approval = clamp(Math.max(c.approval, 44) + 4);
    // A coalition partner writes its programme into the budget.
    c.bud.welfare *= 1.05; c.tax.inc = clamp(c.tax.inc + 1, 0, 60); c.bud.defence *= 0.95;
    W.alerts.push({ lvl: 'bad', t: `Election lost with ${num(votes, 0)}%`, d: W.lostElections >= 2 ? 'Voters have rejected you twice. Your time in office ends.' : 'You stay in office only through a coalition. Partners raised welfare by 5% and income tax by a point and cut defence. A second defeat in a row ends your rule.', go: 'economy' });
  }
  news('election', won ? `${c.name}: government re-elected` : `${c.name}: government loses its majority`, `${num(votes, 0)}% of the vote.`, [c.id]);
}
function alerts(W) {
  const c = W.c[W.player], add = (lvl, t, d, go) => W.alerts.push({ lvl, t, d, go });
  if (c.en.shortage > 0.5) add('bad', `Power shortage: ${pct(c.en.shortage)}`, 'Growth and approval fall until supply improves.', 'energy');
  else if (c.en.margin < 4) add('warn', `Thin power reserve: ${pct(c.en.margin, 0)}`, 'Demand is close to maximum output.', 'energy');
  if (c.infl > Math.max(7, c.base.inflAnchor + 3)) add('warn', `Inflation at ${pct(c.infl)}`, 'Consider tighter money or lower spending.', 'economy');
  if (W.research && !W.research.cur) add('warn', 'Your laboratories have no project', 'Points are saved for up to a year. Choose what to research next.', 'research');
  if (c.treasury < c.gdp * 0.003 && W.autoBonds === false) add('warn', 'Treasury almost empty', `${money(c.treasury)} left. Sell bonds in time to avoid the emergency premium.`, 'economy');
  if (c.approval < 32) add('bad', `Approval at ${pct(c.approval, 0)}`, 'Unrest becomes more likely.', 'population');
  if (c.mil.ratio < 0.85) add('warn', 'Armed forces underfunded', `Budget covers ${pct(c.mil.ratio * 100, 0)} of what the force needs.`, 'military');
  if (c.bud.maint < 90) add('warn', 'Infrastructure is wearing out', `Maintenance is funded at ${pct(c.bud.maint, 0)}.`, 'infrastructure');
  for (const x of W.casus) if (x.d === W.player) add('bad', `${W.c[x.a].name} prepares for war against you`, 'Strengthen defences, find allies or negotiate.', 'military');
  for (const w of warsOf(W, W.player)) add('bad', w.name, `${w.log[w.log.length - 1]?.t || 'Fighting has begun.'}`, 'military');
  const u = W.reports[W.reports.length - 1]; if (u && unemployment(c) - u.after.unemp > 0.6) add('warn', 'Unemployment is rising', `${pct(unemployment(c))} of the workforce.`, 'population');
}
function checkEnd(W, news) {
  const c = W.c[W.player];
  if (c.owner) W.over = { won: false, t: `${c.name} has been annexed`, d: `${W.c[c.owner].name} controls your territory. The state no longer exists.` };
  else if ((W.unrest || 0) >= 4) W.over = { won: false, again: 'coup', t: 'Your government has been overthrown', d: 'After a year of near-collapse, the army and the street have chosen someone else.' };
  else if ((W.lostElections || 0) >= 2 && DEMOCRACIES.has(c.gov)) W.over = { won: false, again: 'vote', t: 'You are voted out of office', d: 'After two lost elections, a new government takes over.' };
  else if (!(W.scn && !W.scn.end) && !W.triumph && W.objectives.length && W.objectives.every((o) => o.done)) { W.triumph = W.round; W.alerts.push({ lvl: 'good', t: 'All national ambitions fulfilled', d: 'Historians will call this an era. You can play on without limit.', go: 'dashboard' }); news('home', `A golden age for ${c.name}`, 'Every national ambition has been met.', [c.id]); }
}
export { rand, chance, relation, milScore, makeProtectorate };
