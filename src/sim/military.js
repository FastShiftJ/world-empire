/** Armed forces, intelligence and the quarterly war simulation. */
import { GOVERNMENTS, DEMOCRACIES, DIFFICULTIES } from '../data/governments.js';
import { clamp, approach, sum, range, rand, money, people } from '../core/util.js';
import { post } from '../core/ledger.js';
import { borders, dist, LANDLOCKED, DEF } from '../core/geo.js';
import { addMod, milNeed, warCost } from './economy.js';
import { perkMul } from './perks.js';
import { relation, shiftRel, remember, alliesOf, alive, warsOf, touchDiplomacy, treatyBetween, sharedOrg, isAlly } from './relations.js';

export const BRANCHES = { army: 'Army', navy: 'Navy', air: 'Air force' };
export const branchPower = (b) => (b.p ** 0.8) * (b.e / 50) ** 2.1 * (0.5 + b.t / 100);
export function power(c) {
  const a = branchPower(c.mil.army), n = branchPower(c.mil.navy) * 1.5, r = branchPower(c.mil.air) * 1.9;
  return { army: a, navy: n, air: r, total: (a + n + r) * (0.92 + c.mil.intel * 0.0016) };
}
export const milScore = (c) => power(c).total;

/** Peacetime development: funding above need modernises, below need erodes readiness and then equipment. */
export function stepMilitary(W, c) {
  const need = milNeed(W, c);
  const ratio = clamp(c.bud.defence / (need || 0.1), 0.2, 2.5);
  c.mil.ratio = ratio;
  const inWar = warsOf(W, c.id).length > 0;
  const w = c.mil.alloc;
  for (const k of Object.keys(BRANCHES)) {
    const b = c.mil[k];
    if (b.p <= 0) continue;
    const share = w[k] / (c.base.alloc[k] || 1);
    const r = ratio * share;
    if (!inWar) b.t = clamp(approach(b.t, clamp(c.base.mil[k].t + (r - 1) * 55 + c.mob * 6, 8, 95), 0.12), 5, 100);
    b.e = clamp(b.e + (r > 1 ? (r - 1) * 1.1 : (r - 1) * 1.6) - Math.max(0, b.e - 85) * 0.01, 5, 100);
    const goal = c.base.mil[k].p * (1 + c.mob * 0.45) * (c.recruit || 1);
    b.p = Math.max(0, approach(b.p, goal, goal > b.p ? 0.14 : 0.1));
  }
  const sec = c.bud.security / (c.base.bud.security || 0.1);
  c.mil.intel = clamp(c.mil.intel + (sec - 1) * 0.5 - 0.02);
  c.mil.def = clamp(c.mil.def - 0.05);
}

