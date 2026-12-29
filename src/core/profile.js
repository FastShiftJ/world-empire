/** What a player keeps across campaigns: achievements, scenario medals and weekly results. Lives only in this browser. */
import { ACHIEVEMENTS, REWARDS } from '../data/achievements.js';
import { readStore, writeStore } from './save.js';

const EMPTY = () => ({ ach: {}, scn: {}, weeks: {} });
let p = null;
export function profile() { if (!p) { const s = readStore('profile', {}); p = { ...EMPTY(), ...(s && typeof s === 'object' ? s : {}) }; } return p; }
export const forgetProfile = () => { p = null; };
const keep = () => writeStore('profile', JSON.stringify(profile()));

export const achCount = () => Object.keys(profile().ach).filter((k) => ACHIEVEMENTS[k]).length;
export const unlocked = (kind, key) => { const r = REWARDS.find((x) => x.kind === kind && x.key === key); return !r || achCount() >= r.need; };
export const nextReward = () => REWARDS.find((r) => r.need > achCount());

/** Value and progress of one achievement in the running campaign (or outside of one). */
export function achState(k, W) {
  const a = ACHIEVEMENTS[k], got = profile().ach[k];
  let v = 0;
  try { v = W || a.g === 'trials' ? a.v(W, W?.c[W.player], profile()) : 0; } catch { v = 0; }
  return { got, v: Math.max(0, Math.min(v, a.goal)), goal: a.goal };
}
/** Grants everything that has just been reached. Returns the new keys and the rewards they opened. */
export function checkAchievements(W) {
  const before = achCount(), fresh = [];
  for (const k of Object.keys(ACHIEVEMENTS)) if (!profile().ach[k]) { const s = achState(k, W); if (s.v >= s.goal) { profile().ach[k] = { t: Date.now(), c: W?.c[W.player].name || '' }; fresh.push(k); } }
  if (fresh.length) keep();
  return { fresh, rewards: REWARDS.filter((r) => r.need > before && r.need <= achCount()) };
}
/** Stores a finished scenario or challenge; only the best result counts. */
export function recordTrial(W) {
  const s = W.scn, box = profile()[s.kind === 'weekly' ? 'weeks' : 'scn'], old = box[s.key];
  if (s.end.lost) return { best: false, old };
  const best = !old || s.end.score > old.score;
  box[s.key] = { stars: Math.max(s.end.stars, old?.stars || 0), score: Math.max(s.end.score, old?.score || 0), t: Date.now(), n: (old?.n || 0) + 1 };
  keep();
  return { best, old };
}
export const starsTotal = () => Object.values(profile().scn).reduce((s, x) => s + x.stars, 0);
