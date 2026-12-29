/** AI governments: persistent goals, rivals and memory-driven diplomacy. */
import { PERSONAS, GOVERNMENTS, DIFFICULTIES, DEMOCRACIES, GOALS } from '../data/governments.js';
import { clamp, chance, pick, pickWeighted, rand, range, sum } from '../core/util.js';
import { debtPct } from '../core/ledger.js';
import { dist, borders, neighboursOf, DEF } from '../core/geo.js';
import { baseRel, relation, shiftRel, remember, alive, alliesOf, treatyBetween, sanctions, warBetween, warsOf, sharedOrg, touchDiplomacy, treatiesOf } from './relations.js';
import { addMod, unemployment } from './economy.js';
import { milScore, declareWar, reach, estimate } from './military.js';
import { decide, proposalBlock, sign, breakTreaty, imposeSanctions, orgView, leaveOrg } from './diplomacy.js';
import { canLink, exportable } from './energy.js';

/** Security picture: hostile power within reach compared with own power and allies. */
export function assess(W, id) {
  const c = W.c[id];
  const own = milScore(c) + sum(alliesOf(W, id), (x) => milScore(W.c[x]) * 0.25);
  let worst = null, danger = 0;
  for (const x of alive(W)) {
    if (x === id) continue;
    const r = relation(W, id, x);
    if (r > -25) continue;
    const near = borders(id, x) ? 1 : dist(id, x) < 3000 ? 0.6 : 0.25;
    const v = (milScore(W.c[x]) / (own + 1)) * near * (-r / 60);
    if (v > danger) { danger = v; worst = x; }
  }
  c.threat = danger; c.rival = worst;
}
export function chooseGoal(W, id) {
  const c = W.c[id], p = c.persona;
  const w = {
    growth: 3 + (c.growth < 2 ? 2 : 0) + (p === 'industrialist' ? 4 : 0),
    lead: p === 'hegemon' ? 5 : p === 'militarist' ? 2 : 0.3,
    contain: c.rival && c.threat > 0.5 ? (p === 'militarist' || p === 'hegemon' ? 5 : 1.5) : 0,
    energy: c.en.shortage > 0 || (c.en.imp + c.en.spot) / c.en.demand > 0.12 ? 5 : 0.5,
    markets: p === 'trader' ? 6 : 1.5,
    security: c.threat > 0.7 ? 6 : p === 'survivor' ? 2 : 0.3,
    debt: debtPct(W, c) > 95 ? 5 : debtPct(W, c) > 70 ? 1.5 : 0,
    prestige: p === 'diplomat' ? 4 : 0.6,
  };
  c.goal = pickWeighted(W, Object.keys(w), (k) => w[k]);
  c.goalUntil = W.round + 12 + Math.floor(rand(W) * 8);
}

const note = (W, id, t) => { const c = W.c[id]; c.acts.unshift({ r: W.round, t }); if (c.acts.length > 6) c.acts.pop(); };

