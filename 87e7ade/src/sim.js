// The whole game, with no rendering, DOM or clock. Fixed step, deterministic.
// Port target: this file maps one-to-one onto a Godot _physics_process.
//
// `s` is distance along the pipe's cross-section from the centre line:
// negative is the left wall, positive the right. `v` is speed along it.
import { crowdBetween } from './crowd.js';
import { offer, upgrade } from './upgrades.js';
import { WORLDS } from './worlds.js';

export const STEP = 1 / 120;
export const GRABS = ['indy', 'melon', 'method'];
const GRAB_NAMES = { indy: 'Indy', melon: 'Melon', method: 'Method' };

export const lipS = (c) => c.flatHalf + (c.radius * Math.PI) / 2;

/** Slope angle in radians at s, signed: 0 on the flat, ±π/2 at the lip. */
export function slopeAt(c, s) {
  const a = Math.min(Math.max(Math.abs(s) - c.flatHalf, 0) / c.radius, Math.PI / 2);
  return s < 0 ? -a : a;
}

/** Cross-section position [x, y] at s. */
export function surfaceAt(c, s) {
  const a = Math.abs(slopeAt(c, s));
  const x = Math.min(Math.abs(s), c.flatHalf) + Math.sin(a) * c.radius;
  return [s < 0 ? -x : x, c.radius * (1 - Math.cos(a))];
}

/** Grade a gap in seconds, positive when early. The slack absorbs rounding. */
function grade(off, w) {
  if (Math.abs(off) <= w.perfect + 1e-6) return 'perfect';
  if (off <= w.good + 1e-6 && off >= -w.good - 1e-6) return 'good';
  return off > 0 ? 'early' : 'late';
}

/** Repeatable random numbers from 0 to 1. */
function randomFrom(seed) {
  let n = (seed % 2147483646) + 1;
  const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647;
  rnd();
  return rnd;
}

/** What a level is made of, as [{ from, ground }]. Easy to begin with, harder more likely later. */
function layGround({ easy, hard }, length, seed) {
  const rnd = randomFrom(seed);
  const sections = [{ from: -1e9, ground: easy[1] }];
  for (let z = 95; z < length * 2.5 + 300; z += (60 + rnd() * 45) * Math.max(1, length / 1000)) { // faster rides move the finish on
    const tough = 0.35 + 0.4 * Math.min(1, z / length), last = sections.at(-1).ground;
    const options = (rnd() < tough ? hard : easy).filter((x) => x !== last);
    sections.push({ from: z, ground: options[Math.floor(rnd() * options.length)] });
  }
  return sections;
}

export class Sim {
  constructor(config) {
    this.base = config; // may be tuned while playing
    this.reset();
  }

  /** Work out this run's own config again, after an upgrade or a change to the base one. */
  refresh() {
    const c = { ...this.base };
    this.world.tune(c);
    c.window *= c.stageWindow ** this.stage;
    c.drag *= c.stageDrag ** this.stage;
    c.starFrom += c.stageStars * this.stage;
    this.c = upgrade(c, this.levels);
    this.c.runLength = this.finish;
  }

  /** A new run, from any of the WORLDS. */
  reset(seed = 1, start = 0) {
    Object.assign(this, {
      seed, start, stage: 0, // levels finished
      levels: {}, // upgrade id -> times picked
      random: randomFrom(seed + 77),
      level: 0, xp: 0,
      t: 0, score: 0, flow: 0, lastTrick: '', best: null, bestHeight: 0,
      landed: 0, bails: 0, timed: 0, perfects: 0, hits: 0, shots: 0, starsBanked: 0,
      events: [],
    });
    this.begin();
  }

  /** On to the next level, keeping score and upgrades. */
  next() {
    this.stage++;
    this.begin();
  }

  get world() {
    return WORLDS[(this.start + this.stage) % WORLDS.length];
  }

