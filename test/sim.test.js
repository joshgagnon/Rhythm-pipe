import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, STEP, surfaceAt, lipS } from '../src/sim.js';
import { DEFAULTS, SNOW } from '../src/config.js';
import { WORLDS } from '../src/worlds.js';
import { LOOKS } from '../src/looks.js';
import { ICONS, buildAtlas } from '../src/sprites.js';
import { UPGRADES, offer } from '../src/upgrades.js';
import { View } from '../src/view.js';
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
      return { dir: next?.lip && next.t - DEFAULTS.lead <= early ? 0 : sim.dir, grab: null };
    }, () => sim.mode === 'air').find((e) => e.type === 'launch').quality;
  };
  assert.equal(release(0.03), 'perfect');
  assert.equal(release(0.08), 'good');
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

test('a switch is timed by letting go, not by reaching the other side', () => {
  const swing = (cross) => {
    const sim = new Sim({ ...DEFAULTS });
    let gone = 0;
    const events = run(sim, (s) => {
      const n = s.predict();
      if (!gone && n && n.t <= s.c.lead) gone = s.t;
      return { dir: !gone ? 1 : s.t - gone < cross ? 0 : -1, grab: null };
    }, (s) => s.apexT > 0 && s.t - s.apexT > 0.6);
    return events.filter((e) => e.type === 'act' || e.type === 'pump').map((e) => `${e.type} ${e.quality}`);
  };
  for (const cross of [0, 0.05, 0.12, 0.2]) assert.deepEqual(swing(cross), ['act perfect', 'pump perfect'], `${cross} s to cross`);
  assert.deepEqual(swing(1), ['act perfect'], 'but never crossing gives no push');
});

test('timing starts forgiving and tightens with height', () => {
  const sim = new Sim({ ...DEFAULTS }), first = sim.windows().perfect;
  const after = (speed) => { const s = airborne(speed); run(s, { dir: 0, grab: null }, (x) => x.mode !== 'air'); return s.windows(0).perfect; };
  assert.ok(first > after(8) && after(8) > after(16));
  assert.ok(after(30) >= DEFAULTS.leanest);
});

test('every wall gets at most one verdict', () => {
  const seen = new Set();
  let count = 0;
  for (const error of [0.1, 0.3, 0.5]) for (let seed = 1; seed < 8; seed++) {
    let last = null;
    for (const e of play({ error, seed }).log) {
      if (['turn', 'launch', 'bail'].includes(e.type)) last = null;
      if (e.type !== 'act') continue;
      // Letting go too soon for a jump can be followed by a late save at the same wall.
      assert.ok(!last || last === 'early', `${last} then ${e.quality}`);
      last = e.quality;
      seen.add(e.quality);
      count++;
    }
  }
  assert.ok(count > 200);
  assert.deepEqual([...seen].sort(), ['early', 'good', 'late', 'missed', 'perfect']);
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
    assert.equal(sim.groundAt(0), SNOW.groomed);
    for (let z = 0; z < DEFAULTS.runLength; z += 10) seen.add(sim.groundAt(z).name);
  }
  assert.equal(seen.size, 4);
});

test('perfect is as wide after the moment as before it', () => {
  const at = (off) => {
    const sim = new Sim({ ...DEFAULTS });
    sim.v = 20;
    return run(sim, (s) => {
      const left = s.mode === 'stall' ? s.timer - s.c.popLate : s.predict()?.lip ? s.predict().t : 9;
      return { dir: left - s.c.lead <= off ? 0 : 1, grab: null };
    }, (s) => s.mode === 'air').find((e) => e.type === 'act').quality;
  };
  assert.deepEqual([0.09, 0.018, 0, -0.018, -0.09, -0.16].map(at), ['good', 'perfect', 'perfect', 'perfect', 'good', 'late']);
});

test('the verdict is what the bar showed: its marker never moves back', () => {
  let checked = 0;
  for (const error of [0, 0.1, 0.3]) for (let seed = 1; seed < 5; seed++) {
    const view = new View(true, 'meter'), cam = { x: 0, y: 4, wide: 1, pitch: 0.3 };
    play({ error, seed, each: (sim, events) => {
      const shown = view.cue;
      for (const e of events) {
        view.event(e, sim);
        if (e.type !== 'act' || !shown) continue;
        assert.equal(shown.jump, e.jump);
        // The same moment, moved on by no more than the step just taken.
        assert.ok(e.off <= shown.t + 1e-6 && e.off >= shown.t - STEP * 1.5, `${shown.t} became ${e.off}`);
        assert.equal(view.verdict.t, e.off);
        checked++;
      }
      view.update(sim, STEP, cam);
    } });
  }
  assert.ok(checked > 200);
});