/* ---------- declaring war ---------- */
export const WAR_GOALS = {
  reparations: { name: 'Reparations', need: 45, text: 'Payments worth up to 10% of the loser’s GDP over five years.' },
  disarm: { name: 'Demilitarisation', need: 60, text: 'The loser’s forces are cut by 60% and it may not rearm for years.' },
  protectorate: { name: 'Protectorate', need: 85, text: 'The loser keeps its territory but follows your foreign policy and joins your defence system.' },
  annex: { name: 'Annexation', need: 100, text: 'Full occupation. Triggers worldwide condemnation, unrest and years of reconstruction cost.' },
};
/** What stands between a leader and an offensive war. */
export function warChecks(W, a, d) {
  const A = W.c[a], D = W.c[d];
  const out = [];
  const just = W.casus.find((x) => x.a === a && x.d === d);
  if (isAlly(W, a, d)) out.push({ block: true, t: `${D.name} is your ally. Leave the alliance first.` });
  if (D.owner) out.push({ block: true, t: 'This state no longer exists.' });
  if (treatyBetween(W, a, d, 'nap')) out.push({ block: true, t: 'A non-aggression pact is in force. Withdraw first and accept the damage to your word.' });
  if (warsOf(W, a).some((w) => w.att.includes(d) || w.def.includes(d))) out.push({ block: true, t: 'You are already at war.' });
  if (!reach(W, a, d).any) out.push({ block: true, t: 'Your forces cannot reach this country. You need a shared border or a capable navy and air force.' });
  if (!just) out.push({ t: 'No justification prepared. Expect heavy condemnation and lower support at home.' });
  else if (just.q > 0) out.push({ t: `Justification will be ready in ${just.q} quarter${just.q > 1 ? 's' : ''}.` });
  if (GOVERNMENTS[A.gov].warVote) { const v = voteChance(W, a, d); out.push({ t: `Parliament must approve. Estimated chance of a yes: ${Math.round(v * 100)}%.`, vote: v }); }
  if (D.mil.nuke) out.push({ t: 'Nuclear-armed state. If its territory is at risk it will threaten to use them, and the war will freeze.' });
  const helpers = alliesOf(W, d).filter((x) => x !== a);
  if (helpers.length) out.push({ t: `Defence pacts may bring in ${helpers.length} more ${helpers.length === 1 ? 'country' : 'countries'}: ${helpers.sort((x, y) => milScore(W.c[y]) - milScore(W.c[x])).slice(0, 4).map((x) => W.c[x].name).join(', ')}${helpers.length > 4 ? '…' : ''}.` });
  return out;
}
export function voteChance(W, a, d) {
  const A = W.c[a];
  const just = W.casus.find((x) => x.a === a && x.d === d && x.q <= 0);
  return clamp((A.approval - 45) * 0.012 + (just ? 0.4 : 0.05) - relation(W, a, d) * 0.004 + 0.1, 0.02, 0.95);
}
export function reach(W, a, d) {
  const land = borders(a, d) || W.wars.some((w) => (w.att.includes(a) && w.att.some((x) => borders(x, d))) || (w.def.includes(a) && w.def.some((x) => borders(x, d)))) || alliesOf(W, a).some((x) => borders(x, d) && relation(W, a, x) > 55);
  const km = dist(a, d);
  const p = power(W.c[a]);
  const air = clamp(1.05 - km / 9000, 0.12, 1) * (p.air > 8 ? 1 : 0.5);
  const sea = LANDLOCKED.has(d) || LANDLOCKED.has(a) ? 0 : clamp(1.05 - km / 14000, 0.2, 1) * (p.navy > 10 ? 1 : 0.4);
  const lift = land ? 1 : clamp((p.navy + p.air * 0.5) / 260, 0, 0.6) * clamp(1.1 - km / 16000, 0.25, 1);
  return { land, air, sea, lift, any: land || lift > 0.05 };
}
export function declareWar(W, a, d, goal, news) {
  const A = W.c[a], D = W.c[d];
  const just = W.casus.find((x) => x.a === a && x.d === d && x.q <= 0);
  const w = { uid: W.uid++, name: `${A.name}–${D.name} war`, att: [a], def: [d], front: 0, exA: 0, exD: 0, goal, start: W.round, lossA: 0, lossD: 0, log: [], stance: { [a]: 'balanced', [d]: 'balanced' }, nuke: false };
  W.wars.push(w);
  W.casus = W.casus.filter((x) => !(x.a === a && x.d === d));
  // Every agreement between the two ends at once.
  W.treaties = W.treaties.filter((t) => !((t.a === a && t.b === d) || (t.a === d && t.b === a)));
  remember(W, a, d, `${A.name} attacked ${D.name}`, -65, 0.99);
  const outrage = just ? 5 : 16;
  for (const x of alive(W)) if (x !== a && x !== d) {
    const sym = relation(W, x, d) * 0.12 + outrage - relation(W, x, a) * 0.04;
    if (sym > 0) shiftRel(W, x, a, -sym);
  }
  if (DEMOCRACIES.has(D.gov)) D.approval = clamp(D.approval + 10); // rally effect
  A.approval = clamp(A.approval + (just ? 3 : -7));
  touchDiplomacy(W);
  news?.('war', `${A.name} declares war on ${D.name}`, `War aim: ${WAR_GOALS[goal].name.toLowerCase()}.`, [a, d]);
  // Allies of the defender decide individually.
  for (const x of alliesOf(W, d)) {
    if (x === a || x === W.player || warsOf(W, x).length > 1 || w.att.includes(x)) continue;
    const pact = sharedOrg(W, x, d, 'alliance') || treatyBetween(W, x, d, 'alliance') || W.c[d].overlord === x;
    const will = relation(W, x, d) * 0.6 - relation(W, x, a) * 0.5 + (pact ? 22 : 0) - (D.mil.nuke ? 25 : 0) - (A.mil.nuke && !W.c[x].mil.nuke ? 22 : 0) + (borders(x, d) ? 12 : 0);
    if (will + range(W, -15, 15) > 26 && reach(W, x, a).any) { w.def.push(x); w.stance[x] = 'balanced'; shiftRel(W, x, a, -30); shiftRel(W, x, d, 12); news?.('war', `${W.c[x].name} joins the war`, `It honours its commitment to ${D.name}.`, [x, a]); } else if (pact && will < 5) { remember(W, x, d, `${W.c[x].name} refused to defend ${D.name}`, -22, 0.98); }
  }
  touchDiplomacy(W);
  return w;
}

