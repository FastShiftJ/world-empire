/** Dialog contents: decisions, negotiations, war planning, reports, saves, settings. */
import { T, getLang } from '../i18n/index.js';
import { S, me } from './state.js';
import { btn, stat, factors, slider, seg, flag, cname, empty, esc, openDialog, meter } from './kit.js';
import { money, people, num, pct, dateStr, quarters, clamp } from '../core/util.js';
import { viewEvent } from '../sim/events.js';
import { CATEGORY } from '../data/events.js';
import { IMPACT } from '../sim/effects.js';
import { investorView, SECTORS } from '../sim/projects.js';
import { evaluate, odds, proposalBlock } from '../sim/diplomacy.js';
import { creditScore, rating } from '../sim/economy.js';
import { canLink, exportable } from '../sim/energy.js';
import { relation, alive } from '../sim/relations.js';
import { WAR_GOALS, warChecks, estimate, milScore } from '../sim/military.js';
import { GOVERNMENTS, SPEEDS, DIFFICULTIES } from '../data/governments.js';
import { reportBody, opsView } from './views/world.js';
import { STYLES } from './map.js';
import { REWARDS } from '../data/achievements.js';
import { unlocked } from '../core/profile.js';
import { listSaves, persistent, career, MAX_SLOTS } from '../core/save.js';

export function eventDialog(uid) {
  return openDialog(() => {
    const W = S.W, ev = W?.events.find((e) => e.uid === uid);
    if (!ev) return null;
    const v = viewEvent(W, ev);
    const cards = v.options.map((o) => {
      const rows = Object.entries(IMPACT).map(([k, n]) => { const l = o.impact.filter((x) => x.cat === k); return l.length ? `<div><dt>${n}</dt><dd>${l.map((x) => `<span class="${x.s > 0 ? 'good' : x.s < 0 ? 'bad' : 'flat'}">${esc(x.t)}</span>`).join('')}</dd></div>` : ''; }).join('');
      const none = Object.entries(IMPACT).filter(([k]) => !o.impact.some((x) => x.cat === k)).map(([, n]) => n.toLowerCase());
      return `<article class="option"><h3>${esc(o.label)}</h3><p>${esc(o.desc)}</p><dl>${rows}</dl>${none.length ? `<p class="none">No direct effect on ${none.join(', ')}.</p>` : ''}${btn(o.special === 'negotiate' ? 'Open negotiations' : 'Decide', o.special === 'negotiate' ? 'negotiate' : 'choose', { uid, i: o.i }, { cls: 'primary' })}</article>`;
    }).join('');
    return { title: `<small>${CATEGORY[v.cat]}</small>${ev.subj ? flag(W, ev.subj) : ''}${esc(v.title)}`, body: `<p class="lead">${esc(v.text)}</p><div class="options n${v.options.length}">${cards}</div><p class="note">If you do not decide ${ev.due > W.round ? `by ${dateStr(W, ev.due)}` : 'this quarter'}, the cabinet chooses “${esc(v.options[v.def]?.label || '')}”.</p>` };
  }, { cls: 'wide' });
}

export function negotiateDialog(uid) {
  S.neg = { uid, holiday: 3, grant: 5, local: 60, years: 12 };
  return openDialog(() => {
    const W = S.W, ev = W.events.find((e) => e.uid === uid);
    if (!ev) return null;
    const d = ev.data.deal, n = S.neg, v = investorView(W, me(), d, n), mood = clamp(50 + v.score * 1.6, 2, 98);
    return {
      title: `${flag(W, ev.subj)}${SECTORS[d.sector].name}`,
      body: `<div class="kpis tight">${stat('Private investment', money(d.amount), 'paid by the investor')}${stat('Lasting jobs', people(d.jobs * (0.7 + n.local * 0.005)))}${stat('State co-funding', money((d.amount * n.grant) / 100), 'from the treasury')}${stat('Tax waived', money(d.amount * 0.22 * (me().tax.corp / 100) * n.holiday), `over ${n.holiday} years`)}</div>
      <div class="cols"><div>${slider('Tax holiday', 'neg', { key: 'holiday' }, n.holiday, 0, 10, 1, ' years')}${slider('State co-funding', 'neg', { key: 'grant' }, n.grant, 0, 30, 1, '%')}${slider('Local hiring rule', 'neg', { key: 'local' }, n.local, 20, 100, 5, '%', 'More local jobs, less flexibility for the investor.')}${slider('Contract length', 'neg', { key: 'years' }, n.years, 5, 25, 1, ' years', 'Ending it early costs a penalty and your reputation.')}</div>
      <div id="negview">${negView(v, mood)}</div></div>`,
      foot: `<small>${3 - (ev.data.tries || 0) === 1 ? 'Last offer' : `${3 - (ev.data.tries || 0)} offers left`}</small>${btn('Walk away', 'choose', { uid, i: 1 })}${btn('Offer these terms', 'invest-offer', { uid }, { cls: 'primary' })}`,
    };
  }, { cls: 'mid' });
}
export const negView = (v, mood = clamp(50 + v.score * 1.6, 2, 98)) => `<h4>How the investor sees it</h4>${factors(v.rows)}<div class="mood"><span>${v.score >= 0 ? 'Ready to sign' : v.score > -10 ? 'Close to a deal' : v.score > -28 ? 'Unconvinced' : 'About to leave'}</span>${meter(mood, { mark: 50, cls: v.score >= 0 ? 'good' : '' })}</div>`;

