/** Main menu and new-game setup. */
import { nameHas } from '../i18n/index.js';
import { S } from './state.js';
import { btn, stat, seg, flag, esc, empty } from './kit.js';
import { saveList, settingsBody, careerBody } from './dialogs.js';
import { COUNTRIES, REGIONS, RESOURCES } from '../data/countries.js';
import { GOVERNMENTS, DIFFICULTIES, START_YEARS, SPEEDS, PERSONAS } from '../data/governments.js';
import { money, people, pct, num } from '../core/util.js';
import { listSaves } from '../core/save.js';
import { DEF } from '../core/geo.js';
import { DOCTRINES } from '../data/research.js';
import { REWARDS } from '../data/achievements.js';
import { describePerks } from '../sim/perks.js';
import { achCount, unlocked, starsTotal, profile } from '../core/profile.js';
import { weekKey } from '../sim/scenario.js';
import { scenariosBody, weeklyBody, achievementsBody } from './trials.js';

export const setup = { id: 'DEU', name: '', gov: '', difficulty: 'normal', startYear: 2025, speed: 'normal', doctrine: 'none', q: '', region: '' };
const hard = (c) => { const s = (c.debt > 100 ? 1 : 0) + (c.infl > 10 ? 1.5 : 0) + (c.unemp > 12 ? 1 : 0) + (c.gdp / c.pop < 3 ? 1.5 : 0) + (c.gdp < 40 ? 0.7 : 0) + (c.region === 'EE' || c.region === 'ME' ? 0.5 : 0); return s < 0.8 ? 'Comfortable start' : s < 2 ? 'Demanding start' : s < 3.3 ? 'Difficult start' : 'Struggle for survival'; };

export function menu() {
  const last = listSaves()[0], p = S.page;
  const items = [['new', 'New game'], ['continue', 'Continue', last ? `${last.cname}, ${last.date}` : 'No saved game', !last], ['scenarios', 'Scenarios', `${starsTotal()} / 18 ★`], ['weekly', 'Weekly challenge', profile().weeks[weekKey()] ? 'Played' : 'New'], ['achievements', 'Achievements', `${achCount()}`], ['load', 'Load game'], ['settings', 'Settings'], ['stats', 'Statistics'], ['about', 'About']];
  const body = { scenarios: () => ['Scenarios', scenariosBody()], weekly: () => ['Weekly challenge', weeklyBody()], achievements: () => ['Achievements', achievementsBody(null)], load: () => ['Load game', saveList(false)], settings: () => ['Settings', settingsBody()], stats: () => ['Career statistics', careerBody()], about: () => ['About World Empire', about] }[p]?.();
  return `<div class="menu ${body ? 'open' : ''}"><div class="menu-l"><h1>World Empire</h1><p>Lead one of ${COUNTRIES.length} countries, quarter by quarter. The rest of the world does not wait for you.</p><nav>${items.map(([k, t, sub, off]) => `<button type="button" data-act="menu" data-v="${k}"${off ? ' disabled' : ''} aria-pressed="${p === k}"><span>${t}</span>${sub ? `<small>${esc(sub)}</small>` : ''}</button>`).join('')}</nav></div>${body ? `<section class="menu-r panel"><header><h2>${body[0]}</h2>${btn('Back', 'menu', { v: '' }, { cls: 'link' })}</header><div class="menu-b">${body[1]}</div></section>` : ''}</div>`;
}
const about = `<div class="prose"><p>World Empire is a turn-based strategy game about running a state. Each round is one quarter. You set taxes and budgets, approve projects, negotiate with governments and investors, and answer whatever the quarter brings.</p>
<h4>How a round works</h4><p>When you press Next round, the game calculates the economy, population and jobs, then taxes and spending, then interest and repayments. Relations shift, every other government acts, and new situations arrive. A report lists each payment into and out of the treasury.</p>
<h4>Research</h4><p>Laboratories earn points every quarter. Choose a project under Research; each one changes your country for good. On the third level you commit to one of two directions, and whoever is first in the world gains respect abroad.</p>
<h4>Rules worth knowing</h4><ul><li>Money never appears from nowhere. Loans and bonds raise debt by the amount you receive.</li><li>Private investment belongs to companies. It creates jobs and taxes, not treasury income.</li><li>Projects help only after they open, and staff are hired over a year.</li><li>Governments remember broken promises for many years.</li><li>If you ignore a decision, your cabinet takes it for you.</li></ul>
<h4>Keyboard</h4><p>N ends the quarter, P starts or stops auto-play, D opens the next decision, S saves, 1 to 9 switch screens, 0 opens research, M turns the sound on or off. On a phone or tablet you can swipe the side panel and the country panel away.</p>
<h4>Data</h4><p>Country figures are rounded approximations of public statistics for about 2025. Earlier and later start years are projected from them, with present-day borders and organisations. Map shapes come from Natural Earth (public domain); its borders are not a statement on any dispute. Personalities, events and wars are fiction.</p></div>`;

