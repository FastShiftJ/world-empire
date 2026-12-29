/** Quarterly economic, fiscal and social simulation. The same code runs for the player and every AI country. */
import { GOVERNMENTS, DIFFICULTIES, PERSONAS } from '../data/governments.js';
import { INFRA } from '../data/projects.js';
import { clamp, approach, sum } from '../core/util.js';
import { post, recordPrivate, issueBonds, repayBonds, debtOf, debtPct } from '../core/ledger.js';
import { IDS, INDEX, dist } from '../core/geo.js';
import { tradeAccess, alive, warsOf } from './relations.js';
import { perk, perkMul } from './perks.js';

/* ---------- indicators ---------- */
export const infraIdx = (c) => sum(Object.keys(INFRA), (k) => c.infra[k] * INFRA[k].w);
export const gdppc = (c) => (c.gdp / c.pop) * 1000;
export const modSum = (c, key) => sum(c.mods, (m) => (m.k === key ? m.v : 0));
export const addMod = (c, key, value, q, src) => { if (value && q > 0) c.mods.push({ k: key, v: value, q, src }); };
export const taxBurden = (c) => c.tax.inc * 0.45 + c.tax.corp * 0.18 + c.tax.vat * 0.5;
/** Yield falls as rates climb: people work less, hide more and firms relocate. */
const laffer = (rate, peak) => rate * (1 - (rate / peak) ** 2 / 3);
export const taxTake = (c) => {
  const eff = c.taxEff * perkMul(c, 'tax');
  return { inc: 0.45 * laffer(c.tax.inc, 62) * eff, corp: 0.18 * laffer(c.tax.corp, 48) * eff, vat: 0.5 * laffer(c.tax.vat, 38) * eff };
};
export const maintNeed = (W, c) => c.gdp * (0.9 + infraIdx(c) * 0.014) / 100 * perkMul(c, 'maint');
/** Defence spending (% of GDP) that keeps the current force ready. Pay follows prices and, partly, living standards. */
export const milNeed = (W, c) => c.base.milNeed * ((c.base.gdp0 * W.priceIdx) / c.gdp) ** 0.7 * (0.5 * (milPersonnel(c) / c.base.milP) + 0.5 * (milEquip(c) / c.base.milE)) * (c.mob ? 1 + c.mob * 0.35 : 1) * perkMul(c, 'milCost');
export const milPersonnel = (c) => c.mil.army.p + c.mil.navy.p + c.mil.air.p;
export const milEquip = (c) => (c.mil.army.e + c.mil.navy.e + c.mil.air.e) / 3;
export const unemployment = (c) => clamp((1 - c.jobs / c.wf) * 100, 0.2, 70);

/* ---------- credit ---------- */
export function creditScore(W, c) {
  const d = debtPct(W, c);
  let s = c.base.credit - (d - c.base.debt) * 0.32 + (c.stability - c.base.stability) * 0.3 + (c.growth - 2) * 0.8 - Math.max(0, c.infl - c.base.infl) * 0.7;
  s += clamp((c.balancePct ?? -2) + 3, -8, 5) * 0.8;
  s += clamp((c.reserves / c.gdp) * 100 - c.base.resPct, -10, 20) * 0.25;
  if (c.defaultQ > 0) s -= 30;
  return clamp(s, 1, 99);
}
export const RATINGS = [[88, 'AAA'], [80, 'AA'], [70, 'A'], [58, 'BBB'], [46, 'BB'], [34, 'B'], [20, 'CCC'], [8, 'CC'], [0, 'D']];
export const rating = (score) => RATINGS.find(([m]) => score >= m)[1];
export function marketYield(W, c) {
  const s = creditScore(W, c);
  const diff = c.id === W.player ? DIFFICULTIES[W.difficulty].yield : 0;
  return clamp(c.base.yieldAdj + 2 + ((100 - s) / 100) ** 1.7 * 14 + c.stance * 0.9 + W.worldRate + diff + perk(c, 'yield'), 0.4, 28);
}
/** How much more the market will lend this year, as $bn. */
export function borrowingRoom(W, c) {
  if (c.defaultQ > 0) return 0;
  const s = creditScore(W, c);
  const ceiling = Math.max(c.base.debt + 25, 45 + s * 1.5);
  return Math.max(0, ((ceiling - debtPct(W, c)) / 100) * c.gdp);
}

