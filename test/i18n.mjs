/** Plays two campaigns and checks that every title, message, effect and ledger line has a German text. */
import { T, missing } from '../src/i18n/index.js';
import { createWorld } from '../src/core/world.js';
import { nextRound, openGame } from '../src/sim/turn.js';
import { setResearch, stateOf, describeTech, pointsView, TECHS } from '../src/sim/research.js';
import { SCENARIOS, createScenario, createWeekly, weeklySetup } from '../src/sim/scenario.js';
import { objectiveState } from '../src/sim/score.js';
import { describePerks } from '../src/sim/perks.js';
import { DOCTRINES } from '../src/data/research.js';
import { viewEvent, resolveEvent } from '../src/sim/events.js';
let texts = 0;
const show = (...l) => { for (const s of l.flat(3)) if (typeof s === 'string' && s) { texts++; T(s); } };
for (const player of ['DEU', 'IND']) {
  const W = createWorld({ player, name: '', gov: '', difficulty: 'normal', startYear: 2025, speed: 'manual', seed: 42 });
  openGame(W);
  for (let r = 0; r < 60 && !W.over; r++) {
    for (const e of [...W.events]) {
      const v = viewEvent(W, e);
      show(v.title, v.text, v.options.map((o) => [o.t, o.d, o.label, o.text, o.impact.map((x) => x.t)]));
      resolveEvent(W, e.uid, r % v.options.length, { sign: () => ({}), joinWar: () => ({}) });
    }
    if (!W.research.cur) { const k = Object.keys(TECHS).find((x) => stateOf(W, x) === 'open'); if (k) show(setResearch(W, k).msg); }
    nextRound(W);
    show(pointsView(W).rows.map((x) => x[0]));
    show(W.news.map((x) => [x.t, x.d]), W.alerts.map((x) => [x.t, x.d]), W.ledger.map((x) => x.label), W.wars.map((w) => w.name));
  }
}
{
  const goals = (W) => show(W.objectives.map((o) => { const s = objectiveState(W, o); return [s.text, `now ${s.now}`]; }));
  for (const k of Object.keys(SCENARIOS)) goals(createScenario(k));
  for (let i = 1; i < 14; i++) goals(createWeekly({ key: `2027-W${String(i).padStart(2, '0')}` }));
  const W = createWorld({ player: 'DEU', name: '', gov: '', difficulty: 'normal', startYear: 2025, speed: 'manual', seed: 1 });
  show(Object.keys(TECHS).map((k) => describeTech(W, k).map((x) => x.t)), Object.values(DOCTRINES).map((d) => describePerks(d.perk).map((x) => x.t)));
}
for (const [en, de] of [['Relations of at least 45 with United States and China', 'Beziehungen von mindestens 45 zu den USA und China'], ['3 more until the next reward: Doctrine “Research nation”.', 'Noch 3 bis zur nächsten Belohnung: Doktrin „Forschungsnation“.'], ['United States masses troops near Netherlands', 'Die USA ziehen Truppen nahe den Niederlanden zusammen'], ['$4.66tn', '4,66\u00a0Bio.\u00a0$'], ['Growth −0.50pt for 2 years', 'Wachstum −0,50\u00a0Pkt., 2 Jahre lang'], ['Declare war on Iraq?', 'Dem Irak den Krieg erklären?']]) if (T(en) !== de) missing.add(`${en} → ${T(en)}, expected ${de}`);
console.log(`${texts} texts shown in play, ${missing.size} untranslated`);
for (const s of missing) console.log('  ', s);
process.exit(missing.size ? 1 : 0);
