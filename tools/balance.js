// Is every upgrade worth picking, and how often do they come? node tools/balance.js
import { play } from '../test/bots.js';
import { UPGRADES } from '../src/upgrades.js';
const seeds = [7, 99, 1234, 777, 5150, 31337], mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const report = (name, runs) => console.log(name.padEnd(24),
  `score ${Math.round(mean(runs.map((r) => r.sim.score)) / 1000)}k  top ${mean(runs.map((r) => r.sim.bestHeight)).toFixed(1)}m  ` +
  `jumps ${mean(runs.map((r) => r.sim.landed)).toFixed(0)}  time ${mean(runs.map((r) => r.sim.t)).toFixed(0)}s  stars ${mean(runs.map((r) => r.sim.starsBanked)).toFixed(0)}  ` +
  `hits ${mean(runs.map((r) => r.sim.hits)).toFixed(0)}  shots ${mean(runs.map((r) => r.sim.shots)).toFixed(0)}  picks ${mean(runs.map((r) => r.sim.level)).toFixed(1)}`);
const error = 0.05, run = (o) => seeds.map((seed) => play({ error, seed, ...o }));
console.log('Each upgrade alone, maxed from the start:');
report('none', run({}));
for (const u of UPGRADES) report(u.name, run({ levels: { ...(u.needs ? { [u.needs]: 4 } : {}), [u.id]: u.max } }));
console.log('Picking as you go:');
const want = (id) => (choices) => (choices.includes('skis') ? 'skis' : choices.includes(id) ? id : choices[0]);
for (const e of [0.02, 0.05, 0.1, 0.2]) report(`first card, error ${e}`, seeds.map((seed) => play({ error: e, seed, pick: (c) => c[0] })));
for (const u of UPGRADES) if (!u.needs) report(`goes for ${u.id}`, run({ pick: want(u.id) }));
const first = play({ error, seed: 7, pick: (c) => c[0] }).log.filter((e) => e.type === 'levelup' && e.t).map((e) => e.t.toFixed(0));
console.log(`offered at ${first.join(', ')} s`);