/* ---------- trade ---------- */
export function computeTrade(W) {
  const ids = alive(W), n = ids.length, gdp = ids.map((id) => W.c[id].gdp);
  const worldGdp = sum(gdp), pull = new Float64Array(n);
  // Distance, treaties and goodwill are the same in both directions, so every pair is looked up once.
  for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) { const f = tradeAccess(W, ids[i], ids[j]) / (dist(ids[i], ids[j]) + 900); pull[i] += gdp[j] * f; pull[j] += gdp[i] * f; }
  for (let i = 0; i < n; i++) {
    const a = ids[i], w = pull[i];
    const c = W.c[a];
    const raw = w / worldGdp;
    if (!c.base.trade) c.base.trade = raw;
    const blockade = clamp(1 - modSum(c, 'blockade'), 0.3, 1);
    c.trade.idx = (raw / c.base.trade) * blockade * (1 - (c.tax.tar - c.base.tar) * 0.006) * (1 + modSum(c, 'trade') / 100) * perkMul(c, 'trade');
    if (!c.trade.lag) c.trade.lag = c.trade.idx;
    c.trade.lag = approach(c.trade.lag, c.trade.idx, 0.1);
    const vol = c.gdp * c.base.open * c.trade.idx;
    c.trade.exp = vol * (1 + (c.infra.port - c.base.infra.port) * 0.003 - (c.infl - c.base.infl) * 0.004);
    c.trade.imp = vol * c.base.impRatio * (1 + (c.growth - c.trendNow) * 0.02);
  }
}
/** Largest trading partners with their share of total trade. */
export function partners(W, a, n = 8) {
  const ids = alive(W).filter((b) => b !== a);
  const list = ids.map((b) => ({ id: b, w: (W.c[b].gdp / (dist(a, b) + 900)) * tradeAccess(W, a, b) }));
  const total = sum(list, (x) => x.w) || 1;
  const vol = W.c[a].trade.exp + W.c[a].trade.imp;
  return list.sort((x, y) => y.w - x.w).slice(0, n).map((x) => ({ id: x.id, share: x.w / total, volume: (vol * x.w) / total }));
}

/* ---------- growth ---------- */
/** Explains the growth target line by line, so the interface can show why the economy moves. */
export function growthFactors(W, c) {
  const b = c.base;
  const f = [];
  const add = (label, v) => { if (Math.abs(v) >= 0.005) f.push({ label, v }); };
  add('Structural trend', c.trendNow);
  add('Infrastructure', (infraIdx(c) - c.infraRef) * 0.11);
  add('Education and skills', (c.edu - b.edu) * 0.05);
  add('Technology', (c.tech - c.techRef) * 0.05);
  add('Tax burden', -(taxBurden(c) - b.burden) * 0.13);
  add('Trade access', (c.trade.idx - c.trade.lag) * 6);
  add('Private investment', (c.privPct - b.priv) * 0.13);
  add('Energy supply and price', -c.en.shortage * 0.3 - (c.en.price / b.enPrice - 1) * 1.6);
  add('Political stability', (c.stability - b.stability) * 0.035);
  add('Monetary stance', -c.stance * 0.55);
  add('Fiscal impulse', clamp((c.spendPct - c.spendLag) * 0.28, -3, 3));
  add('Debt overhang', -(Math.max(0, debtPct(W, c) - 90) - Math.max(0, b.debt - 90)) * 0.014);
  add('Inflation', -Math.max(0, c.infl - Math.max(6, b.infl)) * 0.06);
  add('World economy', W.cycle * (0.6 + b.open));
  add('Discoveries and doctrine', perk(c, 'growth'));
  if (c.id === W.player) add('Difficulty', DIFFICULTIES[W.difficulty].growth);
  const bySrc = {};
  for (const m of c.mods) if (m.k === 'growth') bySrc[m.src] = (bySrc[m.src] || 0) + m.v;
  for (const [s, v] of Object.entries(bySrc)) add(s, v);
  // Diminishing returns: skilled labour, land and capital run short when everything grows at once.
  const over = sum(f, (x) => x.v) - c.trendNow;
  if (over > 0) add('Capacity limits', 2.4 * (1 - Math.exp(-over / 2.4)) - over);
  return f;
}

