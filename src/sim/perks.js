/** Lasting modifiers from research, doctrine and campaign rules. Only the player's country has them, so every other state reads 0. */
import { TECHS, DOCTRINES, PERKS } from '../data/research.js';
import { RULES } from '../data/scenarios.js';
import { num } from '../core/util.js';

export const perk = (c, k) => c.perk?.[k] || 0;
/** Factor for percentage modifiers: 1.05 for +5%. */
export const perkMul = (c, k) => 1 + (c.perk?.[k] || 0) / 100;
/** Recalculates the totals; called when a campaign starts or loads and after each discovery. */
export function refreshPerks(W) {
  const c = W.c[W.player], out = {};
  const add = (p) => { for (const [k, v] of Object.entries(p || {})) out[k] = +((out[k] || 0) + v).toFixed(3); };
  for (const k of Object.keys(W.research?.done || {})) add(TECHS[k]?.perk);
  add(DOCTRINES[W.doctrine]?.perk);
  for (const k of W.scn?.rules || []) add(RULES[k]?.perk);
  c.perk = out;
}
export const envoyMax = (W) => Math.max(1, 3 + perk(W.c[W.player], 'envoys'));
/** Same shape as describeFx(): [{cat, s, t}]. */
export const describePerks = (p) => Object.entries(p || {}).map(([k, v]) => { const d = PERKS[k]; return { cat: d.cat, s: Math.sign(v) * d.good, t: `${d.name} ${num(v, d.d, true)}${d.unit}` }; });
