/** Scenarios, weekly challenge and achievements: menu pages, briefing and verdict. */
import { S, me } from './state.js';
import { btn, stat, meter, flag, esc, openDialog, empty } from './kit.js';
import { icon } from './icons.js';
import { num, dateStr, quarters } from '../core/util.js';
import { SCENARIOS, RULES, createWeekly, weeklySetup, weekKey, daysLeft, roundsToGo } from '../sim/scenario.js';
import { AMB, objectiveState } from '../sim/score.js';
import { ACHIEVEMENTS, GROUPS, REWARDS } from '../data/achievements.js';
import { DOCTRINES } from '../data/research.js';
import { DIFFICULTIES } from '../data/governments.js';
import { describePerks } from '../sim/perks.js';
import { DEF } from '../core/geo.js';
import { STYLES } from './map.js';
import { profile, achCount, achState, nextReward, starsTotal } from '../core/profile.js';
import { T } from '../i18n/index.js';

export const stars = (n, of = 3) => `<span class="stars" role="img" aria-label="${n} of ${of} stars">${Array.from({ length: of }, (_, i) => `<i class="${i < n ? 'on' : ''}">${icon('star', 18)}</i>`).join('')}</span>`;
const goalText = (g, i, show) => AMB[g[0]].t({ goal: show[i], ...(g[2] || {}) });
const LEVEL = ['', 'Easy to learn', 'Demanding', 'For experts'];

export function scenariosBody() {
  return `<p class="note">Short campaigns with three goals and a time limit. Every goal that holds at the end earns a star. If all three hold in the second half, you win early. You have ${starsTotal()} of ${Object.keys(SCENARIOS).length * 3} stars.</p>
  <div class="trials">${Object.entries(SCENARIOS).map(([k, s]) => { const r = profile().scn[k]; return `<article class="trial"><header>${icon(s.icon, 22)}<div><h3>${s.name}</h3><small>${LEVEL[s.level]}, ${s.limit} rounds</small></div>${stars(r?.stars || 0)}</header>
    <p>${s.text}</p><p class="who">${flag(null, s.country)}<span>${DEF[s.country].name}, ${s.year}</span></p><ul class="goals">${s.goals.map((g, i) => `<li>${esc(goalText(g, i, s.show))}</li>`).join('')}</ul>
    <footer>${r ? `<small>Best result: ${num(r.score, 0)} points</small>` : '<small>Not played yet</small>'}${btn(r ? 'Play again' : 'Start', 'start-scn', { id: k }, { cls: 'primary' })}</footer></article>`; }).join('')}</div>`;
}
const ruleList = (l) => `<ul class="rules">${l.map((k) => { const r = RULES[k], fx = describePerks(r.perk).map((x) => x.t).join(', '); return `<li class="${r.good ? 'good' : 'bad'}"><b>${r.name}</b><span>${r.text}${fx ? ` <em>${fx}</em>` : ''}</span></li>`; }).join('')}</ul>`;
let week = null;
function thisWeek() {
  const key = weekKey();
  if (week?.key !== key) { const s = weeklySetup(key), W = createWeekly({ key }); week = { ...s, texts: W.objectives.map((o) => objectiveState(W, o).text) }; }
  return week;
}
const weekName = (key) => `Week ${+key.slice(6)}, ${key.slice(0, 4)}`;
export function weeklyBody() {
  const w = thisWeek(), r = profile().weeks[w.key], past = Object.entries(profile().weeks).sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, 8), left = daysLeft();
  return `<p class="note">Every Monday brings a new country with special rules and three goals. Everyone who plays this week gets exactly the same starting position, so you can compare results with friends.</p>
  <article class="trial big"><header>${flag(null, w.country)}<div><h3>${esc(DEF[w.country].name)}</h3><small>${weekName(w.key)}, ${w.limit} rounds, ${left > 1 ? `${left} days left` : 'last day'}</small></div>${stars(r?.stars || 0)}</header>
  <h4>Special rules</h4>${ruleList(w.rules)}<h4>Goals</h4><ul class="goals">${w.texts.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
  <footer><small>${r ? `Best result: ${num(r.score, 0)} points, played ${r.n === 1 ? 'once' : `${r.n} times`}` : 'Not played yet'}</small>${btn(r ? 'Improve the result' : 'Accept the challenge', 'start-week', {}, { cls: 'primary' })}</footer></article>
  <h4>Your weeks</h4>${past.length ? `<ul class="weeks">${past.map(([k, x]) => `<li><span>${weekName(k)}</span>${stars(x.stars)}<b>${num(x.score, 0)}</b></li>`).join('')}</ul>` : empty('Results of finished challenges are listed here.')}`;
}
const rewardName = (r) => (r.kind === 'style' ? `Map style “${STYLES[r.key].name}”` : `Doctrine “${DOCTRINES[r.key].name}”`);
export function achievementsBody(W = S.screen === 'game' ? S.W : null) {
  const n = achCount(), all = Object.keys(ACHIEVEMENTS).length, next = nextReward();
  return `<div class="achtop"><div>${icon('trophy', 26)}<b>${n} / ${all}</b></div>${meter((n / all) * 100, { label: 'Achievements' })}<p class="note">${next ? `${next.need - n === 1 ? 'One more' : `${next.need - n} more`} until the next reward: ${rewardName(next)}.` : 'You have earned every reward.'}</p></div>
  <ul class="rewards">${REWARDS.map((r) => `<li class="${n >= r.need ? 'on' : ''}">${icon(n >= r.need ? 'check' : 'lock', 16)}<span>${rewardName(r)}</span><b>${r.need}</b></li>`).join('')}</ul>
  ${Object.entries(GROUPS).map(([g, name]) => `<h4>${name}</h4><ul class="achs">${Object.entries(ACHIEVEMENTS).filter(([, a]) => a.g === g).map(([k, a]) => { const s = achState(k, W); return `<li class="${s.got ? 'on' : ''}">${icon(s.got ? 'trophy' : 'lock', 20)}<div><b>${a.name}</b><small>${a.text}</small>${s.got ? '' : s.v > 0 && a.goal > 1 ? `${meter((s.v / a.goal) * 100, { label: a.name })}<small>${num(s.v, 0)} of ${a.goal}</small>` : ''}</div></li>`; }).join('')}</ul>`).join('')}
  <p class="note">Achievements count in every campaign and stay in this browser. Weekly challenges and scenarios count too.</p>`;
}
export const achievementsDialog = () => openDialog(() => ({ title: 'Achievements', body: achievementsBody() }), { cls: 'mid' });
export { rewardName };