export function stepEconomy(W, c) {
  const b = c.base;
  // Rich economies converge to slower trend growth.
  c.trendNow = b.trend > 1.8 ? 1.8 + (b.trend - 1.8) * clamp((b.gdppc / (gdppc(c) / W.priceIdx)) ** 0.4, 0.3, 1.2) : b.trend;
  const target = clamp(sum(growthFactors(W, c), (x) => x.v), -22, 16);
  c.growth = approach(c.growth, target, 0.32);
  c.gdp *= 1 + (c.growth + 2) / 400; // world dollar inflation of 2% a year
  c.infraRef += c.id === W.player ? 0.05 : 0.1; c.techRef += 0.12;

  // Prices
  const inflTarget = b.inflAnchor + (c.growth - c.trendNow) * 0.28 + (c.en.price / b.enPrice - 1) * 5 + (c.tax.tar - b.tar) * 0.07 + (c.tax.vat - b.vat) * 0.05 - c.stance * 1.3 + W.worldInfl + Math.max(0, b.unemp * 0.55 - unemployment(c)) * 0.35 + modSum(c, 'infl') + perk(c, 'infl');
  c.infl = clamp(approach(c.infl, inflTarget, 0.2), -3, 400);
  b.inflAnchor = approach(b.inflAnchor, b.inflAnchor > 6 ? 4 : 2.4, 0.012);

  // Private investment follows confidence; it is never public money.
  const confT = b.conf + (c.stability - b.stability) * 0.5 - (c.tax.corp - b.corp) * 0.9 + (infraIdx(c) - c.infraRef) * 0.6 + (creditScore(W, c) - b.credit) * 0.25 + (c.edu - b.edu) * 0.4 - warsOf(W, c.id).length * 10 + (c.bud.smb - b.bud.smb) * 6 + modSum(c, 'conf') + perk(c, 'conf');
  c.conf = clamp(approach(c.conf, clamp(confT, 2, 98), 0.2), 1, 99);
  c.privPct = clamp(b.priv + (c.conf - b.conf) * 0.11, 3, 40);
  recordPrivate(W, c, 'Domestic business investment', (c.gdp * c.privPct) / 400);
  c.privStock *= 0.988; // depreciation
}

/* ---------- people ---------- */
export function stepPopulation(W, c) {
  const b = c.base;
  c.birth = clamp(approach(c.birth, b.birth - (c.edu - b.edu) * 0.12 - Math.log2(Math.max(0.3, gdppc(c) / W.priceIdx / b.gdppc)) * 2 + (c.housing - b.housing) * 0.03 + (c.bud.welfare - b.bud.welfare) * 0.12, 0.05), 4, 48);
  c.death = clamp(approach(c.death, b.death - (c.health - b.health) * 0.07 + modSum(c, 'death') + perk(c, 'death'), 0.15), 1.5, 40);
  const pull = (c.approval - b.approval) * 0.03 - (unemployment(c) - b.unemp) * 0.12 + (c.growth - c.trendNow) * 0.12 - warsOf(W, c.id).length * 2.5;
  c.migr = clamp(approach(c.migr, b.migr + pull + modSum(c, 'migr'), 0.2), -40, 40);
  const rate = c.birth - c.death + c.migr;
  c.popGrowth = rate / 10;
  c.pop *= 1 + rate / 4000;

  const wfBefore = c.wf;
  c.part = approach(c.part, clamp(b.part + (c.edu - b.edu) * 0.0006 + (c.approval - b.approval) * 0.0002, 0.25, 0.62), 0.05);
  c.wf = c.pop * c.part;
  const wfg = c.wf / wfBefore - 1;
  // Labour demand: growth above trend creates jobs, growth below trend destroys them.
  c.jobs *= 1 + wfg + ((c.growth - c.trendNow) * 0.42) / 400;
  const structural = clamp(b.unemp - (c.edu - b.edu) * 0.05 - (c.bud.smb - b.bud.smb) * 1.2 + modSum(c, 'unemp') + perk(c, 'unemp'), 0.4, 60);
  const u = unemployment(c);
  c.jobs = c.wf * (1 - approach(u, structural, u < structural * 0.6 ? 0.16 : 0.06) / 100);
  c.jobs = clamp(c.jobs, c.wf * 0.3, c.wf * 0.998);

  // Services drift with funding relative to the starting settlement.
  const funded = (k) => clamp(c.bud[k] / (b.bud[k] || 0.1) - 1, -1, 1.5);
  c.edu = clamp(c.edu + funded('edu') * 0.45 + (c.infra.school - b.infra.school) * 0.004 - (c.edu - b.edu) * 0.01);
  c.health = clamp(c.health + funded('health') * 0.6 + (c.infra.hospital - b.infra.hospital) * 0.006 - (c.health - b.health) * 0.02 - warsOf(W, c.id).length * 0.3);
  c.housing = clamp(c.housing + funded('housing') * 0.5 - Math.max(0, c.popGrowth - b.popGrowth) * 0.3 - (c.housing - b.housing) * 0.015);
  c.tech = clamp(c.tech + 0.12 + funded('research') * 0.4 + (c.edu - b.edu) * 0.008, 0, 130);
}

