/** World Power Index, rankings and national ambitions. */
import { alive, alliesOf, relation, treatiesOf } from './relations.js';
import { milScore } from './military.js';
import { gdppc, infraIdx, unemployment } from './economy.js';
import { debtPct } from '../core/ledger.js';
import { clamp, sum, num, money } from '../core/util.js';
import { enIndependence } from './energy.js';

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
const AMB = {
  rank: { t: (o) => `Reach rank ${o.goal} in the World Power Index`, v: (W, c) => rankOf(W, c.id), less: true, f: (v) => `#${v}` },
  gdp: { t: (o) => `Grow real GDP to ${money(o.goal)} in start-year dollars`, v: (W, c) => c.gdp / W.priceIdx, f: money },
  unemp: { t: (o) => `Bring unemployment down to ${num(o.goal)}%`, v: (W, c) => unemployment(c), less: true, f: (v) => `${num(v)}%` },
  debt: { t: (o) => `Reduce public debt to ${num(o.goal, 0)}% of GDP`, v: (W, c) => debtPct(W, c), less: true, f: (v) => `${num(v, 0)}%` },
  clean: { t: (o) => `Generate ${num(o.goal, 0)}% of power without fossil fuels`, v: (W, c) => c.en.clean, f: (v) => `${num(v, 0)}%` },
  allies: { t: (o) => `Hold ${o.goal} trade, military or alliance treaties`, v: (W, c) => treatiesOf(W, c.id).filter((t) => ['trade', 'military', 'alliance'].includes(t.type)).length, f: (v) => String(v) },
  infra: { t: (o) => `Raise the infrastructure index to ${num(o.goal, 0)}`, v: (W, c) => infraIdx(c), f: (v) => num(v, 0) },
  approval: { t: (o) => `Win the approval of ${o.goal}% of citizens`, v: (W, c) => c.approval, f: (v) => `${num(v, 0)}%` },
};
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
  const d = AMB[o.k], v = d.v(W, W.c[W.player]);
  const reached = d.less ? v <= o.goal : v >= o.goal;
  const span = o.goal - o.start || 1;
  return { text: d.t(o), now: d.f(v), goal: d.f(o.goal), reached, prog: reached || o.done ? 1 : clamp((v - o.start) / span, 0, 1) };
}
export function checkObjectives(W) {
  const got = [];
  for (const o of W.objectives) if (!o.done && W.round > 4 && objectiveState(W, o).reached) { o.done = W.round; got.push(o); }
  return got;
}
export const totalScore = (W) => Math.round(powerIndex(W, W.player) * 10 + W.objectives.filter((o) => o.done).length * 100 + W.stats.treaties * 5 + W.stats.warsWon * 40 - W.stats.warsLost * 60);
export { enIndependence, gdppc, relation, sum };
