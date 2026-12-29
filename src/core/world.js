/** Builds a fresh campaign from the default country data. */
import { COUNTRIES, ORGS, PACTS } from '../data/countries.js';
import { DEMOCRACIES, GOVERNMENTS } from '../data/governments.js';
import { INFRA } from '../data/projects.js';
import { clamp } from './util.js';
import { LANDLOCKED, INDEX } from './geo.js';
import { SOURCES, demandGuess, stepEnergy } from '../sim/energy.js';
import { infraIdx, computeTrade, taxTake, resourceRevenue, creditScore, maintNeed, taxBurden } from '../sim/economy.js';
import { milScore } from '../sim/military.js';
import { assess, chooseGoal } from '../sim/ai.js';
import { makeObjectives } from '../sim/score.js';
import { blankResearch } from '../sim/research.js';
import { refreshPerks, envoyMax } from '../sim/perks.js';

/** States whose budget rests on oil, gas or mining: share of GDP collected as royalties. */
const PETRO = { SAU: 17, ARE: 12, QAT: 16, KWT: 24, OMN: 17, BHR: 11, BRN: 18, IRQ: 26, IRN: 8, LBY: 24, DZA: 13, AGO: 10, NGA: 5, GNQ: 12, COG: 13, GAB: 10, TKM: 11, AZE: 14, KAZ: 6, RUS: 7, NOR: 10, VEN: 9, GUY: 7, TLS: 18, TCD: 7, SSD: 14, BWA: 8, COD: 4, MNG: 6, TTO: 6 };

function backcast(d, years) {
  if (!years) return d;
  const trend = d.trend > 4 ? d.trend * 1.25 : d.trend; // fast growers were further behind
  const poor = (d.gdp / d.pop) < 5;
  const popG = clamp((poor ? 2.3 : 0.7) - (['EE'].includes(d.region) ? 0.8 : 0), -0.4, 2.6);
  const f = years > 0 ? 1 / (1 + (Math.max(0.4, trend) + 1.6) / 100) ** years : (1 + (Math.max(0.4, d.trend) + 1.6) / 100) ** -years;
  const pf = years > 0 ? 1 / (1 + popG / 100) ** years : (1 + (popG * 0.8) / 100) ** -years;
  const green = years > 0 ? clamp(1 - years / 26, 0.04, 1) : 1 + -years * 0.06;
  const m = [...d.mix];
  const g0 = m[3] + m[4], g1 = Math.min(g0 * green, 70);
  if (g0) { m[3] *= g1 / g0; m[4] *= g1 / g0; const diff = g0 - g1; m[0] = Math.max(0, m[0] + diff); if (d.mix[0] + diff < 0) m[2] += d.mix[0] + diff; }
  // Public debt was lower two decades ago and is projected to be a little higher by 2035.
  return { ...d, gdp: d.gdp * f, pop: d.pop * pf, mix: m, debt: d.debt * clamp(1 - years * 0.018, 0.55, 1.08) };
}