/** One government's foreign policy for the quarter. */
export function aiAct(W, id, news, push) {
  const c = W.c[id], P = W.player, p = PERSONAS[c.persona];
  if ((W.round + id.charCodeAt(0)) % 4 === 0) assess(W, id);
  if (W.round >= c.goalUntil) chooseGoal(W, id);
  politics(W, id, news);
  if (c.overlord) return;
  if (warsOf(W, id).length) { for (const w of warsOf(W, id)) { const att = w.att.includes(id), f = att ? w.front : -w.front, ex = att ? w.exA : w.exD; w.stance[id] = f > 15 && ex < 55 ? 'offensive' : ex > 60 || f < -30 ? 'defensive' : 'balanced'; } return; }

  // War planning is separate from everyday diplomacy, so small states can start wars too.
  if (W.casus.some((x) => x.a === id && x.q <= 0) || chance(W, warThirst(W, id) * 0.13)) considerWar(W, id, news, push);
  if (warsOf(W, id).length) return;

  const weight = 0.1 + 0.2 * clamp(Math.log10(c.gdp / 40), 0, 2.6);
  if (!chance(W, weight)) return;
  const others = alive(W).filter((x) => x !== id);
  const propose = (to, type, terms, reason) => {
    if (proposalBlock(W, id, to, type)) return false;
    if (to === P) { // the player decides personally
      if (W.events.some((e) => e.key === 'proposal') || (W.cool[`ask:${id}`] || 0) > W.round) return false;
      W.cool[`ask:${id}`] = W.round + 10;
      push('proposal', id, { type, terms, reason });
      return true;
    }
    if (decide(W, id, to, type, terms).ok) { sign(W, id, to, type, terms, news); note(W, id, `Signed a ${type === 'nap' ? 'non-aggression pact' : type === 'science' ? 'research partnership' : `${type} agreement`} with ${W.c[to].name}`); return true; }
    return false;
  };
  const hood = others.filter((x) => borders(id, x) || dist(id, x) < 4500 || W.c[x].gdp > 1500);
  const acts = [];
  const act = (w, f) => { if (w > 0) acts.push({ w, f }); };

  act({ markets: 6, growth: 3 }[c.goal] ?? 1.6, () => {
    if (treatiesOf(W, id).filter((t) => t.type === 'trade').length >= (c.persona === 'trader' ? 12 : 7)) return;
    const t = pickWeighted(W, hood.filter((x) => !proposalBlock(W, id, x, 'trade')), (x) => Math.sqrt(W.c[x].gdp) * Math.max(0, relation(W, id, x) + 5) / (dist(id, x) + 1500));
    if (t) propose(t, 'trade', {}, c.goal === 'markets' ? 'It is looking for new export markets.' : 'It expects both economies to gain.');
  });
  act({ security: 5, contain: 4 }[c.goal] ?? (p.alliance > 0 ? 0.7 : 0.1), () => {
    const t = pickWeighted(W, hood.filter((x) => relation(W, id, x) > 25), (x) => Math.sqrt(milScore(W.c[x])) * (relation(W, id, x) - 15));
    if (t) propose(t, relation(W, id, t) > 48 && c.threat > 0.5 ? 'alliance' : 'military', {}, c.rival ? `It feels threatened by ${W.c[c.rival].name}.` : 'It wants a stronger security network.');
  });
  act(c.threat > 0.5 ? 1.2 : 0.2, () => { if (c.rival && relation(W, id, c.rival) > -72) propose(c.rival, 'nap', {}, 'It wants to lower the risk of war.'); });
  act({ contain: 4, lead: 2 }[c.goal] ?? 0.35 * p.aggress, () => {
    const t = pickWeighted(W, others.filter((x) => relation(W, id, x) < -50 && !sanctions(W, id, x) && !warBetween(W, id, x) && W.c[x].overlord !== id), (x) => -relation(W, id, x) - 45 + (dist(id, x) < 4000 ? 20 : 0));
    if (t && (c.gdp > W.c[t].gdp * 0.4 || relation(W, id, t) < -75)) { imposeSanctions(W, id, t, news); note(W, id, `Imposed sanctions on ${W.c[t].name}`); }
  });
  act(c.tech > 35 ? { growth: 1.4, prestige: 1.6 }[c.goal] ?? 0.5 : 0, () => { // joint laboratories
    if (treatiesOf(W, id).filter((t) => t.type === 'science').length >= 4) return;
    const t = pickWeighted(W, others.filter((x) => W.c[x].tech > 35 && relation(W, id, x) > 20 && !proposalBlock(W, id, x, 'science')), (x) => (W.c[x].tech - 30) * (relation(W, id, x) - 10));
    if (t) propose(t, 'science', {}, 'It wants its laboratories to work with yours.');
  });
  act({ prestige: 4, lead: 2.5 }[c.goal] ?? 1, () => { // summit diplomacy
    const t = pickWeighted(W, hood, (x) => Math.max(1, 40 - Math.abs(relation(W, id, x) - 20)) * Math.sqrt(W.c[x].gdp));
    if (t) { shiftRel(W, id, t, range(W, 3, 8)); note(W, id, `State visit to ${W.c[t].name}`); if (c.gdp > 900 && W.c[t].gdp > 900) news('summit', `${c.name} and ${W.c[t].name} hold a summit`, 'Both governments report progress.', [id, t]); }
  });
  act(c.persona === 'survivor' || c.goal === 'security' ? 0.6 : 0.25, () => { // join a neighbourhood organisation
    const o = W.orgs.filter((x) => !x.members.includes(id) && !(x.type !== 'alliance' && W.orgs.some((y) => y.type === x.type && y.members.includes(id)))).map((x) => ({ x, s: orgView(W, id, x).score })).sort((m, n) => n.s - m.s)[0];
    if (o && o.s > 4 && !(o.x.type === 'alliance' && W.orgs.some((y) => y.type === 'alliance' && y.members.includes(id)))) { o.x.members.push(id); touchDiplomacy(W); note(W, id, `Joined ${o.x.name}`); news('treaty', `${c.name} joins ${o.x.name}`, '', [id]); }
  });
  act(1.2, () => { // review commitments that no longer fit
    const bad = treatiesOf(W, id).filter((t) => ['trade', 'military', 'alliance', 'science'].includes(t.type)).map((t) => ({ t, r: relation(W, t.a, t.b) })).sort((m, n) => m.r - n.r)[0];
    if (bad && bad.r < (['trade', 'science'].includes(bad.t.type) ? -40 : -8)) { breakTreaty(W, bad.t, id, news); note(W, id, `Ended a treaty with ${W.c[bad.t.a === id ? bad.t.b : bad.t.a].name}`); }
    const s = W.treaties.find((t) => t.type === 'sanction' && t.a === id && relation(W, id, t.b) > -22);
    if (s) breakTreaty(W, s, id, news);
    const o = W.orgs.find((x) => x.members.includes(id) && x.type !== 'trade' && sum(x.members, (m) => (m === id ? 0 : relation(W, id, m))) / Math.max(1, x.members.length - 1) < -4);
    if (o) { leaveOrg(W, id, o.id, news); note(W, id, `Left ${o.name}`); }
  });
  act(c.en.margin > 14 && exportable(c) > 1 ? 0.9 : 0, () => {
    const t = pick(W, neighboursOf(id).concat(others.filter((x) => canLink(id, x))).filter((x) => W.c[x] && !W.c[x].owner && W.c[x].en.margin < 12));
    if (!t) return;
    const twh = +Math.min(exportable(c) * 0.4, W.c[t].en.demand * 0.08).toPrecision(2);
    if (twh > 0.02) propose(t, 'energy', { seller: id, twh, price: Math.round(W.c[t].en.price * 0.74), years: 5 }, 'It has spare generating capacity.');
  });

  const a = pickWeighted(W, acts, (x) => x.w);
  a?.f();
}

