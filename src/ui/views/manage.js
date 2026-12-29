/** Domestic management screens: overview, economy, industry, energy, population, infrastructure. */
import { S, me } from '../state.js';
import { trialName, goalRows } from '../trials.js';
import { roundsToGo } from '../../sim/scenario.js';
import { btn, stat, meter, level, factors, slider, panel, empty, seg, flag, cname, delta, esc } from '../kit.js';
import { chart, hbars, mixbar, SERIES, ENERGY } from '../charts.js';
import { perHead, money, people, num, pct, dateStr, quarters, sum } from '../../core/util.js';
import { debtOf, debtPct } from '../../core/ledger.js';
import { CASH_FLOOR, BUDGET, budgetPreview, growthFactors, approvalFactors, creditScore, rating, marketYield, borrowingRoom, partners, unemployment, infraIdx, maintNeed, milNeed, gdppc, taxBurden } from '../../sim/economy.js';
import { INFRA, PROJECTS, SIZES, FUNDING } from '../../data/projects.js';
import { quote, blocker } from '../../sim/projects.js';
import { SOURCES, contracts, maxOutput, canLink, exportable, enIndependence } from '../../sim/energy.js';
import { policyRange, LIMITS, roadshowCost } from '../../sim/player.js';
import { ranking, rankBy, objectiveState, powerIndex } from '../../sim/score.js';
import { describeFx } from '../../sim/effects.js';
import { milScore } from '../../sim/military.js';
import { alive } from '../../sim/relations.js';
import { GOVERNMENTS } from '../../data/governments.js';

export const hist = () => { const h = S.W.hist, n = S.chartSpan; return n && h.length > n ? h.slice(-n) : h; };
export const line = (title, keys, f, o = {}) => {
  const h = hist();
  if (h.length < 2) return `<figure class="chart"><figcaption><div><b>${title}</b></div></figcaption>${empty('The chart begins after the first round.')}</figure>`;
  return chart({ title, x: h.map((r) => dateStr(S.W, r.r)), f, ...o, series: keys.map(([name, get, color], i) => ({ name, color: color || SERIES[i], v: h.map(typeof get === 'function' ? get : (r) => r[get]) })) });
};
const prev = (k) => { const h = S.W.hist; return h.length > 1 ? h[h.length - 1][k] - h[h.length - 2][k] : NaN; };

