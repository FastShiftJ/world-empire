/** Research screen: current project, where the points come from, and the tree. */
import { S, me } from '../state.js';
import { btn, stat, meter, factors, slider, panel, seg, empty, esc, openDialog, flag } from '../kit.js';
import { icon } from '../icons.js';
import { num, pct, quarters, dateStr } from '../../core/util.js';
import { FIELDS, TECHS, stateOf, pointsView, points, costOf, knownBy, roundsLeft, describeTech } from '../../sim/research.js';
import { policyRange } from '../../sim/player.js';
import { BUDGET } from '../../sim/economy.js';
import { treatiesOf } from '../../sim/relations.js';

const LABEL = { done: 'Completed', open: 'Available', locked: 'Locked', closed: 'Ruled out' };
export function research() {
  const W = S.W, c = me(), r = W.research, v = pointsView(W), cur = r.cur && TECHS[r.cur], n = Object.keys(r.done).length;
  const [lo, hi] = policyRange(W, 'bud', 'research', BUDGET.research.max), mates = treatiesOf(W, c.id).filter((t) => t.type === 'science');
  const field = S.tab.field && FIELDS[S.tab.field] ? S.tab.field : cur?.f || 'industry';
  return `<div class="kpis">${stat('Research points', num(v.total, 1), 'per quarter')}${stat('Completed', `${n} / 24`, 'One of two directions on level 3')}${stat('World firsts', String(W.stats.firsts || 0), 'Discoveries nobody had before you')}${stat('Research budget', pct(c.bud.research), 'of GDP')}</div>
  <div class="cols">${panel('Current project', cur ? currentBox(r.cur) : `<p>${r.bank > 0.5 ? `Your laboratories have no project. ${num(r.bank, 0)} points are saved.` : 'Your laboratories have no project.'}</p><p class="note">Choose one below. Projects with an orange border can start at once.</p>`)}
  ${panel('Where the points come from', `${factors(v.rows, { min: 0.05 })}${slider('Research budget', 'policy', { kind: 'bud', key: 'research' }, c.bud.research, +lo.toFixed(2), +hi.toFixed(2), 0.1, '%', 'In percent of GDP. Doubling it brings about half as many points again.')}
    <p class="note">${mates.length ? `Research partnerships: ${mates.map((t) => esc(W.c[t.a === c.id ? t.b : t.a].name)).join(', ')}.` : 'You have no research partnerships yet.'}</p>${btn('Find partners', 'view', { v: 'diplomacy' }, { icon: 'diplomacy' })}`)}</div>
  <div class="fieldtabs">${seg('tab', Object.entries(FIELDS).map(([k, f]) => [k, f.name]), field, { screen: 'field' }, 'Field of research')}</div>
  <div class="tree">${Object.entries(FIELDS).map(([k, f]) => `<section class="field${k === field ? ' on' : ''}"><h3>${icon(f.icon, 18)}${f.name}</h3><div class="lvls">${[1, 2, 3, 4].map((l) => `<div class="lvl">${Object.keys(TECHS).filter((t) => TECHS[t].f === k && TECHS[t].l === l).map(card).join('<em class="or">or</em>')}</div>`).join('')}</div></section>`).join('')}</div>`;
}
function currentBox(k) {
  const W = S.W, t = TECHS[k], cost = costOf(W, k), p = Math.max(0, W.research.pts[k] || 0);
  return `<h4>${t.name}</h4><p class="note">${t.text}</p>${meter((p / cost) * 100, { label: t.name })}<div class="row between"><small>${num(p, 0)} of ${cost} points</small><b>ready in ${quarters(roundsLeft(W, k))}</b></div>${effects(k)}`;
}
const effects = (k) => `<ul class="fxl">${describeTech(S.W, k).map((x) => `<li class="${x.s > 0 ? 'good' : x.s < 0 ? 'bad' : 'flat'}">${esc(x.t)}</li>`).join('')}</ul>`;
function card(k) {
  const W = S.W, t = TECHS[k], cur = W.research.cur === k, s = cur ? 'cur' : stateOf(W, k), p = Math.max(0, W.research.pts[k] || 0), known = knownBy(W, k);
  return `<button type="button" class="tech t-${s}" data-act="tech" data-id="${k}"><b>${t.name}</b><small>${s === 'cur' ? `ready in ${quarters(roundsLeft(W, k))}` : s === 'open' ? quarters(roundsLeft(W, k)) : LABEL[s]}</small>${s === 'done' ? icon('check', 16) : s === 'locked' || s === 'closed' ? '' : p > 0 || s === 'cur' ? meter((p / costOf(W, k)) * 100, { label: t.name }) : ''}${known && s !== 'done' && known.id !== W.player ? '<i class="known">−25%</i>' : ''}</button>`;
}
export const techDialog = (k) => openDialog(() => {
  const W = S.W; if (!W || !TECHS[k]) return null;
  const t = TECHS[k], s = stateOf(W, k), cur = W.research.cur === k, known = knownBy(W, k), before = Object.keys(TECHS).filter((x) => TECHS[x].f === t.f && TECHS[x].l === t.l - 1);
  const why = s === 'locked' ? `First complete ${before.map((x) => TECHS[x].name).join(' or ')}.` : s === 'closed' ? `Your country chose ${TECHS[t.alt].name} instead.` : '';
  return {
    title: `<small>${FIELDS[t.f].name}, level ${t.l}</small>${t.name}`,
    body: `<p class="lead">${t.text}</p><h4>What it changes</h4>${effects(k)}
      ${t.alt && s === 'open' ? `<p class="why">This is a choice for good: afterwards ${TECHS[t.alt].name} is no longer possible.</p>` : ''}
      ${known ? `<p class="note">${flag(W, known.id)} ${known.id === W.player ? 'Your country was the first in the world to master this.' : `${esc(W.c[known.id].name)} has mastered this since ${dateStr(W, known.r)}. It costs you 25% less.`}</p>` : '<p class="note">No country has mastered this yet. Being first brings approval at home and respect abroad.</p>'}
      ${why ? `<p class="why">${why}</p>` : ''}
      ${s === 'done' ? `<p class="note">Completed in ${dateStr(W, W.research.done[k])}.</p>` : `<div class="kpis tight">${stat('Cost', `${costOf(W, k)} points`)}${stat('Duration', quarters(roundsLeft(W, k)), `at ${num(points(W), 1)} points per quarter`)}</div>`}`,
    foot: `${btn('Close', 'dlg-close', {})}${s === 'open' && !cur ? btn(W.research.cur ? 'Switch to this project' : 'Start research', 'research', { id: k }, { cls: 'primary', icon: 'research' }) : ''}`,
  };
});
export { empty };
