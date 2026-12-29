/** Outward-looking screens: country panel, diplomacy, military, statistics, reports. */
import { nameHas } from '../../i18n/index.js';
import { S, me } from '../state.js';
import { envoyMax } from '../../sim/perks.js';
import { btn, iconBtn, stat, meter, level, factors, slider, panel, empty, seg, flag, cname, delta, gauge, impactList, esc } from '../kit.js';
import { hbars, spark, SERIES } from '../charts.js';
import { line, hist, projectList, buildGrid } from './manage.js';
import { perHead, money, people, num, pct, dateStr, quarters, sum, clamp } from '../../core/util.js';
import { CATS, FINANCING, debtPct } from '../../core/ledger.js';
import { DEF, dist, borders } from '../../core/geo.js';
import { RESOURCES, REGIONS } from '../../data/countries.js';
import { GOVERNMENTS, PERSONAS, GOALS } from '../../data/governments.js';
import { relation, relWord, memories, treatiesOf, alliesOf, sanctions, warBetween, warsOf, alive, isAlly } from '../../sim/relations.js';
import { TREATIES, evaluate, odds, proposalBlock, orgView } from '../../sim/diplomacy.js';
import { BRANCHES, milScore, power, knows, OPS, opChance, STANCES, PEACE_TERMS, peaceView, WAR_GOALS } from '../../sim/military.js';
import { BUDGET, gdppc, unemployment, milNeed, warCost } from '../../sim/economy.js';
import { policyRange, aidCost } from '../../sim/player.js';
import { ranking, rankBy } from '../../sim/score.js';
import { CATEGORY } from '../../data/events.js';
import { IMPACT } from '../../sim/effects.js';

