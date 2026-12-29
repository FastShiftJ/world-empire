/** World Power Index, rankings and national ambitions. */
import { alive, alliesOf, relation, treatiesOf, warsOf } from './relations.js';
import { milScore } from './military.js';
import { gdppc, infraIdx, unemployment } from './economy.js';
import { debtPct } from '../core/ledger.js';
import { clamp, sum, num, money, pct } from '../core/util.js';
import { enIndependence } from './energy.js';
import { DEF } from '../core/geo.js';

export function powerIndex(W, id) {
  const c = W.c[id];
  const eco = Math.sqrt(c.gdp / W.priceIdx) * 0.36;
  const mil = Math.sqrt(milScore(c)) * 0.8;
  const dip = Math.min(14, alliesOf(W, id).length * 0.35 + treatiesOf(W, id).filter((t) => t.type === 'trade').length * 0.6);
  const soc = (c.approval * 0.05 + c.stability * 0.06 + c.edu * 0.05 + c.tech * 0.07) * clamp(Math.log10(c.pop + 1) / 1.5, 0.3, 1.2);
  return eco + mil + dip + soc;
}
let cache = { W: null, key: '', list: [] };
export function ranking(W) {
  const key = `${W.id}:${W.round}:${W.dipRev}`;
  if (cache.W !== W || cache.key !== key) cache = { W, key, list: alive(W).map((id) => ({ id, v: powerIndex(W, id) })).sort((a, b) => b.v - a.v) };
  return cache.list;
}
export const rankOf = (W, id) => ranking(W).findIndex((x) => x.id === id) + 1;
export const rankBy = (W, id, f) => { const v = f(W.c[id]); return alive(W).filter((x) => f(W.c[x]) > v).length + 1; };

