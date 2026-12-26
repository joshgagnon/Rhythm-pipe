import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, STEP, surfaceAt, lipS } from '../src/sim.js';
import { DEFAULTS, SNOW } from '../src/config.js';
import { play, hold } from './bots.js';

const airborne = (speed = 8) => {
  const sim = new Sim({ ...DEFAULTS });
  sim.s = lipS(sim.c);
  sim.v = speed;
  sim.launch('good');
  return sim;
};
const run = (sim, input, until) => {
  while (!until(sim)) sim.step(typeof input === 'function' ? input(sim) : input);
  return sim.drainEvents();
};

test('the lip is at the top of a vertical wall', () => {
  const [x, y] = surfaceAt(DEFAULTS, lipS(DEFAULTS));
  assert.ok(Math.abs(x - 6) < 1e-9 && Math.abs(y - 4) < 1e-9);
});

test('holding one direction never gets you out of the pipe', () => {
  const sim = hold(1, 30);
  assert.equal(sim.landed + sim.bails, 0);
  assert.ok(!sim.drainEvents().some((e) => e.type === 'launch'));
});

test('a run starts from nothing and needs a few pushes', () => {
  assert.equal(new Sim({ ...DEFAULTS }).energy, 0);
  assert.equal(hold(0, 3).s, 0);
  const { log } = play();
  const before = log.slice(0, log.findIndex((e) => e.type === 'launch'));
  assert.ok(before.filter((e) => e.type === 'turn').length >= 2);
});

test('jumps float at the top and fall faster than they rise', () => {
  const sim = airborne(12);
  let rise = 0, fall = 0, top = 0;
  const heights = [];
  run(sim, { dir: 0, grab: null }, (s) => {
    s.vy > 0 ? rise++ : fall++;
    heights.push(s.h);
    top = Math.max(top, s.h);
    return s.mode !== 'air';
  });
  assert.ok(fall < rise * 0.9);
  assert.ok(heights.filter((h) => h > top * 0.8).length > heights.length * 0.4);
  assert.ok(Math.abs(sim.t - sim.airTime) < 0.05, 'flight time is predicted');
  assert.ok(Math.abs(sim.v) <= 12, 'falling harder adds no speed');
});

test('pumping in rhythm reaches the air within six seconds', () => {
  const { log } = play();
  assert.ok(log.find((e) => e.type === 'launch').t < 6);
  assert.ok(log.some((e) => e.type === 'pump' && e.quality === 'perfect'));
});

test('better timing jumps higher', () => {
  const avg = (error) => [1, 22, 333, 4444].reduce((n, seed) => n + play({ error, seed }).sim.bestHeight, 0) / 4;
  assert.ok(avg(0.02) > avg(0.35));
});

test('a run always finishes with finite numbers', () => {
  for (let seed = 1; seed < 20; seed++) {
    const { sim } = play({ error: 0.4, seed });
    assert.equal(sim.mode, 'done');
    assert.ok(Number.isFinite(sim.score) && Number.isFinite(sim.s));
  }
});

test('how you leave the lip depends on when you let go', () => {
  const release = (early) => {
    const sim = new Sim({ ...DEFAULTS });
    sim.v = 20;
    sim.dir = 1;
    return run(sim, () => {
      const next = sim.predict();
      return { dir: next?.lip && next.t <= early ? 0 : sim.dir, grab: null };
    }, () => sim.mode === 'air').find((e) => e.type === 'launch').quality;
  };
  assert.equal(release(0.03), 'perfect');
  assert.equal(release(0.11), 'good');
  assert.equal(release(0.4), 'early');
});

test('the verdict shown on letting go matches the jump you get', () => {
  let checked = 0;
  for (const error of [0, 0.15, 0.3]) for (let seed = 1; seed < 6; seed++) {
    let last = null;
    for (const e of play({ error, seed }).log) {
      if (e.type === 'act') last = e;
      if (e.type === 'pump' && e.cued) assert.equal(last.quality, e.quality);
      if (e.type !== 'launch' || !last?.jump) continue;
      assert.equal(last.quality, e.quality);
      checked++;
    }
  }
  assert.ok(checked > 100);
});

test('letting go so early that you miss the lip still gets a verdict', () => {
  let missed = 0;
  // Around the speed that only just reaches the lip, letting go early falls short.
  for (let v = 10; v < 20; v += 0.1) {
    const sim = new Sim({ ...DEFAULTS });
    sim.v = v;
    let sure = false, released = false;
    const events = run(sim, (s) => {
      const next = s.predict();
      if (!released && next && next.t < 0.4) { released = true; sure = next.lip; }
      return { dir: released ? 0 : 1, grab: null };
    }, (s) => s.apexT > 0 || s.mode !== 'ride');
    if (!sure || sim.mode !== 'ride') continue;
    missed++;
    const act = events.find((e) => e.type === 'act');
    assert.ok(act?.jump && act.quality === 'early', `at ${v.toFixed(1)}`);
  }
  assert.ok(missed > 0);
});

test('every wall gets exactly one verdict', () => {
  const sim = new Sim({ ...DEFAULTS });
  const events = [];
  // Rock with a fixed, sloppy rhythm: some switches early, some late, some missed.
  for (let i = 0; i < 1200; i++) {
    sim.step({ dir: Math.floor(i / 100) % 2 ? -1 : 1, grab: null });
    events.push(...sim.drainEvents().map((e) => ({ ...e, i })));
  }
  const acts = events.filter((e) => e.type === 'act');
  assert.ok(acts.length > 3);
  for (let k = 1; k < acts.length; k++) assert.ok(acts[k].i - acts[k - 1].i > 20, 'no double verdicts');
});