export function loanDialog(id) {
  const W = S.W, P = W.player, c = me();
  S.loan = { id: id || null, pct: 1, rate: +(4 + (100 - creditScore(W, c)) * 0.05).toFixed(1), years: 8 };
  return openDialog(() => {
    const l = S.loan;
    const list = alive(S.W).filter((x) => x !== P && relation(S.W, P, x) > -30 && S.W.c[x].reserves > 1).sort((a, b) => S.W.c[b].reserves * (60 + relation(S.W, P, b)) - S.W.c[a].reserves * (60 + relation(S.W, P, a))).slice(0, 24);
    if (l.id && !list.includes(l.id)) list.unshift(l.id);
    if (!l.id) l.id = list[0];
    return { title: 'Request a loan', body: `<label class="sel">Lender<select id="loan-id" data-ch="loan-id">${list.map((x) => `<option value="${x}"${x === l.id ? ' selected' : ''}>${esc(S.W.c[x].name)}, relations ${num(relation(S.W, P, x), 0, true)}</option>`).join('')}</select></label>
      ${slider('Amount', 'loan', { key: 'pct' }, l.pct, 0.2, 5, 0.1, '% of GDP')}${slider('Interest you offer', 'loan', { key: 'rate' }, l.rate, 0.5, 15, 0.1, '%')}${slider('Duration', 'loan', { key: 'years' }, l.years, 2, 20, 1, ' years')}<div id="loanview">${loanView()}</div>`, foot: `${btn('Cancel', 'dlg-close', {})}${btn('Send request', 'loan-send', {}, { cls: 'primary', off: S.W.envoys < 1 })}` };
  });
}
export const loanTerms = () => ({ amount: (me().gdp * S.loan.pct) / 100, rate: S.loan.rate, years: S.loan.years });
export function loanView() {
  const W = S.W, t = loanTerms(), v = evaluate(W, W.player, S.loan.id, 'loan', t), q = t.years * 4;
  return `<div class="kpis tight">${stat('Loan', money(t.amount), 'added to public debt')}${stat('First payment', money(t.amount / q + (t.amount * t.rate) / 400), 'a quarter')}${stat('Chance', pct(odds(v.score) * 100, 0), `You are rated ${rating(creditScore(W, me()))}`)}</div>${factors(v.rows)}`;
}

