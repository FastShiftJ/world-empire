/** Application shell: layout, routing between screens, and every user action. */
import { S, me } from './ui/state.js';
import { btn, iconBtn, flag, esc, toast, closeDialog, closeAll, dialogOpen, repaintDialogs, confirmBox, topDialog, meter, empty, seg, delta } from './ui/kit.js';
import { icon } from './ui/icons.js';
import { hydrate, toggleTable } from './ui/charts.js';
import { WorldMap, MODES, BLOC_COLOURS } from './ui/map.js';
import * as manage from './ui/views/manage.js';
import * as world from './ui/views/world.js';
import * as D from './ui/dialogs.js';
import { menu, newGame, newList, setup } from './ui/menu.js';
import { createWorld } from './core/world.js';
import { nextRound, anchorPolicy, openGame } from './sim/turn.js';
import * as A from './sim/player.js';
import { viewEvent } from './sim/events.js';
import { investorView } from './sim/projects.js';
import { CATEGORY } from './data/events.js';
import { SPEEDS } from './data/governments.js';
import { money, num, pct, dateStr, clamp, quarters } from './core/util.js';
import { alive } from './sim/relations.js';
import { TREATIES } from './sim/diplomacy.js';
import { unemployment } from './sim/economy.js';
import { rankOf } from './sim/score.js';
import * as store from './core/save.js';
import { DEF } from './core/geo.js';
import { play, setSound } from './ui/sound.js';
import { research, techDialog } from './ui/views/research.js';
import { goalBox, briefing, verdict, achievementsDialog, rewardName } from './ui/trials.js';
import { createScenario, createWeekly } from './sim/scenario.js';
import { checkAchievements, recordTrial, unlocked, forgetProfile } from './core/profile.js';
import { ACHIEVEMENTS } from './data/achievements.js';
import { envoyMax } from './sim/perks.js';
import { TECHS, costOf, roundsLeft } from './sim/research.js';
import { H, T, setLang, nameHas, keepName, missing } from './i18n/index.js';

const app = document.getElementById('app');
const $ = (s, r = document) => r.querySelector(s);
const NAV = [['map', 'World map'], ['dashboard', 'Overview'], ['economy', 'Economy'], ['industry', 'Industry'], ['energy', 'Energy'], ['population', 'Population'], ['infrastructure', 'Infrastructure'], ['diplomacy', 'Diplomacy'], ['military', 'Military'], ['research', 'Research'], ['statistics', 'Statistics'], ['reports', 'Reports']];
const VIEWS = { research, dashboard: manage.dashboard, economy: manage.economy, industry: manage.industry, energy: manage.energy, population: manage.population, infrastructure: manage.infrastructure, diplomacy: world.diplomacy, military: world.military, statistics: world.statistics, reports: world.reports };
let bgMap = null, timer = 0, busy = false;

/* ================= rendering ================= */
/** Everything is translated while it is drawn, so a change of language only needs a redraw. */
function applyLang() { setLang(S.settings.lang); for (const m of [S.map, S.setupMap, bgMap]) if (m) m.dirty = true; }
function render() {
  document.documentElement.style.setProperty('--scale', S.settings.scale / 100);
  document.documentElement.classList.toggle('still', !S.settings.motion);
  setSound(S.settings.sound, S.settings.music);
  for (const m of [S.map, bgMap]) if (m) styleMap(m);
  if (S.screen === 'game') renderGame(); else renderMenu();
  repaintDialogs();
}
function styleMap(m) { const st = unlocked('style', S.settings.style) ? S.settings.style : 'atlas'; if (m.style !== st) { m.style = st; m.dirty = true; } }
function renderMenu() {
  dropGameMap();
  if (S.screen === 'new') {
    bgMap?.destroy(); bgMap = null;
    keepUI(() => { keepName(setup.name.trim()); app.innerHTML = H(newGame()); });
    const m = new WorldMap($('#newmap'), { onPick: (id) => { if (id) pickSetup(id, false); } });
    styleMap(m); m.sel = setup.id; m.motion = S.settings.motion; S.setupMap = m;
    if (S.setupView) { Object.assign(m, S.setupView); m.limit(); m.dirty = true; } else m.focus(setup.id, 0.5);
    return;
  }
  if (!$('.menubg', app)) {
    app.innerHTML = '<div class="menubg"></div><div id="menu"></div>';
    bgMap?.destroy();
    const wide = innerWidth > 800;
    bgMap = new WorldMap($('.menubg'), { still: true, nolabels: true, zoom: wide ? 1.25 : 2.6, dx: wide ? 0.17 : 0.1, dy: 0.04, demo: ['USA|DEU', 'USA|CHN', 'CHN|DEU', 'BRA|CHN', 'ZAF|GBR', 'IND|ARE', 'JPN|AUS', 'NGA|BRA', 'EGY|IND', 'KOR|USA'].map((p) => { const [a, b] = p.split('|'); return { a, b, t: 'trade', w: 2.4 }; }) });
  }
  styleMap(bgMap); bgMap.motion = S.settings.motion; bgMap.lines = true;
  keepUI(() => { $('#menu').innerHTML = H(menu()); });
}
/** Replaces markup without losing scroll position or keyboard focus. */
function keepUI(fn) {
  const id = document.activeElement?.id, sel = document.activeElement?.selectionStart;
  const key = !id && document.activeElement?.dataset?.act ? { ...document.activeElement.dataset } : null;
  const pos = [...document.querySelectorAll('[data-scroll], .clist, .menu-b')].map((e) => [e.dataset.scroll || `.${e.className.split(' ')[0]}`, e.scrollTop]);
  fn();
  for (const [k, y] of pos) { const e = $(`[data-scroll="${k}"]`) || (k[0] === '.' ? $(k) : null); if (e) e.scrollTop = y; }
  if (id && !dialogOpen()) { const e = document.getElementById(id); if (e) { e.focus({ preventScroll: true }); try { if (sel != null && e.type !== 'range') e.setSelectionRange(sel, sel); } catch { /* not a text field */ } } } else if (key && !dialogOpen()) {
    const e = [...document.querySelectorAll(`[data-act="${key.act}"]`)].find((x) => Object.keys(key).every((k) => x.dataset[k] === key[k])); e?.focus({ preventScroll: true });
  }
}
function dropGameMap() { S.map?.destroy(); S.map = null; }