/** Measurable ambitions tailored to the country chosen. */
export const AMB = {
  rank: { t: (o) => `Reach rank ${o.goal} in the World Power Index`, v: (W, c) => rankOf(W, c.id), less: true, f: (v) => `#${v}` },
  gdp: { t: (o) => `Grow real GDP to ${money(o.goal)} in start-year dollars`, v: (W, c) => c.gdp / W.priceIdx, f: money },
  unemp: { t: (o) => `Bring unemployment down to ${num(o.goal)}%`, v: (W, c) => unemployment(c), less: true, f: (v) => `${num(v)}%` },
  debt: { t: (o) => `Reduce public debt to ${num(o.goal, 0)}% of GDP`, v: (W, c) => debtPct(W, c), less: true, f: (v) => `${num(v, 0)}%` },
  clean: { t: (o) => `Generate ${num(o.goal, 0)}% of power without fossil fuels`, v: (W, c) => c.en.clean, f: (v) => `${num(v, 0)}%` },
  allies: { t: (o) => `Hold ${o.goal} trade, research, military or alliance treaties`, v: (W, c) => treatiesOf(W, c.id).filter((t) => ['trade', 'military', 'alliance', 'science'].includes(t.type)).length, f: (v) => String(v) },
  infra: { t: (o) => `Raise the infrastructure index to ${num(o.goal, 0)}`, v: (W, c) => infraIdx(c), f: (v) => num(v, 0) },
  approval: { t: (o) => `Win the approval of ${o.goal}% of citizens`, v: (W, c) => c.approval, f: (v) => `${num(v, 0)}%` },
  // Goals used by scenarios and the weekly challenge
  partners: { t: (o) => `Have agreements with ${o.goal} different countries`, v: (W, c) => new Set(treatiesOf(W, c.id).filter((t) => t.type !== 'sanction').map((t) => (t.a === c.id ? t.b : t.a))).size, f: (v) => String(v) },
  friends: { t: (o) => `Relations of at least ${o.goal} with ${o.who.map((x) => DEF[x].name).join(' and ')}`, v: (W, c, o) => Math.min(...o.who.map((x) => relation(W, c.id, x))), f: (v) => num(v, 0, true) },
  price: { t: (o) => `Keep the power price at or below ${o.goal}% of its starting level`, v: (W, c) => (c.en.price / c.base.enPrice / W.priceIdx) * 100, less: true, f: (v) => `${num(v, 0)}%` },
  realgdp: { t: (o) => `Grow the economy by ${num(o.goal, 0)}% in real terms`, v: (W, c) => (c.gdp / W.priceIdx / c.base.gdp0 - 1) * 100, f: (v) => pct(v, 1, true) },
  jobs: { t: (o) => `Create jobs: ${num(o.goal, 0)}% more people in work`, v: (W, c, o) => (c.jobs / o.ref - 1) * 100, ref: (W, c) => c.jobs, f: (v) => pct(v, 1, true) },
  balance: { t: (o) => (o.goal >= 0 ? 'Balance the budget' : `Bring the budget deficit down to ${num(-o.goal, 0)}% of GDP`), v: (W, c) => c.balancePct, f: (v) => `${pct(v, 1, true)} of GDP` },
  techs: { t: (o) => `Complete ${o.goal} research projects`, v: (W) => Object.keys(W.research?.done || {}).length, f: (v) => String(v) },
  firsts: { t: (o) => `Be the first country in the world with ${o.goal} discoveries`, v: (W) => W.stats.firsts || 0, f: (v) => String(v) },
  debtcap: { t: (o) => `Let public debt rise by no more than ${o.goal} points`, v: (W, c) => debtPct(W, c) - c.base.debt, less: true, f: (v) => `${num(v, 0, true)} pt` },
  strength: { t: (o) => `Raise military strength by ${o.goal}%`, v: (W, c, o) => (milScore(c) / o.ref - 1) * 100, ref: (W, c) => milScore(c), f: (v) => pct(v, 0, true) },
  peace: { t: () => 'Be at peace at the end', v: (W, c) => warsOf(W, c.id).length, less: true, f: (v) => (v ? 'at war' : 'at peace') },
  stability: { t: (o) => `Raise stability to ${num(o.goal, 0)}`, v: (W, c) => c.stability, f: (v) => num(v, 0) },
};
/** Turns [kind, target, options] from data/scenarios.js into a goal for this country. */
export function makeGoal(W, [k, target, opt = {}]) {
  const c = W.c[W.player], d = AMB[k], o = { k, goal: target, done: 0, hold: true };
  if (opt.who) o.who = opt.who;
  if (d.ref) o.ref = d.ref(W, c);
  const now = d.v(W, c, o);
  if (k === 'realgdp' && !target) o.goal = Math.round((((1 + Math.max(1.5, c.base.trend + 1.1) / 100) ** (W.scn.limit / 4)) - 1) * 100);
  if (opt.rel) o.goal = Math.min(opt.max ?? 1e9, Math.round(now + target));
  if (opt.mul) o.goal = +(now * target).toFixed(1);
  if (opt.max && o.goal <= now) o.goal = Math.round(now); // already excellent: hold the level
  o.start = now;
  return o;
}
export function makeObjectives(W) {
  const c = W.c[W.player], r = rankOf(W, c.id), o = [];
  o.push({ k: 'gdp', goal: +(c.gdp * (1 + Math.max(1.6, c.base.trend + 0.7) / 100) ** 10).toPrecision(3) });
  o.push({ k: 'rank', goal: Math.max(1, r > 20 ? r - 10 : r > 5 ? r - 4 : r - 1) });
  o.push(debtPct(W, c) > 65 ? { k: 'debt', goal: Math.round(debtPct(W, c) * 0.8) } : { k: 'infra', goal: Math.round(infraIdx(c) + 10) });
  o.push(unemployment(c) > 6 ? { k: 'unemp', goal: +(unemployment(c) * 0.7).toFixed(1) } : { k: 'approval', goal: Math.min(75, Math.round(c.approval + 12)) });
  o.push(c.en.clean < 70 ? { k: 'clean', goal: Math.min(90, Math.round(c.en.clean + 20)) } : { k: 'allies', goal: 6 + treatiesOf(W, c.id).length });
  return o.map((x) => ({ ...x, start: AMB[x.k].v(W, c), done: 0 }));
}
export function objectiveState(W, o) {
  const d = AMB[o.k], v = d.v(W, W.c[W.player], o);
  const reached = d.less ? v <= o.goal + 1e-9 : v >= o.goal - 1e-9;
  const span = o.goal - o.start || 1;
  return { text: d.t(o), now: d.f(v), goal: d.f(o.goal), reached, prog: reached || o.done ? 1 : (d.less ? o.start <= o.goal : o.start >= o.goal) ? 0.5 : clamp((v - o.start) / span, 0, 1) };
}
export function checkObjectives(W) {
  const got = [];
  if (W.scn && !W.scn.end) { // campaign goals must hold at the end, so they can also be lost again
    for (const o of W.objectives) { const now = objectiveState(W, o).reached && W.round > 2; if (now && !o.done) got.push(o); o.done = now ? o.done || W.round : 0; }
    return got;
  }
  for (const o of W.objectives) if (!o.done && W.round > 4 && objectiveState(W, o).reached) { o.done = W.round; got.push(o); }
  return got;
}
export const allReached = (W) => W.objectives.every((o) => objectiveState(W, o).reached);
export const totalScore = (W) => Math.round(powerIndex(W, W.player) * 10 + Object.keys(W.research?.done || {}).length * 8 + (W.stats.firsts || 0) * 15 + W.objectives.filter((o) => o.done).length * 100 + W.stats.treaties * 5 + W.stats.warsWon * 40 - W.stats.warsLost * 60);
export { enIndependence, gdppc, relation, sum };
