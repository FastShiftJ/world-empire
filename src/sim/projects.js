/** Construction pipeline and private investment contracts. Nothing pays off before it is finished. */
import { PROJECTS, SIZES, FUNDING } from '../data/projects.js';
import { clamp, sum, chance } from '../core/util.js';
import { post, recordPrivate } from '../core/ledger.js';
import { applyFx } from './effects.js';
import { SOURCES, capacityFor, batterySize, addCapacity } from './energy.js';
import { addMod, taxTake, infraIdx } from './economy.js';
import { LANDLOCKED } from '../core/geo.js';
import { GOVERNMENTS } from '../data/governments.js';
import { shiftRel, remember, relation } from './relations.js';
import { perkMul } from './perks.js';
import { TECHS } from '../data/research.js';

/** Full quotation for a project: cost, time, jobs and who pays. */
export function quote(W, c, key, size = 'm', funding = 'public') {
  const p = PROJECTS[key], s = SIZES[size], f = FUNDING[funding];
  let cost, amount = null, unit = '';
  if (p.gw) { amount = capacityFor(c, key, p.share * s.m); cost = amount * p.gw * W.priceIdx; unit = 'GW'; } else if (p.gwh) { amount = batterySize(c, p.share * s.m); cost = amount * p.gwh * W.priceIdx; unit = 'GWh'; } else cost = ((p.cost * c.gdp) / 100) * s.m;
  cost *= perkMul(c, 'buildCost') * (key === 'nuclear' ? perkMul(c, 'nuclearCost') : 1);
  const reform = GOVERNMENTS[c.gov].reform;
  const q = Math.max(2, Math.round((p.q * s.t * perkMul(c, 'buildTime')) / reform + (funding === 'private' ? 1 : 0)));
  const state = cost * f.state;
  return { key, size, funding, cost, state, private: cost - state, q, amount, unit, buildJobs: (c.wf * p.build * s.m) / 100, jobs: (c.wf * p.jobs * s.m) / 100, scale: s.m, share: (p.share || 0) * s.m };
}
export function blocker(W, c, key, funding) {
  const p = PROJECTS[key];
  if (p.tech && !W.research?.done[p.tech]) return `Needs research: ${TECHS[p.tech].name}.`;
  if (p.once && (W.built?.[key] || c.projects.some((x) => x.key === key))) return 'This landmark exists only once.';
  if (p.coast && LANDLOCKED.has(c.id)) return 'Needs access to the sea.';
  if (!p.fund.includes(funding)) return 'This funding model is not available for this project.';
  if (c.projects.length >= 12) return 'The construction sector is at capacity (12 projects).';
  if (funding === 'private' && c.conf < 38) return `Investors want confidence of at least 38. It is ${Math.round(c.conf)}.`;
  if (funding === 'ppp' && c.conf < 28) return `Private partners want confidence of at least 28. It is ${Math.round(c.conf)}.`;
  return '';
}
export function startProject(W, c, key, size, funding) {
  const why = blocker(W, c, key, funding);
  if (why) return { ok: false, why };
  const o = quote(W, c, key, size, funding);
  c.projects.push({ uid: W.uid++, key, name: PROJECTS[key].name, size, funding, cost: o.cost, stateCost: o.state, stateLeft: o.state, privLeft: o.private, q: o.q, left: o.q, buildJobs: o.buildJobs, jobs: o.jobs, scale: o.scale, share: o.share, hired: 0, start: W.round });
  return { ok: true, o };
}
/** Cancelling stops future payments but forfeits what was spent and costs a termination fee. */
export function cancelProject(W, c, uid) {
  const i = c.projects.findIndex((p) => p.uid === uid);
  if (i < 0) return null;
  const p = c.projects[i];
  const fee = (p.stateLeft + p.privLeft) * 0.12;
  post(W, c, 'projects', `Termination fee – ${p.name}`, -fee);
  addMod(c, 'conf', p.funding === 'public' ? -1 : -4, 6, 'Cancelled projects');
  if (p.contract) terminateContract(W, c, p.contract, true);
  c.jobs -= p.hired || 0;
  c.projects.splice(i, 1);
  return { p, fee };
}

export function stepProjects(W, c, report) {
  for (const p of c.projects) {
    const state = p.stateLeft / p.left, priv = p.privLeft / p.left;
    if (state) post(W, c, 'projects', p.name, -state);
    if (priv) recordPrivate(W, c, p.investor ? `${p.name} (${p.investor})` : p.name, priv);
    p.stateLeft -= state; p.privLeft -= priv; p.left -= 1;
    // Site crews ramp up over the first quarters and leave at completion.
    const want = p.left > 0 ? p.buildJobs * Math.min(1, (p.q - p.left) / 2) : 0;
    c.jobs = clamp(c.jobs + (want - p.hired) * 0.6, c.wf * 0.3, c.wf * 0.998);
    p.hired = want;
  }
  const done = c.projects.filter((p) => p.left <= 0);
  c.projects = c.projects.filter((p) => p.left > 0);
  for (const p of done) {
    const d = PROJECTS[p.key];
    if (d.fx) applyFx(W, c, d.fx, { label: p.name, scale: p.scale });
    if (SOURCES[p.key]) addCapacity(c, p.key, p.share);
    c.hiring.push({ name: p.name, left: p.jobs, q: 4 }); // operating staff are hired over a year
    if (p.funding === 'ppp') c.commits.push({ label: `Availability fee – ${p.name}`, amt: (-p.cost * 0.55 * 1.45) / 40, q: 40, cat: 'projects' });
    if (p.contract) { const k = c.contracts.find((x) => x.uid === p.contract); if (k) k.active = true; }
    if (d.once) (W.built ||= {})[p.key] = W.round;
    W.stats.opened = (W.stats.opened || 0) + 1;
    report?.done.push(p.name);
  }
  for (const h of c.hiring) { const n = h.left / h.q; c.jobs = clamp(c.jobs + n * 0.6, 0, c.wf * 0.998); h.left -= n; h.q -= 1; }
  c.hiring = c.hiring.filter((h) => h.q > 0);
}

