// Is every upgrade worth picking, and what do runs come to? node tools/balance.js [levels|cards]
import { play } from '../test/bots.js';
import { UPGRADES } from '../src/upgrades.js';
import { WORLDS } from '../src/worlds.js';
const seeds = [7, 99, 1234, 777], mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, only = process.argv[2];
const report = (name, runs) => {
  const m = (f, digits = 0) => mean(runs.map((r) => f(r.sim, r))).toFixed(digits);
  console.log(name.padEnd(26), `score ${m((s) => s.score / 1000)}k  top ${m((s) => s.bestHeight)}m  jumps ${m((s) => s.landed)}  bails ${m((s) => s.bails)}  ` +
    `time ${m((s) => s.t)}s  in the air ${m((s, r) => (100 * r.air) / s.t)}%  stars ${m((s) => s.starsBanked)}  hits ${m((s) => s.hits)}  shots ${m((s) => s.shots)}  picks ${m((s) => s.level)}`);
};
const run = (o, list = seeds) => list.map((seed) => {
  let air = 0;
  const r = play({ error: 0.05, seed, each: (s) => { if (s.mode === 'air') air += 1 / 120; }, ...o });
  return { ...r, air };
});
const first = (c) => c[0];
if (only !== 'levels') {
  console.log('Each upgrade alone, on the first level (picked three times, or as often as it goes):');
  report('none', run({}));
  for (const u of UPGRADES) report(u.name || u.id, run({ levels: { ...u.needs, [u.id]: Math.min(3, u.max || 3) } }));
}
if (only !== 'cards') {
  console.log('Each level alone, picking as you go:');
  WORLDS.forEach((w, start) => report(w.name, run({ start, pick: first })));
  console.log('All five, by the end of each level:');
  for (const [name, error, pick] of [['first card', 0.05, first], ['sharp', 0.02, first], ['sloppy', 0.12, first], ['goes for the special', 0.05, (c) => (c.includes('special') ? 'special' : c.includes('board') ? 'board' : c[0])]]) {
    let from = { t: 0, landed: 0, level: 0, score: 0 };
    const { sim } = play({ error, seed: 99, stages: WORLDS.length, pick, each: (s, events) => {
      if (events.some((e) => e.type === 'land')) from.top = Math.max(from.top || 0, s.maxH);
      if (!events.some((e) => e.type === 'done')) return;
      console.log(`  ${name}, ${s.world.name}`.padEnd(32), `score ${Math.round(s.score / 1000)}k  top ${from.top?.toFixed(0)}m  jumps ${s.landed - from.landed}  time ${(s.t - from.t).toFixed(0)}s  picks ${s.level - from.level}`);
      from = { t: s.t, landed: s.landed, level: s.level };
    } });
    console.log(`  ${name}, ${sim.world.name}`.padEnd(32), `score ${Math.round(sim.score / 1000)}k  top ${from.top?.toFixed(0)}m  jumps ${sim.landed - from.landed}  time ${(sim.t - from.t).toFixed(0)}s  picks ${sim.level - from.level}`);
    console.log(`  ${name}: ${Math.round(sim.score / 1000)}k after ${(sim.t / 60).toFixed(1)} minutes, ${JSON.stringify(sim.levels)}`);
  }
}
