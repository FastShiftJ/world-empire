/**
 * Event library. w = weight for this quarter (0 = impossible), subj picks the other country involved.
 * o = options [label, explanation, effects, special]. The first option flagged by `def` is what the cabinet
 * does on its own when the deadline passes. Effects are described in sim/effects.js.
 * Text placeholders: {S} subject, {S2} second subject, {N} own country.
 */
import { DEMOCRACIES } from './governments.js';
import { unemployment, infraIdx, gdppc } from '../sim/economy.js';
import { debtPct } from '../core/ledger.js';
import { alive, relation, alliesOf, treatyBetween, sanctions } from '../sim/relations.js';
import { pick, pickWeighted } from '../core/util.js';
import { dist, borders, neighboursOf, LANDLOCKED } from '../core/geo.js';
import { milScore } from '../sim/military.js';

const others = (W, f) => alive(W).filter((x) => x !== W.player && f(x));
const near = (W, c) => others(W, (x) => borders(x, c.id) || dist(x, c.id) < 2500);
const major = (W, f = () => true) => pickWeighted(W, others(W, f), (x) => Math.sqrt(W.c[x].gdp));
const nb = (W, c) => { const n = neighboursOf(c.id).filter((x) => !W.c[x].owner); return n.length ? pick(W, n) : pick(W, near(W, c)) || null; };
const demo = (c) => DEMOCRACIES.has(c.gov);

export const CATEGORY = {
  economy: 'Economic crisis', election: 'Politics', diplomacy: 'Diplomatic dispute', offer: 'Diplomatic offer', disaster: 'Natural disaster', invest: 'Investment offer',
  energy: 'Energy', trade: 'Trade opportunity', social: 'Social unrest', tech: 'Technology', conflict: 'International conflict',
};