export function energyDialog(id) {
  const W = S.W, P = W.player, c = me();
  const list = alive(W).filter((x) => x !== P && canLink(P, x));
  const selling = c.en.margin > 12;
  const buyFrom = [...list].sort((a, b) => exportable(W.c[b]) - exportable(W.c[a]))[0];
  S.pow = { id: id && list.includes(id) ? id : buyFrom, dir: selling ? 'sell' : 'buy', share: 4, price: Math.round(c.en.price * 0.75) };
  return openDialog(() => {
    if (!list.length || (id && !list.includes(id))) return { title: 'Electricity contract', body: empty(id ? `${esc(W.c[id].name)} is too far away for a power line. Contracts need a shared border or a short sea crossing.` : 'No country is close enough for a power line.') };
    const p = S.pow;
    return { title: 'Electricity contract', body: `${seg('pow-dir', [['buy', 'Import'], ['sell', 'Export']], p.dir, {}, 'Direction')}<label class="sel">Partner<select id="pow-id" data-ch="pow-id">${list.map((x) => `<option value="${x}"${x === p.id ? ' selected' : ''}>${esc(S.W.c[x].name)}, ${exportable(S.W.c[x]) > 0.05 ? `${num(exportable(S.W.c[x]), 1)} TWh spare` : 'no spare power'}</option>`).join('')}</select></label>
      ${slider('Volume', 'pow', { key: 'share' }, p.share, 0.5, 20, 0.5, '% of our demand')}${slider('Price', 'pow', { key: 'price' }, p.price, 20, 180, 1, ' $ per MWh')}<div id="powview">${powView()}</div>`, foot: `${btn('Cancel', 'dlg-close', {})}${btn('Send offer', 'pow-send', {}, { cls: 'primary', off: S.W.envoys < 1 || !!powBlock() })}` };
  });
}
export const powTerms = () => ({ seller: S.pow.dir === 'sell' ? S.W.player : S.pow.id, twh: +((me().en.demand * S.pow.share) / 100).toPrecision(3), price: S.pow.price, years: 5 });
export const powBlock = () => proposalBlock(S.W, S.W.player, S.pow.id, 'energy') || (S.pow.dir === 'sell' && exportable(me()) < powTerms().twh ? `You can spare only ${num(exportable(me()), 1)} TWh a year.` : '');
export function powView() {
  const W = S.W, t = powTerms(), v = evaluate(W, W.player, S.pow.id, 'energy', t), why = powBlock();
  return `<div class="kpis tight">${stat('Volume', `${num(t.twh, t.twh < 10 ? 2 : 0)} TWh`, 'a year')}${stat(S.pow.dir === 'sell' ? 'Income' : 'Cost', money((t.twh * t.price) / 1000), 'a year for five years')}${stat('Chance', pct(odds(v.score) * 100, 0), `Their price is $${num(W.c[S.pow.id].en.price, 0)}, yours $${num(me().en.price, 0)}`)}</div>${why ? `<p class="why">${why}</p>` : ''}${factors(v.rows)}`;
}

export function warDialog(id) {
  S.goal = S.goal || 'reparations';
  return openDialog(() => {
    const W = S.W, P = W.player, D = W.c[id], checks = warChecks(W, P, id), stop = checks.some((x) => x.block);
    if (stop && !checks.some((x) => x.block && x.t.includes('reach')) && W.wars.some((w) => (w.att.includes(P) && w.def.includes(id)) || (w.def.includes(P) && w.att.includes(id)))) return null;
    const e = estimate(W, P, id), case_ = W.casus.find((x) => x.a === P && x.d === id), cool = (W.cool[`war:${id}`] || 0) > W.round;
    return { title: `War planning: ${esc(D.name)}`, body: `<div class="kpis tight">${stat('Your strength', num(milScore(me()), 0))}${stat('Their strength', num(milScore(D), 0), D.mil.nuke ? 'Nuclear-armed' : '')}${stat('Relations', num(relation(W, P, id), 0, true))}${stat('Government', GOVERNMENTS[D.gov].name)}</div>
      <h4>Estimated share of combat power in the first quarter</h4><div class="est"><i style="left:${e.lo * 100}%;width:${(e.hi - e.lo) * 100}%"></i><u></u></div><p class="note">Between ${pct(e.lo * 100, 0)} and ${pct(e.hi * 100, 0)} would be yours. ${e.hi - e.lo > 0.25 ? 'The range is wide because your intelligence is limited.' : 'Your intelligence picture is good.'} ${e.helpers.length ? `This includes ${e.helpers.length} likely defender${e.helpers.length > 1 ? 's' : ''} on their side.` : ''} Above 50% the front moves your way, but every quarter costs lives, money and support.</p>
      <h4>Aim of the war</h4><div class="terms">${Object.entries(WAR_GOALS).map(([k, g]) => `<button type="button" class="term" data-act="goal" data-v="${k}" aria-pressed="${S.goal === k}"><b>${g.name}</b><small>${g.text}</small></button>`).join('')}</div>
      <h4>Before you decide</h4><ul class="checks">${checks.map((x) => `<li class="${x.block ? 'bad' : ''}">${esc(x.t)}</li>`).join('') || '<li>No obstacles found.</li>'}</ul>`,
    foot: `${case_ ? `<small>${case_.q > 0 ? `Justification ready in ${quarters(case_.q)}` : 'Justification is ready'}</small>` : btn('Prepare a justification', 'justify', { id }, { off: W.envoys < 1 })}${btn(cool ? 'Parliament refused recently' : 'Declare war', 'attack', { id }, { cls: 'danger', off: stop || cool, icon: 'war' })}` };
  }, { cls: 'mid' });
}
export const opsDialog = (id) => openDialog(() => ({ ...opsView(id) }));
export const reportDialog = () => openDialog(() => { const W = S.W, r = W?.reports[W.reports.length - 1]; if (!r) return null; return { title: `Quarterly report, ${dateStr(W, r.r)}`, body: reportBody(r), foot: `${W.events.length ? `<small>${W.events.length} decision${W.events.length > 1 ? 's' : ''} waiting</small>` : ''}${btn(W.events.length ? 'Go to decisions' : 'Continue', 'after-report', {}, { cls: 'primary' })}` }; }, { cls: 'wide' });

