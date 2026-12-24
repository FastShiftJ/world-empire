/** Plays two campaigns and checks that every title, message, effect and ledger line has a German text. */
import { T, missing } from '../src/i18n/index.js';
import { createWorld } from '../src/core/world.js';
import { nextRound, openGame } from '../src/sim/turn.js';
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
    nextRound(W);
    show(W.news.map((x) => [x.t, x.d]), W.alerts.map((x) => [x.t, x.d]), W.ledger.map((x) => x.label), W.wars.map((w) => w.name));
  }
}
for (const [en, de] of [['United States masses troops near Netherlands', 'Die USA ziehen Truppen nahe den Niederlanden zusammen'], ['$4.66tn', '4,66\u00a0Bio.\u00a0$'], ['Growth −0.50pt for 2 years', 'Wachstum −0,50\u00a0Pkt., 2 Jahre lang'], ['Declare war on Iraq?', 'Dem Irak den Krieg erklären?']]) if (T(en) !== de) missing.add(`${en} → ${T(en)}, expected ${de}`);
console.log(`${texts} texts shown in play, ${missing.size} untranslated`);
for (const s of missing) console.log('  ', s);
process.exit(missing.size ? 1 : 0);
