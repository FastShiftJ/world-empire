/** Research: points per quarter, discoveries at home and abroad, and what they change. */
import { TECHS, FIELDS, LEVEL_COST } from '../data/research.js';
import { clamp, chance, pick, pickWeighted, sum } from '../core/util.js';
import { applyFx, describeFx } from './effects.js';
import { perkMul, refreshPerks, describePerks } from './perks.js';
import { alive, treatiesOf, shiftRel, touchDiplomacy } from './relations.js';
import { PROJECTS } from '../data/projects.js';

export const blankResearch = () => ({ cur: null, done: {}, pts: {}, bank: 0, known: {} });
const R = (W) => (W.research ||= blankResearch());
export const has = (W, k) => !!R(W).done[k];
const chosen = (W, f) => Object.keys(TECHS).filter((k) => TECHS[k].f === f && R(W).done[k]);
/** Someone abroad already has it: papers, patents and defectors make it cheaper. */
export const knownBy = (W, k) => R(W).known[k];
export const costOf = (W, k) => Math.round(LEVEL_COST[TECHS[k].l] * (knownBy(W, k) ? 0.75 : 1));
/** done | open | locked | closed (the other direction was chosen) */
export function stateOf(W, k) {
  const t = TECHS[k];
  if (has(W, k)) return 'done';
  if (t.alt && has(W, t.alt)) return 'closed';
  return t.l === 1 || chosen(W, t.f).some((x) => TECHS[x].l === t.l - 1) ? 'open' : 'locked';
}
/** Points per quarter with every reason, so the screen can explain the total. */
export function pointsView(W) {
  const c = W.c[W.player], b = c.base;
  const rows = [['Universities and laboratories', 10]];
  const funded = clamp((c.bud.research / Math.max(0.05, b.bud.research)) ** 0.6, 0.25, 2.2);
  rows.push(['Research budget', 10 * (funded - 1)]);
  rows.push(['Education and skills', clamp((c.edu - 55) * 0.05, -2, 2)]);
  rows.push(['Technology', clamp((c.tech - 55) * 0.04, -1.6, 1.8)]);
  const mates = treatiesOf(W, c.id).filter((t) => t.type === 'science').map((t) => W.c[t.a === c.id ? t.b : t.a]);
  rows.push(['Research partnerships', sum(mates.map((m) => clamp(m.tech / 90, 0.3, 1.1)).sort((x, y) => y - x).slice(0, 5))]);
  const base = Math.max(2, sum(rows, (r) => r[1]));
  if (perkMul(c, 'science') !== 1) rows.push(['Discoveries and doctrine', base * (perkMul(c, 'science') - 1)]);
  return { rows: rows.filter((r) => Math.abs(r[1]) >= 0.05), total: base * perkMul(c, 'science') };
}
export const points = (W) => pointsView(W).total;
export const roundsLeft = (W, k) => Math.max(1, Math.ceil((costOf(W, k) - (R(W).pts[k] || 0) - R(W).bank - 1e-9) / points(W)));
export function describeTech(W, k) {
  const t = TECHS[k];
  return [...describePerks(t.perk), ...(t.fx ? describeFx(W, W.c[W.player], t.fx) : []), ...(t.opens || []).map((p) => ({ cat: 'dev', s: 1, t: `New project: ${PROJECTS[p].name}` }))];
}
export function setResearch(W, k) {
  if (!TECHS[k] || stateOf(W, k) !== 'open') return { ok: false, msg: 'This is not available yet.' };
  R(W).cur = k;
  const n = roundsLeft(W, k);
  return { ok: true, msg: `Researchers start on ${TECHS[k].name}. Ready in about ${n} quarter${n > 1 ? 's' : ''}.` };
}

/** One quarter of work. Without a project, up to a year of points is kept in reserve. */
export function stepResearch(W, news) {
  const r = R(W), p = points(W);
  foreignDiscovery(W, r, news);
  if (!r.cur || stateOf(W, r.cur) !== 'open') { r.cur = null; r.bank = Math.min(r.bank + p, p * 4); return null; }
  const k = r.cur;
  r.pts[k] = Math.max(0, (r.pts[k] || 0) + p + r.bank); r.bank = 0;
  if (r.pts[k] < costOf(W, k) - 1e-9) return null;
  const spare = r.pts[k] - costOf(W, k);
  delete r.pts[k];
  r.done[k] = W.round; r.cur = null; r.bank = Math.min(spare, p);
  const t = TECHS[k], c = W.c[W.player], first = !r.known[k];
  if (t.fx) applyFx(W, c, t.fx, { label: t.name });
  refreshPerks(W); touchDiplomacy(W);
  W.stats.techs = (W.stats.techs || 0) + 1;
  if (first) {
    r.known[k] = { id: W.player, r: W.round };
    W.stats.firsts = (W.stats.firsts || 0) + 1;
    c.approval = clamp(c.approval + 1);
    for (const x of alive(W)) if (x !== c.id) shiftRel(W, c.id, x, 0.6);
    news('tech', `World first: ${c.name} masters ${t.name}`, 'Laboratories everywhere study the result.', [c.id]);
  }
  W.alerts.push({ lvl: 'good', t: `Research complete: ${t.name}`, d: first ? 'You are the first country in the world. Choose the next project.' : 'Choose the next project.', go: 'research' });
  return { k, first };
}
const DUE = [0, 1, 9, 22, 40]; // rounds before the world is ready for a level
function foreignDiscovery(W, r, news) {
  if (!chance(W, 0.17)) return;
  const open = Object.keys(TECHS).filter((k) => !r.known[k] && W.round > DUE[TECHS[k].l] && (TECHS[k].l === 1 || Object.keys(TECHS).some((x) => TECHS[x].f === TECHS[k].f && TECHS[x].l === TECHS[k].l - 1 && r.known[x])));
  if (!open.length) return;
  const k = pick(W, open);
  const id = pickWeighted(W, alive(W).filter((x) => x !== W.player && W.c[x].tech > 55), (x) => W.c[x].gdp ** 0.4 * (W.c[x].tech - 50));
  if (!id) return;
  r.known[k] = { id, r: W.round };
  news('tech', `${W.c[id].name} masters ${TECHS[k].name}`, 'The knowledge spreads: this research now costs you 25% less.', [id]);
}
export { TECHS, FIELDS };
