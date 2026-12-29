/**
 * Achievements. v(W, c, x) returns the current value, `goal` the value that unlocks it; x = profile from core/profile.js.
 * Entries without v are granted from elsewhere (scenarios and the weekly challenge).
 */
import { debtPct } from '../core/ledger.js';
import { alliesOf, treatiesOf } from '../sim/relations.js';
import { TECHS } from './research.js';

const done = (W) => Object.keys(W.research?.done || {});
export const GROUPS = { office: 'In office', economy: 'Economy', world: 'World politics', future: 'Research and energy', trials: 'Scenarios and challenges' };
export const ACHIEVEMENTS = {
  first: { g: 'office', name: 'First day at work', text: 'Finish your first quarter.', goal: 1, v: (W) => W.round - 1 },
  decade: { g: 'office', name: 'A decade in power', text: 'Govern for ten years in one campaign.', goal: 40, v: (W) => W.round - 1 },
  era: { g: 'office', name: 'An era', text: 'Govern for twenty-five years in one campaign.', goal: 100, v: (W) => W.round - 1 },
  decider: { g: 'office', name: 'Decisive', text: 'Take 50 decisions in one campaign.', goal: 50, v: (W) => W.stats.decisions },
  beloved: { g: 'office', name: 'Loved by the people', text: 'Reach 75% approval.', goal: 75, v: (W, c) => Math.floor(c.approval) },
  reelected: { g: 'office', name: 'Three times elected', text: 'Win three elections in one campaign.', goal: 3, v: (W) => W.stats.electionsWon || 0 },
  comeback: { g: 'office', name: 'The comeback', text: 'Lose office, carry on and reach 60% approval.', goal: 60, v: (W, c) => ((W.stats.terms || 1) > 1 ? Math.floor(c.approval) : 0) },
  hardliner: { g: 'office', name: 'Steel nerves', text: 'Survive ten years at the “Crisis era” level.', goal: 40, v: (W) => (W.difficulty === 'brutal' ? W.round - 1 : 0) },

  ambition: { g: 'economy', name: 'A promise kept', text: 'Fulfil a national ambition.', goal: 1, v: (W) => W.objectives.filter((o) => o.done && !o.hold).length },
  golden: { g: 'economy', name: 'Golden age', text: 'Fulfil every national ambition of a campaign.', goal: 1, v: (W) => (W.triumph ? 1 : 0) },
  surplus: { g: 'economy', name: 'Black figures', text: 'Close eight quarters in a row without a deficit.', goal: 8, v: (W) => W.stats.surplus || 0 },
  boom: { g: 'economy', name: 'Boom', text: 'Reach 8% growth.', goal: 8, v: (W, c) => Math.floor(c.growth * 10) / 10 },
  debtfree: { g: 'economy', name: 'Debt slayer', text: 'Halve the debt ratio you inherited. It must have been at least 50% of GDP.', goal: 50, v: (W, c) => (c.base.debt >= 50 ? Math.max(0, Math.floor((1 - debtPct(W, c) / c.base.debt) * 100)) : 0) },
  builder: { g: 'economy', name: 'Master builder', text: 'Open 25 projects in one campaign.', goal: 25, v: (W) => W.stats.opened || 0 },

  friends: { g: 'world', name: 'Well connected', text: 'Hold ten agreements at the same time.', goal: 10, v: (W, c) => treatiesOf(W, c.id).filter((t) => t.type !== 'sanction').length },
  peace: { g: 'world', name: 'Peacemaker', text: 'Live ten years without war while having at least three allies.', goal: 40, v: (W, c) => (alliesOf(W, c.id).length >= 3 ? W.stats.peace || 0 : 0) },
  shield: { g: 'world', name: 'Not one step back', text: 'Win a war in which you were attacked.', goal: 1, v: (W) => W.stats.defended || 0 },
  climber: { g: 'world', name: 'From the back row', text: 'Climb 25 places in the World Power Index.', goal: 25, v: (W) => (W.hist.length ? W.hist[0].rank - W.hist[W.hist.length - 1].rank : 0) },
  number1: { g: 'world', name: 'World power', text: 'Reach rank 1 in the World Power Index. You must not have started there.', goal: 1, v: (W) => (W.hist.length > 1 && W.hist[0].rank > 1 && W.hist[W.hist.length - 1].rank === 1 ? 1 : 0) },

  tech5: { g: 'future', name: 'Thirst for knowledge', text: 'Complete five research projects in one campaign.', goal: 5, v: (W) => done(W).length },
  tech15: { g: 'future', name: 'Research nation', text: 'Complete fifteen research projects in one campaign.', goal: 15, v: (W) => done(W).length },
  pioneer: { g: 'future', name: 'Pioneer', text: 'Be the first country in the world to make a discovery.', goal: 1, v: (W) => W.stats.firsts || 0 },
  summit: { g: 'future', name: 'Top of the tree', text: 'Complete a research project of the highest level.', goal: 1, v: (W) => done(W).filter((k) => TECHS[k]?.l === 4).length },
  green: { g: 'future', name: 'Clean power', text: 'Generate 90% of your power without fossil fuels. You must have started below 60%.', goal: 90, v: (W, c) => (W.hist[0] && cleanAt(W) < 60 ? Math.floor(c.en.clean) : 0) },
  star: { g: 'future', name: 'A star on earth', text: 'Put a fusion power plant into operation.', goal: 1, v: (W, c) => ((c.en.cap.fusion || 0) > 0 ? 1 : 0) },

  scenario: { g: 'trials', name: 'Tested', text: 'Finish a scenario with at least one star.', goal: 1, v: (W, c, x) => Object.values(x.scn).filter((s) => s.stars > 0).length },
  threestar: { g: 'trials', name: 'Flawless', text: 'Earn three stars in a scenario.', goal: 1, v: (W, c, x) => Object.values(x.scn).filter((s) => s.stars > 2).length },
  allstars: { g: 'trials', name: 'Master of all trades', text: 'Earn 18 stars across the scenarios.', goal: 18, v: (W, c, x) => Object.values(x.scn).reduce((s, r) => s + r.stars, 0) },
  weekly: { g: 'trials', name: 'Challenge accepted', text: 'Finish a weekly challenge.', goal: 1, v: (W, c, x) => Object.keys(x.weeks).length },
  regular: { g: 'trials', name: 'Regular guest', text: 'Finish the challenge in four different weeks.', goal: 4, v: (W, c, x) => Object.keys(x.weeks).length },
};
/** Share of clean power when the campaign began. */
function cleanAt(W) { const e = W.hist[0].en; const own = Object.entries(e).filter(([k]) => k !== 'imp'); const all = own.reduce((s, [, v]) => s + v, 0) || 1; return (own.reduce((s, [k, v]) => s + (k === 'fossil' ? 0 : v), 0) / all) * 100; }

/** Rewards for the number of achievements. Doctrines are described in data/research.js, map styles in ui/map.js. */
export const REWARDS = [
  { need: 3, kind: 'doctrine', key: 'science' }, { need: 5, kind: 'style', key: 'night' }, { need: 7, kind: 'doctrine', key: 'trade' }, { need: 10, kind: 'style', key: 'gold' },
  { need: 12, kind: 'doctrine', key: 'builder' }, { need: 14, kind: 'style', key: 'signal' }, { need: 17, kind: 'doctrine', key: 'fortress' },
];
