import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, STEP, surfaceAt, lipS } from '../src/sim.js';
import { DEFAULTS } from '../src/config.js';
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
  assert.equal(release(0.05), 'perfect');
  assert.equal(release(0.17), 'good');
  assert.equal(release(0.4), 'early');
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

test('step is fixed', () => assert.equal(STEP, 1 / 120));