function makeCountry(src, W) {
  const d = backcast(src, 2025 - W.startYear);
  const i = INDEX[d.id];
  const pc = (d.gdp / d.pop) * 1000, lg = Math.log10(pc / 1000); // lg: 0 at $1k, 1 at $10k, 1.7 at $50k
  const jitter = ((i * 37) % 11) - 5;
  const rich = clamp((lg + 0.4) / 2.2, 0, 1);
  const edu = clamp(28 + rich * 58 + jitter * 0.6 + (d.region === 'EE' ? 8 : 0), 12, 92);
  const health = clamp(32 + rich * 52 + jitter * 0.5, 15, 90);
  const housing = clamp(38 + rich * 34 - jitter * 0.6, 20, 82);
  const tech = clamp(14 + rich * 62 + (['USA', 'KOR', 'JPN', 'TWN', 'DEU', 'ISR', 'CHN', 'SWE', 'CHE', 'FIN', 'NLD', 'SGP', 'GBR'].includes(d.id) ? 12 : 0) + (d.id === 'IND' ? 14 : 0), 8, 95);
  const infra = {};
  const lvl = clamp(20 + rich * 58 + (d.id === 'CHN' ? 14 : 0), 12, 90);
  Object.keys(INFRA).forEach((k, n) => { infra[k] = clamp(lvl + (((i + 3) * (n + 7)) % 13) - 6, 8, 95); });
  if (LANDLOCKED.has(d.id)) infra.port = clamp(infra.port * 0.45, 5, 40);

  const stability = clamp(38 + rich * 34 + GOVERNMENTS[d.gov].stability + (d.persona === 'survivor' ? -4 : 3) - (d.infl > 20 ? 9 : 0) - (d.unemp > 15 ? 5 : 0), 14, 90);
  const approval = clamp(48 + jitter - (d.infl > 15 ? 7 : 0) + (d.trend > 4 ? 4 : 0), 30, 62);
  const conf = clamp(36 + rich * 30 + GOVERNMENTS[d.gov].conf + d.trend * 1.2 - (d.infl > 15 ? 10 : 0), 14, 88);

  // Public finances
  const petro = PETRO[d.id];
  const RW = { o: 0.5, g: 0.35, m: 0.45, d: 0.3, u: 0.1, i: 0.2, l: 0.15, r: 0.15, c: 0.15, a: 0, t: 0.1 };
  const royal = petro ?? Math.min(3, d.resources.reduce((s, r) => s + (RW[r] || 0), 0) * (pc < 15000 ? 1.4 : 0.5));
  let revShare = 14.5 + 11 * clamp(lg, 0, 1.75) + (d.region === 'EU' ? 8 : d.region === 'EE' ? 7 : 0) + (d.id === 'USA' || d.id === 'CHE' || d.id === 'SGP' || d.id === 'IRL' || d.id === 'TWN' || d.id === 'KOR' ? -4 : 0);
  if (d.gov === 'absolute') revShare = Math.max(royal + 7, 26);
  const inc = clamp(10 + 13 * clamp(lg, 0, 1.75) + (d.region === 'EU' ? 4 : 0) + (jitter % 3), 4, 42) * (d.gov === 'absolute' ? 0.2 : 1);
  const corp = clamp(23 + (jitter % 4) - (['IRL', 'HUN', 'SGP', 'ARE', 'BGR', 'CYP'].includes(d.id) ? 9 : 0), 9, 32);
  const vat = clamp(13 + (d.region === 'EU' || d.region === 'EE' ? 7 : 0) + (jitter % 3) - (d.id === 'USA' ? 6 : 0) - (d.gov === 'absolute' ? 6 : 0), 4, 25);
  const tar = clamp(11 - rich * 9 + (d.persona === 'isolationist' ? 4 : 0), 1.5, 18);
  const debt = d.debt;
  const rateBase = d.id === 'JPN' ? 0.9 : clamp(2.3 + clamp(d.infl, 0, 14) * 0.22 + (pc < 5000 ? 1.6 : 0) - (debt > 120 && rich > 0.8 ? 0.5 : 0), 1.5, 7.5);
  const interest = (debt * rateBase) / 100;
  const deficit = petro && d.gov === 'absolute' ? -0.5 : clamp(1.2 + debt / 60 - (d.trend > 5 ? -1 : 0), 0.8, 4.4) * (d.region === 'EU' && debt < 60 ? 0.5 : 1);
  const c = {
    id: d.id, name: d.name, capital: d.capital, region: d.region, gov: d.gov, persona: d.persona, resources: d.resources, owner: null, overlord: null,
    pop: d.pop, gdp: d.gdp, growth: d.trend, trendNow: d.trend, infl: d.infl,
    birth: clamp(38 - 12.5 * Math.log10(pc / 500) + ({ EAS: -5, EE: -4, SEA: -2, SA: -2, CS: 5, EU: 1, ME: 3, NA: 2, NF: 4 }[d.region] || 0), 6.5, 42),
    death: clamp(6.6 + (pc < 3000 ? 1.8 : 0) + ({ EE: 6, EU: 3, NA: 2 }[d.region] || 0) + (d.id === 'JPN' ? 6 : 0), 3, 15),
    migr: clamp((lg - 1.05) * 3.4, -3, 4), popGrowth: 0,
    part: clamp({ EAS: 0.52, SEA: 0.5, EU: 0.49, EE: 0.47, NA: 0.49, SA: 0.47, SAS: 0.38, ME: 0.37, NF: 0.31, WAF: 0.36, CAF: 0.38, EAF: 0.43, SAF: 0.41, CS: 0.42, OC: 0.5, CA: 0.45 }[d.region] + (d.gov === 'absolute' ? 0.15 : 0), 0.3, 0.6),
    tax: { inc, corp, vat, tar }, taxEff: 1, stance: 0,
    bud: { maint: 100 }, treasury: 0, bonds: (d.gdp * debt) / 100, rate: rateBase, reserves: 0,
    edu, health, housing, tech, techRef: tech, infra, infraRef: 0,
    approval, stability, conf, privPct: 0, privStock: d.gdp * 2.1,
    trade: { idx: 1, lag: 0, exp: 0, imp: 0 }, en: null, mil: null, mob: 0, recruit: 1,
    mods: [], projects: [], hiring: [], contracts: [], commits: [], fl: { rev: 0, exp: 0 }, balancePct: -deficit, defaultQ: 0, noCredit: 0,
    goal: 'growth', goalUntil: 0, rival: null, threat: 0, acts: [],
  };
  const resPct = clamp(6 + (petro ? 14 : 0) + (['CHN', 'JPN', 'CHE', 'TWN', 'SGP', 'SAU', 'RUS', 'IND', 'KOR', 'THA'].includes(d.id) ? 14 : 0) + (pc < 3000 ? 3 : 0) - (d.id === 'USA' ? 5 : 0), 1, 40);
  c.reserves = (d.gdp * resPct) / 100;
  c.treasury = (d.gdp * 1.2) / 100;
  c.wf = c.pop * c.part; c.jobs = c.wf * (1 - d.unemp / 100);
  c.infraRef = infraIdx(c);
  c.base = {
    trend: d.trend, gdppc: pc, gdp0: d.gdp, debt, unemp: d.unemp, infl: d.infl, inflAnchor: d.infl, gov: d.gov, edu, health, housing, tech, infra: { ...infra }, approval, stability, conf,
    birth: c.birth, death: c.death, migr: c.migr, part: c.part, burden: taxBurden(c), corp, vat, tar, resPct, resPctGdp: royal, popGrowth: (c.birth - c.death + c.migr) / 10,
    open: clamp(0.62 - 0.11 * Math.log10(d.gdp), 0.12, 0.6), impRatio: clamp(1.03 - (petro ? 0.18 : 0) + (pc < 3000 ? 0.12 : 0) - (['CHN', 'DEU', 'KOR', 'IRL', 'NLD', 'SGP', 'TWN'].includes(d.id) ? 0.1 : 0) + (['USA', 'GBR', 'IND'].includes(d.id) ? 0.14 : 0), 0.7, 1.4),
    credit: clamp(24 + rich * 62 - Math.max(0, debt - 60) * 0.12 + (d.persona === 'survivor' ? -5 : 0) - (d.infl > 15 ? 12 : 0) + (d.gov === 'junta' ? -8 : 0) + (petro && rich > 0.7 ? 5 : 0), 8, 95),
    priv: clamp(17 + d.trend * 0.9 + (d.persona === 'industrialist' ? 3 : 0), 11, 28), yieldAdj: 0, fuelHome: d.resources.some((r) => 'ogc'.includes(r)),
  };
  c.privPct = c.base.priv;
  c.popGrowth = c.base.popGrowth;

  // Energy
  const demand = d.pop * demandGuess(pc, d.region);
  c.en = { demand, cap: {}, stor: ((demand * 1000) / 365) * 0.02 * rich, price: 0, shortage: 0, spot: 0, spotPrice: 0, imp: 0, exp: 0, margin: 0, curtailed: 0, clean: 0, out: {} };
  ['fossil', 'nuclear', 'hydro', 'wind', 'solar'].forEach((k, n) => { c.en.cap[k] = (demand * 1.05 * d.mix[n]) / 100 / (SOURCES[k].cf * 8.76); });
  c.en.cap.fossil += (demand * 0.06) / (SOURCES.fossil.max * 8.76); // reserve plants

  // Armed forces
  const navyShare = LANDLOCKED.has(d.id) ? 0 : clamp(0.1 + (d.persona === 'hegemon' ? 0.06 : 0) + (borderless(d.id) ? 0.12 : 0), 0, 0.3), airShare = clamp(0.1 + rich * 0.12, 0.08, 0.24);
  const perHead = ((d.gdp * d.def) / 100 / d.active) * 1000; // $k per soldier
  const eq = clamp(20 + 22 * Math.log10(Math.max(1, perHead)), 12, 92);
  const tr = clamp(30 + rich * 34 + (d.persona === 'militarist' ? 8 : 0) + (d.persona === 'hegemon' ? 6 : 0), 20, 82);
  c.mil = {
    army: { p: d.active * (1 - navyShare - airShare), e: eq, t: tr }, navy: { p: d.active * navyShare, e: navyShare ? clamp(eq + 2, 5, 95) : 5, t: tr }, air: { p: d.active * airShare, e: clamp(eq + 3, 5, 95), t: tr },
    def: clamp(24 + rich * 22 + (d.persona === 'militarist' || d.persona === 'isolationist' ? 12 : 0)), intel: clamp(18 + rich * 42 + (['USA', 'GBR', 'RUS', 'CHN', 'ISR', 'FRA'].includes(d.id) ? 22 : 0)), nuke: d.nuclear, ratio: 1,
    alloc: { army: 50, navy: navyShare ? 22 : 0, air: navyShare ? 28 : 50 },
  };
  c.base.alloc = { ...c.mil.alloc };
  c.base.mil = JSON.parse(JSON.stringify({ army: c.mil.army, navy: c.mil.navy, air: c.mil.air }));
  c.base.milP = d.active; c.base.milE = (c.mil.army.e + c.mil.navy.e + c.mil.air.e) / 3; c.base.milNeed = d.def;

  // Calibrate tax efficiency and spread spending so the books start where the data says they are.
  const raw = taxTake(c), customs = (c.gdp * c.base.open * c.base.impRatio * tar * 0.6) / 100 / c.gdp * 100;
  c.taxEff = clamp((revShare - royal - customs) / (raw.inc + raw.corp + raw.vat), 0.15, 1.6);
  const t2 = taxTake(c), rev = t2.inc + t2.corp + t2.vat + customs + royal;
  const maint = (maintNeed(W, c) / c.gdp) * 100;
  const total = Math.max(rev + deficit - interest, d.def + maint + 7);
  const free = total - d.def - maint;
  const SH = { welfare: 0.2 + rich * 0.17, health: 0.17, edu: 0.17, admin: 0.2 - rich * 0.07, security: 0.07 - rich * 0.02, research: 0.01 + rich * 0.03, housing: 0.04, smb: 0.03 };
  const tot = Object.values(SH).reduce((a, b) => a + b, 0);
  for (const [k, v] of Object.entries(SH)) c.bud[k] = (free * v) / tot;
  c.bud.defence = d.def;
  c.base.bud = { ...c.bud };
  return c;
}
const borderless = (id) => ['GBR', 'JPN', 'AUS', 'NZL', 'PHL', 'IDN', 'TWN', 'SGP', 'CUB', 'LKA', 'ISL'].includes(id);