/* ---------- during a campaign ---------- */
export const trialName = (W) => (W.scn.kind === 'weekly' ? `Weekly challenge, ${weekName(W.scn.key).toLowerCase()}` : SCENARIOS[W.scn.key].name);
export const goalRows = (W) => W.objectives.map((o) => { const s = objectiveState(W, o); return `<li class="${o.done || s.reached ? 'done' : ''}"><div><span>${esc(s.text)}</span><b>${o.done && !o.hold ? 'Fulfilled' : `now ${s.now}`}</b></div>${meter(s.prog * 100, { label: s.text, cls: o.done || s.reached ? 'good' : '' })}</li>`; }).join('');
export function goalBox(W) {
  if (!W.scn || W.scn.end) return '';
  const n = roundsToGo(W);
  return `<section class="goalbox"><h3>${icon('target', 18)}${trialName(W)}</h3><small>${n === 1 ? 'Last round' : `${n} rounds left`}</small><ul class="amb">${goalRows(W)}</ul></section>`;
}
export const briefing = () => openDialog(() => {
  const W = S.W, s = W?.scn; if (!s) return null;
  const d = SCENARIOS[s.key];
  return { title: `<small>${s.kind === 'weekly' ? 'Weekly challenge' : 'Scenario'}</small>${s.kind === 'weekly' ? `${flag(W, W.player)}${esc(me().name)}` : d.name}`,
    body: `${d ? `<p class="lead">${d.text}</p>` : `<h4>Special rules</h4>${ruleList(s.rules)}`}<h4>Your goals</h4><ul class="amb">${goalRows(W)}</ul><p class="note">You have ${quarters(s.limit)}, until ${dateStr(W, s.limit + 1)}. A goal counts if it holds at the end. Difficulty: ${DIFFICULTIES[W.difficulty].name}.</p>${d ? `<p class="tipbox">${icon('star', 16)}<span>${d.tip}</span></p>` : ''}`,
    foot: btn('Take office', 'dlg-close', {}, { cls: 'primary' }) };
});
const shareText = (W) => { const s = W.scn, e = s.end; return `World Empire, ${T(trialName(W))}: ${'★'.repeat(e.stars)}${'☆'.repeat(3 - e.stars)} ${e.score} ${T('points')} (${T(DEF[W.player].name)})`; };
export const verdict = (res) => openDialog(() => {
  const W = S.W, s = W?.scn, e = s?.end; if (!e) return null;
  const word = e.lost ? 'Out of office' : ['Not this time', 'A start', 'Well governed', 'Outstanding'][e.stars];
  return { title: `<small>${trialName(W)}</small>${word}`,
    body: `<div class="verdict">${stars(e.stars)}<b class="big" data-n="${e.score}">${num(e.score, 0)}</b><span>${res?.best && res.old ? `New best result, before: ${num(res.old.score, 0)}` : res?.old ? `Best result: ${num(res.old.score, 0)}` : 'points'}</span></div>
      <ul class="amb">${e.goals.map((g) => `<li class="${g.reached ? 'done' : ''}"><div><span>${icon(g.reached ? 'check' : 'close', 16)} ${esc(g.text)}</span><b>${g.now}</b></div></li>`).join('')}</ul>
      <p class="note">${e.early ? 'All goals were met ahead of time. The rounds left over count as a bonus.' : e.lost ? 'Without an office there is no result. Try another course.' : 'Points: up to 1,000 for each goal, plus a bonus for spare time and approval.'}</p>
      ${s.kind === 'weekly' && !e.lost ? `<label class="sel">Share your result<input type="text" id="share" readonly value="${esc(shareText(W))}"></label>` : ''}`,
    foot: `${btn('Main menu', 'to-menu', {})}${s.kind === 'weekly' && !e.lost ? btn('Copy result', 'share', {}) : ''}${btn('Try again', 'again', {})}${W.over ? '' : btn('Keep governing', 'dlg-close', {}, { cls: 'primary' })}` };
}, { modal: true, cls: 'end' });
export { stat };