export const EVENTS = {
  /* ---------------- economy ---------------- */
  bankrun: { cat: 'economy', cool: 24, w: (W, c) => 0.6 + (c.growth < 0.5 ? 1.2 : 0) + (c.infl > 8 ? 0.6 : 0), t: 'A major bank is running out of cash',
    d: 'Depositors are queuing outside the country’s third-largest lender. Regulators say it will fail within days without support.', def: 2, o: [
      ['Rescue with public money', 'Guarantee deposits and recapitalise the bank.', { cash: -1.1, growth: [-0.3, 3], approval: -3, conf: [3, 6] }],
      ['Force a merger', 'A rival bank absorbs it with a smaller state guarantee.', { cash: -0.35, growth: [-0.7, 4], jobs: -0.12, conf: [-2, 5], later: { q: 6, p: 0.25, fx: { cash: -0.6, approval: -2 }, t: 'the guarantee is called in', cat: 'fin' } }],
      ['Let it fail', 'Insured savers are paid; investors take the loss.', { growth: [-1.8, 5], jobs: -0.4, approval: -5, conf: [-9, 6], note: [['dev', 1, 'Banks take fewer risks in future']] }],
    ] },
  currency: { cat: 'economy', cool: 20, w: (W, c) => 0.3 + (c.reserves / c.gdp < 0.07 ? 1.1 : 0) + (c.infl > 9 ? 1.2 : 0) + (debtPct(W, c) > 90 ? 0.6 : 0), t: 'Speculators attack the currency',
    d: 'Capital is leaving and the exchange rate has fallen sharply. Import prices are already rising.', def: 2, o: [
      ['Defend it with reserves', 'The central bank sells foreign currency.', { reserves: -2.2, infl: [0.4, 2], conf: [3, 4] }],
      ['Raise interest rates sharply', 'Attract capital at the cost of credit at home.', { growth: [-1.3, 4], infl: [-0.8, 4], unemp: [0.5, 4], approval: -3, conf: [2, 5] }],
      ['Let it float down', 'Exports gain, but living costs rise.', { infl: [3, 5], trade: [5, 8], approval: -4 }],
      ['Impose capital controls', 'Stop money from leaving the country.', { infl: [0.8, 3], conf: [-12, 10], growth: [-0.4, 6], rel: { all: -1 } }],
    ] },
  overheat: { cat: 'economy', cool: 20, w: (W, c) => (c.infl > Math.max(5, c.base.inflAnchor + 1.5) ? 2 : 0.1), t: 'Prices are rising faster than wages',
    d: 'Food and rent have become the main topic in every household. Unions, retailers and the central bank want opposite things.', def: 3, o: [
      ['Freeze energy and food prices', 'Quick relief, paid by producers and later by consumers.', { infl: [-2.2, 3], approval: 4, growth: [-0.4, 5], later: { q: 4, p: 0.7, fx: { infl: [2.4, 3], approval: -3 }, t: 'pent-up price rises', cat: 'eco' } }],
      ['Cut fuel and food duties', 'The treasury absorbs part of the shock.', { per: [-0.16, 4], infl: [-1.1, 4], approval: 3 }],
      ['Tighten money and spending', 'Painful, but it works.', { infl: [-2, 6], growth: [-1, 5], unemp: [0.5, 5], approval: -4, conf: [3, 8] }],
      ['Wait for prices to settle', 'Do nothing for now.', { infl: [0.7, 4], approval: -3 }],
    ] },
  recession: { cat: 'economy', cool: 28, w: (W, c) => (c.growth < c.trendNow - 1.5 ? 2 : 0.25), t: 'Factories cut shifts as demand falls',
    d: 'Order books have shrunk for two quarters. Business leaders want help before layoffs spread.', def: 3, o: [
      ['Launch a stimulus package', 'Tax credits and quick public works.', { per: [-0.4, 4], growth: [1.3, 5], jobs: 0.2, infl: [0.5, 4], approval: 3 }],
      ['Subsidise short-time work', 'Keep people employed on reduced hours.', { per: [-0.2, 3], jobs: 0.25, unemp: [-0.5, 4], growth: [0.3, 3], approval: 2 }],
      ['Cut business taxes for a year', 'Leave more cash with companies.', { per: [-0.22, 4], growth: [0.6, 6], conf: [5, 6], approval: -1 }],
      ['Protect the budget', 'Let the market adjust.', { growth: [-1.1, 4], jobs: -0.35, approval: -4, note: [['fin', 1, 'No new spending']] }],
    ] },
  bubble: { cat: 'economy', cool: 40, w: (W, c) => (gdppc(c) > 12000 && c.growth > c.trendNow ? 0.9 : 0.15), t: 'House prices have doubled in six years',
    d: 'Regulators warn that household debt is at a record. Builders say limits will stop construction.', def: 2, o: [
      ['Cap mortgage lending', 'Cool the market early.', { growth: [-0.5, 5], jobs: -0.1, approval: -2, housing: 1, conf: [2, 8] }],
      ['Build at scale', 'Release land and fund affordable homes.', { per: [-0.15, 8], housing: 5, jobs: 0.15, approval: 2, growth: [0.2, 6] }],
      ['Let the boom run', 'Enjoy the growth while it lasts.', { growth: [0.7, 5], approval: 1, later: { q: 6, p: 0.55, fx: { growth: [-2.4, 6], jobs: -0.5, conf: [-10, 6], approval: -5 }, t: 'a housing crash', cat: 'eco', news: 'The housing market has crashed' } }],
    ] },
  leak: { cat: 'economy', cool: 36, w: () => 0.6, t: 'Leaked files expose large-scale tax evasion',
    d: 'Journalists have published accounts held offshore by hundreds of wealthy families, including donors to the government.', def: 2, o: [
      ['Prosecute without exceptions', 'Create a special tax court.', { cash: 0.25, approval: 5, conf: [-3, 5], stab: -1, per: [-0.01, 8] }],
      ['Offer an amnesty', 'Pay a flat penalty and stay out of court.', { cash: 0.55, approval: -5, note: [['dev', -1, 'Weakens respect for tax law']] }],
      ['Order an inquiry', 'Buy time and publish a report later.', { approval: -2, later: { q: 3, p: 0.4, fx: { approval: -4, stab: -3 }, t: 'the inquiry is called a cover-up', cat: 'pop' } }],
    ] },
  pensions: { cat: 'economy', cool: 48, w: (W, c) => (c.base.birth < 16 ? 0.9 : 0), t: 'The pension fund will run dry within a decade',
    d: 'There are fewer workers for every pensioner each year. Actuaries want a decision now, while it is still affordable.', def: 2, o: [
      ['Raise the retirement age', 'Two more years at work, phased in.', { per: [0.12, 24], unemp: [0.2, 8], approval: -7, stab: -4, growth: [0.15, 20] }],
      ['Raise contributions', 'Workers and employers pay more.', { per: [0.15, 20], growth: [-0.25, 10], approval: -4, conf: [-3, 8] }],
      ['Postpone the reform', 'Fill the gap from the budget.', { per: [-0.08, 24], approval: 1, conf: [-1, 8] }],
    ] },
  smes: { cat: 'economy', cool: 28, w: () => 0.6, t: 'Small firms ask for cheaper credit',
    d: 'Banks have tightened lending to workshops and shops. A guarantee scheme could unlock investment, if repaid.', def: 2, o: [
      ['Guarantee their loans', 'The state carries part of the default risk.', { cash: -0.2, jobs: 0.15, growth: [0.25, 6], private: 0.5, approval: 2, later: { q: 6, p: 0.3, fx: { cash: -0.15 }, t: 'loan defaults reach the treasury', cat: 'fin' } }],
      ['Cut red tape instead', 'Faster permits, fewer inspections.', { growth: [0.15, 10], conf: [3, 10], approval: -1, health: -0.5 }],
      ['Refer them to the banks', 'No scheme.', { jobs: -0.06, approval: -1 }],
    ] },

  /* ---------------- politics ---------------- */
  corruption: { cat: 'election', cool: 28, w: (W, c) => 0.5 + (c.stability < 45 ? 0.7 : 0), t: 'A minister took payments from a contractor',
    d: 'Bank statements link the infrastructure minister to a road builder. The opposition demands consequences.', def: 2, o: [
      ['Dismiss and prosecute', 'Accept the embarrassment.', { approval: 2, stab: -2, conf: [3, 6], infra: { road: -0.5 } }],
      ['Dismiss quietly', 'Resignation for personal reasons.', { approval: -2, later: { q: 3, p: 0.45, fx: { approval: -6, stab: -3 }, t: 'the full story leaks', cat: 'pop' } }],
      ['Stand by the minister', 'Call it a smear campaign.', { approval: -6, conf: [-5, 8], note: [['dev', -1, 'Corruption becomes harder to fight']] }],
    ] },
  mediafight: { cat: 'election', cool: 36, w: () => 0.4, t: 'A media group campaigns against the government',
    d: 'The country’s largest broadcaster runs critical stories every night. Advisers suggest reviewing its licence.', def: 1, o: [
      ['Restrict the broadcaster', 'Withdraw its licence.', { approval: 2, stab: 3, rel: { allies: -4 }, conf: [-6, 10], appr: [-2, 12] }],
      ['Do nothing', 'Criticism is part of public life.', { approval: -3, conf: [1, 6], stab: 1 }],
      ['Hold weekly public briefings', 'Answer in the open.', { per: [-0.004, 8], approval: 1, stab: 1, note: [['pop', -1, 'Mistakes are visible sooner']] }],
    ] },
  regions: { cat: 'election', cool: 40, w: (W, c) => 0.3 + (c.stability < 50 ? 0.9 : 0) + (c.pop > 60 ? 0.4 : 0), t: 'A border region demands autonomy',
    d: 'Regional leaders want control over taxes and schools. Rallies are peaceful, for now.', def: 2, o: [
      ['Grant limited autonomy', 'Share taxes and language rights.', { per: [-0.05, 20], stab: 5, approval: -2, edu: 0.5 }],
      ['Send in the security forces', 'Ban the rallies.', { cash: -0.05, stab: 2, approval: -4, ready: -1, rel: { region: -3 }, later: { q: 4, p: 0.4, fx: { stab: -9, growth: [-0.8, 4] }, t: 'an armed insurgency', cat: 'sec', news: 'An insurgency has begun in a border region' } }],
      ['Invest in the region', 'Roads and jobs rather than politics.', { per: [-0.09, 8], infra: { road: 1.5, rail: 1 }, jobs: 0.08, stab: 1 }],
    ] },

  /* ---------------- diplomacy ---------------- */
  fishing: { cat: 'diplomacy', cool: 16, subj: (W, c) => (LANDLOCKED.has(c.id) ? null : pick(W, near(W, c).filter((x) => !LANDLOCKED.has(x)))), w: () => 0.9, t: '{S} seizes two of our fishing boats',
    d: 'Its coast guard says the crews crossed into its waters. Our sailors say they were in international waters. {S} is holding eleven people.', def: 1, o: [
      ['Send a naval escort', 'Protect the fleet and demand release.', { cash: -0.02, rel: { subj: -14 }, approval: 4, ready: 1, later: { q: 2, p: 0.25, fx: { rel: { subj: -12 }, stab: -2 }, t: 'a collision at sea', cat: 'dip' } }],
      ['Negotiate quietly', 'Pay the fines and bring the crews home.', { cash: -0.01, rel: { subj: 3 }, approval: -2 }],
      ['Go to an international court', 'Slow, lawful and visible.', { cash: -0.01, rel: { subj: -4, all: 0.5 }, approval: 1 }],
    ] },
  dumping: { cat: 'diplomacy', cool: 18, subj: (W) => major(W), w: () => 0.9, t: 'Cheap steel from {S} floods the market',
    d: 'Domestic producers say {S} is selling below cost. Carmakers and builders are happy with the prices.', def: 2, o: [
      ['Impose anti-dumping duties', 'Protect local producers.', { cash: 0.05, jobs: 0.12, rel: { subj: -13 }, infl: [0.3, 5], trade: [-2, 8] }],
      ['Subsidise modernisation', 'Help our mills compete.', { per: [-0.06, 6], jobs: 0.05, tech: 0.8, rel: { subj: -2 } }],
      ['Accept the imports', 'Consumers benefit.', { jobs: -0.18, infl: [-0.3, 5], rel: { subj: 4 }, approval: -2 }],
    ] },
  spy: { cat: 'diplomacy', cool: 24, subj: (W, c) => pickWeighted(W, others(W, (x) => relation(W, c.id, x) < 10), (x) => W.c[x].mil.intel), w: () => 0.8, t: 'Counter-intelligence arrests two agents of {S}',
    d: 'They had access to defence ministry servers. {S} denies everything and asks for discretion.', def: 1, o: [
      ['Expel diplomats and go public', 'Show strength.', { rel: { subj: -15 }, approval: 3, intel: 1 }],
      ['Arrange a silent exchange', 'Trade them for our own people.', { rel: { subj: 5 }, intel: 3, approval: -1 }],
      ['Feed them false information', 'Keep the channel open.', { intel: 4, later: { q: 4, p: 0.35, fx: { rel: { subj: -14 }, intel: -3 }, t: 'the deception is discovered', cat: 'dip' }, rel: { subj: 0 } }],
    ] },
  refugees: { cat: 'diplomacy', cool: 16, subj: (W, c) => pickWeighted(W, near(W, c), (x) => Math.max(0, 55 - W.c[x].stability) + (W.wars.some((w) => w.def[0] === x || w.att[0] === x) ? 80 : 0)), w: (W, c) => (W.wars.length ? 1.4 : 0.6), t: 'Thousands arrive from {S}',
    d: 'Families fleeing {S} are gathering at the border. Aid agencies expect the numbers to grow.', def: 2, o: [
      ['Open reception centres', 'Shelter, schooling and work permits.', { per: [-0.07, 6], migr: [2.5, 5], approval: -3, rel: { subj: 6, region: 2 }, housing: -1, growth: [0.15, 12] }],
      ['Fund camps abroad', 'Support them closer to home.', { cash: -0.12, rel: { subj: 5 }, approval: 1 }],
      ['Close the border', 'Nobody enters.', { cash: -0.03, approval: 2, rel: { subj: -9, region: -3, allies: -2 }, stab: 1 }],
    ] },
  summit: { cat: 'diplomacy', cool: 26, w: () => 0.8, t: 'You are asked to host a world summit',
    d: 'Forty leaders would come to the capital. It costs money and attracts protest, but the host shapes the agenda.', def: 2, o: [
      ['Host it', 'Put the country on the front page.', { cash: -0.12, rel: { all: 3, allies: 2 }, conf: [3, 6], approval: 1, stab: -1 }],
      ['Host a smaller regional meeting', 'Focus on the neighbours.', { cash: -0.03, rel: { region: 4 } }],
      ['Decline', 'There are priorities at home.', { rel: { all: -0.5 }, approval: 1 }],
    ] },
  mediate: { cat: 'diplomacy', cool: 18, subj: (W) => (W.wars[0] ? W.wars[0].def[0] : null), subj2: (W) => W.wars[0]?.att[0], w: (W, c) => (W.wars.length && !W.wars.some((w) => w.att.includes(c.id) || w.def.includes(c.id)) ? 1.6 : 0), t: 'Both sides ask you to mediate between {S} and {S2}',
    d: 'Your foreign ministry has been approached through back channels. Success would earn respect. Failure would be public.', def: 2, o: [
      ['Lead the talks', 'Send your best negotiators.', { cash: -0.04, rel: { subj: 6, subj2: 6 }, note: [['dip', 1, 'Raises both sides’ readiness for peace']] }, 'mediate'],
      ['Support {S} instead', 'Send aid and take a position.', { cash: -0.1, rel: { subj: 16, subj2: -18 }, approval: 1 }],
      ['Stay out of it', 'Not our war.', { rel: { subj: -2, subj2: -1 }, note: [['fin', 1, 'No cost']] }],
    ] },
  sanctionask: { cat: 'diplomacy', cool: 16, subj: (W, c) => pickWeighted(W, alliesOf(W, c.id).concat(others(W, (x) => relation(W, c.id, x) > 45)), (x) => W.c[x].gdp ** 0.6 * (W.treaties.some((t) => t.type === 'sanction' && t.a === x) ? 1 : 0)), subj2: (W, c, s) => W.treaties.find((t) => t.type === 'sanction' && t.a === s && t.b !== c.id)?.b, w: (W, c) => (W.treaties.some((t) => t.type === 'sanction') ? 1.1 : 0), t: '{S} asks you to join its sanctions on {S2}',
    d: 'Ambassadors call it a test of friendship. Your exporters call it a bad idea.', def: 1, o: [
      ['Join the sanctions', 'Stand with {S}.', { rel: { subj: 15 }, note: [['eco', -1, 'Trade with {S2} falls by about 70%'], ['dip', -1, '{S2} will see it as a hostile act']] }, 'joinSanctions'],
      ['Express support, take no action', 'Words only.', { rel: { subj: -3, subj2: -3 } }],
      ['Refuse', 'Trade is not a weapon.', { rel: { subj: -12, subj2: 10 }, conf: [1, 4] }],
    ] },
  insult: { cat: 'diplomacy', cool: 26, subj: (W, c) => nb(W, c), w: () => 0.5, t: 'The leader of {S} insults your country on television',
    d: 'The remark was about your economy, your food and your football team. It has forty million views.', def: 1, o: [
      ['Recall the ambassador', 'Demand an apology.', { rel: { subj: -11 }, approval: 3 }],
      ['Answer with humour', 'Win the exchange, not the war.', { rel: { subj: -1 }, approval: 1 }],
      ['Invite them for talks', 'Turn a bad day into a good one.', { cash: -0.005, rel: { subj: 7 }, approval: -2 }],
    ] },

  /* ---------------- disasters ---------------- */
  quake: { cat: 'disaster', cool: 40, w: (W, c) => (['SA', 'CA', 'EAS', 'SEA', 'ME', 'SAS', 'CS'].includes(c.region) || ['ITA', 'GRC', 'NZL', 'USA', 'MEX', 'TUR', 'ISL'].includes(c.id) ? 1 : 0.1), t: 'Earthquake of magnitude 7.1',
    d: 'It struck before dawn. Bridges are down, hospitals are overloaded and an industrial district has no power.', def: 1, o: [
      ['Full national response', 'Army, field hospitals and rebuilding fund.', { cash: -0.6, per: [-0.12, 6], lives: 0.02, infra: { road: -2, hospital: -1 }, growth: [-0.7, 3], approval: 3, jobs: 0.05 }],
      ['Local authorities lead', 'Support them with a limited budget.', { cash: -0.2, lives: 0.06, infra: { road: -3, hospital: -2, power: -2 }, growth: [-1.2, 5], approval: -4 }],
      ['Ask for international help', 'Accept foreign rescue teams.', { cash: -0.3, lives: 0.025, infra: { road: -2.5, hospital: -1.5 }, growth: [-0.9, 4], rel: { region: 4 }, approval: 0 }],
    ] },
  flood: { cat: 'disaster', cool: 22, w: () => 0.9, t: 'Rivers burst their banks after record rain',
    d: 'Two provinces are under water. Farmland, rail lines and thousands of homes are damaged.', def: 1, o: [
      ['Rebuild with better defences', 'More expensive, but it prevents a repeat.', { cash: -0.35, per: [-0.08, 6], housing: -1, growth: [-0.5, 3], infraAll: 0.4, approval: 2, jobs: 0.05 }],
      ['Repair what was there', 'Restore quickly.', { cash: -0.25, housing: -1.5, infra: { rail: -1 }, growth: [-0.6, 3], later: { q: 10, p: 0.4, fx: { cash: -0.3, housing: -1.5, approval: -3 }, t: 'another flood in the same valley', cat: 'dev', news: 'The same valley floods again' } }],
      ['Move people to safer ground', 'Buy out homes on the flood plain.', { cash: -0.45, housing: -0.5, approval: -3, growth: [-0.4, 3], note: [['dev', 1, 'Permanently lower flood losses']] }],
    ] },
  drought: { cat: 'disaster', cool: 24, w: (W, c) => 0.5 + (c.resources.includes('a') ? 0.5 : 0) + (['NF', 'EAF', 'SAF', 'WAF', 'ME', 'OC'].includes(c.region) ? 0.6 : 0), t: 'The worst drought in forty years',
    d: 'Reservoirs are at a quarter of capacity. Farmers, cities and hydro plants compete for what is left.', def: 2, o: [
      ['Compensate farmers', 'Keep rural areas alive.', { cash: -0.3, infl: [0.5, 3], approval: 2 }],
      ['Build desalination and pipelines', 'A long-term answer.', { per: [-0.14, 8], infl: [0.6, 3], infraAll: 0.5, tech: 0.5, approval: -1 }],
      ['Ration water', 'Industry and lawns first.', { growth: [-0.9, 3], infl: [0.8, 3], approval: -4, health: -1 }],
    ] },
  wildfire: { cat: 'disaster', cool: 24, w: (W, c) => (['OC', 'NA', 'EU', 'SA'].includes(c.region) ? 0.8 : 0.2), t: 'Wildfires move towards a major city',
    d: 'Smoke covers the capital region. Fire crews are exhausted and the wind is turning.', def: 1, o: [
      ['Mobilise the army', 'Engineers, helicopters, evacuations.', { cash: -0.15, ready: -2, growth: [-0.3, 2], approval: 3 }],
      ['Rely on civil crews', 'Keep the military out of it.', { cash: -0.06, housing: -1.5, growth: [-0.6, 3], lives: 0.004, approval: -3 }],
      ['Request aircraft from allies', 'Water bombers can arrive tomorrow.', { cash: -0.08, rel: { allies: 2 }, growth: [-0.3, 2], approval: 1 }],
    ] },
  epidemic: { cat: 'disaster', cool: 60, w: (W, c) => 0.35 + (c.health < 45 ? 0.6 : 0), t: 'A new respiratory virus is spreading',
    d: 'Hospitals report a doubling of cases every nine days. Scientists disagree on how dangerous it is.', def: 2, o: [
      ['Strict but short lockdown', 'Stop it early.', { growth: [-3.2, 2], cash: -0.5, jobs: -0.4, approval: -3, lives: 0.03, edu: -0.5 }],
      ['Protect the vulnerable', 'Targeted measures and mass testing.', { cash: -0.4, growth: [-1.4, 3], lives: 0.12, death: [0.6, 3], approval: -1 }],
      ['Keep everything open', 'Rely on personal responsibility.', { growth: [-0.9, 5], death: [2.2, 4], lives: 0.3, health: -4, approval: -5 }],
    ] },

  /* ---------------- energy ---------------- */
  blackout: { cat: 'energy', cool: 14, w: (W, c) => (c.en.shortage > 0.5 ? 5 : c.en.margin < 3 ? 1.5 : 0), t: 'Rolling blackouts hit the industrial belt',
    d: 'Demand is above what the grid can deliver. Factories stop for hours each day.', def: 2, o: [
      ['Rent emergency generators', 'Expensive power, quickly.', { per: [-0.12, 4], en: { fossil: 4 }, energyPrice: [6, 4], approval: 1 }],
      ['Pay industry to switch off', 'Keep homes supplied.', { cash: -0.12, growth: [-0.6, 3], approval: 2, jobs: -0.05 }],
      ['Schedule the outages', 'Share the burden.', { growth: [-0.9, 3], approval: -5, conf: [-4, 5] }],
    ] },
  fuelcut: { cat: 'energy', cool: 26, subj: (W, c) => pickWeighted(W, others(W, (x) => W.c[x].resources.some((r) => 'og'.includes(r)) && dist(c.id, x) < 6500), (x) => Math.sqrt(W.c[x].gdp) * (30 - Math.min(20, relation(W, c.id, x)))), w: (W, c) => (c.base.fuelHome ? 0.25 : 1), t: '{S} threatens to reduce fuel deliveries',
    d: 'It cites “maintenance”. Analysts cite politics. A fifth of our gas comes through that pipeline.', def: 2, o: [
      ['Accept a higher price', 'Keep the gas flowing.', { per: [-0.08, 8], rel: { subj: 6 }, energyPrice: [5, 8], note: [['dev', -1, 'Dependence deepens']] }],
      ['Find other suppliers', 'Build terminals and sign new contracts.', { cash: -0.3, energyPrice: [12, 4], rel: { subj: -8 }, infra: { port: 1.5, power: 1.5 } }],
      ['Call the bluff', 'They need the money too.', { rel: { subj: -4 }, later: { q: 1, p: 0.5, fx: { energyPrice: [28, 4], growth: [-0.8, 4] }, t: 'deliveries are cut', cat: 'eco', news: 'Fuel deliveries have been cut' } }],
    ] },
  reactor: { cat: 'energy', cool: 40, w: (W, c) => (c.en.cap.nuclear > 0.4 ? 0.9 : 0), t: 'Cracks found in reactor cooling pipes',
    d: 'The regulator says the plant is safe for now. Its chief engineer has resigned in protest.', def: 1, o: [
      ['Shut down and repair', 'Safety first.', { cash: -0.12, energyPrice: [9, 3], growth: [-0.2, 3], approval: 2, en: { fossil: 1 } }],
      ['Repair while running', 'Work through the next service window.', { cash: -0.06, later: { q: 3, p: 0.18, fx: { approval: -10, health: -2, energyPrice: [18, 6], growth: [-1.2, 4] }, t: 'a reactor incident', cat: 'pop', news: 'Incident at a nuclear plant' }, approval: -1 }],
      ['Begin phasing out nuclear power', 'A popular and expensive answer.', { approval: 3, energyPrice: [7, 16], en: { nuclear: -8 }, note: [['dev', -1, 'Less reliable clean power']] }],
    ] },
  gridoffer: { cat: 'energy', cool: 24, w: () => 0.7, t: 'Engineers propose a national storage programme',
    d: 'Batteries next to every large substation would steady the grid and cut waste from wind and solar.', def: 2, o: [
      ['Fund it publicly', 'The state owns the assets.', { per: [-0.07, 6], en: { battery: 6 }, tech: 1, jobs: 0.03 }],
      ['Auction the sites', 'Private operators build and earn.', { cash: 0.06, private: 0.4, en: { battery: 4 }, energyPrice: [3, 8] }],
      ['Not now', 'Other priorities come first.', { note: [['dev', -1, 'Renewable output keeps being wasted at peak times'], ['fin', 1, 'No cost']] }],
    ] },
  oilshock: { cat: 'energy', cool: 40, w: (W) => (W.wars.length ? 0.9 : 0.4), t: 'World fuel prices jump by a third',
    d: 'Producers have cut output and shipping insurance has doubled. The shock reaches every economy.', def: 2, o: [
      ['Release strategic stocks', 'Dampen the peak.', { reserves: -0.4, energyPrice: [-6, 3], approval: 2 }, 'fuelUp'],
      ['Pay households a fuel rebate', 'Protect incomes, not prices.', { per: [-0.15, 3], approval: 3 }, 'fuelUp'],
      ['Pass the price on', 'High prices save energy.', { approval: -4, infl: [0.6, 3], note: [['dev', 1, 'Faster shift to efficiency']], tech: 0.5 }, 'fuelUp'],
    ] },

  /* ---------------- trade ---------------- */
  corridor: { cat: 'trade', cool: 30, subj: (W, c) => nb(W, c), w: (W, c) => 0.8, t: '{S} proposes a joint transport corridor',
    d: 'Rail, road and customs in one project. Both countries would pay, and both would gain access to new markets.', def: 2, o: [
      ['Build it together', 'Split the cost equally.', { per: [-0.1, 8], infra: { rail: 2.5, road: 2 }, trade: [5, 24], rel: { subj: 10 }, jobs: 0.05 }],
      ['Customs reform only', 'Cheaper, smaller effect.', { cash: -0.02, trade: [2, 16], rel: { subj: 4 } }],
      ['Decline', 'Keep the border as it is.', { rel: { subj: -5 }, note: [['fin', 1, 'No cost']] }],
    ] },
  bigorder: { cat: 'trade', cool: 18, subj: (W) => major(W), w: () => 0.9, t: '{S} wants to place a large industrial order',
    d: 'Trains, turbines and control systems. The buyer wants a state guarantee and part of the technology.', def: 1, o: [
      ['Guarantee it and share technology', 'Win the full order.', { growth: [0.6, 5], jobs: 0.18, tech: -1.2, rel: { subj: 9 }, cash: -0.05 }],
      ['Guarantee it, keep the technology', 'A smaller order.', { growth: [0.3, 4], jobs: 0.09, rel: { subj: 3 }, cash: -0.04 }],
      ['Turn it down', 'Too risky.', { conf: [-1, 4], rel: { subj: -3 } }],
    ] },
  arms: { cat: 'trade', cool: 22, subj: (W, c) => pickWeighted(W, others(W, (x) => relation(W, c.id, x) > -10), (x) => 1 + (W.c[x].threat || 0) * 10), subj2: (W, c, s) => W.c[s]?.rival && W.c[s].rival !== c.id ? W.c[s].rival : null, w: (W, c) => (milScore(c) > 60 ? 1 : 0), t: '{S} wants to buy weapons from you',
    d: 'Missiles, radars and training. The defence industry is enthusiastic. Human-rights groups are not.', def: 2, o: [
      ['Approve the sale', 'Jobs and influence.', { cash: 0.12, jobs: 0.06, rel: { subj: 13, subj2: -11 }, approval: -2, private: 0.2 }],
      ['Sell defensive systems only', 'A compromise.', { cash: 0.05, jobs: 0.03, rel: { subj: 6, subj2: -4 } }],
      ['Refuse', 'Not to this buyer.', { rel: { subj: -7 }, approval: 1 }],
    ] },
  discovery: { cat: 'trade', cool: 60, w: () => 0.45, t: 'Geologists find a large mineral deposit',
    d: 'Lithium and copper, close to the surface and under a protected forest.', def: 2, o: [
      ['License foreign miners', 'Fast money, foreign control.', { cash: 0.25, private: 0.8, jobs: 0.08, growth: [0.3, 10], health: -1, approval: -2, rel: { all: 0.5 } }],
      ['Create a state company', 'Slower, but the profit stays here.', { per: [-0.08, 6], jobs: 0.1, growth: [0.25, 16], later: { q: 7, p: 1, fx: { per: [0.09, 32] }, t: 'state mining profits', cat: 'fin', s: 1, news: 'The state mining company pays its first dividend' } }],
      ['Protect the forest', 'Leave it in the ground.', { approval: 3, health: 0.5, conf: [-2, 6] }],
    ] },

  /* ---------------- social ---------------- */
  costliving: { cat: 'social', cool: 16, w: (W, c) => (c.approval < 45 ? 2 : 0.4) + (c.infl > 6 ? 1 : 0), t: 'Mass protests over the cost of living',
    d: 'Hundreds of thousands march in every major city. The organisers want higher wages and lower bills.', def: 2, o: [
      ['Raise the minimum wage', 'Immediate relief for low earners.', { approval: 6, stab: 3, infl: [0.8, 4], unemp: [0.4, 8], conf: [-3, 6] }],
      ['Pay a one-off bonus', 'Buy some calm.', { cash: -0.45, approval: 4, stab: 2, infl: [0.3, 2] }],
      ['Wait it out', 'Protests fade.', { approval: -3, stab: -5, growth: [-0.3, 2], later: { q: 2, p: 0.4, key: 'riots', t: 'protests turn into riots', cat: 'sec' } }],
    ] },
  riots: { cat: 'social', cool: 20, w: (W, c) => (c.stability < 28 ? 3 : 0), t: 'Riots in the capital',
    d: 'Shops are burning and two ministries have been stormed. The police chief asks for clear orders.', def: 1, o: [
      ['Offer talks and early reforms', 'Concede part of the demands.', { cash: -0.2, approval: 5, stab: 7, conf: [-2, 4], appr: [-1, 6] }],
      ['Declare a curfew', 'Restore order first.', { cash: -0.05, stab: 5, approval: -5, growth: [-0.8, 2], rel: { allies: -3 } }],
      ['Deploy the army', 'End it tonight.', { stab: 11, approval: -13, ready: -2, rel: { all: -3 }, conf: [-7, 6], lives: 0.001 }],
    ] },
  teachers: { cat: 'social', cool: 26, w: () => 0.7, t: 'Teachers and nurses go on strike',
    d: 'They ask for 12% more pay. Schools are closed and operations postponed.', def: 1, o: [
      ['Meet the demand', 'Pay in full.', { per: [-0.11, 12], edu: 1.5, health: 1.5, approval: 3, infl: [0.2, 4] }],
      ['Settle for half', 'Split the difference.', { per: [-0.055, 12], edu: 0.3, health: 0.3, approval: 0 }],
      ['Refuse', 'The budget has limits.', { edu: -2, health: -2, approval: -4, note: [['fin', 1, 'No extra spending']] }],
    ] },
  housingprotest: { cat: 'social', cool: 28, w: (W, c) => (c.housing < 50 ? 1.2 : 0.3), t: 'Young families camp outside parliament',
    d: 'They cannot find homes they can afford. Some have degrees, jobs and children, but no lease.', def: 2, o: [
      ['Cap rents', 'Help tenants today.', { approval: 4, housing: 1, conf: [-5, 10], later: { q: 6, p: 0.6, fx: { housing: -3 }, t: 'landlords stop building', cat: 'pop' } }],
      ['Subsidise first homes', 'Grants for new buyers.', { per: [-0.09, 8], housing: 2, approval: 3, infl: [0.2, 6], jobs: 0.05 }],
      ['Release state land', 'Let builders build.', { cash: 0.08, housing: 2, approval: -1, private: 0.4, health: -0.3 }],
    ] },
  climate: { cat: 'social', cool: 30, w: (W, c) => (c.en.clean < 50 && gdppc(c) > 8000 ? 1 : 0.2), t: 'Students strike for climate action',
    d: 'Every Friday the squares are full. They want a coal exit date. The coal region wants its jobs.', def: 2, o: [
      ['Set a binding exit date', 'Close old plants, retrain workers.', { per: [-0.07, 10], en: { fossil: -6, solar: 3, wind: 3 }, jobs: -0.06, approval: 2, rel: { all: 0.8 }, tech: 1 }],
      ['Tax carbon gradually', 'Let prices do the work.', { per: [0.09, 16], energyPrice: [7, 16], infl: [0.3, 6], approval: -3, tech: 1 }],
      ['Make no promises', 'Growth comes first.', { approval: -2, edu: -0.2, note: [['emp', 1, 'Coal jobs are safe for now']] }],
    ] },
  braindrain: { cat: 'social', cool: 28, subj: (W, c) => major(W, (x) => gdppc(W.c[x]) > gdppc(c)), w: (W, c) => (c.base.migr < 0.5 ? 1 : 0.2), t: 'Skilled workers leave for {S}',
    d: 'Doctors and engineers earn three times as much there. Universities say half of each class plans to go.', def: 2, o: [
      ['Pay a return bonus', 'Bring talent back.', { per: [-0.05, 8], migr: [1, 10], tech: 1.5, approval: 1 }],
      ['Negotiate a training deal', 'They pay for part of the education.', { cash: 0.04, rel: { subj: 6 }, edu: 1, migr: [-0.5, 8] }],
      ['Accept it', 'They send money home.', { cash: 0.03, tech: -1.5, migr: [-1.2, 10], unemp: [-0.2, 8] }],
    ] },

  /* ---------------- technology ---------------- */
  aiboom: { cat: 'tech', cool: 30, w: (W, c) => (c.tech > 45 ? 1.1 : 0.4), t: 'A local lab makes an artificial-intelligence breakthrough',
    d: 'Its model runs factories with a third less energy. Investors, unions and foreign governments are calling.', def: 2, o: [
      ['Fund nationwide adoption', 'Move fast across industry.', { per: [-0.1, 6], tech: 4, growth: [0.5, 12], unemp: [0.7, 8], approval: -1 }],
      ['Regulate, then expand', 'Protect workers during the change.', { per: [-0.03, 6], tech: 2, growth: [0.25, 12], unemp: [0.2, 6], approval: 2 }],
      ['Let the lab sell abroad', 'Take the money.', { cash: 0.3, tech: -0.5, rel: { all: 0.6 }, conf: [-1, 4] }],
    ] },
  space: { cat: 'tech', cool: 60, w: (W, c) => (c.gdp > 250 && c.tech > 40 ? 0.7 : 0), t: 'Scientists propose a national space programme',
    d: 'Launch site, satellites and a moon probe within a decade. Prestige and spin-offs, but no quick return.', def: 2, o: [
      ['Go ahead', 'Think big.', { per: [-0.06, 24], tech: 3, approval: 3, intel: 4, growth: [0.1, 24] }],
      ['Join a partner’s programme', 'Share cost and credit.', { per: [-0.02, 16], tech: 1.5, rel: { allies: 3 } }],
      ['Spend it on schools', 'Earth first.', { cash: -0.1, edu: 2, approval: 1 }],
    ] },
  cyber: { cat: 'tech', cool: 22, subj: (W, c) => pickWeighted(W, others(W, (x) => relation(W, c.id, x) < -15), (x) => W.c[x].mil.intel), w: (W, c) => 0.9, t: 'Cyberattack on banks and hospitals',
    d: 'Systems were locked overnight. Technical evidence points to {S}, but it is not conclusive.', def: 1, o: [
      ['Strike back in kind', 'Send a message.', { rel: { subj: -16 }, intel: 1, approval: 2, later: { q: 2, p: 0.35, fx: { growth: [-0.8, 3], health: -1 }, t: 'a second, larger attack', cat: 'sec', news: 'A second cyberattack hits the country' } }],
      ['Invest in cyber defence', 'Close the gaps.', { cash: -0.12, intel: 5, tech: 1, growth: [-0.2, 2] }],
      ['Pay the ransom', 'Restore services today.', { cash: -0.06, approval: -4, intel: -2, note: [['sec', -1, 'Invites further attacks']] }],
    ] },
  vaccine: { cat: 'tech', cool: 60, w: (W, c) => (c.tech > 50 ? 0.6 : 0), t: 'Your scientists develop a new vaccine',
    d: 'It works against a disease that kills a million people a year, mostly in poor countries.', def: 1, o: [
      ['Share the patent', 'A gift to the world.', { rel: { all: 4 }, approval: 2, health: 1, conf: [-1, 4] }],
      ['Sell it at a fair price', 'Reasonable profit, wide access.', { per: [0.05, 12], rel: { all: 1 }, jobs: 0.03 }],
      ['Maximise returns', 'Research must pay.', { per: [0.12, 12], rel: { all: -2.5 }, private: 0.3, tech: 1 }],
    ] },

  /* ---------------- conflict ---------------- */
  bordershots: { cat: 'conflict', cool: 16, subj: (W, c) => pickWeighted(W, neighboursOf(c.id).filter((x) => !W.c[x].owner && relation(W, c.id, x) < 5), (x) => 10 - relation(W, c.id, x)), w: () => 1.1, t: 'Shots fired at the border with {S}',
    d: 'Three of our soldiers are wounded. Each side says the other fired first. The generals want permission to respond.', def: 1, o: [
      ['Return fire', 'A limited artillery response.', { cash: -0.05, rel: { subj: -20 }, ready: 2, approval: 3, conf: [-4, 4], stab: -1 }],
      ['Set up a hotline', 'Agree on rules and observers.', { rel: { subj: 6 }, approval: -2 }],
      ['Reinforce the border', 'More troops and sensors.', { cash: -0.12, def: 4, rel: { subj: -7 }, approval: 1 }],
    ] },
  peacekeep: { cat: 'conflict', cool: 24, subj: (W, c) => pickWeighted(W, others(W, (x) => W.c[x].stability < 38), (x) => 40 - W.c[x].stability), w: (W, c) => (milScore(c) > 15 ? 0.9 : 0), t: 'A peacekeeping mission in {S} needs troops',
    d: 'The government there is losing control of two provinces. The mission would last at least two years.', def: 2, o: [
      ['Send a brigade', 'Take responsibility.', { per: [-0.04, 8], rel: { subj: 14, all: 1.5 }, ready: 2, approval: -2, lives: 0.0001 }],
      ['Send money and medics', 'Help without weapons.', { cash: -0.05, rel: { subj: 7, all: 0.5 } }],
      ['Decline', 'We have our own problems.', { rel: { subj: -4 }, note: [['fin', 1, 'No cost']] }],
    ] },

  /* ---------------- triggered by the simulation, never drawn at random ---------------- */
  election: { cat: 'election', trig: true, t: 'Election campaign: the final month',
    d: 'Voters go to the polls at the end of this quarter. Approval stands at {APP}%. Your campaign team needs a strategy.', def: 2, o: [
      ['Promise tax relief', 'Popular now, paid for later.', { approval: 5, per: [-0.16, 8], conf: [2, 4] }],
      ['Promise better services', 'Hospitals and schools.', { approval: 4, per: [-0.13, 10], health: 1, edu: 1 }],
      ['Run on your record', 'No promises.', { note: [['fin', 1, 'No new commitments'], ['pop', 0, 'The result depends on current approval']] }],
      ['Attack your opponents', 'It works, and it divides.', { approval: 3, stab: -5, appr: [-1.5, 8] }],
    ] },
  uprising: { cat: 'election', trig: true, t: 'The government is close to collapse',
    d: 'Stability is at {STAB}. Generals, unions and party leaders are all talking to each other, and not to you.', def: 2, o: [
      ['Form a unity government', 'Share power and accept their programme.', { stab: 18, approval: 8, per: [-0.15, 8], conf: [-4, 6] }],
      ['Rule by emergency decree', 'Suspend parliament and arrest the ringleaders.', { stab: 13, approval: -9, rel: { all: -4 }, conf: [-10, 10] }],
      ['Trust in time', 'Change nothing.', { stab: -4, note: [['sec', -1, 'The government may fall']] }],
    ] },
  default: { cat: 'economy', trig: true, t: 'Lenders refuse to roll over your debt',
    d: 'The central bank has been printing money to pay salaries. The finance ministry sees three ways out.', def: 2, o: [
      ['Accept a stability programme', 'The International Stability Fund lends at 3.5% and demands spending cuts.', { note: [['fin', 1, 'Loan worth 6% of GDP at 3.5% over ten years'], ['fin', -1, 'Welfare, administration and housing cut by 10%']], approval: -7, conf: [8, 10] }, 'fund'],
      ['Restructure the debt', 'Bondholders lose 40%.', { note: [['fin', 1, 'Government bonds cut by 40%'], ['fin', -1, 'No bond market access for three years']], growth: [-3, 6], approval: -5, conf: [-20, 14], rel: { all: -3 } }, 'default'],
      ['Keep printing', 'Hope for growth.', { infl: [9, 6], approval: -5, conf: [-8, 8] }],
    ] },
  proposal: { cat: 'offer', trig: true, t: '{S} proposes an agreement', d: '', def: 1, o: [
    ['Accept', 'Sign the agreement.', { rel: { subj: 4 } }, 'acceptProposal'],
    ['Decline politely', 'Not at this time.', { rel: { subj: -3 } }],
  ] },
  aidrequest: { cat: 'diplomacy', cool: 14, subj: (W, c) => pickWeighted(W, others(W, (x) => gdppc(W.c[x]) < gdppc(c) * 0.5 && relation(W, c.id, x) > 0), (x) => 20 + relation(W, c.id, x)), w: (W, c) => (gdppc(c) > 9000 ? 0.8 : 0), t: '{S} asks for a development loan',
    d: 'It wants to finance a port and a power line, and offers 4.5% interest over eight years.', def: 2, o: [
      ['Grant the loan', 'Lend from the treasury.', { note: [['fin', -1, 'Cash leaves the treasury now'], ['fin', 1, 'Repaid with 4.5% interest over eight years']], rel: { subj: 12 } }, 'lend'],
      ['Give a small grant', 'No repayment.', { cash: -0.03, rel: { subj: 9 }, approval: -1 }],
      ['Decline', 'Budgets are tight.', { rel: { subj: -4 } }],
    ] },
  invest: { cat: 'invest', cool: 5, subj: (W, c) => pickWeighted(W, others(W, (x) => relation(W, c.id, x) > -20 && W.c[x].gdp > 150), (x) => Math.sqrt(W.c[x].gdp) * (30 + relation(W, c.id, x))), w: (W, c) => (c.contracts.length < 8 ? 0.8 + c.conf / 40 : 0), deal: true, t: 'Investors from {S} want to build here', d: '', def: 1, o: [
    ['Negotiate the terms', 'Open the contract table.', { note: [['fin', 0, 'Depends on the terms you agree']] }, 'negotiate'],
    ['Turn them away', 'Not interested.', { conf: [-1.5, 4], rel: { subj: -2 } }],
  ] },
  ultimatum: { cat: 'conflict', trig: true, t: '{S} masses troops and issues an ultimatum',
    d: 'It demands concessions within a year or threatens force. Intelligence says the preparations are real.', def: 2, o: [
      ['Concede', 'Pay and sign.', { cash: -0.5, rel: { subj: 22 }, approval: -10, stab: -4, note: [['sec', 1, 'The threat of invasion ends']] }, 'appease'],
      ['Mobilise the army', 'Show that an attack would fail.', { cash: -0.25, ready: 5, def: 5, approval: 2, conf: [-6, 4], growth: [-0.3, 3] }, 'mobilise'],
      ['Ignore it', 'They are bluffing.', { rel: { subj: -4 }, note: [['sec', -1, 'War is possible within a year']] }],
    ] },
  attacked: { cat: 'conflict', trig: true, t: '{S} has invaded',
    d: 'Columns crossed the border at first light. Your forces are fighting. Direct the war from the Military screen.', def: 0, o: [
      ['Fight for every town', 'General mobilisation.', { cash: -0.2, approval: 6, ready: 3, conf: [-8, 6], growth: [-0.6, 4] }, 'mobilise'],
      ['Hold prepared lines', 'Limit losses, trade space for time.', { def: 5, approval: -1, conf: [-6, 6] }, 'holdline'],
    ] },
  calltoarms: { cat: 'conflict', trig: true, t: '{S} calls on you to honour the alliance',
    d: '{S} is under attack from {S2}. The treaty is clear. The public is divided.', def: 2, o: [
      ['Enter the war', 'Keep your word.', { rel: { subj: 26, subj2: -45 }, approval: -4, conf: [-7, 6], note: [['sec', -1, 'You are at war']] }, 'joinwar'],
      ['Send weapons and money', 'Help without soldiers.', { cash: -0.35, rel: { subj: 6, subj2: -20 }, mil: { army: { e: -2 } }, note: [['dip', -1, 'Allies see half a commitment']] }, 'armally'],
      ['Refuse', 'This is not our war.', { rel: { subj: -34, allies: -9 }, approval: 1, note: [['dip', -1, 'Remembered for decades']] }],
    ] },
  boom: { cat: 'tech', cool: 26, w: (W, c) => (c.conf > 55 ? 1 : 0.2), t: 'A start-up valley is growing around the university',
    d: 'Rents are rising and so are patents. The mayor wants national support.', def: 2, o: [
      ['Create a special zone', 'Lower taxes, faster visas.', { per: [-0.03, 12], tech: 3, conf: [4, 12], migr: [0.5, 8], approval: -1, private: 0.4 }],
      ['Invest in public transport and flats', 'Let everyone benefit.', { cash: -0.18, housing: 1.5, infra: { rail: 1 }, tech: 1, approval: 2 }],
      ['Leave it alone', 'It works without us.', { tech: 0.8, housing: -0.5 }],
    ] },

  /* ---------------- research ---------------- */
  talent: { cat: 'tech', cool: 18, w: (W) => 0.35 + Object.keys(W.research?.done || {}).length * 0.12, subj: (W) => major(W, (x) => W.c[x].tech > 55), t: '{S} is luring away your best scientists',
    d: 'Three research groups have offers from {S}: better laboratories, double pay. They will decide within weeks.', def: 2, o: [
      ['Match the offer', 'Expensive, but the knowledge stays.', { per: [-0.05, 6], science: 14, tech: 0.5 }],
      ['Propose a joint institute', 'Share the people and the results.', { cash: -0.08, science: 6, rel: { subj: 8 }, note: [['sec', -1, 'They gain insight into your work']] }],
      ['Let them go', 'Others will take their place in time.', { science: -12, tech: -0.7, conf: [-2, 4] }],
    ] },
  copycat: { cat: 'conflict', cool: 22, w: (W) => (W.stats.firsts ? 0.7 : 0), subj: (W, c) => pickWeighted(W, others(W, (x) => relation(W, x, c.id) < 5 && W.c[x].tech > 40), (x) => W.c[x].gdp ** 0.5), t: '{S} copies one of your inventions',
    d: 'An almost identical product from {S} is on sale abroad. Your companies speak of theft.', def: 1, o: [
      ['Take them to court', 'A long case with an uncertain end.', { cash: -0.04, rel: { subj: -9 }, conf: [3, 6], later: { q: 5, p: 0.55, s: 1, fx: { cash: 0.25 }, t: 'the court awards damages', cat: 'fin' } }],
      ['Offer a licence', 'Legalise it and collect fees.', { per: [0.03, 10], rel: { subj: 7 }, trade: [1.5, 8] }],
      ['Answer with import bans', 'Protect your market at once.', { trade: [-2.5, 6], rel: { subj: -15 }, approval: 2, infl: [0.2, 4] }],
    ] },
  patent: { cat: 'invest', cool: 24, w: (W) => (Object.keys(W.research?.done || {}).length > 1 ? 0.7 : 0), t: 'A global group wants to buy your patents',
    d: 'A corporation offers a large sum for the exclusive rights to a publicly funded discovery.', def: 1, o: [
      ['Sell the rights', 'Money now, less later.', { cash: 0.35, growth: [-0.25, 10], approval: -2 }],
      ['Keep them for domestic firms', 'Start-ups build on them.', { growth: [0.25, 8], jobs: 0.06, conf: [2, 6] }],
      ['Release them to the world', 'Everyone may use the discovery.', { rel: { all: 2.5 }, science: 8, approval: 1, note: [['fin', 0, 'No income from licences']] }],
    ] },
  labstrike: { cat: 'social', cool: 26, w: (W, c) => (c.bud.research < c.base.bud.research * 0.9 ? 1.2 : 0.2), t: 'Young researchers block the universities',
    d: 'Short contracts, long nights and no prospects: laboratories stand still and the best are leaving.', def: 2, o: [
      ['Create permanent posts', 'Security attracts talent.', { per: [-0.06, 10], science: 10, approval: 1 }],
      ['Pay for results', 'Bonuses for breakthroughs, nothing for the rest.', { per: [-0.03, 6], science: 5, approval: -1, stab: -1 }],
      ['Sit it out', 'The protest will run out of steam.', { science: -14, approval: -2, edu: -0.5 }],
    ] },
  ethics: { cat: 'tech', cool: 30, w: (W) => (['ai', 'biotech', 'longevity', 'quantum'].some((k) => W.research?.done[k]) ? 1 : 0), t: 'How far may research go?',
    d: 'A discovery from your laboratories frightens half of the country and fascinates the other half. Parliament expects a line.', def: 1, o: [
      ['Give science free rein', 'Speed matters more than doubts.', { science: 20, conf: [4, 6], approval: -4, stab: -2 }],
      ['Set up an ethics council', 'Slower, but widely supported.', { cash: -0.02, science: -4, approval: 2, stab: 2 }],
      ['Ban the riskiest experiments', 'Safety first.', { science: -15, approval: 3, tech: -0.8, rel: { allies: 1 } }],
    ] },
  mission: { cat: 'offer', cool: 28, w: (W, c) => (c.tech > 50 ? 0.6 : 0.1), subj: (W) => major(W, (x) => W.c[x].tech > 60 && relation(W, x, W.player) > 0), t: '{S} invites you to a joint space mission',
    d: 'A research satellite is to be built together. {S} pays the larger part and expects reliability.', def: 2, o: [
      ['Join as an equal partner', 'Half of the work, half of the glory.', { per: [-0.07, 8], science: 16, rel: { subj: 9 }, later: { q: 8, p: 0.8, s: 1, fx: { tech: 3, approval: 3, conf: [4, 8] }, t: 'the satellite reaches orbit', cat: 'dev', news: 'The joint satellite has reached orbit' } }],
      ['Supply instruments only', 'A small share at a small price.', { per: [-0.02, 6], science: 6, rel: { subj: 4 } }],
      ['Decline politely', 'There are more urgent things on earth.', { rel: { subj: -3 }, approval: 1 }],
    ] },
};
export { unemployment, infraIdx, treatyBetween, sanctions };