function warThirst(W, id) {
  const c = W.c[id];
  if (W.round < 5 || c.stability < 35 || c.approval < 30 || W.wars.length >= 3 || (W.cool[`rest:${id}`] || 0) > W.round) return 0;
  return PERSONAS[c.persona].aggress * DIFFICULTIES[W.difficulty].ai * (c.goal === 'contain' || c.goal === 'lead' ? 1.1 : 0.45) * (DEMOCRACIES.has(c.gov) ? 0.35 : 1);
}
/** Wars need a hated, reachable, weaker and poorly protected target – and a build-up period. */
function considerWar(W, id, news, push) {
  const c = W.c[id];
  const ready = W.casus.find((x) => x.a === id && x.q <= 0);
  if (ready) {
    W.casus = W.casus.filter((x) => x !== ready);
    if (W.c[ready.d].owner || relation(W, id, ready.d) > -48 || treatyBetween(W, id, ready.d, 'nap') || sharedOrg(W, id, ready.d, 'alliance')) return;
    if (estimate(W, id, ready.d).r < 0.56) return;
    const w = declareWar(W, id, ready.d, chance(W, 0.25) ? 'protectorate' : chance(W, 0.5) ? 'disarm' : 'reparations', news);
    W.cool[`rest:${id}`] = W.round + 24; // no state starts wars back to back
    note(W, id, `Went to war with ${W.c[ready.d].name}`);
    if (ready.d === W.player) push('attacked', id, { war: w.uid });
    callPlayer(W, w, push);
    return;
  }
  const danger = (x) => {
    if (estimate(W, id, x).r < 0.58) return 0;
    // Fresh quarrels start wars more often than old, managed rivalries; powerful friends deter.
    const rel = relation(W, id, x);
    const guarded = alive(W).some((y) => y !== id && relation(W, x, y) > 42 && milScore(W.c[y]) > milScore(c) * 0.5);
    return (Math.max(0, baseRel(id, x) - rel) + Math.max(0, -rel - 50) * 0.12) * (guarded ? 0.12 : 1);
  };
  const t = pickWeighted(W, alive(W).filter((x) => x !== id && relation(W, id, x) < -52 && !W.c[x].mil.nuke && !treatyBetween(W, id, x, 'nap') && W.c[x].overlord !== id && reach(W, id, x).any && (borders(id, x) || dist(id, x) < 3500)), danger);
  if (!t || !chance(W, Math.min(0.9, danger(t) / 9))) return;
  W.casus.push({ a: id, d: t, q: 3 });
  shiftRel(W, id, t, -8);
  news('tension', `${c.name} masses troops near ${W.c[t].name}`, 'Diplomats warn that a conflict could begin within a year.', [id, t]);
  note(W, id, `Mobilised against ${W.c[t].name}`);
  if (t === W.player) push('ultimatum', id, {});
}
/** The player is asked to honour a defence commitment. */
export function callPlayer(W, w, push) {
  const P = W.player, d = w.def[0], a = w.att[0];
  if (d !== P && a !== P && alliesOf(W, P).includes(d)) push('calltoarms', d, { war: w.uid, foe: a });
}

