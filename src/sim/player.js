/** Every command the player can give. Each returns { ok, msg } and enforces cost, limits and rules. */
import { clamp, money, num, range, chance, rand, pick } from '../core/util.js';
import { post, issueBonds, repayBonds } from '../core/ledger.js';
import { marketYield, borrowingRoom, addMod } from './economy.js';
import { startProject, cancelProject, makeDeal, investorView, signInvestment, terminateContract } from './projects.js';
import { decide, sign, breakTreaty, imposeSanctions, proposalBlock, orgView, leaveOrg, odds, TREATIES } from './diplomacy.js';
import { shiftRel, remember, relation, touchDiplomacy, alliesOf, warsOf, treatyBetween } from './relations.js';
import { declareWar, warChecks, runOp, WAR_GOALS, peaceView, endWar, milScore } from './military.js';
import { pushEvent, resolveEvent } from './events.js';
import { newsFn, anchorPolicy } from './turn.js';
import { callPlayer } from './ai.js';
import { DEMOCRACIES } from '../data/governments.js';
import { setResearch, TECHS } from './research.js';

const me = (W) => W.c[W.player];
const yes = (msg) => ({ ok: true, msg });
const no = (msg) => ({ ok: false, msg });
const envoy = (W) => { if (W.envoys <= 0) return false; W.envoys -= 1; return true; };
const NO_ENVOY = 'All envoys are busy this quarter. They are free again next round.';

/* ---- public finances ---- */
export const LIMITS = { tax: 3, bud: 1.2, maint: 25 };
export function policyRange(W, kind, key, max) {
  const a = W.anchor[kind][key], step = key === 'maint' ? LIMITS.maint : LIMITS[kind];
  return [Math.max(0, a - step), Math.min(max, a + step)];
}
export function setPolicy(W, kind, key, v, max) { const [lo, hi] = policyRange(W, kind, key, max); me(W)[kind][key] = clamp(v, lo, hi); }
export function sellBonds(W, amount) {
  const c = me(W), room = borrowingRoom(W, c);
  if (!(amount > 0)) return no('Enter an amount.');
  if (amount > room) return no(`Investors will buy at most ${money(room)} at this rating.`);
  const y = marketYield(W, c);
  issueBonds(W, c, amount, y);
  return yes(`${money(amount)} borrowed at ${num(y, 2)}%. Public debt rises by the same amount.`);
}
export function payDebt(W, amount) {
  const c = me(W);
  if (!(amount > 0)) return no('Enter an amount.');
  if (amount > c.treasury) return no(`The treasury holds only ${money(c.treasury)}.`);
  const a = repayBonds(W, c, amount);
  return a > 0 ? yes(`${money(a)} of bonds repaid.`) : no('There are no government bonds left to repay.');
}
export function setAutoBonds(W, on) { W.autoBonds = on; return yes(on ? 'The debt office will sell bonds whenever cash runs low.' : 'The debt office waits for your orders. Watch the treasury.'); }
export function moveReserves(W, amount) { // positive = into reserves
  const c = me(W);
  if (!amount) return no('Enter an amount.');
  if (amount > 0 && amount > c.treasury) return no(`The treasury holds only ${money(c.treasury)}.`);
  if (amount < 0 && -amount > c.reserves) return no(`Reserves hold only ${money(c.reserves)}.`);
  c.reserves += amount; post(W, c, 'reserves', amount > 0 ? 'Moved to national reserves' : 'Released from national reserves', -amount);
  return yes(amount > 0 ? `${money(amount)} moved into reserves.` : `${money(-amount)} released to the treasury.`);
}
export function setStance(W, v) { me(W).stance = clamp(Math.round(v), -1, 1); return yes(['Monetary policy eased. Growth first.', 'Monetary policy is neutral.', 'Monetary policy tightened. Inflation first.'][me(W).stance + 1]); }