export function approvalFactors(W, c) {
  const b = c.base, g = GOVERNMENTS[c.gov];
  const f = [];
  const add = (label, v) => { if (Math.abs(v) >= 0.05) f.push({ label, v }); };
  add('Baseline', b.approval + g.approval - GOVERNMENTS[b.gov].approval);
  add('Jobs', -(unemployment(c) - b.unemp) * 1.7);
  add('Growth', clamp(c.growth - c.trendNow, -8, 6) * 1.7);
  add('Cost of living', -clamp(c.infl - Math.min(b.infl, 6) - 0.5, -2, 25) * 0.85);
  add('Taxes', -(taxBurden(c) - b.burden) * 1.15);
  add('Health and education', (c.health - b.health) * 0.35 + (c.edu - b.edu) * 0.25);
  add('Welfare', (c.bud.welfare - b.bud.welfare) * 1.5);
  add('Housing', (c.housing - b.housing) * 0.3);
  add('Infrastructure', (infraIdx(c) - c.infraRef) * 0.45);
  add('Power cuts and energy bills', -c.en.shortage * 1.1 - (c.en.price / b.enPrice - 1) * 7);
  add('War weariness', -sum(warsOf(W, c.id), (w) => (w.att.includes(c.id) ? w.exA * 0.32 : w.exD * 0.16)));
  add('Mobilisation', -c.mob * 3);
  add('Discoveries and doctrine', perk(c, 'approval'));
  if (c.id === W.player) add('Difficulty', DIFFICULTIES[W.difficulty].approval);
  const bySrc = {};
  for (const m of c.mods) if (m.k === 'approval') bySrc[m.src] = (bySrc[m.src] || 0) + m.v;
  for (const [s, v] of Object.entries(bySrc)) add(s, v);
  return f;
}
export function stepSociety(W, c) {
  c.approval = clamp(approach(c.approval, clamp(sum(approvalFactors(W, c), (x) => x.v), 2, 97), 0.22), 1, 99);
  const g = GOVERNMENTS[c.gov], b = c.base;
  const sec = (c.bud.security / (b.bud.security || 0.1) - 1) * 8 * g.secMult;
  const t = b.stability + g.stability - GOVERNMENTS[b.gov].stability + (c.approval - b.approval) * 0.55 + sec - Math.max(0, c.infl - Math.max(8, b.infl)) * 0.4 - Math.max(0, unemployment(c) - b.unemp) * 0.5 + modSum(c, 'stability') + perk(c, 'stability');
  c.stability = clamp(approach(c.stability, clamp(t, 2, 98), 0.18), 1, 99);
}