  /** Levels start standing still on the flat. */
  begin() {
    this.refresh();
    // Longer for a faster ride, so every level lasts about as long.
    this.finish = this.base.runLength * (this.c.forwardSpeed / this.base.forwardSpeed);
    this.refresh();
    Object.assign(this, {
      choices: null, // upgrade ids on offer; nothing moves until one is chosen
      down: new Set(), // spectators no longer standing
      fallers: [], tumbleIn: 1, shootIn: 1,
      gift: null, // thrown by the crowd: { kind, fan, at, got }
      zoneFor: 0, // landings left with a wider zone
      saved: 0, // second chances used
      sections: layGround(this.world, this.finish, this.seed + this.stage * 101),
      stars: [], starsHeld: 0, starPoints: 0,
      mode: 'ride', // ride | stall | air | bail | done
      s: 0, v: 0, z: 0,
      dir: 0, grab: null,
      side: 1, // wall we last left or are on
      pressT: -9, pressDir: 0, releaseT: -9,
      apexT: -9, apexDir: 0, pumpUsed: true, cued: false, answer: null, focus: this.c.easyStart,
      timer: 0,
      h: 0, vy: 0, launchV: 0, airT: 0, airTime: 1, maxH: 0, pop: 'good',
      spin: 0, spinV: 0, grabs: {},
      ground: null,
    });
  }

  emit(type, data = {}) {
    if (type === 'act') {
      this.timed++;
      if (data.quality === 'perfect') this.perfects++;
    }
    this.events.push({ type, ...data });
  }

  drainEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }

  groundAt(z = this.z) {
    let i = 0;
    while (this.sections[i + 1]?.from <= z) i++;
    return this.sections[i].ground;
  }

  /** Seconds either side of the exact moment for each grade, for a wall met at z. */
  windows(z = this.z) {
    const { c } = this;
    const perfect = Math.max(c.leanest, this.groundAt(z).window * this.focus) * c.window * (this.zoneFor ? c.boostWindow : 1);
    return { perfect, good: Math.min(0.24, (0.06 + perfect * 1.5) * c.goodSize) };
  }

  get multiplier() {
    return 1 + Math.min(this.flow, 20) * 0.1 + this.savesLeft * this.c.dareBonus;
  }

  get savesLeft() {
    return Math.max(0, this.c.saves - this.saved);
  }

  /** Energy as a share of what it takes to reach the lip. 1 or more means airtime. */
  get energy() {
    const { c } = this;
    if (this.mode === 'bail' || this.mode === 'done') return 0;
    const lip = c.gravity * c.radius;
    if (this.mode === 'air') return 1 + this.launchV ** 2 / 2 / lip;
    return (this.v ** 2 / 2 + c.gravity * surfaceAt(c, this.s)[1]) / lip;
  }

  /** input: { dir: -1 | 0 | 1, grab: null | 'indy' | 'melon' | 'method' } */
  step(input) {
    if (this.choices) return;
    const dt = STEP;
    this.t += dt;
    if (this.mode === 'done') return;

    const prev = this.dir;
    this.dir = input.dir;
    this.grab = input.grab;
    if (this.dir !== prev) {
      if (prev !== 0) this.releaseT = this.t;
      if (this.dir !== 0) {
        this.pressT = this.t;
        this.pressDir = this.dir;
      }
      if (this.mode === 'ride') this.act(prev);
    }

    this.z += this.c.forwardSpeed * dt * (this.mode === 'bail' ? 0.45 : 1);
    const ground = this.groundAt();
    if (ground !== this.ground) this.emit('ground', { ground });
    this.ground = ground;
    this[this.mode](dt);
    this.crowd(dt);

    if (this.z >= this.c.runLength && this.mode !== 'air' && this.mode !== 'bail') {
      this.mode = 'done';
      this.choices = null; // too late to use another
      this.emit('done');
    }
  }

  /**
   * Steering changed. Letting go of the side being ridden answers the cue, for a
   * jump and a switch alike: a thumb takes a while to cross to the other side, and
   * that must not count against the timing. Graded on exactly what the cue showed,
   * the moment as predicted before they moved.
   * off is seconds from the exact moment, positive when early.
   */
  act(prev) {
    const { c } = this, way = Math.sign(this.v);
    const answer = (jump, off, w) => {
      this.answer = grade(off, w);
      this.emit('act', { jump, off, w, quality: this.answer });
    };
    // Just past the turn: a late switch.
    if (this.cued && !this.pumpUsed && this.apexDir === way) {
      if (this.answer || this.dir === -way) return;
      const since = this.t - this.apexT;
      return answer(false, -since - c.lead, this.windows(this.z - c.forwardSpeed * since));
    }
    if (this.dir === way) { this.answer = null; return; } // changed their mind
    const shown = this.predict(0.6, prev);
    if (!shown || !(prev === way || (!shown.lip && !this.answer))) return;
    answer(shown.lip, shown.t - STEP - c.lead, this.windows(this.z + c.forwardSpeed * shown.t)); // this step has begun
    if (shown.lip && this.answer !== 'early') {
      // A well-timed release leaves the snow at once, from just below the lip.
      this.side = way;
      this.launch(this.answer, Math.abs(this.s) - lipS(c), shown.speed);
    }
  }

  accel(s, v, dir, z = this.z) {
    const { c } = this;
    const energy = (v * v / 2 + c.gravity * surfaceAt(c, s)[1]) / (c.gravity * c.radius);
    const pump = c.pump * (1 + c.slowBoost * Math.max(0, 1 - energy));
    return -c.gravity * Math.sin(slopeAt(c, s)) + dir * pump - c.drag * this.groundAt(z).drag * v * Math.abs(v);
  }

  ride(dt) {
    const { c } = this;
    const before = this.v;
    const s0 = this.s;
    this.v += this.accel(this.s, this.v, this.dir) * dt;
    this.s += this.v * dt;

    if (s0 * this.s < 0) this.emit('bottom', { speed: Math.abs(this.v) });
    if (before * this.v < 0 && Math.abs(this.s) > 0.6) this.turn(Math.sign(this.v), true);
    this.judgePump();

    if (Math.abs(this.s) >= lipS(c)) {
      this.side = Math.sign(this.s);
      this.s = this.side * lipS(c);
      if (Math.abs(this.v) < c.minLaunch) {
        this.v = -this.side * 0.1;
        this.turn(-this.side);
      } else if (this.dir === this.side) {
        this.mode = 'stall';
        this.timer = c.popLate;
        this.emit('lip');
      } else {
        this.launch(grade(this.t - this.releaseT - c.lead, this.windows()));
      }
    }
  }

  /** Still holding at the lip: a short grace to let go, otherwise tap it and drop back in. */
  stall(dt) {
    if (this.dir !== this.side) {
      const off = this.timer - this.c.popLate - this.c.lead, w = this.windows(), quality = grade(off, w);
      this.emit('act', { jump: true, off, w, quality });
      return this.launch(quality, this.h);
    }
    this.timer -= dt;
    // Drift just over the lip and back, rather than stopping dead.
    const since = this.c.popLate - this.timer;
    this.h = Math.max(0, Math.abs(this.v) * since * (1 - since / this.c.popLate));
    if (this.timer <= 0) {
      this.v = -this.v * this.c.lipTapKeep;
      this.mode = 'ride';
      this.emit('liptap');
      this.emit('act', { jump: true, off: -this.c.popLate - this.c.lead, w: this.windows(), quality: 'missed' });
      this.turn(-this.side);
    }
  }

  /** cued: the player saw this turn coming, so it gets a verdict. Landings do not. */
  turn(dir, cued = false) {
    this.cued = cued;
    if (!cued) this.answer = null;
    this.side = -dir;
    this.apexT = this.t;
    this.apexDir = dir;
    this.pumpUsed = false;
    this.emit('turn', { dir });
  }

  /** After a turn, push off once steering the new way: worth more if the switch was well timed. */
  judgePump() {
    if (this.pumpUsed) return;
    const { c } = this, since = this.t - this.apexT, w = this.windows(this.z - c.forwardSpeed * since);
    const turned = this.dir === this.apexDir;
    let quality = this.answer;
    if (!this.cued) {
      // After a landing there is no cue: the moment is touchdown itself.
      if (since > w.good) this.pumpUsed = true;
      if (!turned || this.pressDir !== this.apexDir) return;
      quality = grade(this.apexT - this.pressT, w);
    } else if (!quality) {
      if (turned) this.pumpUsed = true; // switched long before the cue came up
      else if (since > w.good - c.lead) {
        this.pumpUsed = true;
        this.emit('act', { jump: false, off: -w.good, w, quality: 'missed' });
      }
      return;
    } else if (!turned) {
      if (since > c.switchTime) this.pumpUsed = true;
      return;
    }
    this.pumpUsed = true;
    if (quality !== 'perfect' && quality !== 'good') return;
    const perfect = quality === 'perfect';
    this.v += this.apexDir * (perfect ? c.pumpPerfectBoost : c.pumpGoodBoost);
    if (perfect) this.flow++;
    this.emit('pump', { quality, cued: this.cued });
  }

  /** h: height above the lip to leave from, below zero if short of it. speed: at the lip. */
  launch(quality, h = 0, speed = Math.abs(this.v)) {
    const { c } = this;
    const mul = { perfect: c.popPerfectMul, good: c.popGoodMul, late: c.popLateMul, early: c.popEarlyMul };
    const launchV = speed * mul[quality];
    // From below the lip, just enough extra to pass it at launch speed.
    this.vy = Math.sqrt(launchV ** 2 + 2 * c.airGravity * Math.max(0, -h));
    Object.assign(this, {
      mode: 'air', s: this.side * lipS(c), v: 0, h, airT: 0, maxH: 0, pop: quality,
      launchV, airTime: this.flightTime(this.vy, h), spin: 0, spinV: 0, grabs: {},
    });
    this.answer = null;
    this.layStars();
    this.gift = null;
    if (quality === 'perfect') {
      this.flow++;
      if (this.random() < c.boostChance) this.throwGift();
    }
    this.emit('launch', { quality, speed: launchV });
  }

  standing(from, to) {
    return crowdBetween(this.z + from, this.z + to, this.c.runLength).filter((f) => !this.down.has(f.id));
  }

  /** Someone on this side throws a boost to meet the rider on the way up. Needs someone there to throw it. */
  throwGift() {
    const fans = this.standing(3, 24).filter((f) => f.side === this.side);
    if (!fans.length) return;
    const fan = fans[Math.floor(this.random() * fans.length)], kind = ['speed', 'points', 'zone'][Math.floor(this.random() * 3)];
    this.gift = { kind, fan, at: this.airTime * 0.42, got: false };
    this.emit('throw', { kind, fan });
  }

  catchGift() {
    const { c, gift } = this;
    if (!gift || gift.got || this.airT < gift.at) return;
    gift.got = true;
    let points = 0;
    if (gift.kind === 'speed') this.launchV *= c.boostSpeed;
    if (gift.kind === 'zone') this.zoneFor = c.boostJumps + 1; // this landing is the first
    if (gift.kind === 'points') this.score += points = Math.round((c.boostPoints * this.multiplier * c.pointsMul) / 10) * 10;
    this.emit('boost', { kind: gift.kind, points });
  }

  /** Gravity in the air: normal going up, eased off around the top, strong coming down. */
  airPull(vy) {
    const { c } = this;
    const float = c.hang * Math.max(0, 1 - Math.abs(vy) / c.hangSpeed);
    return (vy > 0 ? c.airGravity : c.fallGravity) * (1 - float);
  }

  /**
   * Stars along the coming flight, from a fixed height up, with the next one always
   * out of reach. A perfect jump that gets among them finds a big one at its peak.
   */
  layStars() {
    const { c } = this;
    this.stars = [];
    this.starsHeld = this.starPoints = 0;
    let { h, z, vy } = this, next = c.starFrom;
    const add = (y, big) => {
      const points = big ? c.bigStarPoints : c.starPoints * (this.stars.length + 1);
      this.stars.push({ h: y, z, big, points, got: false });
    };
    while (vy > 0) {
      vy -= this.airPull(vy) * STEP;
      h += vy * STEP;
      z += c.forwardSpeed * STEP;
      if (h >= next) { add(next, false); next += c.starGap; }
    }
    if (this.pop === 'perfect' && this.stars.length) {
      if (this.stars.length > 1 && this.stars.at(-1).h > h - 0.9) this.stars.pop(); // room for the big one
      add(h + 0.4, true);
    } else add(Math.max(next, h + 0.9), false);
  }

  /** How visible a star is, 0 to 1: nothing from below, clear once nearly level with it. */
  starShows(star) {
    const x = Math.max(0, Math.min(1, (this.h - star.h + this.c.starSight) / (this.c.starSight * 0.65)));
    return x * x * (3 - 2 * x);
  }

  catchStars() {
    for (const star of this.stars) {
      if (star.got || Math.hypot(star.h - this.h, star.z - this.z) > 0.7) continue;
      star.got = true;
      this.starsHeld++;
      this.starPoints += star.points;
      this.emit('star', { index: this.starsHeld, big: star.big, points: star.points });
    }
  }

  flightTime(vy, h = 0) {
    let t = 0;
    for (; t < 20 && (h > 0 || vy > 0); t += STEP) {
      vy -= this.airPull(vy) * STEP;
      h += vy * STEP;
    }
    return t;
  }

  air(dt) {
    const { c } = this;
    this.airT += dt;
    this.vy -= this.airPull(this.vy) * dt;
    this.h += this.vy * dt;
    this.maxH = Math.max(this.maxH, this.h);

    if (this.dir) {
      const dv = this.dir * c.spinRate - this.spinV;
      this.spinV += Math.sign(dv) * Math.min(Math.abs(dv), c.spinAccel * dt);
    } else {
      const target = Math.round((this.spin + this.spinV * 0.1) / 180) * 180;
      const damp = 2 * Math.sqrt(c.spinAssist) * 0.9 + 2;
      this.spinV += ((target - this.spin) * c.spinAssist - this.spinV * damp) * dt;
    }
    this.spin += this.spinV * dt;

    this.catchStars();
    this.catchGift();
    if (this.grab) this.grabs[this.grab] = (this.grabs[this.grab] || 0) + dt;
    if (this.h <= 0 && this.vy < 0) this.land();
  }

  land() {
    const { c } = this;
    const turns = Math.round(this.spin / 180);
    const off = Math.abs(this.spin - turns * 180);
    const speed = this.launchV; // falling harder must not add speed
    this.h = 0;
    const saved = off > c.landSketchy && this.saved < c.saves;
    if (saved) this.emit('saved', { left: c.saves - ++this.saved });
    if (this.zoneFor) this.zoneFor--;
    if (off > c.landSketchy && !saved) {
      this.mode = 'bail';
      this.timer = c.bailTime;
      this.flow = 0;
      this.bails++;
      this.focus = c.easyStart;
      this.emit('bail');
      return;
    }
    // Landing mid-grab is never clean.
    const clean = off <= c.landClean && !this.grab;
    const degrees = Math.abs(turns) * 180;
    const grabs = GRABS.filter((g) => this.grabs[g] >= c.minGrab);
    const name = [degrees || '', ...grabs.map((g) => GRAB_NAMES[g])].filter(Boolean).join(' ') || 'Straight air';
    const stale = name === this.lastTrick && name !== 'Straight air';
    if (clean) this.flow++;
    let points = this.maxH * 50 + (degrees / 180) * 150 * (1 + degrees / 720) * c.spinPoints;
    for (const g of grabs) points += 200 + this.grabs[g] * 300;
    points *= (clean ? 1 : 0.5) * (this.pop === 'perfect' ? 1.25 : 1) * (stale ? 0.5 : 1) * this.multiplier * c.pointsMul;
    points = Math.round((points + this.starPoints * c.pointsMul) / 10) * 10;
    this.starsBanked += this.starsHeld;

    this.score += points;
    this.landed++;
    // Bigger jumps come round faster and ask for finer timing.
    this.focus = c.easyStart * (1 - c.tighten * Math.max(0, Math.min(1, (this.maxH - 2) / (c.tightenAt - 2))));
    this.lastTrick = name;
    this.bestHeight = Math.max(this.bestHeight, this.maxH);
    if (!this.best || points > this.best.points) this.best = { name, points };
    this.emit('land', { quality: clean ? 'clean' : 'sketchy', name, points, stale, height: this.maxH, degrees, stars: this.starsHeld });

    this.mode = 'ride';
    this.v = -this.side * speed * (clean ? 1 : c.sketchyKeep);
    this.turn(-this.side);

    if (clean && c.shockCount && this.maxH >= c.shockFrom) {
      const near = this.standing(2, 16);
      const hit = [];
      while (near.length && hit.length < c.shockCount) hit.push(...near.splice(Math.floor(this.random() * near.length), 1));
      for (const fan of hit) this.fall(fan);
      this.emit('shockwave', { count: hit.length });
    }

    this.xp += 12 + this.maxH * 1.5 + degrees / 90 + grabs.length * 3 + (clean ? 4 : 0) + (this.pop === 'perfect' ? 4 : 0) + this.starsHeld * 3;
    this.levelUp();
  }

  /** What the next upgrade costs. */
  get cost() {
    const { xpFirst, xpMore, xpSteady } = this.base, n = this.level;
    return xpFirst + xpMore * (Math.min(n, xpSteady) + Math.max(0, n - xpSteady) / 3);
  }

  /** Only ever called on landing, so choosing never interrupts a swing. */
  levelUp() {
    if (this.xp < this.cost) return;
    const choices = offer(this.levels, this.random);
    this.xp -= this.cost;
    this.level++;
    this.choices = choices;
    this.emit('levelup', { choices });
  }

  choose(id) {
    if (!this.choices?.includes(id)) return;
    this.choices = null;
    this.setLevel(id, (this.levels[id] || 0) + 1);
    this.emit('upgrade', { id, level: this.levels[id] });
    this.levelUp();
  }

  /** Change one upgrade's level, wherever the ride has got to. */
  setLevel(id, n) {
    const { flatHalf, radius, forwardSpeed } = this.c;
    if (n > 0) this.levels[id] = n;
    else delete this.levels[id];
    this.refresh();
    // A faster ride moves the finish on, so it never costs riding time.
    this.finish = this.z + (this.finish - this.z) * (this.c.forwardSpeed / forwardSpeed);
    this.refresh();
    const to = { flatHalf: this.c.flatHalf, radius: this.c.radius };
    Object.assign(this.c, { flatHalf, radius });
    this.resize(to.flatHalf, to.radius);
  }

  /** Change the pipe's shape, keeping everyone at the same spot on the wall. */
  resize(flatHalf, radius) {
    const old = { ...this.c };
    Object.assign(this.c, { flatHalf, radius });
    const move = (s) => {
      const a = Math.abs(slopeAt(old, s));
      return Math.sign(s) * (a ? flatHalf + a * radius : Math.abs(s) * (flatHalf / old.flatHalf));
    };
    this.s = move(this.s);
    for (const f of this.fallers) f.s = move(f.s);
  }

  /** Knock a spectator into the pipe. */
  fall(fan) {
    this.down.add(fan.id);
    this.fallers.push({ id: fan.id, outfit: fan.outfit, side: fan.side, s: fan.side * lipS(this.c), v: -fan.side, z: fan.z, t: 0 });
  }

  /** Spectators falling in, being ridden into and being shot. */
  crowd(dt) {
    const { c } = this;
    if (c.tumbleEvery && (this.tumbleIn -= dt) <= 0) {
      const near = this.standing(10, 20);
      this.tumbleIn = c.tumbleEvery * (0.7 + this.random() * 0.6);
      if (near.length) {
        const fan = near[Math.floor(this.random() * near.length)];
        this.fall(fan);
        this.emit('tumble', fan);
      }
    }
    if (c.shootEvery && (this.shootIn -= dt) <= 0) {
      this.shootIn = c.shootEvery;
      const fans = this.standing(5, 26), [target] = fans;
      if (target) {
        const reach = c.cannonReach, hit = fans.filter((f) => f === target || (f.side === target.side && f.z - target.z < reach));
        const points = Math.round((c.shotPoints * hit.length * this.multiplier * c.pointsMul) / 10) * 10;
        this.shots += hit.length;
        this.score += points;
        this.xp += hit.length;
        // With slippery edges too, some of them drop into the pipe.
        const falls = reach > 0 || (c.tumbleEvery > 0 && this.random() < 0.5);
        for (const fan of hit) {
          if (falls) this.fall(fan);
          else this.down.add(fan.id);
        }
        this.emit('shot', { ...target, points, falls, big: reach > 0, ids: hit.map((f) => f.id) });
      }
    }
    const riding = this.mode === 'ride' || this.mode === 'stall';
    this.fallers = this.fallers.filter((f) => {
      f.t += dt;
      // They slide downhill too, only slower, so the rider sweeps past them more than once.
      f.z += c.forwardSpeed * 0.75 * dt;
      f.v += (-c.gravity * 0.6 * Math.sin(slopeAt(c, f.s)) - f.v * 0.35) * dt;
      f.s += f.v * dt;
      if (riding && Math.abs(f.z - this.z) < 1.4 && Math.abs(f.s - this.s) < 1.8) {
        const points = Math.round((c.hitPoints * this.multiplier * c.pointsMul) / 10) * 10;
        this.hits++;
        this.score += points;
        this.xp += 4;
        this.emit('hit', { ...f, points });
        return false;
      }
      return f.z > this.z - 8;
    });
  }

  bail(dt) {
    const { c } = this;
    this.timer -= dt;
    const rest = this.side * (c.flatHalf + c.radius * 1);
    this.s += (rest - this.s) * Math.min(1, dt * 3);
    if (this.timer <= 0) {
      this.mode = 'ride';
      this.s = rest;
      this.v = -this.side * 0.1;
      this.turn(-this.side);
      this.emit('recover');
    }
  }

  /**
   * The next moment to act on, or null: { t, lip, s, from }. t is seconds away, s is
   * where on the wall it happens and from is where its perfect window opens.
   */
  predict(horizon = 0.7, dir = this.dir) {
    if (this.mode !== 'ride' || Math.abs(this.v) < 0.05) return null;
    const lip = lipS(this.c);
    const dt = STEP;
    let { s, v } = this;
    const sign = Math.sign(v), path = [s];
    const found = (t, isLip) => {
      const window = this.windows(this.z + this.c.forwardSpeed * t).perfect;
      return { t, lip: isLip, s, speed: Math.abs(v), from: path[Math.max(0, path.length - 1 - Math.round((window + this.c.lead) / dt))] };
    };
    for (let t = dt; t < horizon; t += dt) {
      v += this.accel(s, v, dir, this.z + this.c.forwardSpeed * t) * dt;
      s += v * dt;
      path.push(s);
      if (Math.abs(s) >= lip && s * sign > 0) return found(t, Math.abs(v) >= this.c.minLaunch);
      if (v * sign <= 0) return Math.abs(s) > 0.6 ? found(t, false) : null;
    }
    return null;
  }
}