const STANCE = { offensive: { att: 1.18, loss: 1.35, cost: 1.3 }, balanced: { att: 1, loss: 1, cost: 1 }, defensive: { att: 0.8, loss: 0.65, cost: 0.75 } };
export const STANCES = { offensive: 'Offensive', balanced: 'Balanced', defensive: 'Hold the line' };

/** Combat value a side can actually bring to the theatre. */
export function sideStrength(W, w, side, home) {
  const ids = w[side], foes = w[side === 'att' ? 'def' : 'att'];
  const attacking = side === 'att' ? home <= 0 : home >= 0; // fighting on enemy soil
  let land = 0, sea = 0, air = 0;
  ids.forEach((id, i) => {
    const c = W.c[id], p = power(c), main = foes[0];
    const r = reach(W, id, main);
    const commit = i === 0 ? 0.85 : 0.35;
    const st = STANCE[w.stance[id] || 'balanced'];
    const own = i === 0 && !attacking;
    const supply = own ? 1 : clamp(0.55 + c.infra.port * 0.002 + c.infra.rail * 0.002, 0.5, 0.95);
    const defend = (own ? 1.18 + c.mil.def * 0.006 : 1) * perkMul(c, own ? 'defend' : 'attack');
    land += p.army * commit * (own ? 1 : r.land ? 1 : r.lift) * supply * defend * (attacking || !own ? st.att : 0.9 + st.att * 0.1);
    sea += p.navy * commit * (own ? 1 : r.sea) * st.att;
    air += p.air * commit * (own ? 1 : r.air) * (own ? 1 + c.mil.def * 0.004 : 1) * st.att;
  });
  return { land, sea, air };
}
/** Odds estimate. Uncertainty shrinks with better intelligence. */
export function estimate(W, a, d) {
  const w = { att: [a], def: [d, ...alliesOf(W, d).filter((x) => x !== a && relation(W, x, d) > 45 && relation(W, x, a) < 40 && reach(W, x, a).any)], stance: {}, front: 0 };
  const S = sideStrength(W, w, 'att', 0), D = sideStrength(W, w, 'def', 0);
  const r = combat(S, D).r;
  const intel = W.c[a].mil.intel - W.c[d].mil.intel * 0.5;
  const err = clamp(0.2 - intel * 0.0025, 0.03, 0.2);
  return { r, lo: clamp(r - err, 0.01, 0.99), hi: clamp(r + err, 0.01, 0.99), err, S, D, helpers: w.def.slice(1) };
}
function combat(A, D) {
  const airR = A.air / (A.air + D.air || 1), seaR = A.sea / (A.sea + D.sea || 1);
  const land = A.land * (0.75 + airR * 0.5) * (0.94 + seaR * 0.12), def = D.land * (0.75 + (1 - airR) * 0.5) * (0.94 + (1 - seaR) * 0.12);
  return { r: land / (land + def || 1), airR, seaR };
}

