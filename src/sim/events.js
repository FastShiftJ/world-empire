/** Chooses, renders and resolves events. */
import { EVENTS } from '../data/events.js';
import { DIFFICULTIES } from '../data/governments.js';
import { pickWeighted, chance, rand, clamp, num, money } from '../core/util.js';
import { applyFx, describeFx } from './effects.js';
import { shiftRel, touchDiplomacy, treatyBetween, sanctions, relation } from './relations.js';
import { sign, imposeSanctions, evaluate, TREATIES, proposalBlock } from './diplomacy.js';
import { makeDeal, SECTORS } from './projects.js';
import { post } from '../core/ledger.js';

export function pushEvent(W, key, subj, extra = {}) {
  const e = EVENTS[key];
  const ev = { uid: W.uid++, key, subj: subj || null, subj2: extra.foe || extra.subj2 || null, data: extra, r: W.round, due: W.round + (e.trig ? 0 : key === 'invest' ? 1 : 0) };
  if (W.events.some((x) => x.key === key && x.subj === ev.subj)) return null;
  W.events.push(ev);
  W.cool[key] = W.round + (e.cool || 0);
  return ev;
}
/** Draws one to three situations that fit the country's present condition. */
export function drawEvents(W) {
  const c = W.c[W.player];
  const n = 1 + (chance(W, 0.42 * DIFFICULTIES[W.difficulty].events) ? 1 : 0) + (chance(W, 0.12 * DIFFICULTIES[W.difficulty].events) ? 1 : 0);
  for (let i = 0; i < n; i++) {
    for (let tries = 0; tries < 6; tries++) {
      const keys = Object.keys(EVENTS).filter((k) => !EVENTS[k].trig && (W.cool[k] || 0) <= W.round && !W.events.some((e) => e.key === k));
      const key = pickWeighted(W, keys, (k) => EVENTS[k].w?.(W, c) || 0);
      if (!key) break;
      const e = EVENTS[key];
      const subj = e.subj ? e.subj(W, c) : null;
      if (e.subj && !subj) { W.cool[key] = W.round + 2; continue; }
      const subj2 = e.subj2 ? e.subj2(W, c, subj) : null;
      if (key === 'mediate' && !subj2) continue;
      if (key === 'sanctionask' && (!subj2 || sanctions(W, c.id, subj2))) { W.cool[key] = W.round + 2; continue; }
      const extra = { subj2 };
      if (e.deal) extra.deal = makeDeal(W, c, subj, 4 + rand(W) * 12, rand(W));
      pushEvent(W, key, subj, extra);
      break;
    }
  }
}
const fill = (W, ev, s) => s.replaceAll('{S}', W.c[ev.subj]?.name ?? 'another country').replaceAll('{S2}', W.c[ev.subj2]?.name ?? 'its rival').replaceAll('{N}', W.c[W.player].name).replaceAll('{APP}', num(W.c[W.player].approval, 0)).replaceAll('{STAB}', num(W.c[W.player].stability, 0));

/** Everything the interface needs to show a decision, computed from live state. */
export function viewEvent(W, ev) {
  const e = EVENTS[ev.key], c = W.c[W.player];
  let text = fill(W, ev, e.d), title = fill(W, ev, e.t);
  if (ev.key === 'proposal') {
    const t = TREATIES[ev.data.type], S = W.c[ev.subj].name;
    title = `${S} proposes a ${t.name.toLowerCase()}`;
    text = `${ev.data.reason || ''} ${t.text}`;
    if (ev.data.type === 'energy') text = `${S} offers ${num(ev.data.terms.twh, 1)} TWh a year at $${ev.data.terms.price} per MWh for five years (${money((ev.data.terms.twh * ev.data.terms.price) / 1000)} a year). Your current power price is $${num(c.en.price, 0)}.`;
  }
  if (ev.key === 'invest') { const d = ev.data.deal; text = `A consortium would invest ${money(d.amount)} of private money in a ${SECTORS[d.sector].name.toLowerCase()} and create about ${num(d.jobs * 1000, d.jobs < 0.01 ? 1 : 0)}k jobs once it opens. The money goes into the project, not into the treasury.`; }
  const ctx = { subj: ev.subj, subj2: ev.subj2 };
  const options = e.o.map(([label, desc, fx, special], i) => ({ i, label: fill(W, ev, label), desc: fill(W, ev, desc), special, def: i === e.def, impact: describeFx(W, c, fx, ctx).map((x) => ({ ...x, t: fill(W, ev, x.t) })) }));
  if (ev.key === 'proposal' && !['energy', 'loan'].includes(ev.data.type)) {
    const extra = { trade: [['eco', 1, 'Trade with them grows by about half'], ['fin', 0, 'Slightly lower customs per unit']], military: [['sec', 1, 'Readiness and intelligence rise yearly'], ['dip', -1, 'Their rivals take note']], alliance: [['sec', 1, 'They must defend you'], ['sec', -1, 'You must defend them'], ['dip', -1, 'Their rivals become colder']], science: [['dev', 1, 'More research points every quarter'], ['sec', -1, 'They learn from you as well']], nap: [['sec', 1, 'No war between you for six years'], ['sec', -1, 'You give up the option as well']], union: [['eco', 1, 'Common market'], ['dev', 1, 'Lasting trade gains']] }[ev.data.type];
    options[0].impact.push(...extra.map(([cat, s, t]) => ({ cat, s, t })));
  }
  if (ev.key === 'proposal' && ev.data.type === 'energy') options[0].impact.push({ cat: 'fin', s: -1, t: 'Yearly payment for five years' }, { cat: 'dev', s: 1, t: 'Fewer shortages' }, { cat: 'sec', s: -1, t: 'Some dependence on a foreign supplier' });
  return { ev, cat: e.cat, title, text, options, def: e.def };
}

