// Scripted players for tests and tuning. `error` is timing sloppiness in seconds.
import { Sim, STEP } from '../src/sim.js';
import { DEFAULTS } from '../src/config.js';

function rng(seed) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
}

export function play({ error = 0, spin = true, config = {}, seed = 7, each, pick, levels, start = 0, stages = 1 } = {}) {
  // No upgrades unless there is someone to pick them: pick(choices, sim) returns one.
  const sim = new Sim({ ...DEFAULTS, ...(pick ? {} : { xpFirst: Infinity }), ...config });
  sim.reset(seed, start);
  if (levels) { sim.levels = { ...levels }; sim.refresh(); }
  const rand = rng(seed);
  const log = [];
  let dir = 1, offset = 0, mode = '', acted = false, apex = sim.apexT;
  while (sim.t < 300 * stages) {
    if (sim.mode === 'done') {
      if (sim.stage + 1 >= stages) break;
      const events = sim.drainEvents();
      each?.(sim, events);
      for (const e of events) log.push({ t: sim.t, ...e });
      sim.next();
      dir = 1; offset = 0; mode = ''; acted = false; apex = sim.apexT;
    }
    if (sim.mode === 'ride') {
      if (mode && mode !== 'ride') { dir = -sim.side; offset = rand() * error; }
      const next = sim.predict(), { lead } = sim.c;
      if (sim.apexT !== apex) {
        if (acted) offset = rand() * error;
        acted = false;
        apex = sim.apexT;
      }
      // Late by `offset` seconds, or early if it is negative.
      if (next && next.t - lead <= -offset + STEP) {
        dir = next.lip ? 0 : -Math.sign(sim.v);
        acted = true;
      } else if (!next && sim.t - sim.apexT >= offset - lead && sim.t - sim.apexT < 1 && dir !== sim.apexDir) {
        dir = sim.apexDir;
        offset = rand() * error;
      }
    } else if (sim.mode === 'stall') {
      if (sim.c.popLate - sim.timer >= offset - sim.c.lead) dir = 0;
    } else if (sim.mode === 'air') {
      const left = sim.airTime - sim.airT;
      dir = spin && left > 0.42 ? -sim.side : 0;
    }
    while (sim.choices) sim.choose(pick(sim.choices, sim));
    mode = sim.mode;
    const events = sim.drainEvents();
    each?.(sim, events);
    for (const e of events) log.push({ t: sim.t, ...e });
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