export function createWorld({ player, name, gov, difficulty, startYear, speed, seed, doctrine = 'none' }) {
  const W = {
    v: 2, id: `w${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`, startYear: +startYear, round: 1, player, difficulty, speed, seed: seed ?? Math.floor(Math.random() * 2 ** 31), uid: 1, dipRev: 0,
    priceIdx: 1, fuelIdx: 1, cycle: 0, worldRate: 0, worldInfl: 0, c: {}, rel: {}, orgs: JSON.parse(JSON.stringify(ORGS)), treaties: [], loans: [], wars: [], warLog: [], casus: [], intel: {}, cool: {}, queue: [],
    events: [], news: [], alerts: [], reports: [], hist: [], decisions: [], ledger: [], privLedger: [], openTreasury: 0, envoys: 3, agents: 1, over: null, objectives: [], score: 0, stats: { projects: 0, treaties: 0, warsWon: 0, warsLost: 0, decisions: 0 },
  };
  for (const d of COUNTRIES) W.c[d.id] = makeCountry(d, W);
  const P = W.c[player];
  if (name?.trim()) P.name = name.trim().slice(0, 40);
  if (gov && gov !== P.gov) P.gov = gov;
  for (const [a, b] of PACTS) W.treaties.push({ uid: W.uid++, type: 'alliance', a, b, start: 1, end: 41 });
  for (const c of Object.values(W.c)) {
    stepEnergy(W, c); c.base.enPrice = c.en.price;
    // Make today's market yield match the interest already being paid.
    c.base.credit = clamp(c.base.credit, 8, 95);
    const s = creditScore(W, c); c.base.yieldAdj = clamp(c.rate + 0.4 - (2 + ((100 - s) / 100) ** 1.7 * 14), -7, 3);
  }
  computeTrade(W);
  for (const c of Object.values(W.c)) { assess(W, c.id); chooseGoal(W, c.id); c.goalUntil = 4 + (INDEX[c.id] % 12); }
  W.openTreasury = P.treasury;
  W.prevPower = milScore(P);
  W.objectives = makeObjectives(W);
  W.research = blankResearch(); W.doctrine = doctrine;
  refreshPerks(W);
  W.envoys = envoyMax(W);
  return W;
}
/** Adds what newer versions expect to a campaign from an older save. Nothing the player achieved is changed. */
export function upgrade(W) {
  W.research ||= blankResearch();
  W.doctrine ||= 'none';
  for (const c of Object.values(W.c)) c.en.cap.fusion ??= 0;
  W.stats.opened ??= Math.max(0, W.stats.projects - W.c[W.player].projects.filter((p) => !p.contract).length);
  refreshPerks(W);
  return W;
}
export { DEMOCRACIES, resourceRevenue };