test('holding on at the lip drops you back in', () => {
  const sim = new Sim({ ...DEFAULTS });
  sim.v = 20;
  const events = run(sim, { dir: 1, grab: null }, () => sim.v < 0 && sim.mode === 'ride');
  assert.ok(events.some((e) => e.type === 'liptap'));
});

test('spinning into the landing bails, letting go in time does not', () => {
  const never = airborne();
  run(never, { dir: 1, grab: null }, (s) => s.mode !== 'air');
  const eased = airborne();
  const events = run(eased, (s) => ({ dir: s.airT < 0.35 ? 1 : 0, grab: null }), (s) => s.mode !== 'air');
  assert.equal(events.at(-2).type === 'land' || events.some((e) => e.type === 'land'), true);
  assert.equal(eased.mode, 'ride');
  // A held spin lands wherever it lands; across launch speeds some must bail.
  let bails = 0;
  for (let v = 5; v < 12; v += 0.25) {
    const sim = airborne(v);
    run(sim, { dir: 1, grab: null }, (s) => s.mode !== 'air');
    bails += sim.mode === 'bail';
  }
  assert.ok(bails > 5);
});

test('grabs name the trick, and holding one into the snow is sketchy', () => {
  const good = run(airborne(), (s) => ({ dir: 0, grab: s.airT < 0.6 ? 'method' : null }), (s) => s.mode !== 'air');
  assert.equal(good.find((e) => e.type === 'land').name, 'Method');
  assert.equal(good.find((e) => e.type === 'land').quality, 'clean');
  const held = run(airborne(), { dir: 0, grab: 'indy' }, (s) => s.mode !== 'air');
  assert.equal(held.find((e) => e.type === 'land').quality, 'sketchy');
});

test('harder snow has a smaller perfect window', () => {
  const size = ['powder', 'groomed', 'choppy', 'ice'].map((k) => SNOW[k].window);
  assert.deepEqual(size, [...size].sort((a, b) => b - a));
  const seen = new Set();
  for (let seed = 1; seed < 9; seed++) {
    const sim = new Sim({ ...DEFAULTS });
    sim.reset(seed * 7919);
    assert.equal(sim.snowAt(0), SNOW.groomed);
    for (let z = 0; z < DEFAULTS.runLength; z += 10) seen.add(sim.snowAt(z).name);
  }
  assert.equal(seen.size, 4);
});

test('letting go just after touching the lip can still be perfect', () => {
  const late = (wait) => {
    const sim = new Sim({ ...DEFAULTS });
    sim.v = 20;
    let at = 0;
    return run(sim, (s) => {
      if (s.mode === 'stall') at++;
      return { dir: at > wait ? 0 : 1, grab: null };
    }, (s) => s.mode === 'air').find((e) => e.type === 'launch').quality;
  };
  assert.deepEqual([late(2), late(6), late(11)], ['perfect', 'good', 'late']);
});

test('letting go on time leaves the snow that very step', () => {
  for (const early of [0.02, 0.1]) {
    const sim = new Sim({ ...DEFAULTS });
    sim.v = 20;
    run(sim, { dir: 1, grab: null }, (s) => s.predict()?.lip && s.predict().t <= early);
    const y = Math.abs(sim.s) - lipS(sim.c), { speed } = sim.predict();
    sim.step({ dir: 0, grab: null });
    assert.equal(sim.mode, 'air');
    assert.ok(sim.h > y && sim.h < y + 0.4, 'no jump in position');
    // A little less than holding on would give, as letting go also stops the push.
    const share = sim.launchV / speed / (early < 0.05 ? DEFAULTS.popPerfectMul : DEFAULTS.popGoodMul);
    assert.ok(share <= 1 && share > 0.85, `kept ${share}`);
  }
});

test('holding on at the lip never freezes or snaps the rider', () => {
  const sim = new Sim({ ...DEFAULTS });
  sim.v = 20;
  run(sim, { dir: 1, grab: null }, (s) => s.mode === 'stall');
  const heights = [];
  run(sim, { dir: 1, grab: null }, (s) => { heights.push(s.h); return s.mode !== 'stall'; });
  assert.ok(Math.max(...heights) > 0.1);
  for (let i = 1; i < heights.length; i++) assert.ok(Math.abs(heights[i] - heights[i - 1]) < 0.15);
  assert.ok(heights.at(-1) < 0.1);
});

test('stars need height, and are only kept by landing', () => {
  const low = airborne(6);
  run(low, { dir: 0, grab: null }, (s) => s.mode !== 'air');
  assert.equal(low.stars.length, 0);
  const high = airborne(14);
  const events = run(high, { dir: 0, grab: null }, (s) => s.mode !== 'air');
  assert.ok(events.filter((e) => e.type === 'star').length >= 2);
  assert.equal(high.starsBanked, events.filter((e) => e.type === 'star').length);
  assert.ok(high.stars.some((x) => !x.got), 'one stays out of reach');
  const fall = airborne(14);
  run(fall, (s) => ({ dir: s.airTime - s.airT < 0.35 && s.airTime - s.airT > 0.12 ? 1 : 0, grab: null }), (s) => s.mode !== 'air');
  if (fall.mode === 'bail') assert.equal(fall.starsBanked + fall.score, 0);
});

test('step is fixed', () => assert.equal(STEP, 1 / 120));