/* ---------- public finances ---------- */
export const BUDGET = {
  welfare: { name: 'Welfare and pensions', cat: 'services', max: 26, text: 'Income support and pensions. Moves approval directly.' },
  health: { name: 'Health', cat: 'services', max: 15, text: 'Lowers mortality, raises approval over time.' },
  edu: { name: 'Education', cat: 'services', max: 12, text: 'Slow, lasting gains in skills and growth.' },
  housing: { name: 'Housing support', cat: 'services', max: 6, text: 'Eases shortages caused by population growth.' },
  research: { name: 'Research and technology', cat: 'services', max: 6, text: 'Raises the technology level and later growth.' },
  smb: { name: 'Small-business support', cat: 'services', max: 5, text: 'Lowers structural unemployment, lifts confidence.' },
  security: { name: 'Police and internal security', cat: 'services', max: 6, text: 'Improves stability and counter-intelligence.' },
  admin: { name: 'Public administration', cat: 'services', max: 12, text: 'Running the state. Deep cuts reduce tax collection.' },
  defence: { name: 'Defence', cat: 'defence', max: 20, text: 'Pays, equips and trains the armed forces.' },
};

export const resourceRevenue = (W, c) => (c.gdp * c.base.resPctGdp * (0.35 + 0.65 * W.fuelIdx)) / 100;

/** Annualised view of the budget at today's settings – used by the player's planning screen. */
export function budgetPreview(W, c) {
  const t = taxTake(c);
  const g = c.gdp / 100;
  const holiday = sum(c.contracts, (k) => k.taxLoss || 0);
  const lendIn = W.loans.filter((l) => l.from === c.id);
  const lendOut = W.loans.filter((l) => l.to === c.id);
  const revenue = [
    ['Income tax', t.inc * g], ['Corporate tax', Math.max(0, t.corp * g - holiday)], ['Sales tax (VAT)', t.vat * g],
    ['Customs duties', (c.trade.imp * c.tax.tar) / 100 * 0.6], ['Resource royalties', resourceRevenue(W, c)],
    ['Loan income', sum(lendIn, (l) => (l.left * l.rate) / 100)],
  ];
  const energy = energyTradeAnnual(W, c);
  if (energy > 0) revenue.push(['Electricity exports', energy]);
  const spending = Object.entries(BUDGET).map(([k, v]) => [v.name, c.bud[k] * g]);
  spending.push(['Infrastructure maintenance', (maintNeed(W, c) * c.bud.maint) / 100]);
  spending.push(['Interest on debt', (c.bonds * c.rate) / 100 + sum(lendOut, (l) => (l.left * l.rate) / 100)]);
  if (energy < 0) spending.push(['Electricity imports', -energy]);
  const committed = sum(c.commits, (m) => m.amt * Math.min(4, m.q));
  if (committed < 0) spending.push(['Ongoing commitments', -committed]); else if (committed > 0) revenue.push(['Ongoing income agreements', committed]);
  const projects = sum(c.projects, (p) => (p.stateLeft / Math.max(1, p.left)) * Math.min(4, p.left));
  if (projects) spending.push(['Public projects', projects]);
  const war = sum(warsOf(W, c.id), () => warCost(W, c) * 4);
  if (war) spending.push(['War operations', war]);
  const rev = sum(revenue, (x) => x[1]), exp = sum(spending, (x) => x[1]);
  const principal = sum(lendOut, (l) => l.pay * Math.min(4, l.q)) - sum(lendIn, (l) => l.pay * Math.min(4, l.q));
  return { revenue, spending, rev, exp, balance: rev - exp, principal };
}
export const warCost = (W, c) => (c.gdp * (0.25 + c.mob * 0.3) + milNeed(W, c) * 0.6) / 100;
export function energyTradeAnnual(W, c) {
  let v = 0;
  for (const t of W.treaties) if (t.type === 'energy') { if (t.a === c.id) v += (t.twh * t.price) / 1000; if (t.b === c.id) v -= (t.twh * t.price) / 1000; }
  return v - (c.en.spot * c.en.spotPrice) / 1000;
}

