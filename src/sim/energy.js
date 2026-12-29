/** National power systems: demand, dispatch, storage, cross-border trade, prices and shortages. */
import { clamp, approach, sum } from '../core/util.js';
import { neighboursOf, dist, DEF } from '../core/geo.js';
import { relation, sanctions, warBetween } from './relations.js';
import { modSum, gdppc } from './economy.js';
import { perk, perkMul } from './perks.js';

/** cf = normal capacity factor, max = highest possible, cost = $/MWh. */
export const SOURCES = {
  fossil: { name: 'Fossil fuels', cf: 0.55, max: 0.78, cost: 68 },
  nuclear: { name: 'Nuclear', cf: 0.85, max: 0.85, cost: 62 },
  hydro: { name: 'Hydro', cf: 0.42, max: 0.42, cost: 38 },
  wind: { name: 'Wind', cf: 0.31, max: 0.31, cost: 50 },
  solar: { name: 'Solar', cf: 0.17, max: 0.17, cost: 44 },
  fusion: { name: 'Fusion', cf: 0.88, max: 0.88, cost: 48 },
  battery: { name: 'Battery storage', cf: 0, max: 0, cost: 0 },
};
const GEN = ['nuclear', 'hydro', 'wind', 'solar', 'fusion'];
const HOURS = 8.76;
/** Installed capacity; saves from before fusion simply have none. */
const capOf = (c, k) => c.en.cap[k] || 0;
/** Research raises what a wind or solar farm yields. */
const better = (c, k) => (k === 'wind' || k === 'solar' ? perkMul(c, 'green') : 1);
/** Add capacity worth `share`% of national demand (GW, or GWh for storage). */
export function addCapacity(c, kind, share) {
  if (kind === 'battery') c.en.stor = Math.max(0, c.en.stor + batterySize(c, share));
  else c.en.cap[kind] = Math.max(0, capOf(c, kind) + capacityFor(c, kind, share));
}
export const capacityFor = (c, kind, share) => (c.en.demand * share) / 100 / (SOURCES[kind].cf * HOURS * better(c, kind));
/** Storage share means % of average daily demand. */
export const batterySize = (c, share) => ((c.en.demand * 1000) / 365) * (share / 100);
export const contracts = (W, id) => W.treaties.filter((t) => t.type === 'energy' && (t.a === id || t.b === id));
export const maxOutput = (c) => sum(['fossil', ...GEN], (k) => capOf(c, k) * SOURCES[k].max * HOURS * better(c, k));
/** Spare energy (TWh a year) a country could sell on contract. */
export const exportable = (c) => Math.max(0, maxOutput(c) * 0.97 - c.en.demand - c.en.exp);
/** Grid links need a border or a short sea crossing. */
export const canLink = (a, b) => neighboursOf(a).includes(b) || dist(a, b) < 900;