/** Handlers for consequences that go beyond numbers. `fx.note` lines on the card describe them. */
export const SPECIAL = {
  mediate(W, ev) { const w = W.wars.find((x) => x.def[0] === ev.subj || x.att[0] === ev.subj); if (w) { w.exA = clamp(w.exA + 16); w.exD = clamp(w.exD + 16); } },
  joinSanctions(W, ev, api) { if (ev.subj2 && !sanctions(W, W.player, ev.subj2)) imposeSanctions(W, W.player, ev.subj2, api.news); },
  fuelUp(W) { W.fuelIdx = Math.min(2.4, W.fuelIdx * 1.33); },
  acceptProposal(W, ev, api) {
    const { type, terms } = ev.data;
    if (proposalBlock(W, ev.subj, W.player, type)) return 'The agreement is no longer possible.';
    sign(W, ev.subj, W.player, type, terms, api.news); W.stats.treaties += 1;
    return null;
  },
  lend(W, ev) {
    const c = W.c[W.player], amount = Math.min(c.gdp * 0.004, W.c[ev.subj].gdp * 0.04);
    sign(W, ev.subj, W.player, 'loan', { amount, rate: 4.5, years: 8 });
    return `${money(amount)} lent to ${W.c[ev.subj].name}.`;
  },
  fund(W) {
    const c = W.c[W.player], amount = c.gdp * 0.06;
    post(W, c, 'debt', 'Loan received – International Stability Fund', amount);
    W.loans.push({ uid: W.uid++, from: 'FUND', to: c.id, amount, left: amount, rate: 3.5, pay: amount / 40, q: 40, start: W.round });
    for (const k of ['welfare', 'admin', 'housing']) c.bud[k] *= 0.9;
    c.noCredit = 0;
  },
  default(W) { const c = W.c[W.player]; c.bonds *= 0.6; c.defaultQ = 12; c.noCredit = 0; },
  appease(W, ev) { W.casus = W.casus.filter((x) => !(x.a === ev.subj && x.d === W.player)); if (!treatyBetween(W, ev.subj, W.player, 'nap')) W.treaties.push({ uid: W.uid++, type: 'nap', a: ev.subj, b: W.player, start: W.round, end: W.round + 16 }); touchDiplomacy(W); },
  mobilise(W) { W.c[W.player].mob = Math.max(W.c[W.player].mob, 1); },
  holdline(W, ev) { const w = W.wars.find((x) => x.uid === ev.data.war); if (w) w.stance[W.player] = 'defensive'; },
  joinwar(W, ev, api) {
    const w = W.wars.find((x) => x.uid === ev.data.war);
    if (!w) return 'The war ended before your forces deployed.';
    w.def.push(W.player); w.stance[W.player] = 'balanced'; touchDiplomacy(W);
    api.news('war', `${W.c[W.player].name} enters the ${w.name}`, `It honours its alliance with ${W.c[ev.subj].name}.`, [W.player, w.att[0]]);
    return null;
  },
  armally(W, ev) { for (const b of ['army', 'air']) { const m = W.c[ev.subj].mil[b]; m.e = clamp(m.e + 5); } },
};

export function resolveEvent(W, uid, i, api, auto = false) {
  const idx = W.events.findIndex((e) => e.uid === uid);
  if (idx < 0) return null;
  const ev = W.events[idx], e = EVENTS[ev.key], v = viewEvent(W, ev), opt = e.o[i], c = W.c[W.player];
  W.events.splice(idx, 1);
  applyFx(W, c, opt[2], { label: v.title, subj: ev.subj, subj2: ev.subj2 });
  let msg = null;
  if (opt[3] && SPECIAL[opt[3]]) msg = SPECIAL[opt[3]](W, ev, api) || null;
  if (auto) c.approval = clamp(c.approval - 0.5);
  if (!auto) W.stats.decisions += 1;
  const rec = { r: W.round, cat: v.cat, title: v.title, choice: v.options[i].label, auto, impact: v.options[i].impact.slice(0, 8).map((x) => [x.cat, x.s, x.t]) };
  W.decisions.unshift(rec);
  if (W.decisions.length > 160) W.decisions.pop();
  return { rec, msg };
}
/** Delayed consequences set up by earlier decisions. */
export function runQueue(W, api) {
  const due = W.queue.filter((q) => q.at <= W.round);
  W.queue = W.queue.filter((q) => q.at > W.round);
  for (const q of due) {
    if (!chance(W, q.p)) continue;
    if (q.key) { pushEvent(W, q.key, q.subj); continue; }
    const c = W.c[q.c];
    applyFx(W, c, q.fx, { label: `Consequence: ${q.label}`, subj: q.subj, subj2: q.subj2 });
    const imp = describeFx(W, c, q.fx, { subj: q.subj, subj2: q.subj2 });
    W.alerts.push({ lvl: imp.reduce((s, x) => s + x.s, 0) < 0 ? 'bad' : 'good', t: q.news || `Follow-up: ${q.label}`, d: imp.map((x) => x.t).join(' · '), go: 'reports' });
    if (q.news) api.news('home', q.news, 'A consequence of an earlier decision.', [q.c]);
  }
}
export { shiftRel, evaluate, relation };
