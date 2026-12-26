// Prints how a run goes for players of different skill: node tools/tune.js
import { play } from '../test/bots.js';
for (const error of [0, 0.04, 0.08, 0.16, 0.3]) {
  const { sim, log } = play({ error });
  const acts = log.filter((e) => e.type === 'act'), share = (q) => `${q} ${Math.round((100 * acts.filter((e) => e.quality === q).length) / acts.length)}%`;
  const lands = log.filter((e) => e.type === 'land');
  console.log(
    `error ±${error}s  first air ${log.find((e) => e.type === 'launch')?.t.toFixed(1)}s  ` +
    `airs ${lands.length}  bails ${sim.bails}  top ${sim.bestHeight.toFixed(1)}m  score ${sim.score}  stars ${sim.starsBanked}, first on jump ${log.filter((e) => e.type === 'land').findIndex((e) => e.stars) + 1 || 'none'}\n  ${['perfect', 'good', 'early', 'late', 'missed'].map(share).join(', ')}\n  ` +
    lands.map((l) => `${l.name} ${l.height.toFixed(1)}m`).join(', '));
}
