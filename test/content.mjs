/** Checks the data of research, scenarios, challenge and achievements, and plays each scenario to its verdict. */
import { TECHS, FIELDS, PERKS, DOCTRINES } from '../src/data/research.js';
import { PROJECTS } from '../src/data/projects.js';
import { SCENARIOS, RULES, createScenario, createWeekly, weeklySetup, weekKey } from '../src/sim/scenario.js';
import { ACHIEVEMENTS, REWARDS, GROUPS } from '../src/data/achievements.js';
import { AMB } from '../src/sim/score.js';
import { setResearch, stateOf } from '../src/sim/research.js';
import { nextRound, openGame } from '../src/sim/turn.js';
import { checkAchievements, recordTrial, profile } from '../src/core/profile.js';
import { decode, encode, strip } from '../src/core/save.js';
let bad = 0; const is = (ok, t) => { if (!ok) { bad++; console.log(`FAILED ${t}`); } };
console.error = (...a) => is(false, a.join(' '));
const perks = (p, t) => { for (const k of Object.keys(p || {})) is(PERKS[k], `${t}: unknown effect ${k}`); };
for (const [k, t] of Object.entries(TECHS)) { is(FIELDS[t.f] && t.l > 0 && t.l < 5, `tech ${k}`); perks(t.perk, k); if (t.alt) is(TECHS[t.alt]?.alt === k, `${k}: alternative is one-sided`); for (const p of t.opens || []) is(PROJECTS[p]?.tech === k, `${k} opens ${p}`); is(t.perk || t.fx || t.opens, `${k} does nothing`); }
for (const f of Object.keys(FIELDS)) for (const l of [1, 2, 3, 4]) is(Object.values(TECHS).filter((t) => t.f === f && t.l === l).length === (l === 3 ? 2 : 1), `${f} level ${l}`);
for (const [k, d] of Object.entries(DOCTRINES)) perks(d.perk, k);
for (const [k, r] of Object.entries(RULES)) perks(r.perk, k);
for (const [k, a] of Object.entries(ACHIEVEMENTS)) is(GROUPS[a.g] && a.goal > 0 && a.v, `achievement ${k}`);
is(REWARDS.at(-1).need < Object.keys(ACHIEVEMENTS).length, 'last reward is out of reach');
is(weekKey(new Date(2026, 11, 29)) === '2026-W53' && weekKey(new Date(2027, 0, 4)) === '2027-W01' && weekKey(new Date(2027, 0, 3)) === '2026-W53', 'week numbers');
for (const [k, s] of Object.entries(SCENARIOS)) {
  const W = createScenario(k, { seed: 5 }); openGame(W);
  is(W.objectives.map((o) => o.goal).join() === s.show.join(), `${k}: the menu shows ${s.show}, the goals are ${W.objectives.map((o) => o.goal)}`);
  is(s.goals.every((g) => AMB[g[0]]), `${k}: goal kind`);
  while (!W.scn.end && !W.over && W.round < 60) nextRound(W);
  is(W.scn.end && W.scn.end.goals.length === 3 && W.scn.end.r <= s.limit + 1, `${k}: no verdict`);
  recordTrial(W); checkAchievements(W);
  is(strip(await decode(await encode(W))) === strip(W), `${k}: saving changes the game`);
  if (!W.over) { nextRound(W); is(W.objectives.length && !W.objectives[0].hold, `${k}: no free play afterwards`); }
}
is(Object.keys(profile().scn).length > 0 && profile().ach.first, 'profile is empty');
const seen = new Set();
for (let i = 1; i <= 52; i++) { const key = `2027-W${String(i).padStart(2, '0')}`, w = weeklySetup(key); seen.add(w.country); is(JSON.stringify(w) === JSON.stringify(weeklySetup(key)) && new Set(w.rules).size === w.rules.length && new Set(w.goals.map((g) => g[0])).size === 3, key); if (i % 7 === 0) { const A = createWeekly({ key }), B = createWeekly({ key }); openGame(A); openGame(B); for (let r = 0; r < 4; r++) { nextRound(A); nextRound(B); } B.id = A.id; is(strip(A) === strip(B), `${key}: two players get different worlds`); } }
is(seen.size > 20, 'few countries in the challenge');
{ // the two directions on level 3 exclude each other
  const W = createScenario('race', { seed: 1 }); openGame(W); W.research.done = { automation: 1, modular: 1, materials: 1 };
  is(stateOf(W, 'circular') === 'closed' && !setResearch(W, 'circular').ok && stateOf(W, 'autonomous') === 'open', 'exclusive directions');
}
console.log(bad ? `FAILED: ${bad} problems` : 'Research, scenarios, challenge and achievements are consistent.'); process.exit(bad ? 1 : 0);