export function stepBudget(W, c) {
  const q = 0.25, g = (c.gdp / 100) * q, t = taxTake(c);
  const adm = clamp(0.8 + 0.2 * (c.bud.admin / (c.base.bud.admin || 1)), 0.7, 1.04);
  post(W, c, 'tax', 'Income tax', t.inc * g * adm);
  const holiday = sum(c.contracts, (k) => k.taxLoss || 0) * q;
  post(W, c, 'tax', 'Corporate tax', Math.max(0, t.corp * g * adm - holiday));
  post(W, c, 'tax', 'Sales tax (VAT)', t.vat * g * adm);
  post(W, c, 'customs', 'Customs duties', ((c.trade.imp * c.tax.tar) / 100) * 0.6 * q);
  post(W, c, 'resource', 'Resource royalties', resourceRevenue(W, c) * q);
  for (const [k, v] of Object.entries(BUDGET)) post(W, c, v.cat, v.name, -c.bud[k] * g);
  post(W, c, 'maintenance', 'Infrastructure maintenance', -((maintNeed(W, c) * c.bud.maint) / 100) * q);

  const energy = energyTradeAnnual(W, c) * q;
  if (energy) post(W, c, 'energy', energy > 0 ? 'Electricity exports (net)' : 'Electricity imports (net)', energy);
  for (const m of c.commits) { post(W, c, m.cat || 'events', m.label, m.amt); m.q -= 1; }
  c.commits = c.commits.filter((m) => m.q > 0);

  // Maintenance decides whether infrastructure holds its level.
  const gap = (c.bud.maint - 100) / 100;
  for (const k of Object.keys(c.infra)) c.infra[k] = clamp(c.infra[k] + gap * (gap < 0 ? 1.1 : 0.45) - 0.03, 1, 120);
}

export function stepDebt(W, c) {
  post(W, c, 'interest', 'Interest on government bonds', -(c.bonds * c.rate) / 400);
  // About 3% of the stock matures each quarter and is refinanced at today's yield.
  const y = marketYield(W, c);
  c.rate = approach(c.rate, y, 0.03);
  if (c.defaultQ > 0) c.defaultQ -= 1;
}
/** Bilateral loans: interest plus principal, booked on both sides. */
export function stepLoans(W) {
  for (const l of W.loans) {
    const to = W.c[l.to], from = l.from === 'FUND' ? null : W.c[l.from];
    const interest = (l.left * l.rate) / 400, principal = Math.min(l.left, l.pay);
    const lender = from ? from.name : 'International Stability Fund';
    post(W, to, 'interest', `Loan interest – ${lender}`, -interest);
    post(W, to, 'debt', `Loan repayment – ${lender}`, -principal);
    if (from) { post(W, from, 'interest', `Loan interest – ${to.name}`, interest); post(W, from, 'debt', `Loan repaid – ${to.name}`, principal); }
    l.left -= principal; l.q -= 1;
  }
  W.loans = W.loans.filter((l) => l.q > 0 && l.left > 1e-9);
}

/** Close the quarter: cover shortfalls with explicit, visible financing. */
/** Cash the debt office keeps in the player's treasury, as a share of GDP. */
export const CASH_FLOOR = 0.006;
export function closeQuarter(W, c) {
  const flow = c.fl.rev - c.fl.exp;
  c.balance = flow;
  c.balancePct = approach(c.balancePct ?? (flow / c.gdp) * 400, (flow / c.gdp) * 400, 0.5);
  c.spendPct = (c.fl.exp / c.gdp) * 400;
  c.spendLag = c.spendLag ? approach(c.spendLag, c.spendPct, 0.25) : c.spendPct;
  const isPlayer = c.id === W.player;
  const buffer = c.gdp * (isPlayer ? 0.002 : 0.01);
  // The debt office can finance a planned deficit at the market rate; only what it cannot place becomes an emergency.
  if (isPlayer && W.autoBonds !== false && c.treasury < c.gdp * CASH_FLOOR) {
    const sell = Math.min(c.gdp * CASH_FLOOR - c.treasury, borrowingRoom(W, c));
    if (sell > 0) issueBonds(W, c, sell, marketYield(W, c), 'Bonds sold by the debt office');
  }
  if (c.treasury < 0 || (!isPlayer && c.treasury < buffer)) {
    let need = buffer - c.treasury;
    const room = borrowingRoom(W, c);
    const loan = Math.min(need, room);
    if (loan > 0) { issueBonds(W, c, loan, marketYield(W, c) + (isPlayer ? 1 : 0), isPlayer ? 'Emergency bond issue' : 'Bonds'); need -= loan; if (isPlayer) W.alerts.push({ lvl: 'warn', t: 'Emergency bonds sold', d: 'Cash ran out, so the debt office borrowed at a one-point premium.', go: 'economy' }); }
    if (need > 1e-9 && c.reserves > 0) { const r = Math.min(need, c.reserves); c.reserves -= r; post(W, c, 'reserves', 'National reserves drawn down', r); need -= r; if (isPlayer) W.alerts.push({ lvl: 'bad', t: 'Reserves used to pay bills', d: 'Lenders refused new bonds. Reserves covered the gap.', go: 'economy' }); }
    if (need > 1e-9) { // monetary financing: visible, inflationary, last resort
      post(W, c, 'debt', 'Central bank financing', need); c.bonds += need;
      addMod(c, 'infl', clamp((need / c.gdp) * 900, 0.5, 25), 6, 'Money printing');
      c.noCredit = (c.noCredit || 0) + 1;
      if (isPlayer) W.alerts.push({ lvl: 'bad', t: 'Central bank is printing money', d: 'No lender and no reserves are left. Inflation will follow.', go: 'economy' });
    } else c.noCredit = Math.max(0, (c.noCredit || 0) - 1);
  } else if (!isPlayer && c.treasury > buffer * 3) {
    const extra = c.treasury - buffer * 2;
    const paid = c.bonds > c.gdp * 0.08 ? repayBonds(W, c, extra) : 0;
    if (extra > paid) { const r = extra - paid; c.reserves += r; post(W, c, 'reserves', 'Moved to reserves', -r); }
  }
  // Central-bank accumulation from the external balance (not treasury money).
  const cb = (c.trade.exp - c.trade.imp) * 0.25 * 0.12;
  c.reserves = Math.max(0, c.reserves + cb);
  c.cbFlow = cb;
}

