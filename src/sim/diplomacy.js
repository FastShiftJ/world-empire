/** Proposals, evaluation and treaties. The player and AI governments use the same functions. */
import { PERSONAS, DEMOCRACIES } from '../data/governments.js';
import { clamp, sum, rand, money } from '../core/util.js';
import { post, debtPct } from '../core/ledger.js';
import { dist, borders, DEF } from '../core/geo.js';
import { relation, shiftRel, remember, memories, treatyBetween, sharedOrg, isAlly, sanctions, warBetween, alliesOf, alive, touchDiplomacy, warsOf } from './relations.js';
import { creditScore, gdppc, addMod } from './economy.js';
import { milScore, knows } from './military.js';
import { canLink, exportable } from './energy.js';
import { perk } from './perks.js';

export const TREATIES = {
  trade: { name: 'Trade agreement', term: 20, renew: true, text: 'Lower barriers raise trade volume by about half with this partner. Renews every five years while relations are civil.' },
  military: { name: 'Military partnership', term: 20, renew: true, text: 'Joint exercises: readiness and intelligence rise each year for both sides. No duty to fight.' },
  science: { name: 'Research partnership', term: 20, renew: true, text: 'Joint laboratories: both sides learn faster. The partner’s technology level decides how much you gain; the five best partnerships count.' },
  nap: { name: 'Non-aggression pact', term: 24, renew: false, text: 'Neither side may attack the other while it is in force.' },
  alliance: { name: 'Defence alliance', term: 40, renew: true, text: 'An attack on one is an attack on both. Refusing a call to arms is remembered for decades.' },
  union: { name: 'Economic union', term: 0, renew: true, text: 'A common market: trade between members more than doubles. Other countries can be invited later.' },
  energy: { name: 'Electricity contract', term: 20, renew: false, text: 'Fixed yearly volume at a fixed price for five years.' },
  loan: { name: 'Government loan', term: 0, text: 'Cash now, added to public debt and repaid quarterly.' },
  sanction: { name: 'Sanctions', term: 0, text: 'Cuts bilateral trade by 70%. Hurts both economies and invites retaliation.' },
};

const logistic = (x) => 1 / (1 + Math.exp(-x));

/**
 * How `to` judges a proposal from `from`. Returns every reason with its weight; the total decides.
 * AI interests, personality, goals, memory and the balance of power all count.
 */
