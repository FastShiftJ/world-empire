/**
 * One effect language for events, projects and policies. applyFx() changes the world, describeFx() turns the very
 * same object into the consequence list shown on decision cards – so what the player reads is what happens.
 */
import { INFRA } from '../data/projects.js';
import { clamp, money, num, quarters, sum } from '../core/util.js';
import { post, recordPrivate } from '../core/ledger.js';
import { addMod } from './economy.js';
import { shiftRel, remember, alliesOf, alive, relation } from './relations.js';
import { DEF } from '../core/geo.js';
import { addCapacity, SOURCES } from './energy.js';

export const IMPACT = {
  fin: 'Government finances', eco: 'Economy', pop: 'Population', emp: 'Employment', dip: 'Diplomatic relations', sec: 'Military and security', dev: 'Long-term development',
};

export function relTargets(W, c, who, ctx) {
  if (who === 'subj') return ctx.subj ? [ctx.subj] : [];
  if (who === 'subj2') return ctx.subj2 ? [ctx.subj2] : [];
  if (who === 'allies') return alliesOf(W, c.id);
  if (who === 'region') return alive(W).filter((id) => id !== c.id && DEF[id].region === DEF[c.id].region);
  if (who === 'rivals') return alive(W).filter((id) => id !== c.id && relation(W, c.id, id) < -30);
  return alive(W).filter((id) => id !== c.id);
}

export function applyFx(W, c, fx, ctx = {}) {
  const src = ctx.label || 'Decision';
  const scale = ctx.scale ?? 1;
  const g = c.gdp / 100;
  if (fx.cash) post(W, c, ctx.cat || 'events', src, fx.cash * g * scale);
  if (fx.abs) post(W, c, ctx.cat || 'events', src, fx.abs);
  if (fx.per) c.commits.push({ label: src, amt: fx.per[0] * g * scale, q: fx.per[1], cat: ctx.cat || 'events' });
  if (fx.private) recordPrivate(W, c, src, fx.private * g * scale);
  if (fx.reserves) c.reserves = Math.max(0, c.reserves + fx.reserves * g);
  for (const k of ['growth', 'infl', 'unemp', 'migr', 'death', 'trade', 'conf']) if (fx[k]) addMod(c, k, fx[k][0] * (ctx.scale ? Math.sqrt(scale) : 1), Math.max(1, fx[k][1]), src);
  if (fx.appr) addMod(c, 'approval', fx.appr[0], fx.appr[1], src);
  if (fx.stabil) addMod(c, 'stability', fx.stabil[0], fx.stabil[1], src);
  if (fx.approval) c.approval = clamp(c.approval + fx.approval, 1, 99);
  if (fx.stab) c.stability = clamp(c.stability + fx.stab, 1, 99);
  for (const k of ['edu', 'health', 'housing', 'tech']) if (fx[k]) c[k] = clamp(c[k] + fx[k] * scale, 0, 130);
  if (fx.infra) for (const [k, v] of Object.entries(fx.infra)) c.infra[k] = clamp(c.infra[k] + v * scale, 1, 120);
  if (fx.infraAll) for (const k of Object.keys(INFRA)) c.infra[k] = clamp(c.infra[k] + fx.infraAll, 1, 120);
  if (fx.jobs) c.jobs = clamp(c.jobs + (c.wf * fx.jobs) / 100, c.wf * 0.3, c.wf * 0.998);
  if (fx.lives) c.pop *= 1 - fx.lives / 1000;
  if (fx.energyPrice) addMod(c, 'enPrice', fx.energyPrice[0], fx.energyPrice[1], src);
  if (fx.en) for (const [k, v] of Object.entries(fx.en)) addCapacity(c, k, v);
  if (fx.science && c.id === W.player && W.research) W.research.bank = Math.max(-20, W.research.bank + fx.science);
  if (fx.def) c.mil.def = clamp(c.mil.def + fx.def * scale);
  if (fx.intel) c.mil.intel = clamp(c.mil.intel + fx.intel * scale);
  if (fx.ready) for (const b of ['army', 'navy', 'air']) c.mil[b].t = clamp(c.mil[b].t + fx.ready, 5, 100);
  if (fx.mil) for (const [b, o] of Object.entries(fx.mil)) for (const [k, v] of Object.entries(o)) c.mil[b][k] = clamp(c.mil[b][k] + v * scale, 1, 100);
  if (fx.rel) for (const [who, v] of Object.entries(fx.rel)) for (const id of relTargets(W, c, who, ctx)) {
    if ((who === 'subj' || who === 'subj2') && Math.abs(v) >= 8) remember(W, c.id, id, src, v, 0.97); else shiftRel(W, c.id, id, v);
  }
  if (fx.later) for (const l of [].concat(fx.later)) W.queue.push({ at: W.round + l.q, p: l.p ?? 1, key: l.key, fx: l.fx, label: l.t || src, news: l.news, subj: ctx.subj, subj2: ctx.subj2, c: c.id });
}