export function stepWar(W, w, news) {
  const a = w.att[0], d = w.def[0], A = W.c[a], D = W.c[d];
  const s = combat(sideStrength(W, w, 'att', w.front), sideStrength(W, w, 'def', w.front));
  s.r = clamp(s.r + range(W, -0.045, 0.045) + (A.mil.intel - D.mil.intel) * 0.0006, 0.02, 0.98);
  const heat = (STANCE[w.stance[a]].att + STANCE[w.stance[d]].att) / 2;
  let move = clamp((s.r - 0.5) * 62 * heat, -17, 17);
  if (w.stance[a] === 'defensive' && move > 0) move *= 0.35;
  if (w.stance[d] === 'defensive' && move < 0) move *= 0.35;
  const before = w.front;
  w.front = clamp(w.front + move, -100, 100);
  if (D.mil.nuke && w.front > 45) { w.front = 45; w.nuke = true; }
  if (A.mil.nuke && w.front < -35) { w.front = -35; w.nuke = true; }
  const apply = (ids, share, side) => ids.forEach((id, i) => {
    const c = W.c[id], st = STANCE[w.stance[id] || 'balanced'], k = i === 0 ? 1 : 0.4;
    const rate = clamp(share * 0.085 * st.loss * k, 0.002, 0.09);
    let lost = 0;
    for (const b of Object.keys(BRANCHES)) { const m = c.mil[b], l = m.p * rate * (b === 'army' ? 1 : 0.5); m.p -= l; lost += l; m.e = clamp(m.e - rate * 26, 5, 100); m.t = clamp(m.t - rate * 40 + 0.9, 5, 100); }
    const dead = lost * 0.3 / 1000; // millions killed; the rest are wounded or captured
    c.pop -= dead + (i === 0 && ((side === 'def' && w.front > 10) || (side === 'att' && w.front < -10)) ? c.pop * 0.00012 : 0);
    if (side === 'att') w.lossA += lost; else w.lossD += lost;
    post(W, c, 'war', `Operations – ${w.name}`, -warCost(W, c) * st.cost * k);
    const occupied = i === 0 ? Math.max(0, side === 'def' ? w.front : -w.front) : 0;
    addMod(c, 'growth', -(0.5 + occupied * 0.11 + (i === 0 ? 0.9 : 0)), 1, 'War damage');
    if (occupied > 5) for (const x of Object.keys(c.infra)) c.infra[x] = clamp(c.infra[x] - occupied * 0.018, 1, 120);
    if (occupied > 25) addMod(c, 'migr', -occupied * 0.12, 2, 'Refugees');
  });
  apply(w.att, 1 - s.r, 'att'); apply(w.def, s.r, 'def');
  if (s.seaR > 0.62 && !LANDLOCKED.has(d)) addMod(D, 'blockade', clamp((s.seaR - 0.5) * 0.6, 0, 0.3), 1, 'Naval blockade');
  if (s.seaR < 0.38 && !LANDLOCKED.has(a)) addMod(A, 'blockade', clamp((0.5 - s.seaR) * 0.6, 0, 0.3), 1, 'Naval blockade');
  w.exA = clamp(w.exA + 2.6 + (1 - s.r) * 5 + (move < 2 ? 1.6 : 0) - (A.approval - 50) * 0.02);
  w.exD = clamp(w.exD + 1.8 + s.r * 4.5 + Math.max(0, w.front) * 0.03 - (D.approval - 50) * 0.02);
  const shift = w.front - before;
  const text = Math.abs(shift) < 1.5 ? 'The front barely moved.' : shift > 0 ? `${A.name} advanced (${shift.toFixed(0)} points).` : `${D.name} pushed back (${(-shift).toFixed(0)} points).`;
  w.log.push({ r: W.round, front: w.front, land: s.r, air: s.airR, sea: s.seaR, t: text });
  if (w.log.length > 24) w.log.shift();
  w.last = s;

  if (w.nuke && !w.froze) { w.froze = true; news?.('war', `Nuclear alert in the ${w.name}`, 'The front freezes as nuclear forces are placed on alert. Pressure for a ceasefire is overwhelming.', [a, d]); w.exA += 25; w.exD += 25; for (const id of alive(W)) W.c[id].conf = clamp(W.c[id].conf - 3); }
  if (w.front >= 100) return endWar(W, w, 'att', w.goal, news);
  if (w.front <= -100) return endWar(W, w, 'def', 'reparations', news);
  const human = w.att[0] === W.player || w.def[0] === W.player;
  if (!human) {
    const need = WAR_GOALS[w.goal].need;
    if (w.front >= need && w.exD > 35) return endWar(W, w, 'att', w.goal, news);
    if (w.front < -45 && w.exA > 45) return endWar(W, w, 'def', 'reparations', news);
    if (w.exA > 68 || w.exA + w.exD > 125) return endWar(W, w, 'none', 'white', news);
  } else if (w.exA > 96 && w.exD > 96) return endWar(W, w, 'none', 'white', news);
  return null;
}