export function evaluate(W, from, to, type, terms = {}) {
  const F = W.c[from], T = W.c[to], p = PERSONAS[T.persona], rel = relation(W, from, to);
  const rows = [];
  const add = (t, v) => { if (Math.abs(v) >= 0.5) rows.push([t, v]); };
  const broken = sum(memories(W, from, to).filter((m) => m.t.includes('broke') || m.t.includes('refused')), (m) => m.v);
  add('Relations', rel * { trade: 0.32, alliance: 0.75, military: 0.55, nap: 0.35, science: 0.4, union: 0.6, loan: 0.4, energy: 0.3 }[type]);
  add(`${p.name} leadership`, p[type] ?? 0);
  if (broken) add('They remember broken promises', broken * 0.6);
  if (warBetween(W, from, to)) add('You are at war', -200);
  if (sanctions(W, from, to) || sanctions(W, to, from)) add('Sanctions are in force', -30);
  if (T.overlord && T.overlord !== from) add(`Bound to ${W.c[T.overlord].name}`, type === 'trade' ? -8 : -50);
  if (T.overlord === from) add('Your protectorate', 40);
  const rival = T.rival && T.rival === from ? -14 : 0;
  add('Regards you as a rival', rival);
  const ratio = milScore(F) / (milScore(T) + 1), size = F.gdp / T.gdp;
  if (type === 'trade') {
    add('Size of your market', clamp(Math.log10(size * 3) * 7, -7, 14));
    add('Distance', dist(from, to) > 9000 ? -5 : dist(from, to) < 2500 ? 5 : 0);
    if (T.goal === 'markets') add('Wants new export markets', 9);
    add('Threshold for new treaties', -7);
  } else if (type === 'military') {
    add('Your military strength', clamp(Math.log2(ratio + 0.1) * 4, -10, 12));
    if (T.goal === 'security') add('Is looking for security partners', 12);
    if (sharedEnemy(W, from, to)) add('A common adversary', 14);
    add('Threshold for military ties', -20);
  } else if (type === 'science') {
    add('Your technology level', clamp((F.tech - T.tech) * 0.3, -14, 10));
    if (['growth', 'prestige', 'energy'].includes(T.goal)) add('Wants to modernise', 6);
    if (DEMOCRACIES.has(T.gov) !== DEMOCRACIES.has(F.gov)) add('Different political systems', -5);
    add('Threshold for new treaties', -6);
  } else if (type === 'nap') {
    add('Your military strength', clamp(Math.log2(ratio + 0.1) * 5, -10, 16));
    if (borders(from, to)) add('Shared border', 6);
    add('Threshold', 1);
  } else if (type === 'alliance') {
    add('Your military strength', clamp(Math.log2(ratio + 0.1) * 6, -18, 20));
    if (T.goal === 'security') add('Is looking for security partners', 14);
    if (sharedEnemy(W, from, to)) add('A common adversary', 18);
    if (treatyBetween(W, from, to, 'military')) add('Existing military partnership', 12);
    add('Distance', dist(from, to) > 8000 ? -10 : borders(from, to) ? 5 : 0);
    if (warsOf(W, from).length) add('You are at war', -26);
    const clash = alliesOf(W, to).filter((x) => relation(W, from, x) < -35).length;
    add('Your disputes with its allies', -clash * 9);
    if (DEMOCRACIES.has(T.gov) !== DEMOCRACIES.has(F.gov)) add('Different political systems', -9);
    add('Weight of a defence commitment', -44);
  } else if (type === 'union') {
    if (treatyBetween(W, from, to, 'trade') || sharedOrg(W, from, to, 'trade')) add('Existing trade agreement', 14); else add('No trade agreement yet', -18);
    add('Size of your market', clamp(Math.log10(size * 3) * 8, -8, 14));
    add('Gap in living standards', -Math.min(16, Math.abs(Math.log2(gdppc(F) / gdppc(T))) * 6));
    add('Distance', dist(from, to) > 5000 ? -18 : borders(from, to) ? 8 : 0);
    if (sharedOrg(W, to, to, 'union')) add('Already in another union', -60);
    add('Loss of sovereignty', -30);
  } else if (type === 'loan') { // `to` is the lender
    const s = creditScore(W, F);
    add('Your credit rating', (s - 52) * 0.4);
    add(`Interest of ${terms.rate}%`, (terms.rate - (3.2 + (100 - s) * 0.05)) * 7);
    add('Size of the loan', -Math.max(0, (terms.amount / T.gdp) * 100 - 0.2) * 14);
    add('Their available reserves', T.reserves + T.treasury > terms.amount * 2.5 ? 5 : -45);
    if (terms.years > 10) add('Long duration', -(terms.years - 10) * 1.2);
    add('Threshold', -4);
  } else if (type === 'energy') { // terms.seller tells who delivers
    const selling = terms.seller === to;
    const market = 62 * (0.5 + 0.5 * W.fuelIdx) * W.priceIdx;
    if (!canLink(from, to)) add('No possible grid connection', -200);
    if (selling) { add('Offered price', (terms.price - market) * 0.9); add('Spare capacity', exportable(T) >= terms.twh ? 8 : -80); } else {
      add('Offered price', (T.en.price * 0.78 - terms.price) * 0.7);
      add('Their need for power', T.en.shortage > 0 ? 25 : T.en.margin < 5 ? 10 : T.en.margin > 20 ? -14 : 0);
      if (terms.twh > T.en.demand * 0.2) add('Fear of dependence', -20);
    }
  }
  if (from === W.player) add('Discoveries and doctrine', perk(F, 'treaty'));
  return { rows, score: sum(rows, (r) => r[1]) };
}
function sharedEnemy(W, a, b) { return alive(W).some((x) => x !== a && x !== b && relation(W, a, x) < -45 && relation(W, b, x) < -45 && milScore(W.c[x]) > 20); }
export const odds = (score) => logistic(score / 5);

/** Is this proposal possible at all? */
export function proposalBlock(W, from, to, type) {
  if (type === 'union') { const u = sharedOrg(W, from, to, 'union'); if (u) return `Both are members of ${u.name}.`; if (W.orgs.some((o) => o.type === 'union' && o.members.includes(to))) return `${W.c[to].name} already belongs to another union.`; const mine = W.orgs.find((o) => o.type === 'union' && o.members.includes(from)); if (mine && mine.founder !== from) return `You belong to ${mine.name}. Leave it before forming another union.`; }
  if (type === 'trade' && W.orgs.some((o) => o.type !== 'alliance' && o.members.includes(from) && o.members.includes(to))) return 'You already share a trade area.';
  if (type === 'alliance' && isAlly(W, from, to)) return 'You are already allied.';
  if (type !== 'energy' && type !== 'loan' && treatyBetween(W, from, to, type)) return 'This agreement is already in force.';
  if (type === 'energy' && treatyBetween(W, from, to, 'energy')) return 'You already have an electricity contract with this country.';
  if (warBetween(W, from, to)) return 'You are at war with this country.';
  if ((W.cool[`${to}:${type}`] || 0) > W.round && from === W.player) return `They declined recently. Ask again after ${W.cool[`${to}:${type}`] - W.round} quarter(s).`;
  return '';
}
export function decide(W, from, to, type, terms) {
  const v = evaluate(W, from, to, type, terms);
  return { ...v, ok: rand(W) < odds(v.score) };
}