export function stepEnergy(W, c) {
  const e = c.en, b = c.base;
  const priceEffect = b.enPrice ? clamp((e.price / b.enPrice - 1) * 0.02, -0.01, 0.02) : 0;
  e.demand *= 1 + ((c.growth * 0.55 + (c.popGrowth || 0) * 0.3) / 400) - priceEffect / 4;
  const list = contracts(W, c.id);
  e.exp = sum(list, (t) => (t.a === c.id ? t.twh : 0));
  const imp = sum(list, (t) => (t.b === c.id ? t.twh : 0));
  const need = Math.max(0, e.demand + e.exp - imp);

  const out = {};
  for (const k of GEN) out[k] = capOf(c, k) * SOURCES[k].cf * HOURS * better(c, k);
  // Variable sources above about 40% of supply need storage and grid strength, or output is curtailed.
  const vre = out.wind + out.solar;
  const storDays = e.stor / ((e.demand * 1000) / 365 || 1);
  const limit = need * (0.4 + storDays * 1.6 + (c.infra.power - b.infra.power) * 0.003 + perk(c, 'grid') / 100);
  const usable = vre > limit ? limit + (vre - limit) * 0.35 : vre;
  e.curtailed = vre - usable;
  if (vre > 0) { out.wind *= usable / vre; out.solar *= usable / vre; }
  const clean = sum(GEN, (k) => out[k]);
  const embargo = clamp(1 - modSum(c, 'fuelCut'), 0.3, 1);
  const maxFossil = e.cap.fossil * SOURCES.fossil.max * HOURS * embargo;
  out.fossil = clamp(need - clean, 0, maxFossil);
  if (clean > need) for (const k of GEN) out[k] *= need / clean;
  let gap = need - out.fossil - Math.min(clean, need);
  // Day-ahead purchases from friendly neighbours, limited by the grid and priced high.
  const sellers = neighboursOf(c.id).filter((n) => !W.c[n].owner && relation(W, c.id, n) > -35 && !sanctions(W, n, c.id) && !warBetween(W, n, c.id));
  const spare = sum(sellers, (n) => exportable(W.c[n]) * 0.4);
  e.spot = gap > 0.0001 ? Math.min(gap, spare, e.demand * (0.04 + c.infra.power * 0.0012)) : 0;
  gap = Math.max(0, gap - e.spot);
  const fuel = (c.base.fuelHome ? 0.55 + 0.45 * W.fuelIdx * 0.8 : W.fuelIdx) * perkMul(c, 'fuel');
  e.spotPrice = 120 * (0.6 + 0.4 * W.fuelIdx) * W.priceIdx;
  const prevShort = e.shortage;
  e.shortage = approach(prevShort, clamp((gap / e.demand) * 100, 0, 60), 0.6);
  if (e.shortage < 0.05) e.shortage = 0;
  e.out = out; e.imp = imp;
  const supply = sum(Object.values(out)) + imp + e.spot || 1;
  const cost = sum(Object.entries(out), ([k, v]) => v * SOURCES[k].cost * (k === 'fossil' ? fuel : 1)) + sum(list, (t) => (t.b === c.id ? t.twh * t.price : 0)) + e.spot * e.spotPrice;
  const margin = (maxOutput(c) + imp - e.demand - e.exp) / e.demand;
  e.margin = margin * 100;
  const scarcity = 1 + clamp(0.06 - margin, 0, 0.4) * 1.6 + e.shortage * 0.02;
  const target = (cost / supply + 22 + (e.stor > 0 ? storDays * 6 : 0)) * scarcity * (1 + modSum(c, 'enPrice') / 100);
  e.price = e.price ? approach(e.price, target, 0.35) : target;
  e.clean = (sum(GEN, (k) => out[k]) / (sum(Object.values(out)) || 1)) * 100;
}

/** Private utilities in AI countries keep supply ahead of demand, tilting towards cheap clean power. */
export function aiEnergy(W, c) {
  const e = c.en;
  const target = c.goal === 'energy' ? 10 : 6;
  if (e.margin < target) {
    const y = W.startYear + W.round / 4;
    const green = clamp((y - 2008) / 30, 0.1, 0.85);
    const grow = clamp(target - e.margin, 0.2, 1.5);
    addCapacity(c, 'solar', grow * green * 0.55);
    addCapacity(c, 'wind', grow * green * 0.45);
    addCapacity(c, 'fossil', grow * (1.1 - green));
    if (e.curtailed > e.demand * 0.02) addCapacity(c, 'battery', 1.5);
  }
}
export function demandGuess(gdpPerCapita, region) {
  const f = { EAS: 1.9, ME: 1.8, EE: 1.5, NA: 1.15, OC: 1.1, CS: 1.6, SEA: 1.3, SAF: 1.4 }[region] || 1;
  return 0.45 * (gdpPerCapita / 1000) ** 0.72 * f; // MWh per person
}
export const enIndependence = (c) => clamp(100 - ((c.en.imp + c.en.spot) / c.en.demand) * 100 - c.en.shortage);
export { gdppc, DEF };