export function newList() {
  const q = setup.q.trim().toLowerCase();
  const l = COUNTRIES.filter((c) => (!setup.region || c.region === setup.region) && (!q || nameHas(c.name, q))).sort((a, b) => b.gdp - a.gdp);
  return l.length ? l.map((c) => `<button type="button" data-act="setup-pick" data-id="${c.id}" aria-pressed="${setup.id === c.id}">${flag(null, c.id)}<span>${esc(c.name)}<small>${money(c.gdp)}, ${people(c.pop)}</small></span></button>`).join('') : empty('No country matches.');
}
const lockedHint = () => { const r = REWARDS.find((x) => x.kind === 'doctrine' && achCount() < x.need); return r ? ` The next doctrine opens with ${r.need} achievements; you have ${achCount()}.` : ''; };
export function newGame() {
  const d = DEF[setup.id], g = setup.gov || d.gov;
  const sel = (id, label, list, cur) => `<label class="sel">${label}<select id="setup-${id}" data-ch="setup" data-key="${id}">${list.map(([k, t]) => `<option value="${k}"${String(k) === String(cur) ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`;
  return `<div class="newgame"><header><h1>New game</h1>${btn('Back to menu', 'to-menu', {}, { cls: 'link' })}</header>
  <section class="panel ng-list"><div class="search"><input type="search" id="q-new" data-in="setup-q" placeholder="Search ${COUNTRIES.length} countries" value="${esc(setup.q)}" aria-label="Search countries"></div>${sel('region', 'Region', [['', 'All regions'], ...Object.entries(REGIONS)], setup.region)}<div class="clist" id="newlist">${newList()}</div></section>
  <section class="ng-map"><div class="map" id="newmap"></div></section>
  <section class="panel ng-form"><header>${flag(null, d.id)}<div><h2>${esc(d.name)}</h2><small>${esc(d.capital)}, ${REGIONS[d.region]}</small></div></header>
    <div class="kpis tight">${stat('GDP', money(d.gdp), `${pct(d.trend, 1, true)} trend`)}${stat('Population', people(d.pop))}${stat('Debt', pct(d.debt, 0))}${stat('Unemployment', pct(d.unemp))}${stat('Inflation', pct(d.infl))}${stat('Troops', people(d.active / 1000), d.nuclear ? 'Nuclear-armed' : '')}</div>
    <p class="note"><b>${hard(d)}.</b> ${PERSONAS[d.persona].name} tradition. ${d.resources.length ? `Resources: ${d.resources.map((r) => RESOURCES[r].toLowerCase()).join(', ')}.` : 'Few natural resources.'} Figures are for 2025.</p>
    <label class="sel">Country name<input type="text" id="setup-name" data-in="setup-name" maxlength="40" placeholder="${esc(d.name)}" value="${esc(setup.name)}"></label>
    ${sel('gov', 'Government', Object.entries(GOVERNMENTS).map(([k, v]) => [k, v.name + (k === d.gov ? ' (current)' : '')]), g)}<p class="note">${GOVERNMENTS[g].text}</p>
    ${sel('startYear', 'Starting year', Object.entries(START_YEARS).map(([k, v]) => [k, `${k}: ${v}`]), setup.startYear)}
    ${sel('doctrine', 'Doctrine', Object.entries(DOCTRINES).filter(([k]) => unlocked('doctrine', k)).map(([k, v]) => [k, v.name]), unlocked('doctrine', setup.doctrine) ? setup.doctrine : 'none')}<p class="note">${DOCTRINES[setup.doctrine].text}${setup.doctrine === 'none' ? '' : ` ${describePerks(DOCTRINES[setup.doctrine].perk).map((x) => x.t).join(', ')}.`}${lockedHint()}</p>
    <div class="sel">Difficulty${seg('setup-set', Object.entries(DIFFICULTIES).map(([k, v]) => [k, v.name]), setup.difficulty, { key: 'difficulty' }, 'Difficulty')}</div><p class="note">${DIFFICULTIES[setup.difficulty].text}</p>
    <div class="sel">Game speed${seg('setup-set', Object.entries(SPEEDS).map(([k, v]) => [k, v.name]), setup.speed, { key: 'speed' }, 'Game speed')}</div><p class="note">${SPEEDS[setup.speed].text}</p>
    ${btn(`Lead ${esc(setup.name.trim() || d.name)}`, 'start', {}, { cls: 'primary big' })}</section></div>`;
}
export { num };
