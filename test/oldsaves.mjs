/** Loads campaigns saved by the first published version, checks them and plays on. */
import fs from 'node:fs';
import { decode, encode, strip } from '../src/core/save.js';
import { nextRound } from '../src/sim/turn.js';
import { setResearch, stateOf, TECHS } from '../src/sim/research.js';
import { checkAchievements } from '../src/core/profile.js';
const dir = new URL('./saves/', import.meta.url); let bad = 0;
const fail = (t) => { bad++; console.log(`FAILED ${t}`); };
console.error = (...a) => fail(a.join(' '));
for (const f of fs.readdirSync(dir)) {
  const W = await decode(fs.readFileSync(new URL(f, dir), 'utf8')), c = W.c[W.player], before = [W.round, c.gdp, c.treasury, W.treaties.length];
  if (!W.research || !c.perk) fail(`${f}: new fields are missing`);
  for (let i = 0; i < 16 && !W.over; i++) {
    if (!W.research.cur) setResearch(W, Object.keys(TECHS).find((k) => stateOf(W, k) === 'open'));
    const r = nextRound(W); if (!Number.isFinite(r.closing + r.after.gdp + r.after.price)) fail(`${f}: broken numbers in round ${W.round}`);
  }
  checkAchievements(W);
  const again = await decode(await encode(W)); if (strip(again) !== strip(W)) fail(`${f}: saving changes the game`);
  console.log(`${f}: loaded in round ${before[0]}, played to round ${W.round}, ${Object.keys(W.research.done).length} discoveries`);
}
console.log(bad ? 'FAILED' : 'Old saves work.'); process.exit(bad ? 1 : 0);