/* ---------- saves ---------- */
export function saveList(canSave) {
  const l = listSaves();
  return `${persistent ? '' : '<p class="why">This browser blocks storage. Saves last only until you close the page. Use the save code to keep a game.</p>'}
    ${l.length ? `<ul class="saves">${l.map((s) => `<li>${flag(null, s.country)}<div><b>${esc(s.name)}</b><small>${esc(s.cname)}, ${esc(s.date)}, round ${s.round}. Saved ${new Date(s.t).toLocaleString(getLang() === 'de' ? 'de-DE' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</small></div><div class="row">${btn('Load', 'load', { slot: s.slot }, { cls: 'primary' })}${canSave && s.slot !== 'auto' ? btn('Overwrite', 'save-over', { slot: s.slot }) : ''}${btn('Delete', 'del-save', { slot: s.slot }, { cls: 'link' })}</div></li>`).join('')}</ul>` : empty('No saved games yet.')}`;
}
export const saveDialog = () => openDialog(() => ({ title: 'Save and load', body: `<div class="newsave"><label for="save-name">Name</label><input type="text" id="save-name" maxlength="40" value="${esc(S.saveName ?? T(`${me().name}, ${dateStr(S.W)}`))}" data-in="save-name">${btn('Save game', 'save-new', {}, { cls: 'primary', icon: 'save', off: listSaves().filter((s) => s.slot !== 'auto').length >= MAX_SLOTS })}</div>${saveList(true)}<details class="code"><summary>Save code</summary><p class="note">Copy this code to move the game to another browser. Paste a code to load it.</p><textarea id="save-code" rows="4" spellcheck="false" aria-label="Save code">${esc(S.code || '')}</textarea><div class="row">${btn('Create code', 'code-make', {})}${btn('Copy', 'code-copy', {})}${btn('Load pasted code', 'code-load', {})}</div></details>` }), { cls: 'mid', onClose: () => { S.saveName = null; S.code = ''; } });

