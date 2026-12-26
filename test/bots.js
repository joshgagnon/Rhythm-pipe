// Scripted players for tests and tuning. `error` is timing sloppiness in seconds.
import { Sim, STEP } from '../src/sim.js';
import { DEFAULTS } from '../src/config.js';

function rng(seed) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
}

export function play({ error = 0, spin = true, config = {}, seed = 7 } = {}) {
  const sim = new Sim({ ...DEFAULTS, ...config });
  sim.reset(seed);
  const rand = rng(seed);
  const log = [];
  let dir = 1, offset = 0, mode = '';
  while (sim.mode !== 'done' && sim.t < 300) {
    if (sim.mode === 'ride') {
      if (mode && mode !== 'ride') { dir = -sim.side; offset = rand() * error; }
      const next = sim.predict();
      if (next && next.t <= Math.max(-offset, next.lip && offset > 0.02 ? 0 : 0.02)) {
        // Before the turn: let go for a jump, or switch sides if early enough.
        if (next.lip) dir = 0;
        else if (offset < 0) dir = -Math.sign(sim.v);
      } else if (!next && sim.t - sim.apexT >= offset && sim.t - sim.apexT < 1 && dir !== sim.apexDir) {
        dir = sim.apexDir;
        offset = rand() * error;
      }
    } else if (sim.mode === 'stall') {
      if (sim.c.popLate - sim.timer >= offset) dir = 0;
    } else if (sim.mode === 'air') {
      const left = sim.airTime - sim.airT;
      dir = spin && left > 0.42 ? -sim.side : 0;
    }
    mode = sim.mode;
    for (const e of sim.drainEvents()) log.push({ t: sim.t, ...e });
    const grab = sim.mode === 'air' && sim.airT > 0.15 && sim.airTime - sim.airT > 0.35 ? 'indy' : null;
    sim.step({ dir, grab });
  }
  return { sim, log: log.concat(sim.drainEvents()) };
}

export function hold(dir, seconds) {
  const sim = new Sim({ ...DEFAULTS });
  for (let t = 0; t < seconds; t += STEP) sim.step({ dir, grab: null });
  return sim;
}
