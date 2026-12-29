/** Scenarios and the weekly challenge: set-up, goals, the final verdict and the score. */
import { SCENARIOS, RULES, WEEKLY } from '../data/scenarios.js';
import { createWorld } from '../core/world.js';
import { makeGoal, objectiveState, makeObjectives, allReached } from './score.js';
import { refreshPerks, envoyMax } from './perks.js';
import { applyFx } from './effects.js';
import { milScore } from './military.js';
import { clamp, sum } from '../core/util.js';

const hash = (s) => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
/** ISO week, for example 2026-W53. Everyone gets the same challenge in the same week. */
export function weekKey(d = new Date()) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  const y = t.getUTCFullYear();
  return `${y}-W${String(Math.ceil(((t - Date.UTC(y, 0, 1)) / 864e5 + 1) / 7)).padStart(2, '0')}`;
}
/** Days until the next challenge begins on Monday. */
export const daysLeft = (d = new Date()) => 8 - (d.getDay() || 7);
export function weeklySetup(key = weekKey()) {
  let h = hash(`world-empire ${key}`);
  const next = (n) => { h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0; h = (h ^ (h >>> 13)) >>> 0; return h % n; };
  const take = (l) => l.splice(next(l.length), 1)[0];
  const country = WEEKLY.countries[next(WEEKLY.countries.length)];
  const good = Object.keys(RULES).filter((k) => RULES[k].good), bad = Object.keys(RULES).filter((k) => !RULES[k].good);
  const rules = [take(good), take(bad)]; if (next(3) === 0) rules.push(take(bad));
  const pool = WEEKLY.goals.map((g) => [...g]);
  return { key, country, rules, goals: [take(pool), take(pool), take(pool)], limit: WEEKLY.limit, seed: h % 2147483647 };
}
function begin(W, scn, goals, start) {
  W.scn = scn;
  for (const k of scn.rules || []) if (RULES[k].fuel) W.fuelIdx = RULES[k].fuel;
  if (start) applyFx(W, W.c[W.player], start, { label: 'Starting position' });
  refreshPerks(W);
  W.envoys = envoyMax(W);
  W.openTreasury = W.c[W.player].treasury; W.ledger = [];
  W.objectives = goals.map((g) => makeGoal(W, g));
  W.prevPower = milScore(W.c[W.player]);
  return W;
}
export function createScenario(key, o = {}) {
  const s = SCENARIOS[key];
  const W = createWorld({ player: s.country, name: '', gov: '', difficulty: s.difficulty, startYear: s.year, speed: o.speed || 'manual', seed: o.seed });
  return begin(W, { kind: 'scenario', key, limit: s.limit, rules: [], end: null }, s.goals, s.start);
}
export function createWeekly(o = {}) {
  const w = weeklySetup(o.key);
  const W = createWorld({ player: w.country, name: '', gov: '', difficulty: 'normal', startYear: 2025, speed: o.speed || 'manual', seed: w.seed });
  return begin(W, { kind: 'weekly', key: w.key, limit: w.limit, rules: w.rules, end: null }, w.goals);
}
export const roundsToGo = (W) => (W.scn && !W.scn.end ? Math.max(0, W.scn.limit - (W.round - 1)) : 0);
/** Points: up to 1000 for each goal, a bonus for time left over and for a satisfied country. */
export function scenarioScore(W) {
  const goals = W.objectives.map((o) => objectiveState(W, o));
  const spare = goals.every((g) => g.reached) ? roundsToGo(W) : 0;
  return Math.round(sum(goals, (g) => (g.reached ? 1000 : 700 * clamp(g.prog, 0, 1))) + spare * 60 + W.c[W.player].approval * 5);
}
/** Called after every round. The campaign is decided when all goals hold at the same time or when time is up. */
export function checkScenario(W) {
  const s = W.scn;
  if (!s || s.end) return null;
  const lost = !!W.over, all = !lost && W.round - 1 >= s.limit / 2 && allReached(W); // no lucky win in the first half
  if (!lost && !all && W.round - 1 < s.limit) return null;
  const goals = W.objectives.map((o) => ({ ...objectiveState(W, o) }));
  const stars = lost ? 0 : goals.filter((g) => g.reached).length;
  s.end = { r: W.round, stars, score: lost ? 0 : scenarioScore(W), lost, early: all && W.round - 1 < s.limit, goals: goals.map((g) => ({ text: g.text, now: g.now, reached: g.reached })) };
  if (!lost) W.objectives = makeObjectives(W); // the campaign may go on freely with ordinary ambitions
  return s.end;
}
export { SCENARIOS, RULES };