/** Domestic politics: elections, crises, coups and defaults happen to AI countries too. */
function politics(W, id, news) {
  const c = W.c[id], g = GOVERNMENTS[c.gov];
  const big = c.gdp > 250 || borders(id, W.player);
  if (g.elections && (W.round + id.charCodeAt(1) + id.charCodeAt(2)) % g.elections === 0) {
    const won = c.approval + range(W, -8, 8) > 47;
    if (!won) { c.approval = clamp(c.approval + 9); c.tax.inc = clamp(c.tax.inc + range(W, -1.5, 1.5), 1, 50); c.goalUntil = W.round; }
    if (big) news('election', won ? `${c.name}: government re-elected` : `${c.name}: opposition wins the election`, won ? '' : 'Policy priorities are under review.', [id]);
  }
  if (c.stability < 18 && chance(W, 0.06)) {
    c.stability = clamp(c.stability + 16); c.approval = clamp(c.approval + 12); addMod(c, 'growth', -2.5, 5, 'Change of regime'); c.goalUntil = W.round;
    if (!DEMOCRACIES.has(c.gov) && chance(W, 0.4)) c.gov = 'presidential'; else if (chance(W, 0.45)) c.gov = 'junta';
    note(W, id, 'Government overthrown');
    news('crisis', `Government falls in ${c.name}`, `A ${GOVERNMENTS[c.gov].name.toLowerCase()} takes over.`, [id]);
  }
  if (c.noCredit >= 5) {
    c.bonds *= 0.6; c.defaultQ = 12; c.noCredit = 0; addMod(c, 'growth', -3, 6, 'Sovereign default'); c.conf = clamp(c.conf - 20);
    note(W, id, 'Defaulted on its debt');
    if (big || c.gdp > 60) news('crisis', `${c.name} defaults on its debt`, 'Creditors accept a 40% loss.', [id]);
  }
  if (chance(W, 0.009)) { // disputes keep the map from freezing into its starting rivalries
    const n = neighboursOf(id).filter((x) => !W.c[x].owner && x !== W.player && !sharedOrg(W, id, x, 'union'));
    if (n.length) {
      const x = pick(W, n), what = pick(W, ['a disputed border post', 'water rights', 'offshore gas fields', 'smuggling routes', 'the treatment of a minority']);
      remember(W, id, x, `Dispute over ${what}`, -range(W, 22, 48), 0.965);
      if (big || W.c[x].gdp > 250) news('tension', `${c.name} and ${W.c[x].name} clash over ${what}`, 'Relations have cooled sharply.', [id, x]);
    }
  }
  if (chance(W, 0.0035)) {
    const k = pick(W, ['A banking crisis', 'A severe drought', 'A major earthquake', 'Mass protests', 'An industrial slump']);
    addMod(c, 'growth', -range(W, 1.2, 3), 5, k); c.approval = clamp(c.approval - 5); c.stability = clamp(c.stability - 5);
    if (big) news('crisis', `${k} hits ${c.name}`, 'Growth forecasts are cut.', [id]);
  } else if (chance(W, 0.003)) { addMod(c, 'growth', range(W, 0.6, 1.4), 8, 'Investment boom'); if (big) news('boom', `Investment boom in ${c.name}`, 'Analysts raise growth forecasts.', [id]); }
}

/** Neighbours and rivals respond to what the player did this quarter. */
export function reactToPlayer(W, news) {
  const P = W.c[W.player];
  const arms = milScore(P) / (W.prevPower || milScore(P));
  W.prevPower = milScore(P);
  for (const x of alive(W)) {
    if (x === W.player) continue;
    const c = W.c[x], r = relation(W, x, W.player);
    if (arms > 1.03 && (borders(x, W.player) || dist(x, W.player) < 2500) && r < 20) { shiftRel(W, x, W.player, -1.5); c.threat = (c.threat || 0) + 0.08; }
    if (sanctions(W, W.player, x) && !sanctions(W, x, W.player) && chance(W, 0.45)) { imposeSanctions(W, x, W.player, news); note(W, x, `Retaliated with sanctions on ${P.name}`); }
  }
}
export { GOALS, unemployment, remember, DEF };