export function sign(W, a, b, type, terms = {}, news) {
  const A = W.c[a], B = W.c[b];
  if (type === 'union') {
    let u = W.orgs.find((o) => o.type === 'union' && o.members.includes(a));
    if (!u) { u = { id: `U${W.uid++}`, name: terms.name || `${A.name}–${B.name} Economic Union`, type: 'union', members: [a], founder: a }; W.orgs.push(u); }
    u.members.push(b);
    news?.('treaty', `${B.name} joins the ${u.name}`, 'A common market takes effect.', [a, b]);
  } else if (type === 'loan') {
    // Lender b hands cash to borrower a; the principal is new debt for a.
    const q = terms.years * 4;
    if (B) post(W, B, 'debt', `Loan granted – ${A.name}`, -terms.amount);
    post(W, A, 'debt', `Loan received – ${B ? B.name : 'International Stability Fund'}`, terms.amount);
    W.loans.push({ uid: W.uid++, from: b, to: a, amount: terms.amount, left: terms.amount, rate: terms.rate, pay: terms.amount / q, q, start: W.round });
  } else if (type === 'energy') {
    const seller = terms.seller, buyer = seller === a ? b : a;
    W.treaties.push({ uid: W.uid++, type, a: seller, b: buyer, twh: terms.twh, price: terms.price, start: W.round, end: W.round + (terms.years || 5) * 4 });
  } else {
    W.treaties.push({ uid: W.uid++, type, a, b, start: W.round, end: W.round + TREATIES[type].term });
    if (type === 'alliance') { W.treaties = W.treaties.filter((t) => !(t.type === 'nap' && ((t.a === a && t.b === b) || (t.a === b && t.b === a)))); }
    news?.('treaty', `${A.name} and ${B.name} sign a ${TREATIES[type].name.toLowerCase()}`, '', [a, b]);
  }
  if (B) shiftRel(W, a, b, { trade: 6, military: 7, science: 6, nap: 5, alliance: 12, union: 12, loan: 3, energy: 4 }[type]);
  // Rivals of either side take note of military deals.
  if (B && (type === 'alliance' || type === 'military')) for (const x of alive(W)) if (x !== a && x !== b) { if (relation(W, x, b) < -45) shiftRel(W, x, a, type === 'alliance' ? -7 : -3); if (relation(W, x, a) < -45) shiftRel(W, x, b, type === 'alliance' ? -7 : -3); }
  touchDiplomacy(W);
}
/** Ending a treaty early is allowed, but the other side – and observers – remember. */
export function breakTreaty(W, t, by, news) {
  const other = t.a === by ? t.b : t.a;
  W.treaties = W.treaties.filter((x) => x !== t);
  const cost = { trade: -12, military: -12, science: -10, nap: -24, alliance: -32, energy: -14, sanction: 6 }[t.type];
  if (t.type === 'sanction') { shiftRel(W, by, other, 6); news?.('treaty', `${W.c[by].name} lifts sanctions on ${W.c[other].name}`, '', [by, other]); } else {
    remember(W, by, other, `${W.c[by].name} broke a ${TREATIES[t.type].name.toLowerCase()}`, cost, 0.985);
    if (t.type === 'alliance' || t.type === 'nap') for (const x of alive(W)) if (x !== by && x !== other) shiftRel(W, x, by, -2.5);
    if (t.type === 'energy') { const amt = (t.twh * t.price) / 1000 * 0.5; post(W, W.c[by], 'energy', 'Contract penalty – electricity', -amt); post(W, W.c[other], 'energy', 'Contract penalty received – electricity', amt); }
    news?.('break', `${W.c[by].name} ends its ${TREATIES[t.type].name.toLowerCase()} with ${W.c[other].name}`, '', [by, other]);
  }
  touchDiplomacy(W);
}
export function leaveOrg(W, id, orgId, news) {
  const o = W.orgs.find((x) => x.id === orgId);
  o.members = o.members.filter((m) => m !== id);
  for (const m of o.members) remember(W, id, m, `${W.c[id].name} left ${o.name} and broke ranks`, o.type === 'trade' ? -7 : -14, 0.98);
  if (o.type !== 'alliance') addMod(W.c[id], 'conf', -5, 8, `Exit from ${o.name}`);
  if (o.members.length < 2) W.orgs = W.orgs.filter((x) => x !== o);
  touchDiplomacy(W);
  news?.('break', `${W.c[id].name} leaves ${o.name}`, '', [id]);
}
/** Joining an existing organisation needs the weighted approval of its members. */
export function orgView(W, id, o) {
  const c = W.c[id];
  const w = o.members.map((m) => ({ m, w: Math.sqrt(W.c[m].gdp) }));
  const tot = sum(w, (x) => x.w);
  const rel = sum(w, (x) => relation(W, id, x.m) * x.w) / tot;
  const near = o.members.some((m) => borders(m, id)) || o.members.some((m) => DEF[m].region === DEF[id].region);
  const rows = [['Average relations with members', rel * 0.8]];
  const wealth = sum(w, (x) => gdppc(W.c[x.m]) * x.w) / tot;
  if (o.type === 'union') { rows.push(['Living standards compared with members', clamp(Math.log2(gdppc(c) / wealth) * 9, -28, 6)], ['Public debt', -Math.max(0, debtPct(W, c) - 70) * 0.2], ['Political stability', (c.stability - 55) * 0.4]); if (o.id === 'EU' && !DEMOCRACIES.has(c.gov)) rows.push(['Not a democracy', -60]); }
  if (o.type === 'alliance') { rows.push(['Military contribution', clamp(Math.log2(milScore(c) + 1) * 2.4 - 8, -10, 12)]); if (warsOf(W, id).length) rows.push(['Currently at war', -60]); if (o.id === 'NATO' && !DEMOCRACIES.has(c.gov)) rows.push(['Not a democracy', -30]); const enemy = W.orgs.find((x) => x !== o && x.type === 'alliance' && x.members.includes(id)); if (enemy) rows.push([`Member of ${enemy.name}`, -60]); }
  if (!near) rows.push(['Outside the region', -45]);
  rows.push(['Admission threshold', { alliance: -34, union: -26, trade: -8 }[o.type]]);
  return { rows, score: sum(rows, (r) => r[1]) };
}
export function imposeSanctions(W, a, b, news) {
  if (sanctions(W, a, b)) return;
  W.treaties.push({ uid: W.uid++, type: 'sanction', a, b, start: W.round, end: 1e9 });
  const t = treatyBetween(W, a, b, 'trade');
  if (t) W.treaties = W.treaties.filter((x) => x !== t);
  remember(W, a, b, `${W.c[a].name} imposed sanctions on ${W.c[b].name}`, -26, 0.985);
  for (const x of alliesOf(W, b)) shiftRel(W, a, x, -4);
  for (const x of alive(W)) if (relation(W, x, b) < -45) shiftRel(W, a, x, 2);
  touchDiplomacy(W);
  news?.('sanction', `${W.c[a].name} imposes sanctions on ${W.c[b].name}`, 'Bilateral trade falls by about 70%.', [a, b]);
}