/* ---------- overview ---------- */
export function dashboard() {
  const W = S.W, c = me(), b = budgetPreview(W, c), R = ranking(W), r = R.findIndex((x) => x.id === c.id);
  const near = R.slice(Math.max(0, Math.min(r - 3, R.length - 7)), Math.max(7, r + 4));
  const amb = W.objectives.map((o) => { const s = objectiveState(W, o); return `<li class="${o.done ? 'done' : ''}"><div><span>${esc(s.text)}</span><b>${o.done ? 'Fulfilled' : `now ${s.now}`}</b></div>${meter(s.prog * 100, { label: s.text, cls: o.done ? 'good' : '' })}</li>`; }).join('');
  return `<div class="kpis">
    ${stat('GDP', money(c.gdp), `${pct(c.growth, 1, true)} real growth`)}
    ${stat('Budget balance', money(b.balance, true), `${pct((b.balance / c.gdp) * 100, 1, true)} of GDP a year`, { cls: b.balance < 0 ? 'neg' : 'pos' })}
    ${stat('Public debt', pct(debtPct(W, c), 0), `${money(debtOf(W, c))}, rated ${rating(creditScore(W, c))}`)}
    ${stat('Unemployment', pct(unemployment(c)), delta(prev('unemp'), 1, ' pt', -1))}
    ${stat('Inflation', pct(c.infl), delta(prev('infl'), 1, ' pt', -1))}
    ${stat('Population', people(c.pop), `${pct(c.popGrowth, 2, true)} a year`)}
    ${stat('Stability', num(c.stability, 0), delta(prev('stability'), 1, '', 1))}
    ${stat('World rank', `#${r + 1}`, `Power index ${num(R[r].v, 1)}`)}
  </div>
  <div class="cols">
    ${W.scn && !W.scn.end ? panel(trialName(W), `<ul class="amb">${goalRows(W)}</ul>`, { aside: `<small>${roundsToGo(W)} rounds left</small>` }) : panel('National ambitions', `<ul class="amb">${amb}</ul>`)}
    ${panel('Balance of power', `<div class="rank">${near.map((x) => `<div class="${x.id === c.id ? 'self' : ''}"><b>${R.indexOf(x) + 1}</b>${cname(W, x.id)}<div class="bar"><i style="width:${(x.v / R[0].v) * 100}%"></i></div><span>${num(x.v, 1)}</span></div>`).join('')}</div>`)}
    ${panel('What moves growth', factors(growthFactors(W, c), { unit: '', d: 2 }), { aside: `<small>target ${pct(sum(growthFactors(W, c), (x) => x.v), 1, true)}</small>` })}
    ${panel('What moves approval', factors(approvalFactors(W, c).filter((x) => x.label !== 'Baseline')), { aside: `<small>target ${pct(sum(approvalFactors(W, c), (x) => x.v), 0)}</small>` })}
  </div>
  <div class="charts">${line('GDP', [['GDP', 'gdp']], money)}${line('Approval and stability', [['Approval', 'approval'], ['Stability', 'stability']], (v) => num(v, 0))}</div>`;
}

/* ---------- economy ---------- */
export function budgetBox() {
  const W = S.W, c = me(), b = budgetPreview(W, c);
  const rows = (l, s) => l.filter((x) => x[1] > 1e-6).sort((x, y) => y[1] - x[1]).map(([n, v]) => `<tr><td>${n}</td><td>${money(v)}</td><td>${pct((v / c.gdp) * 100)}</td></tr>`).join('') + `<tr class="sum"><td>${s}</td><td>${money(sum(l, (x) => x[1]))}</td><td>${pct((sum(l, (x) => x[1]) / c.gdp) * 100)}</td></tr>`;
  const end = c.treasury + b.balance / 4 - b.principal / 4;
  return `<div class="kpis tight">${stat('Revenue a year', money(b.rev))}${stat('Spending a year', money(b.exp))}${stat('Balance', money(b.balance, true), `${pct((b.balance / c.gdp) * 100, 1, true)} of GDP`, { cls: b.balance < 0 ? 'neg' : 'pos' })}${stat('Treasury next quarter', money(end), end >= c.gdp * CASH_FLOOR ? 'Before new decisions' : W.autoBonds !== false ? `Debt office will borrow ${money(c.gdp * CASH_FLOOR - end)}` : end < 0 ? 'Emergency bonds will be needed' : 'Cash is running low', { cls: end < 0 && W.autoBonds === false ? 'neg' : '' })}</div>
  <div class="two"><div class="scroll"><table class="tbl"><thead><tr><th>Revenue</th><th>A year</th><th>GDP</th></tr></thead><tbody>${rows(b.revenue, 'Total')}</tbody></table></div><div class="scroll"><table class="tbl"><thead><tr><th>Spending</th><th>A year</th><th>GDP</th></tr></thead><tbody>${rows(b.spending, 'Total')}</tbody></table></div></div>`;
}
const pol = (kind, key, label, max, step, unit, hint) => { const [lo, hi] = policyRange(S.W, kind, key, max); return slider(label, 'policy', { kind, key }, me()[kind][key], +lo.toFixed(2), +hi.toFixed(2), step, unit, hint); };
export function economy() {
  const W = S.W, c = me(), t = S.tab.economy || 'budget', score = creditScore(W, c), y = marketYield(W, c), room = borrowingRoom(W, c);
  const tabs = seg('tab', [['budget', 'Budget'], ['debt', 'Debt and reserves'], ['growth', 'Growth and trade'], ['charts', 'Charts']], t, { screen: 'economy' }, 'Economy sections');
  if (t === 'budget') return `${tabs}${panel('Budget at current settings', `<div id="budget">${budgetBox()}</div>`)}
    <div class="cols">${panel('Taxes', `<p class="note">Parliament accepts up to ${LIMITS.tax} points of change per quarter. Collection falls off as rates climb.</p>
      ${pol('tax', 'inc', 'Income tax', 60, 0.5, '%')}${pol('tax', 'corp', 'Corporate tax', 45, 0.5, '%', 'High rates scare off private investment.')}${pol('tax', 'vat', 'Sales tax (VAT)', 32, 0.5, '%', 'Feeds into prices.')}${pol('tax', 'tar', 'Import tariff', 35, 0.5, '%', 'Protects revenue, lowers trade.')}
      <p class="note">Overall burden ${num(taxBurden(c), 1)}, against ${num(c.base.burden, 1)} when you took office.</p>`)}
    ${panel('Spending', `<p class="note">In percent of GDP. Up to ${LIMITS.bud} points of change per quarter.</p>${Object.entries(BUDGET).filter(([k]) => k !== 'defence').map(([k, v]) => pol('bud', k, v.name, v.max, 0.1, '%', v.text)).join('')}<p class="note">Defence is set on the ${btn('Military', 'view', { v: 'military' }, { cls: 'link' })} screen, maintenance under ${btn('Infrastructure', 'view', { v: 'infrastructure' }, { cls: 'link' })}.</p>`)}</div>`;
  if (t === 'debt') {
    const loans = W.loans.filter((l) => l.to === c.id || l.from === c.id);
    return `${tabs}<div class="kpis">${stat('Government bonds', money(c.bonds), `${pct(c.rate, 2)} average interest`)}${stat('Total debt', pct(debtPct(W, c), 1), money(debtOf(W, c)))}${stat('Credit rating', rating(score), `Score ${num(score, 0)} of 100`)}${stat('Market yield', pct(y, 2), 'For bonds sold today')}${stat('Borrowing room', money(room), c.defaultQ > 0 ? 'Closed after default' : 'Before lenders refuse')}${stat('National reserves', money(c.reserves), `${num((c.reserves / Math.max(1e-9, c.trade.imp)) * 12, 1)} months of imports`)}</div>
    <div class="cols">${panel('Borrow or repay', `<p class="note">Selling bonds raises cash and debt by the same amount. </p><label class="switch"><span><b>Debt office covers deficits</b><small>Sells bonds at the market rate to keep ${money(c.gdp * CASH_FLOOR)} in cash. If off, an empty treasury forces emergency bonds one point dearer.</small></span><input type="checkbox" id="auto-bonds" data-ch="autobonds"${W.autoBonds !== false ? ' checked' : ''}><i></i></label><h4>Sell bonds now</h4>${amounts('bonds', [0.5, 1, 2, 4], room)}<h4>Repay from the treasury</h4>${amounts('repay', [0.25, 0.5, 1, 2], c.treasury)}`)}
    ${panel('National reserves', `<p class="note">Reserves protect the currency and the rating. They are separate from the treasury (${money(c.treasury)}).</p><h4>Treasury to reserves</h4>${amounts('toreserve', [0.25, 0.5, 1], c.treasury)}<h4>Reserves to treasury</h4>${amounts('fromreserve', [0.25, 0.5, 1], c.reserves)}`)}
    ${panel('Interest rate policy', `<p class="note">Easy money lifts growth by about half a point and adds inflation. Tight money does the opposite.</p>${seg('stance', [[-1, 'Easy'], [0, 'Neutral'], [1, 'Tight']], c.stance, {}, 'Monetary stance')}`)}
    ${panel('Loans between governments', `${loans.length ? `<div class="scroll"><table class="tbl"><thead><tr><th>Partner</th><th>Remaining</th><th>Rate</th><th>Left</th></tr></thead><tbody>${loans.map((l) => { const inn = l.from === c.id, o = inn ? l.to : l.from; return `<tr><td>${inn ? 'To' : 'From'} ${o === 'FUND' ? 'Stability Fund' : esc(W.c[o].name)}</td><td>${money(l.left)}</td><td>${pct(l.rate)}</td><td>${quarters(l.q)}</td></tr>`; }).join('')}</tbody></table></div>` : empty('No loans are running.')}<div class="row">${btn('Ask the Stability Fund', 'fund', {}, { title: '3% of GDP at 4.2% over eight years' })}${btn('Ask a country for a loan', 'loan-open', {})}</div>`)}</div>`;
  }
  if (t === 'growth') {
    const p = partners(W, c.id, 10);
    return `${tabs}<div class="cols">${panel('Growth drivers', factors(growthFactors(W, c), { d: 2 }), { aside: `<small>now ${pct(c.growth, 1, true)}, heading to ${pct(sum(growthFactors(W, c), (x) => x.v), 1, true)}</small>` })}
    ${panel('Foreign trade', `<div class="kpis tight">${stat('Exports', money(c.trade.exp))}${stat('Imports', money(c.trade.imp))}${stat('Balance', money(c.trade.exp - c.trade.imp, true))}${stat('Access index', num(c.trade.idx * 100, 0), '100 at the start')}</div>`)}
    ${panel('Main trading partners', hbars(p.map((x) => ({ html: cname(W, x.id), v: x.volume, t: pct(x.share * 100) })), money))}
    ${panel('Active modifiers', c.mods.length ? `<div class="scroll"><table class="tbl"><thead><tr><th>Cause</th><th>Effect</th><th>Left</th></tr></thead><tbody>${c.mods.map((m) => `<tr><td>${esc(m.src)}</td><td>${MODN[m.k] || m.k} ${num(m.v, 1, true)}</td><td>${quarters(m.q)}</td></tr>`).join('')}</tbody></table></div>` : empty('No temporary effects are active.'))}</div>`;
  }
  return `${tabs}<div class="charts">${line('GDP', [['GDP', 'gdp']], money)}${line('Growth and inflation', [['Growth', 'growth'], ['Inflation', 'infl']], (v) => pct(v))}${line('Revenue and spending per quarter', [['Revenue', 'rev', SERIES[1]], ['Spending', 'exp', SERIES[0]]], money, { zero: true })}${line('Budget balance per quarter', [['Balance', (r) => r.rev - r.exp, SERIES[1]]], money, { bars: true, negColor: SERIES[0] })}${line('Public debt', [['Debt, % of GDP', 'debtPct']], (v) => pct(v, 0))}${line('Treasury and reserves', [['Treasury', 'treasury'], ['Reserves', 'reserves']], money, { zero: true })}</div>`;
}
const MODN = { growth: 'Growth', infl: 'Inflation', unemp: 'Unemployment', approval: 'Approval', stability: 'Stability', conf: 'Investor confidence', trade: 'Trade volume', migr: 'Migration', death: 'Mortality', enPrice: 'Power price', blockade: 'Blockade', fuelCut: 'Fuel supply' };
const amounts = (act, list, cap) => `<div class="row">${list.map((p) => { const a = (me().gdp * p) / 100; return btn(money(a), 'money', { kind: act, amt: a }, { off: a > cap, title: `${p}% of GDP` }); }).join('')}</div>`;

/* ---------- building cards ---------- */
export function buildCard(key) {
  const W = S.W, c = me(), p = PROJECTS[key], st = (S.build[key] ||= { size: 'm', fund: p.fund[0] });
  const o = quote(W, c, key, st.size, st.fund), why = blocker(W, c, key, st.fund);
  const fx = [];
  if (p.fx) fx.push(...describeFx(W, c, p.fx, { scale: o.scale }).map((x) => x.t));
  if (o.amount) fx.unshift(o.unit === 'GWh' ? `${num(o.amount, 1)} GWh of storage` : `${num(o.amount, o.amount < 1 ? 2 : 1)} GW, about ${num(o.share, 1)}% of demand`);
  return `<article class="build"><h4>${p.name}</h4>${p.text ? `<p>${p.text}</p>` : ''}
    <div class="row">${seg('size', Object.entries(SIZES).map(([k, v]) => [k, v.name]), st.size, { key }, 'Size')}</div>
    <label class="sel">Funding<select id="fund-${key}" data-ch="fund" data-key="${key}">${p.fund.map((f) => `<option value="${f}"${f === st.fund ? ' selected' : ''}>${FUNDING[f].name}</option>`).join('')}</select></label>
    <dl><div><dt>State pays</dt><dd>${money(o.state)}</dd></div><div><dt>Private capital</dt><dd>${o.private ? money(o.private) : 'none'}</dd></div><div><dt>Construction</dt><dd>${quarters(o.q)}</dd></div><div><dt>Lasting jobs</dt><dd>${people(o.jobs)}</dd></div></dl>
    <ul class="fx">${fx.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
    ${why ? `<p class="why">${why}</p>` : ''}${btn('Approve project', 'build', { key }, { cls: 'primary', off: !!why, icon: 'crane' })}</article>`;
}
export const buildGrid = (group) => `<div class="builds">${Object.keys(PROJECTS).filter((k) => PROJECTS[k].group === group).map(buildCard).join('')}</div>`;
export function projectList(filter) {
  const c = me(), l = c.projects.filter((p) => !filter || PROJECTS[p.key].group === filter);
  if (!l.length) return empty('Nothing is under construction.');
  return `<ul class="projects">${l.map((p) => `<li><div><b>${esc(p.name)}</b><span>${p.left === 1 ? 'opens next quarter' : `${quarters(p.left)} left`}</span></div>${meter(((p.q - p.left) / p.q) * 100, { label: p.name })}<small>${p.stateLeft > 1e-6 ? `State ${money(p.stateLeft / p.left)} a quarter` : 'No state cost'}${p.privLeft > 1e-6 ? `, private ${money(p.privLeft / p.left)}` : ''}</small>${btn('Cancel', 'cancel', { uid: p.uid }, { cls: 'link' })}</li>`).join('')}</ul>`;
}

/* ---------- industry ---------- */
export function industry() {
  const W = S.W, c = me(), offers = W.events.filter((e) => e.key === 'invest'), wait = Math.max(0, (W.cool.roadshow || 0) - W.round);
  return `<div class="kpis">${stat('Investor confidence', num(c.conf, 0), `${num(c.base.conf, 0)} at the start`)}${stat('Private investment', `${money((c.gdp * c.privPct) / 100)}`, `${pct(c.privPct)} of GDP a year`)}${stat('Private capital stock', money(c.privStock), 'Owned by firms and households')}${stat('Industrial zones', num(c.infra.industry, 0), 'Index')}${stat('Technology', num(c.tech, 0), delta(prev('tech'), 1))}</div>
  <p class="note wide">Private capital belongs to companies. It creates jobs and widens the tax base, but it never enters the treasury.</p>
  <div class="cols">${panel('Foreign investors', `${offers.length ? offers.map((e) => `<div class="offer"><div>${flag(W, e.subj)}<b>${esc(W.c[e.subj].name)}</b><span>${money(e.data.deal.amount)} private investment</span></div>${btn('Negotiate', 'negotiate', { uid: e.uid }, { cls: 'primary' })}</div>`).join('') : empty('No investor is waiting for an answer.')}
    <p class="note">A roadshow abroad costs ${money(roadshowCost(W))}. Its success depends on confidence and foreign relations.</p>${btn(wait ? `Roadshow possible in ${quarters(wait)}` : 'Send investor roadshow', 'roadshow', {}, { off: !!wait || offers.length > 0, icon: 'globe' })}`)}
  ${panel('Investment contracts', c.contracts.length ? `<ul class="contracts">${c.contracts.map((k) => `<li><div><b>${esc(k.name)}</b><span>${flag(W, k.investor)}${money(k.amount)}</span></div><small>${k.active ? 'Operating' : 'Under construction'}, ends ${dateStr(W, k.end)}. Tax holiday ${k.terms.holiday ? `until ${dateStr(W, k.holidayEnd)}` : 'none'}. Co-funding ${k.terms.grant}%, local hiring ${k.terms.local}%.</small>${btn('Terminate', 'endcontract', { uid: k.uid }, { cls: 'link' })}</li>`).join('')}</ul>` : empty('No contracts are active.'))}
  ${panel('Under construction', projectList('industry'))}</div>
  <h3 class="sec">Programmes</h3>${buildGrid('industry')}`;
}

/* ---------- energy ---------- */
export function energy() {
  const W = S.W, c = me(), e = c.en, list = contracts(W, c.id);
  const mix = Object.entries(ENERGY).map(([k, [label, color]]) => ({ label, color, v: k === 'imp' ? e.imp + e.spot : e.out[k] || 0 })).filter((x) => x.label !== 'Fusion' || x.v > 0);
  return `<div class="kpis">${stat('Demand', `${num(e.demand, e.demand < 10 ? 2 : 0)} TWh`, 'a year')}${stat('Reserve margin', pct(e.margin, 0), e.margin < 5 ? 'Too thin for comfort' : 'Spare maximum output', { cls: e.margin < 4 ? 'neg' : '' })}${stat('Shortage', pct(e.shortage), e.shortage ? 'Blackouts slow the economy' : 'Supply is secure', { cls: e.shortage ? 'neg' : '' })}${stat('Power price', `$${num(e.price, 0)}`, `per MWh, $${num(c.base.enPrice, 0)} at the start`)}${stat('Clean share', pct(e.clean, 0), 'of own generation')}${stat('Independence', pct(enIndependence(c), 0), 'of demand met at home')}</div>
  <div class="cols">${panel('Where the power comes from', mixbar(mix, (v) => `${num(v, 1)} TWh`))}
  ${panel('Plants', `<div class="scroll"><table class="tbl"><thead><tr><th>Source</th><th>Capacity</th><th>Output</th><th>Cost</th></tr></thead><tbody>${Object.entries(SOURCES).filter(([k]) => k !== 'battery').map(([k, s]) => `<tr><td>${s.name}</td><td>${num(e.cap[k], e.cap[k] < 10 ? 1 : 0)} GW</td><td>${num(e.out[k] || 0, 1)} TWh</td><td>$${num(s.cost * (k === 'fossil' ? W.fuelIdx : 1), 0)}</td></tr>`).join('')}<tr><td>Battery storage</td><td>${num(e.stor, 1)} GWh</td><td>steadies wind and solar</td><td></td></tr></tbody></table></div><p class="note">Maximum yearly output ${num(maxOutput(c), 0)} TWh. ${e.curtailed > e.demand * 0.005 ? `${num(e.curtailed, 1)} TWh of wind and solar power is wasted for lack of storage.` : 'Wind and solar output is fully used.'} World fuel price index ${num(W.fuelIdx * 100, 0)}.</p>`)}
  ${panel('Electricity trade', `${list.length ? `<ul class="contracts">${list.map((t) => { const sell = t.a === c.id, o = sell ? t.b : t.a; return `<li><div><b>${sell ? 'Export to' : 'Import from'} ${esc(W.c[o].name)}</b><span>${num(t.twh, 1)} TWh at $${t.price}</span></div><small>${money((t.twh * t.price) / 1000)} a year until ${dateStr(W, t.end)}</small>${btn('End early', 'endtreaty', { uid: t.uid }, { cls: 'link' })}</li>`; }).join('')}</ul>` : empty('No contracts are active.')}<p class="note">${e.spot > 0.01 ? `You also buy ${num(e.spot, 1)} TWh on the spot market at $${num(e.spotPrice, 0)}.` : `You could export up to ${num(exportable(c), 1)} TWh a year.`}</p>${btn('Negotiate a contract', 'energy-open', {}, { icon: 'energy', off: !alive(W).some((x) => x !== c.id && canLink(c.id, x)) })}`)}
  ${panel('Under construction', projectList('energy'))}</div>
  <h3 class="sec">Build capacity</h3>${buildGrid('energy')}
  <div class="charts">${line('Energy supply by source', Object.entries(ENERGY).filter(([k]) => k !== 'fusion' || W.hist.some((r) => r.en?.fusion > 0)).map(([k, [name, color]]) => [name, (r) => r.en?.[k] || 0, color]), (v) => num(v, v < 10 ? 1 : 0), { stack: true, note: 'TWh a year' })}${line('Power price', [['$ per MWh', 'price']], (v) => `$${num(v, 0)}`)}</div>`;
}

/* ---------- population ---------- */
export function population() {
  const W = S.W, c = me(), b = c.base, u = unemployment(c);
  return `<div class="kpis">${stat('Population', people(c.pop), `${people((c.pop * c.popGrowth) / 100, true)} a year`)}${stat('Birth rate', num(c.birth), 'per 1,000')}${stat('Death rate', num(c.death), 'per 1,000')}${stat('Net migration', num(c.migr, 1, true), 'per 1,000')}${stat('Workforce', people(c.wf), `${pct(c.part * 100, 0)} of the population`)}${stat('Employed', people(c.jobs), `${pct(u)} unemployed`)}${stat('Income per person', perHead(gdppc(c)), 'GDP a year')}</div>
  <div class="cols">${panel('Public approval', factors(approvalFactors(W, c)), { aside: `<small>now ${pct(c.approval, 0)}, heading to ${pct(sum(approvalFactors(W, c), (x) => x.v), 0)}</small>` })}
  ${panel('Quality of life', `${level('Education', c.edu, { mark: b.edu })}${level('Health', c.health, { mark: b.health })}${level('Housing', c.housing, { mark: b.housing })}${level('Technology', c.tech, { mark: b.tech })}${level('Stability', c.stability, { mark: b.stability })}<p class="note">The tick shows the level when you took office.</p>`)}
  ${panel('Social budgets', `${['welfare', 'health', 'edu', 'housing', 'security'].map((k) => pol('bud', k, BUDGET[k].name, BUDGET[k].max, 0.1, '%', BUDGET[k].text)).join('')}`)}
  ${panel('Form of government', `<h4>${GOVERNMENTS[c.gov].name}</h4><p>${GOVERNMENTS[c.gov].text}</p>${GOVERNMENTS[c.gov].elections ? `<p class="note">Next election: ${dateStr(W, W.round + ((16 - (W.round % 16)) % 16))}. You need at least 44% approval.${W.lostElections ? ' You lost the last one. Another defeat ends your rule.' : ''}</p>` : '<p class="note">No elections. If stability stays below 15 for a year, the government falls.</p>'}`)}</div>
  <div class="charts">${line('Population', [['Population', 'pop']], people)}${line('Births, deaths and migration', [['Births', 'birth'], ['Deaths', 'death'], ['Net migration', 'migr']], (v) => num(v, 0), { note: 'per 1,000 people a year' })}${line('Workforce and employment', [['Workforce', 'wf', SERIES[1]], ['Employed', 'jobs', SERIES[0]]], people)}${line('Unemployment', [['Unemployment', 'unemp']], (v) => pct(v), { zero: true })}</div>`;
}

/* ---------- infrastructure ---------- */
export function infrastructure() {
  const W = S.W, c = me();
  return `<div class="kpis">${stat('Infrastructure index', num(infraIdx(c), 1), `${num(c.infraRef, 1)} is what the economy now expects`, { cls: infraIdx(c) < c.infraRef ? 'neg' : 'pos' })}${stat('Maintenance need', money(maintNeed(W, c)), 'a year')}${stat('Funded', pct(c.bud.maint, 0), c.bud.maint < 95 ? 'Levels are falling' : 'Levels hold')}${stat('Projects running', String(c.projects.length), 'of 12 possible')}</div>
  <div class="cols">${panel('Networks and services', `${Object.entries(INFRA).map(([k, v]) => `<div class="lv" title="${esc(v.text)}">${level(v.name, c.infra[k], { mark: c.base.infra[k], max: 120 })}</div>`).join('')}<p class="note">The tick shows the level when you took office. Expectations rise a little every quarter, so standing still means falling behind.</p>`)}
  ${panel('Maintenance', `${pol('bud', 'maint', 'Share of need funded', 130, 5, '%', 'Below 100% everything wears out. Above 100% levels rise slowly.')}<p class="note">At this level maintenance costs ${money((maintNeed(W, c) * c.bud.maint) / 100)} a year. Every new road, school or port adds to the bill.</p>`)}
  ${panel('Under construction', projectList('infra'))}</div>
  <h3 class="sec">Start a project</h3>${buildGrid('infra')}`;
}
export { rankBy, milScore, milNeed, powerIndex, milNeed as need };