/* ---------- country panel on the map ---------- */
export function countryPanel(id) {
  const W = S.W, c = W.c[id], P = W.player, own = id === P;
  if (c.owner) return `<header>${flag(W, id)}<div><h2>${esc(c.name)}</h2><small>Annexed by ${esc(W.c[c.owner].name)}</small></div>${iconBtn('close', 'Close', 'pick', { id: '' })}</header>`;
  const r = relation(W, P, id), k = knows(W, id), orgs = W.orgs.filter((o) => o.members.includes(id)), tr = treatiesOf(W, id), top = [...alive(W)].filter((x) => x !== id).map((x) => [x, relation(W, id, x)]).sort((a, b) => b[1] - a[1]);
  const mine = tr.filter((t) => t.a === P || t.b === P), wars = warsOf(W, id);
  const mil = milScore(c);
  return `<header>${flag(W, id)}<div><h2>${esc(c.name)}</h2><small>${esc(c.capital)}, ${REGIONS[c.region]}</small></div>${iconBtn('target', 'Centre on map', 'focus', { id })}${iconBtn('close', 'Close', 'pick', { id: '' })}</header>
  <div class="cp-body">
  ${own ? '<p class="note">This is your country.</p>' : `<div class="relrow"><span>${relWord(r)}</span>${gauge(r)}<b>${num(r, 0, true)}</b></div>`}
  ${wars.map((w) => `<p class="why">${esc(w.name)}: front at ${num(w.front, 0, true)}</p>`).join('')}
  <div class="kpis tight">${stat('Population', people(c.pop))}${stat('GDP', money(c.gdp), `${pct(c.growth, 1, true)}, #${rankBy(W, id, (x) => x.gdp)}`)}${stat('Per person', perHead(gdppc(c)))}${stat('Military', k ? num(mil, 0) : `~${num(Math.round(mil / 10) * 10, 0)}`, `#${rankBy(W, id, milScore)}${c.mil.nuke ? ', nuclear' : ''}`)}${stat('Debt', pct(debtPct(W, c), 0))}${stat('Unemployment', pct(unemployment(c)))}</div>
  <dl class="facts"><div><dt>Government</dt><dd>${GOVERNMENTS[c.gov].name}</dd></div>
  ${own ? '' : `<div><dt>Leadership</dt><dd title="${esc(PERSONAS[c.persona].text)}">${PERSONAS[c.persona].name}</dd></div><div><dt>Current goal</dt><dd>${k ? `${GOALS[c.goal]}${c.goal === 'contain' && c.rival ? ` (${esc(W.c[c.rival].name)})` : ''}` : 'Unknown. Better relations or intelligence reveal it.'}</dd></div>`}
  <div><dt>Resources</dt><dd>${c.resources.map((x) => RESOURCES[x]).join(', ') || 'Few of note'}</dd></div>
  <div><dt>Memberships</dt><dd>${orgs.map((o) => esc(o.name)).join(', ') || 'None'}${c.overlord ? `. Protectorate of ${esc(W.c[c.overlord].name)}` : ''}</dd></div>
  <div><dt>Closest friends</dt><dd class="chips">${top.slice(0, 3).map(([x]) => cname(W, x)).join('')}</dd></div>
  <div><dt>Worst relations</dt><dd class="chips">${top.slice(-3).reverse().map(([x]) => cname(W, x)).join('')}</dd></div></dl>
  ${c.yr?.length > 2 ? `<div class="sparkrow"><span>GDP since ${W.startYear}</span>${spark(c.yr)}</div>` : ''}
  ${!own && mine.length ? `<h4>Agreements with you</h4>${treatyRows(mine)}` : ''}
  ${!own && memories(W, P, id).length ? `<h4>What they remember</h4><ul class="mem">${memories(W, P, id).slice().sort((a, b) => Math.abs(b.v) - Math.abs(a.v)).slice(0, 5).map((m) => `<li><span>${esc(m.t)} <small>${dateStr(W, m.r)}</small></span><b class="${m.v < 0 ? 'bad' : 'good'}">${num(m.v, 0, true)}</b></li>`).join('')}</ul>` : ''}
  ${!own && k && c.acts.length ? `<h4>Recent moves</h4><ul class="mem">${c.acts.slice(0, 4).map((a) => `<li><span>${esc(a.t)}</span><small>${dateStr(W, a.r)}</small></li>`).join('')}</ul>` : ''}
  </div>
  ${own ? `<footer>${btn('Overview', 'view', { v: 'dashboard' }, { cls: 'primary' })}</footer>` : `<footer>${btn('Diplomacy', 'dip', { id }, { cls: 'primary', icon: 'diplomacy' })}${btn('Covert action', 'ops', { id }, { icon: 'eye' })}</footer>`}`;
}
export function treatyRows(list) {
  const W = S.W, P = W.player;
  return `<ul class="treaties">${list.map((t) => { const o = t.a === P ? t.b : t.b === P ? t.a : null; const canEnd = t.a === P || (t.b === P && t.type !== 'sanction'); const info = t.type === 'sanction' ? (t.a === P ? 'imposed by you' : 'imposed on you') : t.type === 'energy' ? `${num(t.twh, 1)} TWh at $${t.price}, until ${dateStr(W, t.end)}` : TREATIES[t.type].renew ? `renews ${dateStr(W, t.end)}` : `until ${dateStr(W, t.end)}`; return `<li><div><b>${TREATIES[t.type].name}</b><small>${o ? `${esc(W.c[o].name)}, ` : ''}${info}</small></div>${canEnd ? btn(t.type === 'sanction' ? 'Lift' : 'End', 'endtreaty', { uid: t.uid }, { cls: 'link' }) : ''}</li>`; }).join('')}</ul>`;
}

/* ---------- diplomacy ---------- */
export function countryList(act, f = () => true, sort = 'rel') {
  const W = S.W, P = W.player, q = S.q.trim().toLowerCase();
  const val = { rel: (x) => relation(W, P, x), gdp: (x) => W.c[x].gdp, near: (x) => -dist(P, x) }[sort];
  const l = alive(W).filter((x) => x !== P && f(x) && (!q || nameHas(W.c[x].name, q))).sort((a, b) => val(b) - val(a));
  return l.length ? `<div class="clist">${l.map((x) => { const r = relation(W, P, x); return `<button type="button" data-act="${act}" data-id="${x}" aria-pressed="${S.sel === x}">${flag(W, x)}<span>${esc(W.c[x].name)}<small>${warBetween(W, P, x) ? 'At war' : isAlly(W, P, x) ? 'Ally' : sanctions(W, P, x) || sanctions(W, x, P) ? 'Sanctions' : relWord(r)}</small></span>${gauge(r)}<b>${num(r, 0, true)}</b></button>`; }).join('')}</div>` : empty('No country matches.');
}
export function diplomacy() {
  const W = S.W, P = W.player, t = S.tab.diplomacy || 'countries';
  const tabs = seg('tab', [['countries', 'Countries'], ['treaties', 'Treaties'], ['orgs', 'Organisations'], ['news', 'World news']], t, { screen: 'diplomacy' }, 'Diplomacy sections');
  const tr = treatiesOf(W, P);
  if (t === 'treaties') {
    const g = Object.keys(TREATIES).map((k) => [k, tr.filter((x) => x.type === k)]).filter((x) => x[1].length);
    return `${tabs}<div class="cols">${g.map(([k, l]) => panel(TREATIES[k].name, `<p class="note">${TREATIES[k].text}</p>${treatyRows(l)}`)).join('') || panel('', empty('You have no bilateral agreements yet. Pick a country and make an offer.'))}</div>`;
  }
  if (t === 'orgs') return `${tabs}<div class="cols">${W.orgs.map((o) => { const inn = o.members.includes(P), v = inn ? null : orgView(W, P, o); return panel(esc(o.name), `<p class="note">${{ alliance: 'Mutual defence', union: 'Common market', trade: 'Free-trade area' }[o.type]}, ${o.members.length} members</p><div class="chips">${o.members.slice().sort((a, b) => W.c[b].gdp - W.c[a].gdp).slice(0, 7).map((m) => cname(W, m)).join('')}${o.members.length > 7 ? `<small>and ${o.members.length - 7} more</small>` : ''}</div>${inn ? btn('Leave', 'quitorg', { id: o.id }, { cls: 'danger' }) : `${factors(v.rows)}<div class="row">${btn('Apply for membership', 'joinorg', { id: o.id }, { off: W.envoys < 1 || (W.cool[`org:${o.id}`] || 0) > W.round })}<small>${pct(odds(v.score) * 100, 0)} chance</small></div>`}`); }).join('')}</div>`;
  if (t === 'news') return `${tabs}${panel('World news', newsList(W.news.slice(0, 80)))}`;
  const s = S.tab.dipsort || 'rel', id = S.sel && S.sel !== P && !W.c[S.sel].owner ? S.sel : null;
  return `${tabs}<div class="split"><div class="side">${panel('', `<div class="search"><input type="search" id="q-dip" data-in="q" placeholder="Search countries" value="${esc(S.q)}" aria-label="Search countries"></div>${seg('dipsort', [['rel', 'Relations'], ['gdp', 'Economy'], ['near', 'Distance']], s, {}, 'Sort by')}<div id="clist">${countryList('dip', undefined, s)}</div>`)}</div><div>${id ? dipDetail(id) : panel('Choose a country', `<p class="note">Select a country to see how its government thinks and what it would accept. You have ${W.envoys} of ${envoyMax(W)} envoys left this quarter.</p><div class="kpis tight">${stat('Allies', String(alliesOf(W, P).length))}${stat('Agreements', String(tr.filter((x) => x.type !== 'sanction').length))}${stat('Average relations', num(sum(alive(W), (x) => (x === P ? 0 : relation(W, P, x))) / (alive(W).length - 1), 0, true))}${stat('Sanctions', String(tr.filter((x) => x.type === 'sanction').length))}</div>`)}</div></div>`;
}
export function dipDetail(id) {
  const W = S.W, P = W.player, c = W.c[id], r = relation(W, P, id), none = W.envoys < 1;
  const offers = ['trade', 'science', 'military', 'nap', 'alliance', 'union'].map((k) => {
    const why = proposalBlock(W, P, id, k), v = evaluate(W, P, id, k), p = odds(v.score);
    return `<details class="offerd"><summary><span>${TREATIES[k].name}</span>${why ? `<small>${esc(why)}</small>` : `<b class="odds ${p > 0.6 ? 'good' : p < 0.3 ? 'bad' : ''}">${pct(p * 100, 0)}</b>`}</summary><p class="note">${TREATIES[k].text}</p>${factors(v.rows)}${btn('Propose', 'propose', { id, type: k }, { cls: 'primary', off: !!why || none, icon: 'envoy' })}</details>`;
  }).join('');
  const war = warBetween(W, P, id);
  return `${panel(`${flag(W, id)} ${esc(c.name)}`, `<div class="relrow"><span>${relWord(r)}</span>${gauge(r)}<b>${num(r, 0, true)}</b></div><p class="note">${PERSONAS[c.persona].name}: ${PERSONAS[c.persona].text}</p>
    <div class="row">${btn('State visit', 'visit', { id }, { off: none || !!war, icon: 'envoy' })}${btn(`Send aid (${money(aidCost(W, id))})`, 'aid', { id }, { off: none || !!war })}${btn('Condemn publicly', 'condemn', { id }, { off: none })}${sanctions(W, P, id) ? '' : btn('Impose sanctions', 'sanction', { id }, { off: none, cls: 'danger' })}</div>
    <div class="row">${btn('Request a loan', 'loan-open', { id }, { off: !!war })}${btn('Electricity contract', 'energy-open', { id }, { off: !!war })}${btn('Covert action', 'ops', { id }, { icon: 'eye' })}${btn('Show on map', 'focus', { id })}</div>
    <p class="note">${none ? 'All envoys are busy until next quarter.' : `${W.envoys} of ${envoyMax(W)} envoys available.`}</p>`)}
  ${panel('Offer an agreement', `<p class="note">The percentage is the chance that ${esc(c.name)} accepts. Open an offer to see its reasons.</p>${offers}`)}
  ${panel('History between you', `${treatiesOf(W, id).filter((t) => t.a === P || t.b === P).length ? treatyRows(treatiesOf(W, id).filter((t) => t.a === P || t.b === P)) : ''}${memories(W, P, id).length ? `<ul class="mem">${memories(W, P, id).map((m) => `<li><span>${esc(m.t)} <small>${dateStr(W, m.r)}</small></span><b class="${m.v < 0 ? 'bad' : 'good'}">${num(m.v, 0, true)}</b></li>`).join('')}</ul>` : empty('Nothing that either side would hold against the other, or in its favour.')}`)}
  ${war ? '' : panel('Use of force', `<p class="note">War needs preparation, public support and forces that can reach the target.</p>${btn('Open war planning', 'warplan', { id }, { cls: 'danger', icon: 'war' })}`)}`;
}
export const newsList = (l) => (l.length ? `<ul class="news">${l.map((n) => `<li class="n-${n.type}"><small>${dateStr(S.W, n.r)}</small><div><b>${esc(n.t)}</b>${n.d ? `<span>${esc(n.d)}</span>` : ''}</div></li>`).join('')}</ul>` : empty('No news yet.'));

/* ---------- military ---------- */
export function military() {
  const W = S.W, c = me(), P = W.player, p = power(c), need = milNeed(W, c), wars = warsOf(W, P);
  const [lo, hi] = policyRange(W, 'bud', 'defence', BUDGET.defence.max);
  const R = alive(W).map((x) => ({ x, v: milScore(W.c[x]) })).sort((a, b) => b.v - a.v), at = R.findIndex((x) => x.x === P);
  const threats = alive(W).filter((x) => x !== P && relation(W, P, x) < -25 && (borders(x, P) || dist(x, P) < 4500)).map((x) => ({ x, v: milScore(W.c[x]) })).sort((a, b) => b.v - a.v).slice(0, 5);
  return `${wars.map(warPanel).join('')}
  <div class="kpis">${stat('Military strength', num(p.total, 0), `#${at + 1} in the world`)}${stat('Personnel', people(sum(Object.keys(BRANCHES), (k) => c.mil[k].p) / 1000), ['peacetime', 'partly mobilised', 'fully mobilised'][c.mob])}${stat('Budget', money((c.gdp * c.bud.defence) / 100), `${pct(c.bud.defence)} of GDP`)}${stat('Funding', pct(c.mil.ratio * 100, 0), 'of what the force needs', { cls: c.mil.ratio < 0.9 ? 'neg' : '' })}${stat('Border defences', num(c.mil.def, 0))}${stat('Intelligence', num(c.mil.intel, 0))}</div>
  <div class="cols">${panel('Branches', `<div class="branches">${Object.entries(BRANCHES).map(([k, n]) => { const b = c.mil[k]; return `<div><h4>${n}<small>${b.p > 0.01 ? people(b.p / 1000) : 'none'}</small></h4>${b.p > 0.01 ? `${level('Equipment', b.e)}${level('Training', b.t)}<p>Strength <b>${num(p[k], 0)}</b></p>` : '<p class="note">No sea access.</p>'}</div>`; }).join('')}</div>`)}
  ${panel('Budget and posture', `${slider('Defence budget', 'policy', { kind: 'bud', key: 'defence' }, c.bud.defence, +lo.toFixed(2), +hi.toFixed(2), 0.1, '%', `The force needs ${pct(need)} of GDP. More money modernises it, less lets it decay.`)}
    <h4>Priority</h4>${seg('alloc', [['balanced', 'Balanced'], ['army', 'Army'], ...(c.base.alloc.navy ? [['navy', 'Navy']] : []), ['air', 'Air force']], allocName(c), {}, 'Branch priority')}
    <h4>Mobilisation</h4>${seg('mob', [[0, 'Peacetime'], [1, 'Partial'], [2, 'General']], c.mob, {}, 'Mobilisation')}<p class="note">Mobilising adds up to 90% more troops over several quarters. It costs money and three points of approval per step.</p>`)}
  ${panel('Threat assessment', threats.length ? `${hbars(threats.map((t) => ({ html: cname(W, t.x), v: t.v, color: t.v > p.total ? '#d64545' : 'var(--accent)' })), (v) => num(v, 0))}<p class="note">Hostile countries within reach. Your own strength is ${num(p.total, 0)}. Allies: ${alliesOf(W, P).length}.</p>` : empty('No hostile country is within reach.'))}
  ${panel('Prepared justifications', W.casus.filter((x) => x.a === P).length ? `<ul class="contracts">${W.casus.filter((x) => x.a === P).map((x) => `<li><div><b>${esc(W.c[x.d].name)}</b><span>${x.q > 0 ? `ready in ${quarters(x.q)}` : 'ready'}</span></div>${btn('Open war planning', 'warplan', { id: x.d }, { cls: 'link' })}</li>`).join('')}</ul>` : `${empty('No case for war is being prepared.')}<p class="note">Choose a country under Diplomacy to plan the use of force.</p>`)}
  ${panel('Past wars', W.warLog.length ? `<ul class="contracts">${W.warLog.slice(-6).reverse().map((w) => `<li><div><b>${esc(w.name)}</b><span>${w.winner ? `${esc(W.c[w.winner].name)} won` : 'no victor'}</span></div><small>${dateStr(W, w.start)} to ${dateStr(W, w.end)}, losses ${people((w.lossA + w.lossD) / 1000)}</small></li>`).join('')}</ul>` : empty('No war has been fought since the campaign began.'))}
  ${panel('Procurement under way', projectList('military'))}</div>
  <h3 class="sec">Programmes</h3>${buildGrid('military')}
  <div class="charts">${line('Military strength by branch', [['Army', 'army'], ['Navy', 'navy'], ['Air force', 'air']], (v) => num(v, 0), { zero: true })}</div>`;
}
export const allocName = (c) => { const a = c.mil.alloc, b = c.base.alloc; const k = Object.keys(a).find((x) => a[x] > b[x] + 1); return k || 'balanced'; };
function warPanel(w) {
  const W = S.W, P = W.player, att = w.att.includes(P), lead = w.att[0] === P || w.def[0] === P, foe = att ? w.def[0] : w.att[0];
  const f = att ? w.front : -w.front, last = w.last, s = (x) => (last ? (att ? last[x] : 1 - last[x]) * 100 : 50);
  const offers = Object.entries(PEACE_TERMS).map(([k, t]) => { const v = peaceView(W, w, P, k); return `<button type="button" class="term ${v.score >= 0 ? 'ok' : ''}" data-act="peace" data-uid="${w.uid}" data-term="${k}"><b>${t.name}</b><small>${t.text}</small><em>${v.score >= 0 ? 'They would accept' : v.score > -15 ? 'Almost acceptable' : 'They would refuse'}</em></button>`; }).join('');
  return `<section class="panel war"><header><h3>${esc(w.name)}</h3><small>since ${dateStr(W, w.start)}, aim: ${WAR_GOALS[w.goal].name.toLowerCase()}</small></header>
  <div class="front"><span>${esc(W.c[P].name)}</span><div><i style="left:${clamp(50 + f / 2, 1, 99)}%"></i></div><span>${esc(W.c[foe].name)}</span></div>
  <div class="kpis tight">${stat('Front', num(f, 0, true), f > 0 ? 'on their territory' : f < 0 ? 'on your territory' : 'on the border')}${stat('Land', pct(s('r'), 0), 'of combat power is ours')}${stat('Air', pct(s('airR'), 0), 'control')}${stat('Sea', pct(s('seaR'), 0), 'control')}${stat('Our exhaustion', num(att ? w.exA : w.exD, 0))}${stat('Their exhaustion', num(att ? w.exD : w.exA, 0))}${stat('Losses', `${people((att ? w.lossA : w.lossD) / 1000)}`, `theirs ${people((att ? w.lossD : w.lossA) / 1000)}`)}${stat('Cost', money(warCost(W, me())), 'a quarter')}</div>
  <p class="note">With you: ${(att ? w.att : w.def).filter((x) => x !== P).map((x) => esc(W.c[x].name)).join(', ') || 'nobody'}. Against you: ${(att ? w.def : w.att).map((x) => esc(W.c[x].name)).join(', ')}. ${w.nuke ? 'Nuclear forces are on alert, so the front cannot move further.' : ''}</p>
  <div class="row">${seg('warstance', Object.entries(STANCES), w.stance[P] || 'balanced', { uid: w.uid }, 'Orders')}${btn('Call allies to arms', 'askallies', { uid: w.uid }, { off: W.envoys < 1, icon: 'envoy' })}${lead ? '' : btn('Withdraw from the war', 'withdraw', { uid: w.uid }, { cls: 'danger' })}</div>
  ${lead ? `<h4>Peace terms</h4><div class="terms">${offers}</div><p class="note">You can make one offer per quarter.</p>` : ''}
  <ul class="mem">${w.log.slice(-5).reverse().map((l) => `<li><span>${esc(l.t)}</span><small>${dateStr(W, l.r)}</small></li>`).join('')}</ul></section>`;
}
export function opsView(id) {
  const W = S.W;
  return { title: `Covert action in ${esc(W.c[id].name)}`, body: `<p class="note">Teams free this quarter: ${W.agents}. Exposure damages relations. Your intelligence rating is ${num(me().mil.intel, 0)}, theirs is ${knows(W, id) ? num(W.c[id].mil.intel, 0) : 'unknown'}.</p><div class="oplist">${Object.entries(OPS).map(([k, o]) => `<div><div><b>${o.name}</b><small>${o.text}</small><small>${money((me().gdp * o.cost) / 100)}, ${pct(opChance(W, W.player, id, k), 0)} chance of success, ${o.risk > 0.95 ? 'high' : o.risk > 0.5 ? 'medium' : 'low'} risk of exposure</small></div>${btn('Order', 'covert', { id, op: k }, { off: W.agents < 1 })}</div>`).join('')}</div>` };
}

/* ---------- statistics ---------- */
export function statistics() {
  const W = S.W, t = S.tab.statistics || 'charts';
  const tabs = `<div class="row between">${seg('tab', [['charts', 'Dashboards'], ['ranking', 'World ranking'], ['relations', 'Relations']], t, { screen: 'statistics' }, 'Statistics sections')}${t === 'charts' ? seg('span', [[20, '5 years'], [40, '10 years'], [0, 'All']], S.chartSpan, {}, 'Period') : ''}</div>`;
  if (t === 'ranking') return `${tabs}${panel('', rankingTable())}`;
  if (t === 'relations') {
    const P = W.player, l = alive(W).filter((x) => x !== P).map((x) => ({ x, v: relation(W, P, x) })).sort((a, b) => b.v - a.v);
    const bands = [['Friendly', (v) => v >= 40], ['Cordial', (v) => v >= 15 && v < 40], ['Neutral', (v) => v > -15 && v < 15], ['Strained', (v) => v <= -15 && v > -40], ['Hostile', (v) => v <= -40]];
    const row = (x) => `<div class="relline">${cname(W, x.x)}${gauge(x.v)}<b>${num(x.v, 0, true)}</b></div>`;
    return `${tabs}${panel('Countries by attitude towards you', hbars(bands.map(([label, f]) => ({ label, v: l.filter((x) => f(x.v)).length })), (v) => String(v)))}<div class="cols">${panel('Best relations', l.slice(0, 12).map(row).join(''))}${panel('Worst relations', l.slice(-12).reverse().map(row).join(''))}</div>
    <div class="charts">${line('Allies and treaties', [['Allies', 'allies'], ['Bilateral treaties', 'treaties']], (v) => num(v, 0), { zero: true })}${line('World rank', [['Rank', 'rank']], (v) => `#${num(v, 0)}`, { note: 'Lower is better' })}</div>`;
  }
  return `${tabs}<div class="charts">${line('GDP', [['GDP', 'gdp']], money)}${line('Revenue and spending per quarter', [['Revenue', 'rev', SERIES[1]], ['Spending', 'exp', SERIES[0]]], money, { zero: true })}${line('Budget balance per quarter', [['Balance', (r) => r.rev - r.exp, SERIES[1]]], money, { bars: true, negColor: SERIES[0] })}${line('Public debt', [['Debt, % of GDP', 'debtPct']], (v) => pct(v, 0))}${line('Unemployment', [['Unemployment', 'unemp']], (v) => pct(v), { zero: true })}${line('Growth and inflation', [['Growth', 'growth'], ['Inflation', 'infl']], (v) => pct(v))}${line('Population', [['Population', 'pop']], people)}${line('Energy supply and demand', [['Demand', 'demand', SERIES[0]], ['Own output', (r) => sum(Object.entries(r.en), ([k, v]) => (k === 'imp' ? 0 : v)), SERIES[1]]], (v) => num(v, v < 10 ? 1 : 0), { note: 'TWh a year' })}${line('Military strength', [['Total strength', 'mil']], (v) => num(v, 0))}${line('Education, health and housing', [['Education', 'edu'], ['Health', 'health'], ['Housing', 'housing']], (v) => num(v, 0))}${line('Private investment per quarter', [['Private investment', 'priv']], money, { note: 'Not public money' })}${line('Exports and imports', [['Exports', 'exp$', SERIES[1]], ['Imports', 'imp$', SERIES[0]]], money)}</div>`;
}
function rankingTable() {
  const W = S.W, by = S.tab.rank || 'power';
  const cols = { power: ['Power index', (id) => ranking(W).find((x) => x.id === id).v, (v) => num(v, 1)], gdp: ['GDP', (id) => W.c[id].gdp, money], pc: ['GDP per person', (id) => gdppc(W.c[id]), perHead], growth: ['Growth', (id) => W.c[id].growth, (v) => pct(v, 1, true)], pop: ['Population', (id) => W.c[id].pop, people], mil: ['Military', (id) => milScore(W.c[id]), (v) => num(v, 0)] };
  const l = alive(W).map((id) => ({ id, v: Object.fromEntries(Object.entries(cols).map(([k, c]) => [k, c[1](id)])) })).sort((a, b) => b.v[by] - a.v[by]);
  return `<div class="scroll"><table class="tbl rankt"><thead><tr><th>#</th><th>Country</th>${Object.entries(cols).map(([k, c]) => `<th aria-sort="${k === by ? 'descending' : 'none'}"><button type="button" data-act="rankby" data-v="${k}">${c[0]}</button></th>`).join('')}</tr></thead><tbody>${l.map((r, i) => `<tr class="${r.id === W.player ? 'self' : ''}"><td>${i + 1}</td><td>${cname(W, r.id)}</td>${Object.entries(cols).map(([k, c]) => `<td>${c[2](r.v[k])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

/* ---------- reports ---------- */
export function reportBody(r) {
  const W = S.W, a = r.after, b = r.before;
  const d = (k, dd, u, g) => delta(a[k] - b[k], dd, u, g);
  const cats = {};
  for (const e of r.ledger) (cats[e.cat] ||= []).push(e);
  const order = Object.keys(CATS).filter((k) => cats[k]);
  const block = (keys, title) => keys.map((k) => { const l = cats[k].slice().sort((x, y) => Math.abs(y.amt) - Math.abs(x.amt)); return `<tr class="cat"><td>${CATS[k]}</td><td>${money(sum(l, (x) => x.amt), true)}</td></tr>${l.length > 1 || l[0].label !== CATS[k] ? l.map((e) => `<tr><td>${esc(e.label)}</td><td>${money(e.amt, true)}</td></tr>`).join('') : ''}`; }).join('') || `<tr><td>${title}</td><td>$0</td></tr>`;
  return `<div class="kpis tight">${stat('GDP', money(a.gdp), `${pct(a.growth, 1, true)} growth`)}${stat('Approval', pct(a.approval, 0), d('approval', 1, ' pt', 1))}${stat('Unemployment', pct(a.unemp), d('unemp', 1, ' pt', -1))}${stat('Inflation', pct(a.infl), d('infl', 1, ' pt', -1))}${stat('Population', people(a.pop), people(a.pop - b.pop, true))}${stat('Debt', pct(a.debtPct, 1), d('debtPct', 1, ' pt', -1))}${stat('Stability', num(a.stability, 0), d('stability', 1, '', 1))}${stat('Rank', `#${a.rank}`, `Rated ${r.rating}`)}</div>
  ${r.alerts.length ? `<ul class="alerts">${r.alerts.map(alertRow).join('')}</ul>` : ''}
  <div class="cols">${panel('Treasury account', `<div class="scroll"><table class="tbl ledger"><tbody><tr class="sum"><td>Opening balance</td><td>${money(r.opening)}</td></tr>${block(order.filter((k) => !FINANCING.has(k)), 'No transactions')}<tr class="sum"><td>Budget balance</td><td>${money(r.balance, true)}</td></tr>${order.some((k) => FINANCING.has(k)) ? block(order.filter((k) => FINANCING.has(k)), '') : ''}<tr class="sum"><td>Closing balance</td><td>${money(r.closing)}</td></tr></tbody></table></div>`)}
  <div>${panel('Private capital, not public money', r.priv.length ? `<table class="tbl"><tbody>${r.priv.map((e) => `<tr><td>${esc(e.label)}</td><td>${money(e.amt, true)}</td></tr>`).join('')}</tbody></table>` : empty('No private investment recorded.'))}
  ${r.done.length || r.ended.length ? panel('Completed', `<ul class="mem">${r.done.map((x) => `<li><span>${esc(x)}</span><b class="good">opened</b></li>`).join('')}${r.ended.map((x) => `<li><span>${esc(x)}</span><small>contract ended</small></li>`).join('')}</ul>`) : ''}
  ${r.lapsed.length ? panel('Decided without you', `<ul class="mem">${r.lapsed.map((x) => `<li><span>${esc(x.title)}</span><small>${esc(x.choice)}</small></li>`).join('')}</ul>`) : ''}
  ${panel('World news', newsList(r.news))}</div></div>`;
}
export const alertRow = (a) => `<li class="al-${a.lvl}"><button type="button" data-act="view" data-v="${a.go || 'dashboard'}"><b>${esc(a.t)}</b><span>${esc(a.d)}</span></button></li>`;
export function reports() {
  const W = S.W, t = S.tab.reports || 'round';
  const tabs = seg('tab', [['round', 'Round reports'], ['decisions', 'Decisions'], ['history', 'Full history']], t, { screen: 'reports' }, 'Report sections');
  if (t === 'decisions') return `${tabs}${W.decisions.length ? `<ul class="decs">${W.decisions.map((d) => `<li><small>${dateStr(W, d.r)}, ${CATEGORY[d.cat] || d.cat}</small><b>${esc(d.title)}</b><p>${d.auto ? 'Cabinet default: ' : ''}${esc(d.choice)}</p>${impactList(d.impact.map(([cat, s, t2]) => ({ s, t: `${IMPACT[cat]}: ${t2}` })))}</li>`).join('')}</ul>` : panel('', empty('No decisions have been made yet.'))}`;
  if (t === 'history') return `${tabs}${panel('', `<div class="scroll"><table class="tbl"><thead><tr><th>Quarter</th><th>GDP</th><th>Growth</th><th>Inflation</th><th>Jobless</th><th>Balance</th><th>Debt</th><th>Approval</th><th>Rank</th></tr></thead><tbody>${[...W.hist].reverse().map((r) => `<tr><td>${dateStr(W, r.r)}</td><td>${money(r.gdp)}</td><td>${pct(r.growth, 1, true)}</td><td>${pct(r.infl)}</td><td>${pct(r.unemp)}</td><td>${money(r.rev - r.exp, true)}</td><td>${pct(r.debtPct, 0)}</td><td>${pct(r.approval, 0)}</td><td>#${r.rank}</td></tr>`).join('') || '<tr><td colspan="9">The first quarter has not ended yet.</td></tr>'}</tbody></table></div>`)}`;
  if (!W.reports.length) return `${tabs}${panel('', empty('The first report arrives after you end the quarter.'))}`;
  const i = clamp(S.reportAt ?? W.reports.length - 1, 0, W.reports.length - 1), r = W.reports[i];
  return `${tabs}<div class="row between"><h3 class="sec">Report for ${dateStr(W, r.r)}</h3><div class="row">${btn('Earlier', 'report-at', { i: i - 1 }, { off: i < 1 })}${btn('Later', 'report-at', { i: i + 1 }, { off: i >= W.reports.length - 1 })}</div></div>${reportBody(r)}`;
}
export { meter, DEF, hist };