/* ---------- peace ---------- */
export const PEACE_TERMS = {
  white: { name: 'White peace', text: 'Both sides withdraw to the old border.' },
  pay: { name: 'Offer compensation', text: 'You pay 4% of your GDP over five years to end the war.' },
  reparations: { name: 'Demand reparations', text: 'They pay you over five years.' },
  disarm: { name: 'Demand demilitarisation', text: 'Their forces are cut by 60%.' },
  protectorate: { name: 'Demand a protectorate', text: 'They follow your foreign policy from now on.' },
};
/** Would the other side accept? Positive total = yes. */
export function peaceView(W, w, me, term) {
  const attacker = w.att.includes(me);
  const front = attacker ? w.front : -w.front;
  const them = attacker ? w.def[0] : w.att[0];
  const exT = attacker ? w.exD : w.exA, exM = attacker ? w.exA : w.exD;
  const ask = { white: 5, pay: -38, reparations: 48, disarm: 66, protectorate: 92 }[term];
  const rows = [['Position at the front', front * 0.85], ['Their exhaustion', exT * 0.55], ['Your visible exhaustion', -exM * 0.3], ['Severity of the terms', -ask], ['Nuclear pressure', w.nuke ? 25 : 0]];
  if (W.c[them].persona === 'militarist') rows.push(['Militarist leadership', -8]);
  return { them, rows: rows.filter((r) => r[1]), score: sum(rows, (r) => r[1]) };
}
export function endWar(W, w, winner, outcome, news) {
  W.wars = W.wars.filter((x) => x !== w);
  const a = w.att[0], d = w.def[0];
  const win = winner === 'def' ? d : a, lose = winner === 'def' ? a : d;
  const V = W.c[win], L = W.c[lose];
  let text = 'The war ends without a victor. Borders are unchanged.';
  if (winner !== 'none') {
    if (outcome === 'annex' && L.pop > V.pop * 0.9) outcome = 'protectorate';
    if (outcome === 'reparations' || outcome === 'pay') {
      const total = Math.min(L.gdp * (outcome === 'pay' ? 0.04 : 0.1), V.gdp * 0.25), per = total / 20;
      L.commits.push({ label: `Reparations to ${V.name}`, amt: -per, q: 20, cat: 'war' });
      V.commits.push({ label: `Reparations from ${L.name}`, amt: per, q: 20, cat: 'war' });
      text = `${L.name} will pay ${money(total)} to ${V.name} over five years.`;
    } else if (outcome === 'disarm') {
      for (const b of Object.keys(BRANCHES)) { L.mil[b].p *= 0.4; L.base.mil[b].p *= 0.45; }
      text = `${L.name} cuts its armed forces by 60%.`;
    } else if (outcome === 'protectorate') { makeProtectorate(W, win, lose); text = `${L.name} becomes a protectorate of ${V.name}.`; } else if (outcome === 'annex') { text = annex(W, win, lose); }
    V.approval = clamp(V.approval + 6); L.approval = clamp(L.approval - 12); L.stability = clamp(L.stability - 14);
    addMod(L, 'stability', -8, 10, 'Defeat');
  }
  remember(W, a, d, `The war of ${W.startYear + Math.floor((w.start - 1) / 4)}`, -14, 0.985);
  if (!L.owner && !treatyBetween(W, a, d, 'nap')) W.treaties.push({ uid: W.uid++, type: 'nap', a, b: d, start: W.round, end: W.round + 12, peace: true });
  touchDiplomacy(W);
  W.warLog.push({ name: w.name, start: w.start, end: W.round, winner: winner === 'none' ? null : win, outcome, lossA: w.lossA, lossD: w.lossD, a, d });
  news?.('peace', `Peace in the ${w.name}`, `${text} Military losses: ${people((w.lossA + w.lossD) / 1000)}.`, [a, d]);
  return { winner, outcome, text, win, lose };
}
export function makeProtectorate(W, lord, sub) {
  const s = W.c[sub];
  s.overlord = lord;
  for (const x of alive(W)) if (W.c[x].overlord === sub) W.c[x].overlord = lord;
  for (const o of W.orgs) if (o.type === 'alliance' && !o.members.includes(lord)) o.members = o.members.filter((m) => m !== sub);
  W.treaties = W.treaties.filter((t) => !(['alliance', 'military', 'sanction'].includes(t.type) && (t.a === sub || t.b === sub)));
  touchDiplomacy(W);
}
/** Territory, people and part of the economy move to the victor – so do unrest and rebuilding costs. */
function annex(W, win, lose) {
  const V = W.c[win], L = W.c[lose];
  const share = clamp((L.gdp * 0.55) / V.gdp, 0, 1);
  for (const k of Object.keys(V.infra)) V.infra[k] = clamp((V.infra[k] + L.infra[k] * 0.7 * share) / (1 + share), 1, 120);
  V.infraRef = V.infraRef / (1 + share) + (V.infraRef * 0.6 * share) / (1 + share);
  V.gdp += L.gdp * 0.55; V.base.gdppc = (V.gdp / (V.pop + L.pop)) * 1000 / W.priceIdx;
  V.wf += L.wf; V.jobs += L.jobs * 0.72; V.pop += L.pop * 0.97; V.part = V.wf / V.pop; V.base.part = V.part;
  V.reserves += L.reserves * 0.5;
  for (const k of Object.keys(V.en.cap)) V.en.cap[k] += L.en.cap[k] * 0.8;
  V.en.demand += L.en.demand * 0.8;
  V.commits.push({ label: `Occupation of ${L.name}`, amt: (-L.gdp * 0.05) / 4, q: 16, cat: 'war' });
  addMod(V, 'stability', -clamp(6 + share * 30, 6, 24), 20, `Occupation of ${L.name}`);
  addMod(V, 'approval', -clamp(3 + share * 12, 3, 10), 12, `Occupation of ${L.name}`);
  addMod(V, 'conf', -14, 12, `Annexation of ${L.name}`);
  // Reparations and other instalments between the annexed state and others end with it.
  for (const x of Object.values(W.c)) x.commits = x.commits.filter((m) => m.label !== `Reparations from ${L.name}` && m.label !== `Reparations to ${L.name}`);
  L.owner = win;
  for (const x of Object.values(W.c)) if (x.owner === lose) x.owner = win;
  for (const x of alive(W)) { if (x !== win) remember(W, x, win, `${V.name} annexed ${L.name}`, -26, 0.985); if (W.c[x].overlord === lose) W.c[x].overlord = null; }
  dissolveTies(W, lose);
  return `${V.name} annexes ${L.name}. Governments around the world condemn it.`;
}
export function dissolveTies(W, id) {
  for (const o of W.orgs) o.members = o.members.filter((m) => m !== id);
  W.treaties = W.treaties.filter((t) => t.a !== id && t.b !== id);
  for (const l of W.loans) if (l.to === id || l.from === id) { const x = W.c[l.to]; if (l.to === id) x.bonds += l.left; }
  W.loans = W.loans.filter((l) => l.to !== id && l.from !== id);
  for (const w of W.wars) { w.att = w.att.filter((m, i) => i === 0 || m !== id); w.def = w.def.filter((m, i) => i === 0 || m !== id); }
  W.wars = W.wars.filter((w) => w.att[0] !== id && w.def[0] !== id);
  touchDiplomacy(W);
}