/* ---- projects and investment ---- */
export function build(W, key, size, funding) {
  const r = startProject(W, me(W), key, size, funding);
  if (!r.ok) return no(r.why);
  W.stats.projects += 1;
  return yes(`Construction approved. ${money(r.o.state / r.o.q)} per quarter from the budget for ${r.o.q} quarters${r.o.private > 0 ? `, ${money(r.o.private)} from private capital` : ''}.`);
}
export function cancel(W, uid) { const r = cancelProject(W, me(W), uid); return r ? yes(`${r.p.name} cancelled. Termination fee ${money(r.fee)}.`) : no('Project not found.'); }
export const roadshowCost = (W) => me(W).gdp * 0.0003;
export function roadshow(W) {
  const c = me(W);
  if ((W.cool.roadshow || 0) > W.round) return no(`Your trade office is still travelling. Try again in ${W.cool.roadshow - W.round} quarters.`);
  if (W.events.some((e) => e.key === 'invest')) return no('An investor is already waiting for an answer.');
  W.cool.roadshow = W.round + 3;
  post(W, c, 'diplomacy', 'Investor roadshow', -roadshowCost(W));
  const list = Object.keys(W.c).filter((x) => x !== c.id && !W.c[x].owner && W.c[x].gdp > 120 && relation(W, c.id, x) > -20);
  if (!list.length || !chance(W, clamp(0.35 + (c.conf - 40) * 0.012, 0.15, 0.92))) return yes('The roadshow raised interest, but no one signed up this time.');
  const w = list.sort((a, b) => W.c[b].gdp * (40 + relation(W, c.id, b)) - W.c[a].gdp * (40 + relation(W, c.id, a))).slice(0, 14);
  const from = pick(W, w);
  pushEvent(W, 'invest', from, { deal: makeDeal(W, c, from, 8 + rand(W) * 12, rand(W)) });
  return yes(`Investors from ${W.c[from].name} want to talk. Their offer is among your decisions.`);
}
export function investOffer(W, uid, terms) {
  const ev = W.events.find((e) => e.uid === uid);
  if (!ev) return no('This offer has expired.');
  const c = me(W), v = investorView(W, c, ev.data.deal, terms);
  const S = W.c[ev.subj].name;
  ev.data.tries = (ev.data.tries || 0) + 1;
  if (v.score >= 0) {
    signInvestment(W, c, ev.data.deal, terms);
    W.events = W.events.filter((e) => e !== ev);
    W.stats.decisions += 1;
    W.decisions.unshift({ r: W.round, cat: 'invest', title: `Investment from ${S}`, choice: `Contract signed: ${terms.years} years, ${terms.holiday}-year tax holiday, ${terms.grant}% co-funding, ${terms.local}% local hiring`, impact: [['eco', 1, `${money(ev.data.deal.amount)} private capital over the building period`]] });
    return { ok: true, done: true, msg: `Contract signed with investors from ${S}. Construction begins now; jobs follow after opening.` };
  }
  if (ev.data.tries >= 3 || v.score < -32) {
    W.events = W.events.filter((e) => e !== ev);
    shiftRel(W, c.id, ev.subj, -2);
    return { ok: false, done: true, msg: `Investors from ${S} leave the table.` };
  }
  return { ok: false, msg: `Not enough yet. They will hear ${3 - ev.data.tries} more offer${ev.data.tries === 2 ? '' : 's'}.` };
}
export function endContract(W, uid) { const r = terminateContract(W, me(W), uid); return r ? yes(`Contract ended. Penalty ${money(r.penalty)}; investors take note.`) : no('Contract not found.'); }