/** Yearly drip of benefits plus renewals and expiries. */
export function stepTreaties(W, news) {
  const gone = [];
  for (const t of W.treaties) {
    const A = W.c[t.a], B = W.c[t.b];
    if (t.type === 'military' && W.round % 4 === 0) for (const c of [A, B]) { for (const k of ['army', 'navy', 'air']) c.mil[k].t = clamp(c.mil[k].t + 0.8); c.mil.intel = clamp(c.mil.intel + 0.5); }
    if (t.type === 'science') for (const [c, o] of [[A, B], [B, A]]) if (c.id !== W.player) c.tech = clamp(c.tech + clamp((o.tech - c.tech) * 0.004, 0.02, 0.15), 0, 130);
    if (['trade', 'military', 'alliance', 'energy', 'science'].includes(t.type)) shiftRel(W, t.a, t.b, 0.35);
    if (t.type === 'sanction') shiftRel(W, t.a, t.b, -0.35);
    if (W.round >= t.end) {
      if (TREATIES[t.type].renew && relation(W, t.a, t.b) > -5) t.end = W.round + TREATIES[t.type].term;
      else gone.push(t);
    }
  }
  for (const t of gone) if (t.a === W.player || t.b === W.player) news('treaty', `${TREATIES[t.type].name} with ${W.c[t.a === W.player ? t.b : t.a].name} has expired`, '', [t.a, t.b]);
  if (gone.length) { W.treaties = W.treaties.filter((t) => !gone.includes(t)); touchDiplomacy(W); }
  for (const o of W.orgs) if (o.type === 'union') for (const m of o.members) { const c = W.c[m]; if (c.conf < 98) c.conf += 0.02; }
}
export { money, knows };