function renderGame() {
  keepName(me().name);
  bgMap?.destroy(); bgMap = null;
  if (!$('.game', app)) {
    dropGameMap();
    app.innerHTML = H(`<div class="game"><header class="top" id="top"></header><nav class="left" id="left" aria-label="Screens"></nav><main id="main"><div class="mapwrap" id="mapwrap"><div class="map" id="map"></div><div id="maptools"></div><aside class="cpanel panel" id="cpanel" hidden></aside></div><div class="view" id="view" data-scroll="view" tabindex="-1"></div></main><aside class="right" id="right" data-scroll="right" aria-label="Events, alerts and projects"></aside><div class="scrim" data-act="drawer"></div><footer class="bottom" id="bottom"></footer></div>`);
    S.map = new WorldMap($('#map'), { onPick: (id) => { if (S.drawer) { S.drawer = false; render(); return; } S.sel = id === S.sel ? null : id; if (S.sel) play('open'); render(); }, onPin: (p) => { play('open'); D.eventDialog(p.uid); } });
    styleMap(S.map); S.map.mode = S.mode; S.map.focus(S.W.player, 0.45);
  }
  keepUI(() => {
    $('#top').innerHTML = H(topBar()); $('#left').innerHTML = H(leftBar()); $('#right').innerHTML = H(rightBar()); $('#bottom').innerHTML = H(bottomBar());
    const onMap = S.view === 'map';
    $('#mapwrap').hidden = !onMap; $('#view').hidden = onMap;
    $('.game').classList.toggle('drawer', S.drawer); $('.game').classList.toggle('tools', S.tools);
    if (onMap) {
      $('#maptools').innerHTML = H(mapTools());
      const p = $('#cpanel'); p.hidden = !S.sel;
      if (S.sel) p.innerHTML = H(world.countryPanel(S.sel));
      Object.assign(S.map, { motion: S.settings.motion, mode: S.mode, layers: { ...S.layers, names: S.layers.names && S.settings.labels } });
      S.map.pins = pins(); S.map.set(S.W, S.sel);
      if (S.fly) { const id = S.fly; S.fly = null; mapPad(); S.map.focus(id, 0.7); }
    } else {
      const title = NAV.find((x) => x[0] === S.view)[1];
      $('#view').innerHTML = H(`<div class="view-in"><h1>${title}</h1>${VIEWS[S.view]()}</div>`);
    }
  });
  hydrate($('#view'));
  if (S.navigated) { S.navigated = false; $('#view').scrollTop = 0; $('#view').classList.remove('enter'); void $('#view').offsetWidth; $('#view').classList.add('enter'); $('#left [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' }); }
}
/** Open decisions on the map, one marker per country. */
function pins() {
  const by = {};
  for (const e of S.W.events) { const id = e.subj && S.W.c[e.subj] && !S.W.c[e.subj].owner ? e.subj : S.W.player; if (by[id]) by[id].n++; else by[id] = { id, uid: e.uid, n: 1 }; }
  return Object.values(by);
}
/** Tells the map which part of it is hidden behind panels, so a country is centred in the part you can see. */
function mapPad() {
  const m = S.map, box = m.host.getBoundingClientRect(), p = $('#cpanel'), r = p.hidden ? null : p.getBoundingClientRect(), low = r && r.width > box.width * 0.8;
  m.pad = { t: innerWidth <= 980 ? 56 : 40, r: r && !low ? r.width + 12 : 0, b: low ? r.height : 0 };
}
/** Lets the three main figures run from the old to the new value. */
const COUNT = { money: (v) => money(v), pct: (v) => pct(v, 0), num: (v) => num(v, 0) };
function countUp(from, root = $('#top')) {
  if (!S.settings.motion || !from) return;
  const t0 = performance.now(), list = [...root.querySelectorAll('[data-n]')].map((e, i) => ({ e, a: from[i], b: +e.dataset.n, f: COUNT[e.dataset.f || 'num'], end: e.textContent })).filter((x) => Number.isFinite(x.a) && x.a !== x.b);
  const step = (t) => { const k = clamp((t - t0) / 750, 0, 1), q = 1 - (1 - k) ** 3; for (const x of list) if (x.e.isConnected) x.e.textContent = k < 1 ? T(x.f(x.a + (x.b - x.a) * q)) : x.end; if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
  for (const x of list) x.e.parentElement.classList.add('fresh');
}
const topValues = () => [...document.querySelectorAll('#top [data-n]')].map((e) => +e.dataset.n);
function topBar() {
  const W = S.W, c = me(), h = W.hist, p = h[h.length - 2], n = h[h.length - 1];
  const item = (l, v, s, go, cls = '', n = null, f = '') => `<button type="button" class="tb ${cls}" data-act="view" data-v="${go}"><span>${l}</span><b${n === null ? '' : ` data-n="${n}" data-f="${f}"`}>${v}</b><small>${s}</small></button>`;
  return `<div class="tb-id">${flag(W, W.player)}<div><b>${esc(c.name)}</b><small>${dateStr(W)}, round ${W.round}</small></div></div>
  <div class="tb-stats">${item('Treasury', money(c.treasury), n && p ? delta(((n.treasury - p.treasury) / Math.max(1e-9, Math.abs(p.treasury))) * 100, 0, '%', 1) : 'cash', 'economy', c.treasury < 0 ? 'neg' : '', c.treasury, 'money')}${item('GDP', money(c.gdp), `${pct(c.growth, 1, true)} growth`, 'economy', '', c.gdp, 'money')}${item('Approval', pct(c.approval, 0), n && p ? delta(n.approval - p.approval, 1, ' pt', 1) : 'public', 'population', c.approval < 35 ? 'neg' : '', c.approval, 'pct')}${item('Unemployment', pct(unemployment(c)), n && p ? delta(n.unemp - p.unemp, 1, ' pt', -1) : 'of workforce', 'population', 'opt')}${item('World rank', `#${rankOf(W, c.id)}`, 'power index', 'statistics', 'opt')}</div>
  <div class="tb-act">${iconBtn('save', 'Save and load', 'open-save', {})}${iconBtn('menu', 'Game menu', 'game-menu', {})}<button type="button" class="ibtn bell" data-act="drawer" aria-label="Events and alerts" aria-expanded="${S.drawer}">${icon('bell')}${W.events.length ? `<em>${W.events.length}</em>` : ''}</button></div>`;
}
const leftBar = () => NAV.map(([k, t]) => `<button type="button" data-act="view" data-v="${k}"${S.view === k ? ' aria-current="page"' : ''}>${icon(k)}<span>${t}</span></button>`).join('');
function rightBar() {
  const W = S.W;
  const ev = W.events.map((e) => { const v = viewEvent(W, e); return `<button type="button" class="ev c-${v.cat}" data-act="event" data-uid="${e.uid}"><small>${CATEGORY[v.cat]}${e.due > W.round ? `, until ${dateStr(W, e.due)}` : ''}</small><b>${esc(v.title)}</b><span>${v.options.length} options</span></button>`; }).join('');
  return `${goalBox(W)}<section><h3>Decisions${W.events.length ? `<em>${W.events.length}</em>` : ''}</h3>${ev || empty('Nothing needs a decision. End the quarter when you are ready.')}</section>
  <section><h3>Alerts</h3>${W.alerts.length ? `<ul class="alerts">${W.alerts.slice(0, 7).map(world.alertRow).join('')}</ul>` : empty('No alerts.')}</section>
  <section><h3>Research</h3>${labRow()}</section>
  <section><h3>Active projects</h3>${manage.projectList()}</section>
  <section><h3>World news</h3>${world.newsList(W.news.slice(0, 6))}</section>`;
}
function labRow() {
  const W = S.W, k = W.research.cur;
  return `<button type="button" class="lab" data-act="view" data-v="research">${icon('research', 20)}<div>${k ? `<b>${TECHS[k].name}</b>${meter((Math.max(0, W.research.pts[k] || 0) / costOf(W, k)) * 100, { label: TECHS[k].name })}<small>ready in ${quarters(roundsLeft(W, k))}</small>` : '<b>No research project</b><small>Choose one</small>'}</div></button>`;
}
function bottomBar() {
  const W = S.W, n = W.events.length, next = dateStr(W, W.round + 1);
  return `<div class="bb-l"><div class="env" title="Envoys carry out diplomatic actions. They are free again every quarter.">${icon('envoy', 18)}<span>Envoys</span><b>${W.envoys}/${envoyMax(W)}</b></div><div class="env opt">${icon('eye', 18)}<span>Covert teams</span><b>${W.agents}</b></div><div class="env opt">${icon('crane', 18)}<span>Projects</span><b>${me().projects.length}</b></div></div>
  <div class="bb-c">${W.speed === 'manual' ? '' : iconBtn(S.auto ? 'pause' : 'play', S.auto ? 'Stop auto-play' : 'Start auto-play', 'auto', {}, S.auto ? 'on' : '')}${`<label class="spd"><span class="sr">Game speed</span><select id="speed" data-ch="speed">${Object.entries(SPEEDS).map(([k, v]) => `<option value="${k}"${W.speed === k ? ' selected' : ''}>${v.name}</option>`).join('')}</select></label>`}</div>
  <div class="bb-r">${n ? btn(`${n} decision${n > 1 ? 's' : ''} open`, 'next-event', {}, { cls: 'warn' }) : ''}<button type="button" class="btn primary next" data-act="next"${busy ? ' disabled' : ''}><span>Next round<small>${next}</small></span>${icon('next')}</button></div>`;
}
function mapTools() {
  const W = S.W, L = { trade: 'Trade routes', alliances: 'Alliances', conflicts: 'Conflicts', names: 'Names' };
  const legend = { political: '<span><i style="background:#e76624"></i>You</span><span><i style="background:#8f4c25"></i>Protectorate</span>', relations: '<span>Hostile</span><i class="grad" style="background:linear-gradient(90deg,#d64545,#3c4046,#338ced)"></i><span>Friendly</span>', wealth: '<span>$500</span><i class="grad" style="background:linear-gradient(90deg,#17324f,#1c5494,#338ced,#84b9f3,#cce3fd)"></i><span>$100k per person</span>', military: '<span>Weak</span><i class="grad" style="background:linear-gradient(90deg,#17324f,#1c5494,#338ced,#84b9f3,#cce3fd)"></i><span>Strong</span>', stability: '<span>Fragile</span><i class="grad" style="background:linear-gradient(90deg,#17324f,#1c5494,#338ced,#84b9f3,#cce3fd)"></i><span>Stable</span>', blocs: W.orgs.map((o) => `<span><i style="background:${BLOC_COLOURS[o.id] || '#c8783c'}"></i>${esc(o.id.startsWith('U') && o.founder ? o.name : o.id)}</span>`).join('') }[S.mode];
  const lines = [S.layers.trade && '<span><u style="border-color:#f0a070"></u>Trade</span>', S.layers.alliances && '<span><u style="border-color:#6aabf1"></u>Alliance</span>', S.layers.conflicts && '<span><u style="border-color:#eb5555;border-top-style:dashed"></u>War or sanctions</span>'].filter(Boolean).join('');
  return `<div class="mt-search panel"><div class="search">${icon('search', 18)}<input type="search" id="q-map" data-in="map-q" placeholder="Find a country" value="${esc(S.mapq || '')}" autocomplete="off" aria-label="Find a country"></div><div id="mapres">${mapResults()}</div></div>${iconBtn('layers', 'Map colours and layers', 'tools', {}, `mt-toggle${S.tools ? ' on' : ''}`)}
  <div class="mt-modes panel">${seg('mode', Object.entries(MODES).map(([k, v]) => [k, v.name]), S.mode, {}, 'Map colours')}<div class="layers">${Object.entries(L).map(([k, t]) => `<button type="button" data-act="layer" data-v="${k}" aria-pressed="${S.layers[k]}">${t}</button>`).join('')}</div></div>
  <div class="mt-zoom">${iconBtn('plus', 'Zoom in', 'zoom', { v: 1.5 })}${iconBtn('minus', 'Zoom out', 'zoom', { v: 0.667 })}${iconBtn('home', 'Show my country', 'focus', { id: W.player })}${iconBtn('globe', 'Show the whole world', 'worldview', {})}</div>
  <div class="mt-legend panel"><div class="legend">${legend}</div><div class="legend">${lines}</div></div>`;
}
const starts = (id, q) => T(S.W.c[id].name).toLowerCase().startsWith(q);
function mapResults() {
  const q = (S.mapq || '').trim().toLowerCase();
  if (!q) return '';
  const l = alive(S.W).filter((x) => nameHas(S.W.c[x].name, q)).sort((a, b) => starts(b, q) - starts(a, q) || S.W.c[b].gdp - S.W.c[a].gdp).slice(0, 7);
  return l.length ? `<div class="res">${l.map((x) => `<button type="button" data-act="find" data-id="${x}">${flag(S.W, x)}<span>${esc(S.W.c[x].name)}</span></button>`).join('')}</div>` : empty('No country matches.');
}

/* ================= game flow ================= */
const metaOf = (W) => ({ country: W.player, cname: W.c[W.player].name, date: dateStr(W), round: W.round });
async function autosave() { if (!S.settings.autosave || !S.W) return; const W = S.W; try { await store.save(W, metaOf(W), 'auto', 'Autosave'); } catch (e) { toast(e.message, false); } }
function career() {
  const W = S.W, h = W.hist;
  if (!h.length) return;
  store.recordCareer({ id: W.id, t: Date.now(), country: W.player, name: me().name, from: W.startYear, to: dateStr(W).slice(3), rounds: W.round - 1, rank: Math.min(...h.map((x) => x.rank)), score: W.score, gdp: (h[h.length - 1].gdp / h[0].gdp - 1) * 100, decisions: W.stats.decisions, amb: W.objectives.filter((o) => o.done).length, status: W.over ? W.over.t : 'In office' });
}
function enter(W) {
  closeAll(); stopAuto();
  Object.assign(S, { W, screen: 'game', view: 'map', sel: null, tab: {}, q: '', mapq: '', reportAt: null, drawer: false, setupView: null });
  if (!W.anchor) anchorPolicy(W);
  S.tools = false;
  app.innerHTML = '';
  render();
  if (W.over) D.overDialog(); else if (W.scn && W.round === 1) briefing();
}
function startTrial(W) { S.setupMap?.destroy(); S.setupMap = null; openGame(W); enter(W); autosave(); }
/** Achievements are checked after every action and every round. */
function award() {
  if (!S.W) return;
  const { fresh, rewards } = checkAchievements(S.W);
  for (const k of fresh) toast(`Achievement: ${ACHIEVEMENTS[k].name}`, true, 'trophy');
  for (const r of rewards) toast(`Unlocked: ${rewardName(r)}`, true, 'star');
  if (fresh.length) setTimeout(() => play('award'), 350);
}
async function resume(slot) { try { enter(await store.load(slot)); toast('Game loaded.'); } catch (e) { toast(e.message, false); } }
function advance(auto = false) {
  if (busy || !S.W) return;
  if (S.W.over) { D.overDialog(); return; }
  busy = true;
  const old = topValues(), trial = S.W.scn && !S.W.scn.end;
  let res = null;
  play('next');
  try {
    nextRound(S.W);
    S.reportAt = null;
    if (trial && S.W.scn.end) res = recordTrial(S.W);
    career(); autosave();
  } catch (e) {
    console.error(e);
    stopAuto();
    toast('Something went wrong while calculating the quarter. Your last autosave is intact; load it to continue.', false);
  }
  busy = false;
  render();
  countUp(old);
  award();
  if (res) { stopAuto(); closeAll(); showVerdict(res); return; }
  const al = S.W.alerts, mood = al.some((a) => a.go === 'research' && a.lvl === 'good') ? 'tech' : al.some((a) => a.lvl === 'bad') ? 'bad' : al.some((a) => a.lvl === 'good') ? 'good' : '';
  if (mood) setTimeout(() => play(mood), 520);
  if (S.W.over) { stopAuto(); closeAll(); D.overDialog(); return; }
  if (auto) { if (S.settings.pauseOnDecision && S.W.events.length) { stopAuto(); render(); toast('Auto-play stopped: a decision is waiting.'); } } else if (S.settings.report) D.reportDialog();
}
function showVerdict(res) {
  const d = verdict(res), n = S.W.scn.end.stars;
  countUp([0], d.el);
  for (let i = 0; i < n; i++) setTimeout(() => play('star', i), 350 + i * 300);
  if (!n) play('bad');
}
function stopAuto() { S.auto = false; clearTimeout(timer); }
function autoLoop() {
  clearTimeout(timer);
  if (!S.auto || S.W.speed === 'manual') return;
  timer = setTimeout(() => { if (!dialogOpen() && !document.hidden) advance(true); if (S.auto) autoLoop(); }, SPEEDS[S.W.speed].ms);
}
const signed = (r) => { if (r?.ok) play('sign'); return done(r); };
/** Shows the result of a command and refreshes everything. */
function done(r) { if (r?.msg) toast(r.msg, r.ok); render(); if (r && r.ok === false) play('deny'); award(); return r; }
const ask = (title, body, label, fn) => (S.settings.confirm ? confirmBox(title, body, label, fn) : fn());
const pickSetup = (id, focus) => { if (S.setupMap) S.setupView = { k: S.setupMap.k, x: S.setupMap.x, y: S.setupMap.y }; if (focus) S.setupView = null; setup.id = id; setup.gov = ''; S.setupMap?.destroy(); render(); };
const go = (v) => { closeAll(); if (S.view !== v) S.navigated = true; S.view = v; S.drawer = false; };

/* ================= actions ================= */
const ACT = {
  menu: (d) => { if (d.v === 'new') { S.screen = 'new'; S.setupView = null; S.page = ''; } else if (d.v === 'continue') { const l = store.listSaves()[0]; if (l) resume(l.slot); return; } else S.page = d.v === S.page ? '' : d.v; render(); if (S.page && innerWidth <= 980) $('.menu-r')?.scrollIntoView({ block: 'start' }); },
  'to-menu': () => { closeAll(); stopAuto(); if (S.W && S.screen === 'game') { autosave().then(() => { if (S.screen === 'menu') render(); }); career(); } S.setupMap?.destroy(); S.setupMap = null; S.screen = 'menu'; S.page = ''; dropGameMap(); app.innerHTML = ''; render(); },
  'setup-pick': (d) => pickSetup(d.id, true),
  'setup-set': (d) => { setup[d.key] = d.v; keepSetup(); },
  start: () => { S.setupMap?.destroy(); S.setupMap = null; const W = createWorld({ player: setup.id, ...setup, doctrine: unlocked('doctrine', setup.doctrine) ? setup.doctrine : 'none' }); openGame(W); enter(W); autosave(); toast(`You now lead ${me().name}. Decisions are waiting; take them, then end the quarter.`); },
  'start-scn': (d) => startTrial(createScenario(d.id, { speed: setup.speed })),
  'start-week': () => startTrial(createWeekly({ speed: setup.speed })),
  again: () => { const s = S.W.scn; startTrial(s.kind === 'weekly' ? createWeekly({ key: s.key, speed: S.W.speed }) : createScenario(s.key, { speed: S.W.speed })); },
  share: async () => { const t = $('#share'); try { await navigator.clipboard.writeText(t.value); toast('Copied.'); } catch { t.focus(); t.select(); toast('Select the text and copy it with your keyboard.', false); } },
  tech: (d) => { play('open'); techDialog(d.id); },
  research: (d) => { const r = A.setResearch(S.W, d.id); if (r.ok) { closeDialog(); play('build'); } done(r); },
  'open-ach': () => { closeAll(); achievementsDialog(); },
  tools: () => { S.tools = !S.tools; render(); },
  style: (d) => { S.settings.style = d.v; store.saveSettings(S.settings); render(); },
  sound: (d) => { S.settings.sound = +d.v; store.saveSettings(S.settings); render(); play('good'); },
  view: (d) => { go(d.v); render(); },
  tab: (d) => { S.tab[d.screen] = d.v; render(); },
  dipsort: (d) => { S.tab.dipsort = d.v; render(); },
  rankby: (d) => { S.tab.rank = d.v; render(); },
  span: (d) => { S.chartSpan = +d.v; render(); },
  drawer: () => { S.drawer = !S.drawer; render(); },
  mode: (d) => { S.mode = d.v; render(); },
  layer: (d) => { S.layers[d.v] = !S.layers[d.v]; render(); },
  zoom: (d) => S.map.glide(+d.v),
  worldview: () => { S.map.anim = S.map.want = S.map.kin = null; S.map.fit(); },
  focus: (d) => { go('map'); S.sel = d.id; S.fly = d.id; render(); },
  find: (d) => { S.mapq = ''; S.sel = d.id; S.fly = d.id; document.activeElement?.blur?.(); render(); },
  pick: (d) => { S.sel = d.id || null; render(); },
  country: (d) => { if (S.view === 'diplomacy' && d.id !== S.W.player) { S.sel = d.id; S.tab.diplomacy = 'countries'; render(); } else ACT.focus(d); },
  dip: (d) => { S.sel = d.id; if (S.view !== 'diplomacy') go('diplomacy'); S.tab.diplomacy = 'countries'; render(); if (innerWidth < 900) $('.split > div:last-child')?.scrollIntoView({ block: 'start' }); },
  event: (d) => { S.drawer = false; render(); D.eventDialog(+d.uid); },
  'next-event': () => { const e = S.W.events[0]; if (e) { closeAll(); D.eventDialog(e.uid); } },
  choose: (d) => { const r = A.choose(S.W, +d.uid, +d.i); if (r) { toast(r.msg || `Decided: ${r.rec.choice}.`); play('sign'); } render(); award(); },
  negotiate: (d) => { closeAll(); D.negotiateDialog(+d.uid); },
  'invest-offer': (d) => { const { holiday, grant, local, years } = S.neg; done(A.investOffer(S.W, +d.uid, { holiday, grant, local, years })); },
  roadshow: () => done(A.roadshow(S.W)),
  endcontract: (d) => ask('End this contract?', 'You pay a penalty, some jobs disappear and investor confidence falls for three years.', 'End contract', () => done(A.endContract(S.W, +d.uid))),
  size: (d) => { S.build[d.key].size = d.v; render(); },
  build: (d) => { const b = S.build[d.key]; const r = A.build(S.W, d.key, b.size, b.fund); if (r.ok) play('build'); done(r); },
  cancel: (d) => ask('Cancel this project?', 'Money already spent is lost and builders receive a termination fee of 12% of the remaining cost.', 'Cancel project', () => done(A.cancel(S.W, +d.uid))),
  money: (d) => { const a = +d.amt; done({ bonds: () => A.sellBonds(S.W, a), repay: () => A.payDebt(S.W, a), toreserve: () => A.moveReserves(S.W, a), fromreserve: () => A.moveReserves(S.W, -a) }[d.kind]()); },
  stance: (d) => done(A.setStance(S.W, +d.v)),
  fund: () => ask('Borrow from the Stability Fund?', `${money(me().gdp * A.FUND_LOAN.share)} at ${A.FUND_LOAN.rate}% over ${A.FUND_LOAN.years} years. Its conditions cost three points of approval for six quarters.`, 'Borrow', () => done(A.fundLoan(S.W))),
  'loan-open': (d) => D.loanDialog(d.id),
  'loan-send': () => { const r = A.propose(S.W, S.loan.id, 'loan', D.loanTerms()); if (r.ok) closeDialog(); done(r); },
  'energy-open': (d) => D.energyDialog(d.id),
  'pow-dir': (d) => { S.pow.dir = d.v; repaintDialogs(); },
  'pow-send': () => { const r = A.propose(S.W, S.pow.id, 'energy', D.powTerms()); if (r.ok) closeDialog(); done(r); },
  propose: (d) => signed(A.propose(S.W, d.id, d.type)),
  visit: (d) => done(A.visit(S.W, d.id)),
  aid: (d) => done(A.aid(S.W, d.id)),
  condemn: (d) => done(A.condemn(S.W, d.id)),
  sanction: (d) => ask(`Sanction ${esc(S.W.c[d.id].name)}?`, 'Trade between you falls by about 70%, any trade agreement ends, and retaliation is likely.', 'Impose sanctions', () => done(A.sanction(S.W, d.id))),
  endtreaty: (d) => { const t = S.W.treaties.find((x) => x.uid === +d.uid); if (!t) return; if (t.type === 'sanction') { done(A.endTreaty(S.W, t.uid)); return; } ask(`End this ${TREATIES[t.type].name.toLowerCase()}?`, 'The other side will remember a broken promise for years.', 'End agreement', () => done(A.endTreaty(S.W, t.uid))); },
  joinorg: (d) => signed(A.joinOrg(S.W, d.id)),
  quitorg: (d) => ask('Leave this organisation?', 'Members will take it badly and you lose the benefits at once.', 'Leave', () => done(A.quitOrg(S.W, d.id))),
  ops: (d) => D.opsDialog(d.id),
  covert: (d) => done(A.covert(S.W, d.id, d.op)),
  alloc: (d) => { const c = me(), b = c.base.alloc; const a = { ...b }; if (d.v !== 'balanced') for (const k of Object.keys(a)) a[k] = k === d.v ? b[k] * 1.22 : b[k] * (1 - (b[d.v] * 0.22) / (100 - b[d.v])); c.mil.alloc = a; toast(d.v === 'balanced' ? 'Defence money is spread evenly.' : `The ${d.v === 'air' ? 'air force' : d.v} gets priority.`); render(); },
  mob: (d) => done(A.setMobilisation(S.W, +d.v)),
  warplan: (d) => D.warDialog(d.id),
  goal: (d) => { S.goal = d.v; repaintDialogs(); },
  justify: (d) => done(A.justify(S.W, d.id)),
  attack: (d) => confirmBox(`Declare war on ${esc(S.W.c[d.id].name)}?`, 'All agreements between you end at once. Wars are easier to begin than to end.', 'Declare war', () => { const r = A.attack(S.W, d.id, S.goal); if (r.ok) { closeAll(); go('military'); play('war'); } done(r); }),
  warstance: (d) => done(A.setWarStance(S.W, +d.uid, d.v)),
  askallies: (d) => done(A.askAllies(S.W, +d.uid)),
  peace: (d) => { const r = A.offerPeace(S.W, +d.uid, d.term); if (r.ok) play('peace'); done(r); },
  withdraw: (d) => ask('Withdraw your troops?', 'Your ally will feel abandoned.', 'Withdraw', () => done(A.withdraw(S.W, +d.uid))),
  'report-at': (d) => { S.reportAt = +d.i; render(); },
  'after-report': () => { closeAll(); if (S.W.events[0]) D.eventDialog(S.W.events[0].uid); },
  'chart-table': (d, el) => toggleTable(d.id, el),
  next: () => { closeAll(); advance(); },
  auto: () => { if (S.auto) stopAuto(); else { S.auto = true; autoLoop(); } render(); },
  'carry-on': () => { A.carryOn(S.W); closeAll(); career(); autosave(); render(); toast('A new government takes office.'); },
  'open-save': () => { closeAll(); D.saveDialog(); },
  'game-menu': () => { closeAll(); D.gameMenu(); },
  'open-settings': () => { closeAll(); D.settingsDialog(); },
  'save-new': async () => { try { await store.save(S.W, metaOf(S.W), `m${Date.now().toString(36)}`, (S.saveName ?? '').trim() || `${me().name}, ${dateStr(S.W)}`); toast('Game saved.'); } catch (e) { toast(e.message, false); } repaintDialogs(); },
  'save-over': async (d) => { const old = store.listSaves().find((s) => s.slot === d.slot); try { await store.save(S.W, metaOf(S.W), d.slot, old?.name || dateStr(S.W)); toast('Save replaced.'); } catch (e) { toast(e.message, false); } repaintDialogs(); },
  load: (d) => resume(d.slot),
  'del-save': (d) => confirmBox('Delete this save?', 'It cannot be recovered.', 'Delete', () => { store.removeSave(d.slot); toast('Save deleted.'); render(); }),
  'code-make': async () => { S.code = await store.encode(S.W); repaintDialogs(); $('.code').open = true; toast('Code created. Copy it somewhere safe.'); },
  'code-copy': async () => { const t = $('#save-code'); if (!t.value) { toast('Create a code first.', false); return; } try { await navigator.clipboard.writeText(t.value); toast('Copied.'); } catch { t.focus(); t.select(); toast('Select the text and copy it with your keyboard.', false); } },
  'code-load': async () => { try { enter(await store.decode($('#save-code').value)); toast('Game loaded from code.'); } catch { toast('This code is incomplete or damaged.', false); } },
  lang: (d) => { S.settings.lang = d.v; store.saveSettings(S.settings); applyLang(); render(); },
  scale: (d) => { S.settings.scale = +d.v; store.saveSettings(S.settings); render(); },
  wipe: () => confirmBox('Delete all data?', 'Every save, setting and career record in this browser will be removed.', 'Delete everything', () => { store.wipe(); forgetProfile(); S.settings = store.loadSettings(); applyLang(); toast('All data deleted.'); render(); }),
  'dlg-close': () => closeDialog(),
  'dlg-ok': () => topDialog()?.ok?.(),
};
function keepSetup() { if (S.setupMap) { S.setupView = { k: S.setupMap.k, x: S.setupMap.x, y: S.setupMap.y }; S.setupMap.destroy(); } const f = $('.ng-form')?.scrollTop, y = $('.newgame')?.scrollTop; render(); if (f) $('.ng-form').scrollTop = f; if (y) $('.newgame').scrollTop = y; }

/** Live input: updates numbers while dragging, without rebuilding the page. */
const INPUT = {
  policy: (d, v) => { const c = S.W; A.setPolicy(c, d.kind, d.key, v, 999); const b = $('#budget'); if (b) b.innerHTML = H(manage.budgetBox()); },
  neg: (d, v) => { S.neg[d.key] = v; const ev = S.W.events.find((e) => e.uid === S.neg.uid); $('#negview').innerHTML = H(D.negView(investorView(S.W, me(), ev.data.deal, S.neg))); },
  loan: (d, v) => { S.loan[d.key] = v; $('#loanview').innerHTML = H(D.loanView()); },
  pow: (d, v) => { S.pow[d.key] = v; $('#powview').innerHTML = H(D.powView()); },
  q: (d, v, el) => { S.q = el.value; $('#clist').innerHTML = H(world.countryList('dip', undefined, S.tab.dipsort || 'rel')); },
  'map-q': (d, v, el) => { S.mapq = el.value; $('#mapres').innerHTML = H(mapResults()); },
  'setup-q': (d, v, el) => { setup.q = el.value; $('#newlist').innerHTML = H(newList()); },
  'setup-name': (d, v, el) => { setup.name = el.value; keepName(setup.name.trim()); const s = $('.ng-form .big span'); if (s) s.textContent = T(`Lead ${setup.name.trim() || DEF[setup.id].name}`); },
  'save-name': (d, v, el) => { S.saveName = el.value; },
};
const CHANGE = {
  fund: (d, el) => { S.build[d.key].fund = el.value; render(); },
  setup: (d, el) => { setup[d.key] = el.value; keepSetup(); },
  autobonds: (d, el) => done(A.setAutoBonds(S.W, el.checked)),
  speed: (d, el) => { S.W.speed = el.value; stopAuto(); render(); },
  setting: (d, el) => { S.settings[d.key] = el.checked; store.saveSettings(S.settings); render(); },
  'loan-id': (d, el) => { S.loan.id = el.value; repaintDialogs(); },
  'pow-id': (d, el) => { S.pow.id = el.value; repaintDialogs(); },
};
const QUIET = new Set(['next', 'build', 'tech', 'research', 'sound', 'choose', 'propose', 'joinorg']);
const guard = (fn) => { try { const r = fn(); r?.catch?.((e) => { console.error(e); toast('That did not work. Please try again.', false); }); } catch (e) { console.error(e); toast('That did not work. Please try again.', false); } };
document.addEventListener('click', (e) => { const el = e.target.closest('[data-act]'); if (el && !el.disabled) { if (!QUIET.has(el.dataset.act)) play('tap'); guard(() => ACT[el.dataset.act]?.(el.dataset, el)); } });
document.addEventListener('input', (e) => { const el = e.target.closest('[data-in]'); if (!el) return; const d = el.dataset; if (el.type === 'range') { const o = document.getElementById(`${el.id}-o`); if (o) o.textContent = T(num(+el.value, +d.d) + d.unit); } guard(() => INPUT[d.in]?.(d, +el.value, el)); });
document.addEventListener('change', (e) => { const el = e.target.closest('[data-ch]'); if (el) guard(() => CHANGE[el.dataset.ch]?.(el.dataset, el)); else if (e.target.type === 'range' && S.screen === 'game') guard(render); });
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || S.screen !== 'game') return;
  if (e.key === 'Escape' && !dialogOpen()) { S.sel = null; S.drawer = false; render(); return; }
  if (dialogOpen()) return;
  const k = e.key.toLowerCase();
  const run = { n: () => ACT.next(), p: () => S.W.speed !== 'manual' && ACT.auto(), d: () => ACT['next-event'](), s: () => ACT['open-save'](), m: () => { S.settings.sound = S.settings.sound ? 0 : 2; store.saveSettings(S.settings); render(); toast(S.settings.sound ? 'Sound on.' : 'Sound off.'); play('good'); } }[k] || (/^[0-9]$/.test(k) ? () => ACT.view({ v: NAV[(+k + 9) % 10][0] }) : null);
  if (run) { e.preventDefault(); guard(run); }
});
/** Panels can be pushed away with a finger: the side panel to the right, the country panel downwards. */
let drag = null;
document.addEventListener('pointerdown', (e) => {
  drag = null;
  if (e.pointerType === 'mouse' || S.screen !== 'game' || e.target.closest('input, select, canvas')) return;
  const p = e.target.closest('.right') && S.drawer ? $('#right') : e.target.closest('#cpanel > header') && innerWidth <= 640 ? $('#cpanel') : null;
  if (p) drag = { p, x: e.clientX, y: e.clientY, side: p.id === 'right', d: 0, on: false };
});
document.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.on) { if (Math.hypot(dx, dy) < 10) return; if (drag.side ? dx < Math.abs(dy) * 1.4 : dy < Math.abs(dx)) { drag = null; return; } drag.on = true; }
  drag.d = Math.max(0, drag.side ? dx : dy);
  drag.p.style.transition = 'none'; drag.p.style.transform = drag.side ? `translateX(${drag.d}px)` : `translateY(${drag.d}px)`;
});
for (const type of ['pointerup', 'pointercancel']) document.addEventListener(type, () => {
  if (!drag?.on) { drag = null; return; }
  const { p, d, side } = drag; drag = null; p.style.transition = ''; p.style.transform = '';
  if (d > 70) { if (side) S.drawer = false; else S.sel = null; render(); }
  document.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); }, { capture: true, once: true });
  setTimeout(() => document.body.dispatchEvent(new Event('click')), 0); // clears the guard when no click follows
});
window.addEventListener('error', (e) => { console.error(e.error || e.message); });

/** If the page is updated while someone is playing, pick up exactly where they were. */
const hot = window.claude?.hot;
hot?.snapshot?.(() => (S.W && S.screen === 'game' ? { game: store.strip(S.W), view: S.view } : {}));
function boot(data) {
  applyLang();
  if (data?.game) { try { enter(JSON.parse(data.game)); S.view = data.view || 'map'; render(); return; } catch (e) { console.error(e); } }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches && !store.loadSettings().touched) S.settings.motion = false;
  render();
  document.fonts?.ready.then(() => { for (const m of [bgMap, S.map, S.setupMap]) if (m) m.dirty = true; });
}
if (hot?.ready) hot.ready(boot); else boot(hot?.data);
if (location.hash === '#debug') window.WE = { play, S, missing, T, render, ACT, clamp, meter };