/* ---- diplomacy ---- */
export function propose(W, id, type, terms = {}) {
  const P = W.player, block = proposalBlock(W, P, id, type);
  if (block) return no(block);
  if (type === 'loan' && me(W).defaultQ > 0) return no('No government lends to a state in default.');
  if (!envoy(W)) return no(NO_ENVOY);
  const r = decide(W, P, id, type, terms);
  const name = W.c[id].name;
  if (!r.ok) {
    W.cool[`${id}:${type}`] = W.round + 3;
    const why = [...r.rows].sort((a, b) => a[1] - b[1])[0];
    return no(`${name} declines. Main objection: ${why ? why[0].toLowerCase() : 'no interest'}.`);
  }
  sign(W, P, id, type, terms, newsFn(W));
  W.stats.treaties += 1;
  return yes(`${name} agrees. The ${TREATIES[type].name.toLowerCase()} is signed.`);
}
export const chanceOf = (score) => odds(score);
export const FUND_LOAN = { rate: 4.2, years: 8, share: 0.03 };
export function fundLoan(W) {
  const c = me(W), amount = c.gdp * FUND_LOAN.share;
  if (W.loans.some((l) => l.from === 'FUND' && l.to === c.id)) return no('An earlier loan from the Fund is still running.');
  if (!envoy(W)) return no(NO_ENVOY);
  post(W, c, 'debt', 'Loan received – International Stability Fund', amount);
  const q = FUND_LOAN.years * 4;
  W.loans.push({ uid: W.uid++, from: 'FUND', to: c.id, amount, left: amount, rate: FUND_LOAN.rate, pay: amount / q, q, start: W.round });
  addMod(c, 'approval', -3, 6, 'Conditions of the Fund loan');
  return yes(`${money(amount)} received from the International Stability Fund. Debt rises by the same amount.`);
}
export function visit(W, id) {
  if (!envoy(W)) return no(NO_ENVOY);
  const c = me(W), r = relation(W, c.id, id);
  post(W, c, 'diplomacy', 'State visits', -c.gdp * 0.00003 - 0.001);
  const k = W.cool[`visit:${id}`] > W.round ? 0.3 : 1;
  W.cool[`visit:${id}`] = W.round + 4;
  const v = clamp(range(W, 4, 8) * k * (r < -50 ? 0.5 : 1), 0.5, 9);
  shiftRel(W, c.id, id, v);
  return yes(`Visit to ${W.c[id].name}: relations +${num(v, 0)}.${k < 1 ? ' Repeated visits within a year have less effect.' : ''}`);
}
export const aidCost = (W, id) => Math.min(me(W).gdp * 0.0015, W.c[id].gdp * 0.012);
export function aid(W, id) {
  const cost = aidCost(W, id), c = me(W);
  if (cost > c.treasury) return no('The treasury cannot cover this.');
  if (!envoy(W)) return no(NO_ENVOY);
  post(W, c, 'diplomacy', `Aid to ${W.c[id].name}`, -cost); post(W, W.c[id], 'diplomacy', 'Foreign aid received', cost);
  const v = clamp(5 + (cost / W.c[id].gdp) * 700, 5, 16);
  remember(W, c.id, id, `${c.name} sent development aid`, v, 0.965);
  return yes(`${money(cost)} sent to ${W.c[id].name}. Relations +${num(v, 0)}.`);
}
export function condemn(W, id) {
  if (!envoy(W)) return no(NO_ENVOY);
  const c = me(W), r = relation(W, c.id, id);
  remember(W, c.id, id, `${c.name} publicly condemned ${W.c[id].name}`, -13, 0.95);
  for (const x of alliesOf(W, id)) shiftRel(W, c.id, x, -1.5);
  for (const x of Object.keys(W.c)) if (!W.c[x].owner && x !== id && x !== c.id && relation(W, x, id) < -45) shiftRel(W, c.id, x, 1.5);
  c.approval = clamp(c.approval + (r < -15 ? 1.5 : -1));
  return yes(`Statement published. ${W.c[id].name} is offended; its rivals approve.`);
}
export function sanction(W, id) { if (!envoy(W)) return no(NO_ENVOY); imposeSanctions(W, W.player, id, newsFn(W)); return yes(`Sanctions on ${W.c[id].name} are in force.`); }
export function endTreaty(W, uid) {
  const t = W.treaties.find((x) => x.uid === uid);
  if (!t) return no('This treaty has already ended.');
  breakTreaty(W, t, W.player, newsFn(W));
  return yes(`${TREATIES[t.type].name} ended.`);
}
export function joinOrg(W, id) {
  if (!envoy(W)) return no(NO_ENVOY);
  const o = W.orgs.find((x) => x.id === id), v = orgView(W, W.player, o);
  if ((W.cool[`org:${id}`] || 0) > W.round) { W.envoys += 1; return no(`Your last application was rejected. Try again in ${W.cool[`org:${id}`] - W.round} quarters.`); }
  if (rand(W) < odds(v.score)) { o.members.push(W.player); touchDiplomacy(W); W.stats.treaties += 1; newsFn(W)('treaty', `${me(W).name} joins ${o.name}`, '', [W.player]); return yes(`You are now a member of ${o.name}.`); }
  W.cool[`org:${id}`] = W.round + 6;
  return no(`${o.name} rejects the application. Main obstacle: ${[...v.rows].sort((a, b) => a[1] - b[1])[0][0].toLowerCase()}.`);
}
export function quitOrg(W, id) { leaveOrg(W, W.player, id, newsFn(W)); return yes('Membership ended.'); }