const styleHint = () => { const r = REWARDS.find((x) => x.kind === 'style' && !unlocked('style', x.key)); return r ? `The next style opens with ${r.need} achievements.` : 'All styles are unlocked.'; };
export function settingsBody() {
  const s = S.settings, sw = (k, t, d) => `<label class="switch"><span><b>${t}</b><small>${d}</small></span><input type="checkbox" id="set-${k}" data-ch="setting" data-key="${k}"${s[k] ? ' checked' : ''}><i></i></label>`;
  return `<div class="settings"><div class="switch"><span><b>Language</b><small>Language of the interface.</small></span>${seg('lang', [['de', 'Deutsch'], ['en', 'English']], s.lang, {}, 'Language')}</div>${sw('autosave', 'Autosave', 'Saves after every round.')}${sw('report', 'Open the report after each round', 'Auto-play skips it.')}${sw('pauseOnDecision', 'Stop auto-play for decisions', 'If off, the cabinet decides for you when time runs out.')}${sw('motion', 'Animations', 'Moving trade routes and transitions.')}${sw('labels', 'Country names on the map', '')}
  <div class="switch"><span><b>Map style</b><small>${styleHint()}</small></span>${seg('style', Object.entries(STYLES).filter(([k]) => unlocked('style', k)).map(([k, v]) => [k, v.name]), s.style, {}, 'Map style')}</div>
  <div class="switch"><span><b>Sounds</b><small>Short signals for rounds, decisions and discoveries.</small></span>${seg('sound', [[0, 'Off'], [1, 'Quiet'], [2, 'Normal']], s.sound, {}, 'Sounds')}</div>${sw('music', 'Background tone', 'A calm sound carpet while you play.')}${sw('confirm', 'Ask before serious steps', 'War, sanctions, broken treaties and cancelled projects.')}
  <div class="switch"><span><b>Interface size</b><small>Scales text and controls.</small></span>${seg('scale', [[90, 'Small'], [100, 'Normal'], [112, 'Large']], s.scale, {}, 'Interface size')}</div>
  <div class="switch"><span><b>Delete all data</b><small>Removes saves, settings and career records from this browser.</small></span>${btn('Delete all', 'wipe', {}, { cls: 'danger' })}</div></div>`;
}
export const settingsDialog = () => openDialog(() => ({ title: 'Settings', body: settingsBody() }));
export function careerBody() {
  const l = career();
  if (!l.length) return empty('Your campaigns will be listed here once you have played a round.');
  const best = l.reduce((a, b) => (b.score > a.score ? b : a));
  return `<div class="kpis">${stat('Campaigns', String(l.length))}${stat('Rounds played', num(l.reduce((s, x) => s + x.rounds, 0), 0))}${stat('Decisions made', num(l.reduce((s, x) => s + x.decisions, 0), 0))}${stat('Highest score', num(best.score, 0), esc(best.name))}${stat('Best world rank', `#${Math.min(...l.map((x) => x.rank))}`)}${stat('Ambitions fulfilled', String(l.reduce((s, x) => s + x.amb, 0)))}</div>
  <div class="scroll"><table class="tbl"><thead><tr><th>Country</th><th>Period</th><th>Rounds</th><th>Rank</th><th>GDP growth</th><th>Score</th><th>Status</th></tr></thead><tbody>${l.map((x) => `<tr><td>${flag(null, x.country)} ${esc(x.name)}</td><td>${x.from}–${x.to}</td><td>${x.rounds}</td><td>#${x.rank}</td><td>${pct(x.gdp, 0, true)}</td><td>${num(x.score, 0)}</td><td>${esc(x.status)}</td></tr>`).join('')}</tbody></table></div>`;
}
export const overDialog = () => openDialog(() => { const W = S.W; if (!W?.over) return null; const h = W.hist, a = h[0], b = h[h.length - 1]; return { title: esc(W.over.t), body: `<p class="lead">${esc(W.over.d)}</p><div class="kpis">${stat('Rounds', String(W.round - 1))}${stat('Final rank', `#${b?.rank ?? '–'}`, a ? `#${a.rank} at the start` : '')}${stat('GDP', money(b?.gdp ?? me().gdp), a ? `${pct((b.gdp / a.gdp - 1) * 100, 0, true)} in total` : '')}${stat('Score', num(W.score, 0))}${stat('Ambitions', `${W.objectives.filter((o) => o.done).length} of ${W.objectives.length}`)}${stat('Decisions', String(W.stats.decisions))}</div>`, foot: `${btn('Main menu', 'to-menu', {})}${W.over.again ? btn(W.over.again === 'coup' ? 'Continue under a new regime' : 'Continue as the new government', 'carry-on', {}, { cls: 'primary' }) : btn('Load a game', 'open-save', {}, { cls: 'primary' })}` }; }, { modal: true });
export { cname };
export const gameMenu = () => openDialog(() => ({ title: 'Game menu', body: `<p class="note">${esc(me().name)}, ${dateStr(S.W)}. Difficulty ${DIFFICULTIES[S.W.difficulty].name}, speed ${SPEEDS[S.W.speed].name.toLowerCase()}. Score ${num(S.W.score, 0)}.</p><div class="stackbtns">${btn('Resume', 'dlg-close', {}, { cls: 'primary' })}${btn('Save and load', 'open-save', {})}${btn('Settings', 'open-settings', {})}${btn('Latest report', 'view', { v: 'reports' })}${btn('Achievements', 'open-ach', {})}${btn('Save and go to main menu', 'to-menu', {})}</div>` }), { cls: 'small' });