export function stepMods(c) { for (const m of c.mods) m.q -= 1; c.mods = c.mods.filter((m) => m.q > 0); }

/** AI governments steer their own budgets towards goals and solvency. */
export function aiBudget(W, c) {
  const p = PERSONAS[c.persona], d = debtPct(W, c), bal = c.balancePct ?? -2;
  const b = c.base;
  const cut = (k, f) => { c.bud[k] = clamp(c.bud[k] * f, b.bud[k] * 0.55, b.bud[k] * 1.8); };
  const sustainable = -(c.growth + 2) * Math.min(d, 90) / 100 - 0.5;
  if (bal < sustainable - 1 || c.noCredit) { for (const k of ['welfare', 'admin', 'housing', 'research', 'smb']) cut(k, 0.985); c.tax.vat = clamp(c.tax.vat + 0.12, 0, 27); c.tax.inc = clamp(c.tax.inc + 0.1, 0, 48); } else if (bal > sustainable + 1.5) {
    for (const k of ['welfare', 'health', 'edu']) cut(k, 1.012);
    if (c.goal === 'growth' || c.persona === 'trader') c.tax.corp = clamp(c.tax.corp - 0.1, 9, 40);
  }
  if (c.approval < 35) cut('welfare', 1.01);
  const threatened = (c.threat || 0) > 0.6 || warsOf(W, c.id).length;
  const milTarget = b.bud.defence * p.mil * (threatened ? 1.35 : 1) * (c.goal === 'security' ? 1.1 : c.goal === 'debt' ? 0.9 : 1);
  c.bud.defence = approach(c.bud.defence, milTarget, 0.06);
  c.bud.edu = approach(c.bud.edu, b.bud.edu * (c.goal === 'growth' ? 1.08 : 1), 0.03);
  c.stance = c.infl > Math.max(5, b.inflAnchor + 2.5) ? 1 : c.growth < 0 && c.infl < 4 ? -1 : 0;
  // Routine public works keep AI infrastructure moving at the pace of its budget.
  const works = p.infra * (c.goal === 'growth' ? 1.15 : 1) * clamp(1 + (bal - sustainable) * 0.05, 0.4, 1.3) * 0.2;
  const order = Object.keys(c.infra);
  const k = order[(W.round + INDEX[c.id]) % order.length];
  if (!warsOf(W, c.id).length) { c.infra[k] = clamp(c.infra[k] + works * 5, 1, 110); post(W, c, 'projects', 'Public works', -(c.gdp * works * 0.35) / 100); }
}
export { debtOf, debtPct, IDS };