test('letting go on time leaves the snow that very step', () => {
  for (const early of [0.08, 0.15]) {
    const sim = new Sim({ ...DEFAULTS });
    sim.v = 20;
    run(sim, { dir: 1, grab: null }, (s) => s.predict()?.lip && s.predict().t <= early);
    const y = Math.abs(sim.s) - lipS(sim.c), { speed } = sim.predict();
    sim.step({ dir: 0, grab: null });
    assert.equal(sim.mode, 'air');
    assert.ok(sim.h > y && sim.h < y + 0.4, 'no jump in position');
    const share = sim.launchV / speed / (early < 0.1 ? DEFAULTS.popPerfectMul : DEFAULTS.popGoodMul);
    assert.ok(Math.abs(share - 1) < 0.01, `kept ${share}`);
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

test('stars are out of sight until you climb to them, and only kept by landing', () => {
  const seen = (sim) => Math.max(0, ...sim.stars.map((x) => sim.starShows(x)));
  const low = airborne(12);
  run(low, { dir: 0, grab: null }, (s) => { assert.equal(seen(s), 0); return s.mode !== 'air'; });
  const high = airborne(19);
  let before = 0;
  const events = run(high, { dir: 0, grab: null }, (s) => {
    const now = seen(s);
    if (s.mode === 'air' && s.vy > 0 && !s.starsHeld) {
      assert.ok(now >= before && now - before < 0.15, 'they fade in, never pop');
      before = now;
    }
    return s.mode !== 'air';
  });
  assert.equal(before, 1);
  const caught = events.filter((e) => e.type === 'star').length;
  assert.ok(caught >= 2);
  assert.equal(high.starsBanked, caught);
  assert.ok(high.stars.some((x) => !x.got), 'one stays out of reach');
});

test('it takes many good jumps in a row to reach the stars', () => {
  const jumps = (error) => [7, 99, 1234, 777, 5150].map((seed) => {
    const lands = play({ error, seed }).log.filter((e) => e.type === 'land');
    const i = lands.findIndex((e) => e.stars);
    return i < 0 ? 99 : i + 1;
  }).sort((a, b) => a - b);
  assert.ok(jumps(0)[0] >= 10, 'never quick, even with perfect timing');
  assert.ok(jumps(0.03)[2] <= 20, 'but good timing gets there');
  assert.ok(jumps(0.16)[2] > jumps(0.03)[2]);
});

test('step is fixed', () => assert.equal(STEP, 1 / 120));

const first = (choices) => choices[0];

test('upgrades come at landings, three different ones at a time, and freeze the run', () => {
  const sim = new Sim({ ...DEFAULTS, xpFirst: 1, xpMore: 999 });
  sim.s = lipS(sim.c);
  sim.v = 10;
  sim.launch('perfect');
  run(sim, { dir: 0, grab: null }, (s) => s.mode !== 'air');
  assert.equal(new Set(sim.choices).size, 3);
  const { t, s } = sim;
  for (let i = 0; i < 50; i++) sim.step({ dir: 1, grab: null });
  assert.deepEqual([sim.t, sim.s], [t, s]);
  sim.choose('nonsense');
  assert.ok(sim.choices, 'only what is on offer');
  const [id] = sim.choices;
  sim.choose(id);
  assert.equal(sim.levels[id], 1);
  sim.step({ dir: 1, grab: null });
  assert.ok(sim.t > t);
});

test('special upgrades are offered once earned, and the rest never run out', () => {
  const any = () => 0.5, all = Object.fromEntries(UPGRADES.map((u) => [u.id, u.max || 50]));
  assert.ok(!offer({ board: 3 }, any).includes('special'));
  for (const r of [0, 0.3, 0.99]) assert.ok(offer({ board: 4 }, () => r).includes('special'));
  assert.ok(offer({ board: 9 }, any).includes('special'));
  assert.ok(!offer({ board: 4, special: 1 }, any).includes('special'));
  assert.ok(!offer({ gun: 3, tumble: 2 }, any).includes('cannon'));
  assert.ok(offer({ gun: 3, tumble: 3 }, any).includes('cannon'));
  assert.equal(new Set(offer(all, any)).size, 3);
});

test('picking the same upgrade for ever helps a little less each time, and stays playable', () => {
  const at = (n) => { const sim = new Sim({ ...DEFAULTS }); sim.levels = { wide: n, tall: n, steep: n, board: n, spin: n, hang: n, zone: n }; sim.refresh(); return sim.c; };
  assert.ok(at(2).flatHalf - at(1).flatHalf > at(10).flatHalf - at(9).flatHalf);
  const c = at(60);
  assert.ok(c.flatHalf < 8 && c.radius < 8 && c.forwardSpeed < 32 && c.hang < 1, JSON.stringify(c));
  assert.equal(play({ levels: { wide: 60, tall: 60, steep: 60, board: 60, hang: 60 } }).sim.mode, 'done');
});

test('changing the pipe keeps the rider on the same part of the wall', () => {
  const sim = new Sim({ ...DEFAULTS });
  for (const part of [-1, 1]) {
    sim.refresh();
    sim.s = part * lipS(sim.c);
    sim.resize(5, 6);
    assert.ok(Math.abs(sim.s - part * lipS(sim.c)) < 1e-9);
  }
});

test('upgrades leave the base settings alone and end with the run', () => {
  const config = { ...DEFAULTS, xpFirst: 5, xpMore: 0 }, before = { ...config };
  const { sim } = play({ config, pick: first });
  assert.ok(sim.level > 10);
  assert.deepEqual(config, before);
  sim.reset(3);
  assert.deepEqual([sim.level, sim.c.flatHalf, sim.c.runLength], [0, DEFAULTS.flatHalf, DEFAULTS.runLength]);
});

test('full runs with any picks finish cleanly, faster boards costing no riding time', () => {
  for (let seed = 1; seed < 12; seed++) {
    let n = seed;
    const { sim } = play({ seed, error: 0.08, config: { xpMore: 4 }, pick: (choices) => choices[n++ % choices.length] });
    assert.equal(sim.mode, 'done');
    assert.ok(Number.isFinite(sim.score) && sim.t > 85 && sim.t < 105, `${sim.t}`);
  }
});

test('spectators only fall in or get shot with the upgrades, once each', () => {
  const plain = play({}).sim;
  assert.equal(plain.hits + plain.shots + plain.down.size, 0);
  const { sim, log } = play({ levels: { gun: 3, tumble: 3 } });
  assert.ok(sim.hits > 10 && sim.shots > 50);
  const shot = log.filter((e) => e.type === 'shot').map((e) => e.id);
  assert.equal(new Set(shot).size, shot.length);
});

test('enough for two upgrades offers one after the other', () => {
  const sim = new Sim({ ...DEFAULTS, xpFirst: 5, xpMore: 0 });
  sim.xp = 12;
  sim.levelUp();
  sim.choose(sim.choices[0]);
  assert.ok(sim.choices);
  sim.choose(sim.choices[0]);
  assert.deepEqual([sim.choices, sim.level, sim.xp], [null, 2, 2]);
});

test('the next level keeps score and upgrades, and gets harder', () => {
  const { sim } = play({ levels: { board: 2, save: 1 } });
  const { score, landed } = sim, { drag } = sim.c;
  sim.saved = 1;
  sim.next();
  assert.deepEqual([sim.world.id, sim.score, sim.landed, sim.levels.board, sim.mode, sim.z, sim.v, sim.saved], ['city', score, landed, 2, 'ride', 0, 0, 0]);
  assert.ok(sim.c.drag > drag && sim.c.window < 1);
  sim.reset(1, WORLDS.length - 1);
  assert.equal(sim.world.id, 'space');
  sim.next();
  assert.equal(sim.world.id, 'snow', 'round again');
});

test('every level can be ridden, from the start and at the end of a run', () => {
  WORLDS.forEach((world, start) => {
    const { sim } = play({ start, error: 0.05 });
    assert.equal(sim.mode, 'done');
    assert.ok(sim.landed > 12 && sim.bestHeight > 4 && sim.t > 85 && sim.t < 105, `${world.id} ${sim.landed} ${sim.bestHeight} ${sim.t}`);
  });
  const { sim } = play({ stages: 6, error: 0.06, pick: (choices) => choices[1] });
  assert.equal(sim.stage, 5);
  assert.ok(Number.isFinite(sim.score) && sim.landed > 80);
});

test('every level has a look, names for its specials and pictures for its cards', () => {
  for (const world of WORLDS) {
    const look = LOOKS[world.id];
    assert.ok(look && world.special && world.cannon && ICONS[world.id] && ICONS[look.rides[1]]);
    assert.equal(look.crowd.length, 6);
    buildAtlas(look);
  }
  for (const u of UPGRADES) assert.ok(u.id === 'special' || ICONS[u.id], u.id);
});

test('daredevil saves one bail per level, and pays until it is used', () => {
  const sim = new Sim({ ...DEFAULTS });
  sim.levels = { save: 1 };
  sim.refresh();
  assert.ok(Math.abs(sim.multiplier - 1 - DEFAULTS.dareBonus) < 1e-9);
  const crash = () => {
    sim.mode = 'ride'; sim.side = 1; sim.s = lipS(sim.c); sim.v = 10;
    sim.launch('good');
    sim.spin = 90; sim.spinV = 0; sim.h = 0; sim.vy = -5;
    sim.land();
    return sim.drainEvents().map((e) => e.type);
  };
  const one = crash();
  assert.ok(one.includes('saved') && one.includes('land'));
  assert.equal(sim.multiplier, 1 + sim.flow * 0.1, 'used up');
  assert.ok(crash().includes('bail'));
});

test('the crowd throws boosts after perfect jumps only, and they are caught in the air', () => {
  const { log } = play({ error: 0.03, levels: { boost: 4 } });
  const of = (type) => log.filter((e) => e.type === type);
  assert.ok(of('boost').length > 5 && of('boost').length <= of('throw').length);
  assert.ok(of('throw').length <= of('launch').filter((e) => e.quality === 'perfect').length);
  assert.equal(new Set(of('boost').map((e) => e.kind)).size, 3);
  // With everyone shot there is nobody to throw them.
  const sim = airborne();
  sim.levels = { boost: 4 }; sim.refresh();
  for (const f of sim.standing(-5, 60)) sim.down.add(f.id);
  sim.throwGift();
  assert.equal(sim.gift, null);
});

test('a wider zone from the crowd changes only at landings, never under a cue', () => {
  let width = 0, before = 0;
  play({ error: 0.03, levels: { boost: 4 }, each: (sim, events) => {
    if (sim.mode === 'ride' && before && !events.some((e) => e.type === 'land')) assert.equal(sim.zoneFor, before);
    before = sim.zoneFor; width = Math.max(width, before);
  } });
  assert.ok(width > 0);
});

test('shockwaves and the cannon knock groups into the pipe', () => {
  const shock = play({ levels: { shock: 3 } });
  assert.ok(shock.log.some((e) => e.type === 'shockwave' && e.count > 3) && shock.sim.hits > 10);
  const { log } = play({ levels: { gun: 3, tumble: 3, cannon: 1 } });
  assert.ok(log.some((e) => e.type === 'shot' && e.ids.length > 2));
});

test('the screen comes to rest while an upgrade is chosen', () => {
  const sim = new Sim({ ...DEFAULTS }), view = new View(false, 'meter'), cam = { x: 0, y: 4 };
  sim.s = lipS(sim.c); sim.v = 14; sim.launch('perfect');
  while (sim.mode === 'air') { sim.step({ dir: 0, grab: null }); for (const e of sim.drainEvents()) view.event(e, sim); view.update(sim, STEP, cam); }
  assert.ok(cam.shake > 0);
  for (let i = 0; i < 90; i++) view.update(sim, 1 / 60, cam);
  const { x, y, wide } = cam;
  view.update(sim, 1 / 60, cam);
  assert.equal(cam.shake, 0);
  assert.ok(Math.hypot(cam.x - x, cam.y - y, cam.wide - wide) < 1e-4);
});

test('any upgrade can be set to any level mid-run, and taken away again', () => {
  const sim = new Sim({ ...DEFAULTS }), plain = { ...sim.c };
  sim.s = lipS(sim.c);
  sim.setLevel('tall', 5);
  sim.setLevel('save', 2);
  assert.ok(Math.abs(sim.s - lipS(sim.c)) < 1e-9 && sim.c.radius > plain.radius);
  sim.saved = 2;
  sim.setLevel('save', 1);
  assert.equal(sim.multiplier, 1, 'never below what was earned');
  sim.setLevel('tall', 0);
  sim.setLevel('save', 0);
  assert.deepEqual([sim.levels, sim.c], [{}, plain]);
});

test('each faster ride throws off more flames, and none without', () => {
  const sparks = (levels) => {
    const sim = new Sim({ ...DEFAULTS }), view = new View(false, 'meter'), cam = { x: 0, y: 4 };
    sim.levels = levels; sim.refresh(); sim.v = 14;
    for (let i = 0; i < 40; i++) { sim.step({ dir: 1, grab: null }); view.update(sim, STEP, cam); }
    return view.particles.filter((p) => p.shrink).length;
  };
  const counts = [0, 1, 2, 4].map((n) => sparks(n ? { board: n } : {}));
  assert.equal(counts[0], 0);
  assert.ok(counts[1] > 0 && counts[2] > counts[1] && counts[3] > counts[2], `${counts}`);
});