/* ---------- foreign investment contracts ---------- */
export const SECTORS = {
  automotive: { name: 'Automotive plant', key: 'factory', need: 'industry', fx: { growth: [0.3, 6] } },
  semis: { name: 'Semiconductor fab', key: 'factory', need: 'school', fx: { growth: [0.3, 6], tech: 4 } },
  data: { name: 'Data-centre campus', key: 'techpark', need: 'power', fx: { growth: [0.15, 6], tech: 2 } },
  minerals: { name: 'Minerals processing', key: 'factory', need: 'port', fx: { growth: [0.3, 6] } },
  pharma: { name: 'Pharmaceutical plant', key: 'factory', need: 'hospital', fx: { growth: [0.25, 6], tech: 1.5, health: 1 } },
  shipping: { name: 'Container terminal operator', key: 'logistics', need: 'port', fx: { growth: [0.2, 6], infra: { port: 3 } } },
  green: { name: 'Battery and solar factory', key: 'factory', need: 'power', fx: { growth: [0.3, 6], tech: 2 } },
};
/** An investor's view of proposed terms. Positive = signs. The breakdown is shown while negotiating. */
export function investorView(W, c, deal, terms) {
  const s = SECTORS[deal.sector];
  const r = [];
  r.push(['Appeal of the site', deal.appeal]);
  r.push(['Investor confidence', (c.conf - 50) * 0.35]);
  r.push([`Tax holiday of ${terms.holiday} years`, terms.holiday * 2.6 * (c.tax.corp / 22)]);
  r.push([`State co-funding of ${terms.grant}%`, terms.grant * 0.62]);
  r.push([`Local hiring rule of ${terms.local}%`, -(terms.local - 40) * 0.26]);
  r.push([`Contract length of ${terms.years} years`, (terms.years - 10) * 0.7]);
  r.push([`Quality of ${s.need === 'industry' ? 'industrial zones' : s.need}`, (c.infra[s.need] - 50) * 0.18]);
  r.push([`Relations with ${W.c[deal.from].name}`, relation(W, c.id, deal.from) * 0.1]);
  return { rows: r, score: sum(r, (x) => x[1]) };
}
export function signInvestment(W, c, deal, terms) {
  const s = SECTORS[deal.sector];
  const uid = W.uid++;
  const state = (deal.amount * terms.grant) / 100;
  const q = Math.round((deal.amount / c.gdp) * 100 > 0.6 ? 8 : 6);
  const jobs = deal.jobs * (0.7 + terms.local * 0.005);
  // Holiday only waives tax the new plant would have paid; it never lowers existing revenue below today's base.
  const plantTax = deal.amount * 0.22 * (c.tax.corp / 100);
  c.contracts.push({ uid, name: s.name, investor: deal.from, amount: deal.amount, terms: { ...terms }, start: W.round, end: W.round + terms.years * 4, holidayEnd: W.round + q + terms.holiday * 4, plantTax, taxLoss: 0, active: false, jobs, sector: deal.sector });
  c.projects.push({ uid: W.uid++, key: s.key, name: s.name, size: 'm', funding: 'private', investor: W.c[deal.from].name, contract: uid, cost: deal.amount + state, stateCost: state, stateLeft: state, privLeft: deal.amount, q, left: q, buildJobs: jobs * 0.6, jobs, scale: 1, share: 0, hired: 0, start: W.round });
  shiftRel(W, c.id, deal.from, 4);
  return uid;
}
export function stepContracts(W, c) {
  for (const k of c.contracts) {
    if (!k.active) continue;
    // After the holiday the plant pays corporate tax through the normal tax base; during it that extra base is exempt.
    k.taxLoss = W.round < k.holidayEnd ? k.plantTax : 0;
  }
  const ended = c.contracts.filter((k) => W.round >= k.end);
  c.contracts = c.contracts.filter((k) => W.round < k.end);
  return ended;
}
export function terminateContract(W, c, uid, silent) {
  const i = c.contracts.findIndex((k) => k.uid === uid);
  if (i < 0) return null;
  const k = c.contracts[i];
  const yearsLeft = (k.end - W.round) / 4;
  const penalty = k.amount * clamp(0.08 + yearsLeft * 0.03, 0.1, 0.6);
  post(W, c, 'events', `Contract termination – ${k.name}`, -penalty);
  if (k.active) c.jobs = clamp(c.jobs - k.jobs * 0.7, c.wf * 0.3, c.wf);
  addMod(c, 'conf', -9, 12, 'Broken investment contract');
  remember(W, c.id, k.investor, `${W.c[c.id].name} broke an investment contract`, -16, 0.98);
  c.contracts.splice(i, 1);
  if (!silent) c.projects = c.projects.filter((p) => { if (p.contract === uid) { c.jobs -= p.hired || 0; return false; } return true; });
  return { k, penalty };
}
/** Investors whose home country is close, rich and on good terms. */
export function makeDeal(W, c, from, bonus, sizeF) {
  const keys = Object.keys(SECTORS).filter((k) => !(k === 'shipping' && LANDLOCKED.has(c.id)));
  const sector = keys[Math.floor(sizeF * 997) % keys.length];
  const amount = c.gdp * (0.0025 + sizeF * 0.006);
  return { sector, from, amount, jobs: (c.wf * (0.08 + sizeF * 0.14)) / 100, appeal: -10 + bonus + (infraIdx(c) - c.infraRef) * 0.3 };
}
export { taxTake, chance };