/* ---------- intelligence ---------- */
export const OPS = {
  gather: { name: 'Collect intelligence', cost: 0.01, base: 78, risk: 0.35, text: 'Reveals goals, forces and energy reserves for two years.' },
  influence: { name: 'Influence campaign', cost: 0.03, base: 58, risk: 0.7, text: 'Raises goodwill towards you among their elite.' },
  destabilise: { name: 'Destabilise government', cost: 0.04, base: 42, risk: 1, text: 'Lowers their approval and stability.' },
  sabotage: { name: 'Sabotage industry', cost: 0.05, base: 40, risk: 1.2, text: 'Damages growth and power supply for a year.' },
  steal: { name: 'Acquire technology', cost: 0.04, base: 45, risk: 0.9, text: 'Raises your technology level if they are ahead.' },
};
export const opChance = (W, a, d, op) => clamp(OPS[op].base + (W.c[a].mil.intel - W.c[d].mil.intel) * 0.6, 8, 94);
export function runOp(W, a, d, op, news) {
  const A = W.c[a], D = W.c[d], o = OPS[op];
  post(W, A, 'diplomacy', 'Intelligence operations', -(A.gdp * o.cost) / 100);
  const ok = rand(W) * 100 < opChance(W, a, d, op);
  const exposed = rand(W) < (ok ? 0.12 : 0.55) * o.risk;
  let t = ok ? '' : 'The operation failed.';
  if (ok) {
    if (op === 'gather') { W.intel[`${a}>${d}`] = W.round + 8; t = `You now have a reliable picture of ${D.name}.`; }
    if (op === 'influence') { shiftRel(W, a, d, 9); t = `Opinion leaders in ${D.name} have warmed to you (+9).`; }
    if (op === 'destabilise') { D.stability = clamp(D.stability - 7); D.approval = clamp(D.approval - 5); t = `${D.name} is shaken: stability −7, approval −5.`; }
    if (op === 'sabotage') { addMod(D, 'growth', -1.2, 4, 'Unexplained industrial accidents'); addMod(D, 'enPrice', 8, 4, 'Unexplained industrial accidents'); t = `Production in ${D.name} is disrupted for a year.`; }
    if (op === 'steal') { const g = clamp((D.tech - A.tech) * 0.12, 0.3, 4); A.tech += g; t = `Technology +${g.toFixed(1)}.`; }
  }
  if (exposed) { remember(W, a, d, `${A.name} was caught spying on ${D.name}`, -18, 0.96); t += ` Your agents were exposed; relations with ${D.name} suffer.`; news?.('intel', `Spy scandal in ${D.name}`, `Agents of ${A.name} have been arrested.`, [a, d]); }
  return { ok, exposed, t };
}
export const knows = (W, id) => id === W.player || (W.intel[`${W.player}>${id}`] || 0) >= W.round || isAlly(W, W.player, id) || relation(W, W.player, id) > 65 || W.c[id].overlord === W.player;
export { DIFFICULTIES, DEF };