/* ---- defence ---- */
export function setMobilisation(W, v) { const c = me(W); c.mob = clamp(v, 0, 2); return yes(['Forces return to peacetime strength.', 'Partial mobilisation ordered.', 'General mobilisation ordered.'][c.mob]); }
export function justify(W, id) {
  if (W.casus.some((x) => x.a === W.player && x.d === id)) return no('A justification is already being prepared.');
  if (!envoy(W)) return no(NO_ENVOY);
  W.casus.push({ a: W.player, d: id, q: 2 });
  shiftRel(W, W.player, id, -12);
  return yes(`Your government begins building a case against ${W.c[id].name}. It takes two quarters, and they notice.`);
}
export function attack(W, id, goal) {
  const checks = warChecks(W, W.player, id);
  const stop = checks.find((x) => x.block);
  if (stop) return no(stop.t);
  const vote = checks.find((x) => x.vote !== undefined);
  if (vote && !chance(W, vote.vote)) {
    const c = me(W); c.approval = clamp(c.approval - 4); c.stability = clamp(c.stability - 3);
    W.casus = W.casus.filter((x) => !(x.a === W.player && x.d === id));
    W.cool[`war:${id}`] = W.round + 4; shiftRel(W, W.player, id, -10);
    return no('Parliament rejects the war. Approval −4, stability −3.');
  }
  const w = declareWar(W, W.player, id, goal, newsFn(W));
  me(W).mob = Math.max(1, me(W).mob);
  return { ok: true, war: w.uid, msg: `War declared on ${W.c[id].name}. Aim: ${WAR_GOALS[goal].name.toLowerCase()}.` };
}
export function setWarStance(W, uid, s) { const w = W.wars.find((x) => x.uid === uid); w.stance[W.player] = s; return yes('Orders sent to the front.'); }
export function askAllies(W, uid) {
  const w = W.wars.find((x) => x.uid === uid), P = W.player;
  if (!envoy(W)) return no(NO_ENVOY);
  const side = w.att.includes(P) ? 'att' : 'def', foe = w[side === 'att' ? 'def' : 'att'][0];
  const joined = [];
  for (const x of alliesOf(W, P)) {
    if (w.att.includes(x) || w.def.includes(x) || warsOf(W, x).length > 1) continue;
    const will = relation(W, P, x) * 0.6 - relation(W, x, foe) * 0.5 + (side === 'def' ? 22 : -14) - (W.c[foe].mil.nuke && !W.c[x].mil.nuke ? 22 : 0) + (W.c[x].overlord === P ? 40 : 0) + range(W, -12, 12);
    if (will > 28) { w[side].push(x); w.stance[x] = 'balanced'; shiftRel(W, x, foe, -30); joined.push(W.c[x].name); }
  }
  touchDiplomacy(W);
  return joined.length ? yes(`${joined.slice(0, 5).join(', ')}${joined.length > 5 ? ` and ${joined.length - 5} more` : ''} joined your side.`) : no('No ally is willing to enter this war now.');
}
export function offerPeace(W, uid, term) {
  const w = W.wars.find((x) => x.uid === uid);
  if (!w) return no('This war is already over.');
  if ((W.cool[`peace:${uid}`] || 0) > W.round) return no('You already made an offer this quarter.');
  W.cool[`peace:${uid}`] = W.round + 1;
  const v = peaceView(W, w, W.player, term);
  if (v.score < 0) return no(`${W.c[v.them].name} rejects the offer. Main obstacle: ${[...v.rows].sort((a, b) => a[1] - b[1])[0][0].toLowerCase()}.`);
  const mine = w.att[0] === W.player ? 'att' : w.def[0] === W.player ? 'def' : null;
  if (!mine) return no('Only the leading country of each side can sign a peace.');
  const other = mine === 'att' ? 'def' : 'att';
  const e = endWar(W, w, term === 'white' ? 'none' : term === 'pay' ? other : mine, term === 'pay' ? 'pay' : term, newsFn(W));
  if (term !== 'white' && term !== 'pay') W.stats.warsWon += 1; else if (term === 'pay') W.stats.warsLost += 1;
  return yes(e.text);
}
export function withdraw(W, uid) { // junior partners may leave a coalition war
  const w = W.wars.find((x) => x.uid === uid), P = W.player, lead = w.att.includes(P) ? w.att[0] : w.def[0];
  w.att = w.att.filter((x) => x !== P); w.def = w.def.filter((x) => x !== P);
  remember(W, P, lead, `${me(W).name} refused to continue fighting for ${W.c[lead].name}`, -28, 0.985);
  touchDiplomacy(W);
  return yes('Your troops are coming home.');
}
export function covert(W, id, op) {
  if (W.agents <= 0) return no('Your intelligence service has no free teams this quarter.');
  W.agents -= 1;
  const r = runOp(W, W.player, id, op, newsFn(W));
  return { ok: r.ok, msg: r.t };
}
export function choose(W, uid, i) { return resolveEvent(W, uid, i, { news: newsFn(W) }); }

/** After losing office the campaign can go on under a new government. */
export function carryOn(W) {
  const c = me(W);
  if (W.over?.again === 'coup') { c.gov = DEMOCRACIES.has(c.gov) ? 'junta' : 'presidential'; c.stability = 34; c.approval = 40; addMod(c, 'growth', -2, 5, 'Change of regime'); } else { c.approval = 52; c.stability = clamp(c.stability + 8); }
  W.stats.terms = (W.stats.terms || 1) + 1;
  W.over = null; W.unrest = 0; W.lostElections = 0;
  anchorPolicy(W);
}
export { setResearch, TECHS, anchorPolicy, callPlayer, milScore, treatyBetween };
