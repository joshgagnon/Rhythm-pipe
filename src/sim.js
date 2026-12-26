// The whole game, with no rendering, DOM or clock. Fixed step, deterministic.
// Port target: this file maps one-to-one onto a Godot _physics_process.
//
// `s` is distance along the pipe's cross-section from the centre line:
// negative is the left wall, positive the right. `v` is speed along it.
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

/** Grade a gap in seconds. The slack keeps rounding from splitting two readings of one moment. */
function grade(off, perfect, good) {
  return off <= perfect + 1e-6 ? 'perfect' : off <= good + 1e-6 ? 'good' : 'early';
}

export class Sim {
  constructor(config) {
    this.c = config;
    this.reset();
  }

  reset() {
    Object.assign(this, {
      mode: 'ride', // ride | stall | air | bail | done
      t: 0, s: 0, v: 0, z: 0,
      dir: 0, grab: null,
      side: 1, // wall we last left or are on
      pressT: -9, pressDir: 0, releaseT: -9,
      apexT: -9, apexDir: 0, pumpUsed: true, cued: false,
      timer: 0,
      h: 0, vy: 0, launchV: 0, airT: 0, airTime: 1, maxH: 0, pop: 'good',
      spin: 0, spinV: 0, grabs: {},
      score: 0, flow: 0, lastTrick: '', best: null, bestHeight: 0,
      landed: 0, bails: 0,
      events: [],
    });
    // Runs start standing still on the flat.
  }

  emit(type, data = {}) {
    this.events.push({ type, ...data });
  }

  drainEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }

  get multiplier() {
    return 1 + Math.min(this.flow, 20) * 0.1;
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
    this[this.mode](dt);

    if (this.z >= this.c.runLength && this.mode !== 'air' && this.mode !== 'bail') {
      this.mode = 'done';
      this.emit('done');
    }
  }

  /**
   * The player has just answered the timing cue: say how well, straight away.
   * off is seconds from the exact moment, positive when early.
   */
  act(prev) {
    const way = Math.sign(this.v), next = this.predict(0.6);
    if (!next) return;
    if (prev === way && this.dir === 0 && !next.lip) {
      // Let go so soon that a sure jump no longer reaches the lip.
      const missed = this.predict(0.6, prev);
      if (missed?.lip) this.emit('act', { jump: true, off: missed.t - STEP, quality: 'early' });
      return;
    }
    if (!(next.lip ? prev === way && this.dir !== way : this.dir === -way)) return;
    const { c } = this;
    const [perfect, good] = next.lip ? [c.popPerfect, c.popGood] : [c.pumpPerfect, c.pumpGood];
    const off = next.t - STEP; // this step has already begun
    this.emit('act', { jump: next.lip, off, quality: grade(off, perfect, good) });
  }

  accel(s, v, dir) {
    const { c } = this;
    const energy = (v * v / 2 + c.gravity * surfaceAt(c, s)[1]) / (c.gravity * c.radius);
    const pump = c.pump * (1 + c.slowBoost * Math.max(0, 1 - energy));
    return -c.gravity * Math.sin(slopeAt(c, s)) + dir * pump - c.drag * v * Math.abs(v);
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
        this.launch(grade(this.t - this.releaseT, c.popPerfect, c.popGood));
      }
    }
  }

  /** Still holding at the lip: a short grace to let go, otherwise tap it and drop back in. */
  stall(dt) {
    if (this.dir !== this.side) {
      this.emit('act', { jump: true, off: this.timer - this.c.popLate, quality: 'late' });
      return this.launch('late');
    }
    this.timer -= dt;
    if (this.timer <= 0) {
      this.v = -this.v * this.c.lipTapKeep;
      this.mode = 'ride';
      this.emit('liptap');
      this.emit('act', { jump: true, off: -this.c.popLate, quality: 'missed' });
      this.turn(-this.side);
    }
  }

  /** cued: the player saw this turn coming, so it gets a verdict. Landings do not. */
  turn(dir, cued = false) {
    this.cued = cued;
    this.side = -dir;
    this.apexT = this.t;
    this.apexDir = dir;
    this.pumpUsed = false;
    this.emit('turn', { dir });
  }

  /** Runs every step, so a press just before or just after the turn both count. */
  judgePump() {
    const { c } = this;
    if (!this.pumpUsed && this.t - this.apexT > c.pumpGood) {
      this.pumpUsed = true;
      if (this.cued) this.emit('act', { jump: false, off: -c.pumpGood, quality: 'missed' });
    }
    if (this.pumpUsed || this.dir !== this.apexDir || this.pressDir !== this.apexDir) return;
    this.pumpUsed = true;
    const off = Math.abs(this.pressT - this.apexT);
    const quality = grade(off, c.pumpPerfect, c.pumpGood);
    if (quality === 'early') return;
    const perfect = quality === 'perfect';
    this.v += this.apexDir * (perfect ? c.pumpPerfectBoost : c.pumpGoodBoost);
    if (perfect) this.flow++;
    if (this.cued && this.pressT >= this.apexT) this.emit('act', { jump: false, off: this.apexT - this.pressT, quality });
    this.emit('pump', { quality, cued: this.cued });
  }

  launch(quality) {
    const { c } = this;
    const mul = { perfect: c.popPerfectMul, good: c.popGoodMul, late: c.popLateMul, early: c.popEarlyMul };
    this.vy = Math.abs(this.v) * mul[quality];
    Object.assign(this, {
      mode: 'air', v: 0, h: 0, airT: 0, maxH: 0, pop: quality,
      launchV: this.vy, airTime: this.flightTime(this.vy), spin: 0, spinV: 0, grabs: {},
    });
    if (quality === 'perfect') this.flow++;
    this.emit('launch', { quality, speed: this.vy });
  }

  /** Gravity in the air: normal going up, eased off around the top, strong coming down. */
  airPull(vy) {
    const { c } = this;
    const float = c.hang * Math.max(0, 1 - Math.abs(vy) / c.hangSpeed);
    return (vy > 0 ? c.airGravity : c.fallGravity) * (1 - float);
  }

  flightTime(vy) {
    let t = 0;
    for (let h = 0; t < 20 && (h > 0 || vy > 0); t += STEP) {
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

    if (this.grab) this.grabs[this.grab] = (this.grabs[this.grab] || 0) + dt;
    if (this.h <= 0 && this.vy < 0) this.land();
  }

  land() {
    const { c } = this;
    const turns = Math.round(this.spin / 180);
    const off = Math.abs(this.spin - turns * 180);
    const speed = this.launchV; // falling harder must not add speed
    this.h = 0;
    if (off > c.landSketchy) {
      this.mode = 'bail';
      this.timer = c.bailTime;
      this.flow = 0;
      this.bails++;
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
    let points = this.maxH * 50 + (degrees / 180) * 150 * (1 + degrees / 720);
    for (const g of grabs) points += 200 + this.grabs[g] * 300;
    points *= (clean ? 1 : 0.5) * (this.pop === 'perfect' ? 1.25 : 1) * (stale ? 0.5 : 1) * this.multiplier;
    points = Math.round(points / 10) * 10;

    this.score += points;
    this.landed++;
    this.lastTrick = name;
    this.bestHeight = Math.max(this.bestHeight, this.maxH);
    if (!this.best || points > this.best.points) this.best = { name, points };
    this.emit('land', { quality: clean ? 'clean' : 'sketchy', name, points, stale, height: this.maxH, degrees });

    this.mode = 'ride';
    this.v = -this.side * speed * (clean ? 1 : c.sketchyKeep);
    this.turn(-this.side);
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
      const window = isLip ? this.c.popPerfect : this.c.pumpPerfect;
      return { t, lip: isLip, s, from: path[Math.max(0, path.length - 1 - Math.round(window / dt))] };
    };
    for (let t = dt; t < horizon; t += dt) {
      v += this.accel(s, v, dir) * dt;
      s += v * dt;
      path.push(s);
      if (Math.abs(s) >= lip && s * sign > 0) return found(t, Math.abs(v) >= this.c.minLaunch);
      if (v * sign <= 0) return Math.abs(s) > 0.6 ? found(t, false) : null;
    }
    return null;
  }
}