const WHO = { allies: 'your allies', region: 'the region', rivals: 'your rivals', all: 'all countries' };
/** Returns [{cat, s: 1|-1|0, t}] with real money figures for this country. */
export function describeFx(W, c, fx, ctx = {}) {
  const out = [];
  const g = (c.gdp / 100) * (ctx.scale ?? 1);
  const add = (cat, v, t) => out.push({ cat, s: Math.sign(v), t });
  const k = ctx.scale ?? 1, SCALED = ['growth', 'infl', 'unemp', 'migr', 'death', 'trade', 'conf'];
  const mod = (cat, key, name, bad, unit = 'pt') => { const m = fx[key] && [fx[key][0] * (SCALED.includes(key) ? Math.sqrt(k) : 1), fx[key][1]]; if (m) add(cat, bad ? -m[0] : m[0], `${name} ${num(m[0], Math.abs(m[0]) < 1 ? 2 : 1, true)}${unit} for ${quarters(m[1])}`); };
  if (fx.cash) add('fin', fx.cash, `${money(fx.cash * g, true)} now`);
  if (fx.abs) add('fin', fx.abs, `${money(fx.abs, true)} now`);
  if (fx.per) add('fin', fx.per[0], `${money(fx.per[0] * g, true)} per quarter for ${quarters(fx.per[1])}`);
  if (fx.reserves) add('fin', fx.reserves, `National reserves ${money(fx.reserves * g, true)}`);
  mod('eco', 'growth', 'Growth', false);
  mod('eco', 'infl', 'Inflation', true);
  mod('eco', 'trade', 'Trade volume', false, '%');
  mod('eco', 'conf', 'Investor confidence', false);
  if (fx.private) add('eco', fx.private, `${money(fx.private * g, true)} private capital (not public money)`);
  mod('eco', 'energyPrice', 'Power price', true, '%');
  if (fx.approval) add('pop', fx.approval, `Approval ${num(fx.approval, 0, true)}`);
  mod('pop', 'appr', 'Approval', false);
  if (fx.health) add('pop', fx.health, `Health index ${num(fx.health * k, 1, true)}`);
  if (fx.housing) add('pop', fx.housing, `Housing index ${num(fx.housing * k, 1, true)}`);
  mod('pop', 'migr', 'Net migration', false, ' per 1,000');
  mod('pop', 'death', 'Mortality', true, ' per 1,000');
  if (fx.lives) add('pop', -fx.lives, 'Loss of life');
  if (fx.jobs) add('emp', fx.jobs, `${num((c.wf * fx.jobs) / 100 * 1000, 0, true)}k jobs`);
  mod('emp', 'unemp', 'Structural unemployment', true);
  if (fx.rel) for (const [who, v] of Object.entries(fx.rel)) { const n = WHO[who] || W.c[ctx[who]]?.name; if (n && v) add('dip', v, `${num(v, 0, true)} with ${n}`); }
  if (fx.stab) add('sec', fx.stab, `Stability ${num(fx.stab, 0, true)}`);
  mod('sec', 'stabil', 'Stability', false);
  if (fx.ready) add('sec', fx.ready, `Readiness ${num(fx.ready, 0, true)}`);
  if (fx.def) add('sec', fx.def, `Defence infrastructure ${num(fx.def * k, 1, true)}`);
  if (fx.intel) add('sec', fx.intel, `Intelligence ${num(fx.intel * k, 1, true)}`);
  if (fx.mil) add('sec', 1, 'Better equipment and training');
  if (fx.edu) add('dev', fx.edu, `Education ${num(fx.edu * k, 1, true)}`);
  if (fx.tech) add('dev', fx.tech, `Technology ${num(fx.tech * k, 1, true)}`);
  if (fx.science) add('dev', fx.science, `Research points ${num(fx.science, 0, true)}`);
  if (fx.infra) for (const [k, v] of Object.entries(fx.infra)) add('dev', v, `${INFRA[k].name} ${num(v * (ctx.scale ?? 1), 1, true)}`);
  if (fx.infraAll) add('dev', fx.infraAll, `All infrastructure ${num(fx.infraAll, 1, true)}`);
  if (fx.en) for (const [k, v] of Object.entries(fx.en)) add('dev', v, `${SOURCES[k].name} output ${num(v, 1, true)}% of demand`);
  if (fx.later) for (const l of [].concat(fx.later)) out.push({ cat: l.cat || 'dev', s: l.s ?? -1, t: `${l.p && l.p < 1 ? `${Math.round(l.p * 100)}% risk` : 'Expected'} in ${quarters(l.q)}: ${l.t}` });
  if (fx.note) for (const [cat, s, t] of fx.note) out.push({ cat, s, t });
  return out;
}
export const netScore = (list) => sum(list, (x) => x.s);
