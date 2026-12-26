// Turns simulation state into a scene: rider pose, camera, props, particles.
// Reads the sim, never changes it.
import { CELL, FAN_H, FAN_W, FOOT_Y, POSES, PROPS, YAWS, fanCell, freeHand, hex } from './sprites.js';
import { drawCue, drawGround, drawVerdict, meterSpot, verdictTime } from './cues.js';
import { LOOKS } from './looks.js';
import { crowdAt, hash, SLOT } from './crowd.js';
import { surfaceAt, slopeAt, lipS } from './sim.js';

const PX = 1 / 21; // metres per sprite pixel
const DEG = Math.PI / 180;
const YELLOW = [1, 0.82, 0.2], ORANGE = [1, 0.35, 0.2], WHITE = [1, 1, 1];
const hexRgb = (h) => hex(h).map((v) => v / 255);
// How fast the ride looks, from its upgrades: 0 plain, 4 and up ablaze.
const heatOf = ({ levels }) => Math.min(6, (levels.board || 0) + (levels.steep || 0) * 0.5 + (levels.special ? 1.5 : 0));
const FLAMES = [
  [[1, 0.95, 0.65], [1, 1, 1]], [[1, 0.82, 0.2], [1, 0.95, 0.65]], [[1, 0.6, 0.15], [1, 0.82, 0.2]],
  [[1, 0.35, 0.15], [1, 0.6, 0.15], [1, 0.82, 0.2]], [[0.25, 0.75, 1], [0.7, 0.97, 1], [1, 1, 1]],
];
const flames = (heat) => FLAMES[Math.min(4, Math.floor(heat))];
const lookOf = (sim) => LOOKS[sim.world.id];
const mod = (a, n) => ((a % n) + n) % n;
const near = (from, to) => from + mod(to - from + 180, 360) - 180;
// How closely the camera follows the rider across: more in a wide pipe, to keep them in view.
const follow = (c) => 1 - 2.7 / (c.flatHalf + c.radius);

export class View {
  constructor(reduceMotion, cueStyle) {
    this.cueStyle = cueStyle;
    this.cam = { x: 0, y: 4 };
    this.calm = reduceMotion;
    this.reset();
  }

  reset() {
    this.heading = 25;
    this.fakie = false;
    this.dir = 1;
    this.particles = [];
    this.trail = [];
    this.glow = 0;
    this.cue = null;
    this.spot = null; // where the meter was last drawn, from the camera
    this.verdict = null; // the cue, stopped where the player acted
    this.turnS = 1;
    this.lipHit = 0;
    this.shake = 0;
    this.rush = 0;
    this.zoom = 0; // 0 to 1, pulled back to show the stars
    this.ghosts = []; // where the rider just was, seen at high speed
    this.sparksDue = 0;
    this.thrown = []; // spectators in flight, shot or ridden into
    this.bullets = [];
    this.aim = 0; // where the blaster points, radians
    this.aimed = -9; // when it last had a target
    this.kick = 0; // and its recoil
    this.now = 0; // sim time last seen
    this.reaction = null; // { mood, t, z, power, time }
  }

  event(e, sim) {
    if (e.type === 'act') {
      // Held where it was last drawn, whatever the rider and camera do next.
      const [x, y] = this.spot || meterSpot(this.place(sim), follow(sim.c)).map((v, i) => v - (i ? this.cam.y : this.cam.x));
      this.verdict = { t: e.off, w: e.w, wide: this.cam.wide, jump: e.jump, quality: e.quality, age: 0, x, y };
    }
    // Steering again before the lip can still change a jump; the launch has the last word.
    if (e.type === 'launch' && this.verdict?.jump) this.verdict.quality = e.quality;
    if (e.type === 'shot') {
      const { c } = sim, [x, y] = this.gunAt(sim).hand, tx = e.side * (c.flatHalf + c.radius + e.out), ty = c.radius + 1;
      this.bullets.push({ from: [x, y, sim.z], to: [tx, ty, e.z], t: 0, fan: e });
      // Aim as seen on screen, where distance pulls everything towards the middle.
      this.aim = Math.atan2((ty - this.cam.y) * 0.35 - (y - this.cam.y), (tx - this.cam.x) * 0.35 - (x - this.cam.x));
      this.aimed = sim.t;
      this.kick = 1;
    }
    if (e.type === 'hit') {
      const [x, y] = surfaceAt(sim.c, e.s);
      this.throw(e.outfit, x, y + 1, e.z, (Math.sign(sim.v) || 1) * (7 + Math.random() * 4), 15, 27);
      this.burst(sim, 16, 4);
      this.sparkle(x, y + 1, e.z, 12, 5);
      if (!this.calm) this.shake = Math.max(this.shake, 0.2);
    }
    if (e.type === 'upgrade' && (e.id === 'board' || e.id === 'special')) {
      // The ride catches fire, a hotter colour each time.
      const { x, y } = this.foot(sim), heat = heatOf(sim), colors = flames(heat);
      for (let i = 0; i < 26 + heat * 10; i++) {
        const a = Math.random() * Math.PI * 2, v = 3 + Math.random() * (4 + heat);
        this.particles.push({ x, y, z: sim.z + 0.2, vx: Math.cos(a) * v, vy: Math.sin(a) * v + 3, vz: Math.random() * 3, drag: 2, life: 0.5 + Math.random() * 0.5, size: 0.16 + Math.random() * 0.14, color: colors[i % colors.length], shrink: 0.4 });
      }
    }
    if (e.type === 'boost' || e.type === 'saved') {
      const [x, y] = this.place(sim);
      this.sparkle(x, y + 0.5, sim.z, 22, 6);
    }
    if (e.type === 'shockwave') {
      // A ring racing out along the pipe and up over both lips.
      const { c } = sim;
      for (let i = 0; i < 44; i++) {
        const a = (i / 44) * Math.PI * 2;
        this.particles.push({ x: Math.cos(a) * (c.flatHalf + c.radius), y: c.radius + 0.4, z: sim.z + 4 + Math.sin(a) * 4, vx: Math.cos(a) * 9, vy: 4, vz: 12 + Math.sin(a) * 14, drag: 1.5, life: 0.5, size: 0.24, color: i % 2 ? [0.3, 0.95, 1] : WHITE });
      }
      if (!this.calm) this.shake = Math.max(this.shake, 0.35);
    }
    if (e.type === 'star') {
      const star = sim.stars[sim.starsHeld - 1];
      this.sparkle(this.starX(sim, star), sim.c.radius + star.h, star.z, e.big ? 34 : 12, e.big ? 7 : 4);
    }
    if (e.type === 'turn') this.dir = e.dir;
    if (e.type === 'land') {
      this.heading -= sim.spin;
      const plain = near(this.heading, this.target(false)), other = near(this.heading, this.target(true));
      this.fakie = Math.abs(other - this.heading) < Math.abs(plain - this.heading);
      this.burst(sim, e.quality === 'clean' ? 18 : 30, 3);
      if (!this.calm) this.shake = Math.min(0.25, e.height * 0.05);
    }
    // The crowd answers the trick: bigger tricks get louder, longer, higher cheers.
    if (e.type === 'land') {
      const power = Math.min(1, 0.25 + e.points / 5000);
      this.reaction = { mood: 'cheer', t: sim.t, z: sim.z, power, time: 0.8 + power * 1.8 };
      if (power > 0.6 && e.quality === 'clean') this.confetti(sim);
    }
    if (e.type === 'bail') this.reaction = { mood: 'shock', t: sim.t, z: sim.z, power: 1, time: 1.6 };
    if (e.type === 'done') this.reaction = { mood: 'cheer', t: sim.t, z: sim.z, power: 1, time: 1e9 };
    if (e.type === 'launch') this.burst(sim, e.quality === 'perfect' ? 26 : 12, 4, e.quality === 'perfect' ? YELLOW : undefined);
    if (e.type === 'pump' && e.quality === 'perfect') this.burst(sim, 14, 3, YELLOW);
    if (e.type === 'bail') {
      this.heading -= sim.spin;
      this.burst(sim, 50, 5);
      if (!this.calm) this.shake = 0.5;
    }
  }

  /** Someone sent flying: from [x, y, z] at a given speed, spinning as they go. */
  throw(outfit, x, y, z, vx, vy, vz) {
    this.thrown.push({ outfit, x, y, z, vx, vy, vz, spin: (vx > 0 ? -1 : 1) * 11, t: 0 });
  }

  /** Stars hang over the lip, in the line the rider flies. */
  starX(sim, star) {
    return sim.side * (sim.c.flatHalf + sim.c.radius - 0.8 - Math.min(star.h, 3) * 0.2);
  }

  sparkle(x, y, z, count, speed) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      this.particles.push({
        x, y, z, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed + 2, vz: 11, drag: 2,
        life: 0.35 + Math.random() * 0.3, size: 0.14 + Math.random() * 0.08, color: i % 3 ? YELLOW : WHITE,
      });
    }
  }

  confetti(sim) {
    const { c } = sim, colors = [[1, 0.18, 0.53], [1, 0.81, 0.2], [0.13, 0.7, 0.84], [0.94, 0.27, 0.17]];
    for (let i = 0; i < 70; i++) {
      const side = i % 2 ? 1 : -1;
      this.particles.push({
        x: side * (c.flatHalf + c.radius + 1.5 + Math.random() * 2), y: c.radius + 1.8, z: sim.z + 2 + Math.random() * 26,
        vx: -side * Math.random() * 3, vy: 5 + Math.random() * 5, vz: Math.random() * 6, drag: 1.6,
        life: 1.2 + Math.random() * 0.8, size: 0.12 + Math.random() * 0.08, color: colors[i % 4],
      });
    }
  }

  /** What one spectator is doing. A reaction ripples outward from where it happened. */
  mood(sim, z, n) {
    const r = this.reaction;
    if (r) {
      const since = sim.t - r.t - Math.abs(z - r.z) / 60 - n * 0.15;
      if (since > 0 && since < r.time * (0.7 + n * 0.5)) return [r.mood, r.power, since];
    }
    if (sim.mode === 'air' && Math.abs(z - sim.z) < 45) {
      // Arms go up along the pipe once a jump is clearly a big one.
      if (sim.maxH > 3 + n * 2.5) return ['cheer', 0.35, sim.airT];
      if (sim.airT > 0.1 + n * 0.25) return ['watch', 0, 0];
    }
    return ['idle', 0, 0];
  }

  target(fakie) {
    return (this.dir > 0 ? 25 : 155) + (fakie ? 180 : 0);
  }

  place(sim) {
    const { c } = sim;
    if (sim.mode === 'air' || sim.mode === 'stall') {
      const x = c.flatHalf + c.radius - 0.8 - Math.max(0, Math.min(sim.h, 3)) * 0.2;
      return [sim.side * x, c.radius + sim.h];
    }
    const [x, y] = surfaceAt(c, sim.s), a = slopeAt(c, sim.s);
    return [x - Math.sin(a) * 0.8, y + Math.cos(a) * 0.8];
  }

  burst(sim, count, speed, color = lookOf(sim).dust) {
    const [x, y] = this.place(sim);
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x, y: y - 0.3, z: sim.z + (Math.random() - 0.5),
        vx: (Math.random() - 0.5) * speed * 1.6 - Math.sign(x) * speed * 0.4,
        vy: Math.random() * speed, vz: (Math.random() - 0.3) * speed,
        life: 0.4 + Math.random() * 0.5, size: 0.08 + Math.random() * 0.1, color,
      });
    }
  }

  update(sim, dt, cam) {
    const { c } = sim;
    this.cam = cam;
    // While cards are up the ride stands still, and everything around it settles.
    const moving = sim.t !== this.now;
    this.now = sim.t;
    const riding = sim.mode === 'ride' || sim.mode === 'stall';
    if (riding) {
      const to = near(this.heading, this.target(this.fakie));
      this.heading += (to - this.heading) * Math.min(1, dt * 11);
      if (moving && Math.abs(sim.v) > 4 && Math.random() < Math.abs(sim.v) * dt * 5) this.burst(sim, 1, 1.2);
      const last = this.trail.at(-1);
      if (!last || sim.z - last.z > 0.12) this.trail.push({ s: sim.s, z: sim.z, cut: this.cut });
      this.cut = false;
    } else this.cut = true;
    while (this.trail.length && sim.z - this.trail[0].z > 12) this.trail.shift();

    this.blaze(sim, dt, moving);
    for (const p of this.particles) {
      p.life -= dt; p.vy -= 12 * dt;
      if (p.drag) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; p.vz *= k; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    }
    for (const b of this.bullets) {
      b.t += dt / 0.13;
      if (b.t < 1) continue;
      const [x, y, z] = b.to;
      this.sparkle(x, y + 0.4, z, 8, 3);
      if (!b.fan.falls) this.throw(b.fan.outfit, x, y, z, b.fan.side * 8, 9, 14);
    }
    this.bullets = this.bullets.filter((b) => b.t < 1);
    for (const f of this.thrown) {
      f.t += dt; f.vy -= 20 * dt;
      f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
    }
    this.thrown = this.thrown.filter((f) => f.t < 0.9);
    this.kick *= Math.exp(-dt * 14);
    this.particles = this.particles.filter((p) => p.life > 0).slice(-400);

    this.cue = this.findCue(sim);
    if (this.verdict && ((this.verdict.age += dt) > verdictTime(this.verdict.quality) || (this.cue && this.verdict.age > 0.4))) this.verdict = null;
    this.glow = this.cue?.jump ? Math.min(1, 1.1 - this.cue.t / 0.6) : 0;

    const [x, y] = this.place(sim), k = 1 - Math.exp(-dt * 10);
    cam.x += (x * follow(c) - cam.x) * k;
    // The higher the jump, the further back the view goes, on its way up to the stars.
    const height = sim.mode === 'air' ? Math.max(0, Math.min(1, (sim.h - 3) / (c.starFrom - 3))) : 0;
    this.zoom += (height * height * (3 - 2 * height) - this.zoom) * (1 - Math.exp(-dt * 6));
    // Very high jumps are followed all the way up.
    cam.y += (Math.max(3.4 + y * 0.62 + this.zoom * 1.2, y - 0.9) - cam.y) * k;
    // The view widens with speed.
    const speed = this.calm ? 0 : Math.min(1, Math.abs(sim.mode === 'air' ? sim.vy : sim.v) / 20);
    this.rush += (speed - this.rush) * (1 - Math.exp(-dt * 5));
    cam.wide = 1 + this.rush * 0.16 + this.zoom * 0.28;
    this.shake = this.shake < 0.004 ? 0 : this.shake * Math.exp(-dt * (moving ? 9 : 25));
    cam.shake = this.shake;
    if (this.cue) {
      const [mx, my] = meterSpot([x, y], follow(c));
      this.spot = [mx - cam.x, my - cam.y];
    }
  }

  /** Where to draw something so it stays put on screen, and its size, as the view widens. */
  pin({ x, y, wide }) {
    const { pitch } = this.cam, c = Math.cos(pitch), s = Math.sin(pitch), away = 8.9; // metres from camera to meter
    const depth = away * c - y * s, up = ((y * c + away * s) / depth) * (this.cam.wide / wide);
    const y1 = (away * (up * c - s)) / (c + up * s), k = ((away * c - y1 * s) / depth) * (this.cam.wide / wide);
    return [this.cam.x + x * k, this.cam.y + y1, k];
  }

  /** The bottom of the board, or whatever is being ridden. */
  foot(sim) {
    const f = this.figure(sim), down = (FOOT_Y - CELL / 2) * PX;
    return { ...f, x: f.x + Math.sin(f.roll) * down, y: f.y - Math.cos(f.roll) * down };
  }

  /** Flames streaming off a fast ride, and the ghosts it leaves. */
  blaze(sim, dt, moving) {
    const heat = heatOf(sim), air = sim.mode === 'air', speed = air ? 9 : Math.abs(sim.v);
    const f = this.foot(sim);
    this.ghosts.push({ x: f.x, y: f.y, t: sim.t });
    while (this.ghosts.length && sim.t - this.ghosts[0].t > 0.2) this.ghosts.shift();
    if (!heat || !moving || speed < 5 || sim.mode === 'bail' || sim.mode === 'done') return;
    const back = this.ghosts[0], gone = Math.max(0.05, sim.t - back.t), colors = flames(heat);
    const [vx, vy] = [(back.x - f.x) / gone, (back.y - f.y) / gone]; // back the way it came
    this.sparksDue += dt * heat * (this.calm ? 6 : 34) * Math.min(1, speed / 14);
    for (; this.sparksDue >= 1; this.sparksDue--) {
      const k = Math.random(), wide = (Math.random() - 0.5) * (1.5 + heat * 0.4);
      this.particles.push({
        x: f.x + vx * dt * k + (Math.random() - 0.5) * 0.7, y: f.y + vy * dt * k + 0.1, z: sim.z + Math.random() * 0.5,
        vx: vx * 0.25 + wide, vy: vy * 0.25 + wide * 0.6 + 3.5, vz: sim.c.forwardSpeed * 0.75, drag: 1.5,
        life: 0.22 + Math.random() * (0.18 + heat * 0.05), size: 0.13 + Math.random() * (0.1 + heat * 0.035), color: colors[Math.floor(Math.random() * colors.length)], shrink: 0.3,
      });
    }
  }

  /** Lines of rushing air round the edges of the view. */
  streaks(r, sim) {
    const heat = heatOf(sim), { c } = sim;
    if (heat < 1 || this.calm || sim.mode === 'bail' || sim.mode === 'done') return;
    const [cr, cg, cb] = flames(heat)[0], span = 60, reach = c.flatHalf + c.radius;
    for (let i = 0; i < heat * 9; i++) {
      const a = hash(i * 1.7), b = hash(i * 4.3), z = 8 - mod(b * span - sim.z * (1.6 + a * 0.8), span), side = i % 2 ? 1 : -1;
      const x = this.cam.x + side * (2.6 + a * reach), y = Math.max(c.radius * 0.3, this.cam.y - 1.5) + (b * 7 - 1.5), long = 2 + heat * 0.7, w = 0.045 + a * 0.035;
      const seen = Math.min(1, (z + span - 8) / 25) * Math.min(1, Math.max(0, (6 - z) / 5)) * Math.min(0.85, 0.3 + heat * 0.13);
      if (seen > 0.02) r.quad([[x - w, y + w, z], [x + w, y + w, z], [x - w, y - w, z - long], [x + w, y - w, z - long]], null, [cr, cg, cb, seen]);
    }
  }

  /** What the player should do next, gone as soon as they have done it. */
  findCue(sim) {
    const { c } = sim, lip = lipS(c);
    if (sim.mode === 'stall') return { t: sim.timer - c.popLate - c.lead, w: sim.windows(), jump: true, dir: 0, s: sim.s, from: sim.s - sim.side };
    if (sim.mode !== 'ride') return null;
    // Just past the turn and not switched yet: still time, but late.
    const since = sim.t - sim.apexT;
    const w = sim.windows(sim.z - c.forwardSpeed * since);
    if (sim.cued && !sim.pumpUsed && !sim.answer && since < w.good - c.lead) return { t: -since - c.lead, w, jump: false, dir: sim.apexDir, s: this.turnS, from: this.turnS };
    const next = sim.predict(0.6), way = Math.sign(sim.v);
    if (!next || sim.dir === -way || ((next.lip || sim.answer) && sim.dir !== way)) return null;
    this.turnS = next.s;
    return { t: next.t - c.lead, w: sim.windows(sim.z + c.forwardSpeed * next.t), jump: next.lip, dir: -way, s: Math.min(lip, Math.abs(next.s)) * way, from: next.from };
  }

  scene(sim) {
    const side = Math.sign(sim.v) || sim.side;
    // The ground in view, nearest first: how far ahead each section starts, and its look.
    const zones = sim.sections.map(({ from, ground }) => [from - sim.z, ground.kind])
      .filter(([d], i, all) => d < 200 && (all[i + 1]?.[0] ?? 1e9) > -15).slice(0, 3);
    return {
      look: lookOf(sim), time: this.calm ? 0 : sim.t, config: sim.c, z: sim.z, zones,
      glow: this.glow, glowSide: side, glowColor: this.cue && Math.abs(this.cue.t) <= this.cue.w.perfect ? YELLOW : ORANGE,
      ground: (r) => this.ground(r, sim),
      sprites: (r) => { this.props(r, sim); this.drift(r, sim); this.stars(r, sim); this.gifts(r, sim); this.fallen(r, sim); this.rider(r, sim); this.gun(r, sim); this.sparks(r, sim); },
      overlay: (r) => {
        const v = this.verdict;
        if (v) drawVerdict(this.cueStyle, r, v, ...this.pin(v), this.calm);
        else drawCue(this.cueStyle, r, this.cue, sim.c, this.place(sim), meterSpot(this.place(sim), follow(sim.c)));
      },
    };
  }

  patch(r, c, s0, s1, z0, z1, color) {
    const at = (s, z) => {
      const [x, y] = surfaceAt(c, s), a = slopeAt(c, s);
      return [x - Math.sin(a) * 0.03, y + Math.cos(a) * 0.03, z];
    };
    r.quad([at(s0[0], z0), at(s0[1], z0), at(s1[0], z1), at(s1[1], z1)], null, color);
  }

  ground(r, sim) {
    const heat = heatOf(sim), w = 0.11 * (1 + heat * 0.3), lip = lipS(sim.c);
    const [hot] = flames(heat), k = Math.min(0.85, heat * 0.22); // the track glows as the ride gets faster
    const trail = lookOf(sim).trail.map((v, i) => (i < 3 ? v + (hot[i] - v) * k : v));
    this.streaks(r, sim);
    for (let i = 1; i < this.trail.length; i++) {
      const a = this.trail[i - 1], b = this.trail[i];
      if (!b.cut) this.patch(r, sim.c, [a.s - w, a.s + w], [b.s - w, b.s + w], sim.z - a.z, sim.z - b.z, trail);
    }
    drawGround(this.cueStyle, r, this.cue, sim.c);
    const s = sim.mode === 'air' ? sim.side * (lip - 0.5) : sim.s;
    const size = sim.mode === 'air' ? Math.max(0.25, 0.7 - sim.h * 0.07) : 0.7;
    for (const [hw, hd] of [[1, 0.25], [0.75, 0.42]]) {
      this.patch(r, sim.c, [s - size * hw, s + size * hw], [s - size * hw, s + size * hw], size * hd, -size * hd, [0.1, 0.25, 0.45, 0.35]);
    }
  }

  props(r, sim) {
    const { c } = sim, edge = c.flatHalf + c.radius, base = c.radius, { scenery } = lookOf(sim);
    const stand = (name, x, z, k = 1) => {
      const [u, v, w, h] = PROPS[name];
      r.billboard(x, base + (h * PX * k) / 2 - 0.1, sim.z - z, w * PX * k, h * PX * k, [u, v, w, h], [1, 1, 1, fade(z)]);
    };
    // Scenery fades in far away and out as it reaches the camera.
    const fade = (z) => Math.max(0, Math.min(1, (sim.z + 150 - z) / 40, (z - sim.z + 7) / 3));
    for (let i = Math.ceil((sim.z + 150) / SLOT); i * SLOT > sim.z - 10; i--) {
      for (const side of [-1, 1]) {
        scenery.forEach(([name, back, spread, size, more, chance], k) => {
          if (hash(i * 5.3 + side * 1.9 + k * 7.7) > chance) return;
          const n = hash(i * 2 + side * 0.31 + k * 3.1);
          stand(name, side * (edge + back + n * spread), i * SLOT + n * 2, size + hash(i + side + k) * more);
        });
        for (const { id, z: fz, m, out, outfit } of crowdAt(i, side, c.runLength)) {
          if (sim.down.has(id)) {
            // Still standing until the shot lands.
            if (!this.bullets.some((b) => b.fan.ids.includes(id))) continue;
          }
          const [mood, power, since] = this.mood(sim, fz, m);
          const beat = since * (7 + m * 2), jump = this.calm ? 0 : Math.abs(Math.sin(beat)) * (0.1 + power * 0.5);
          const pose = mood === 'cheer' && !this.calm && Math.sin(beat * 0.5) > 0 ? 'cheer2' : mood;
          const [u, v, w, h] = fanCell(outfit, pose);
          const sway = mood === 'idle' && !this.calm ? Math.sin(sim.t * 2 + m * 20) * 0.02 : 0;
          r.billboard(side * (edge + out), base + (FAN_H * PX) / 2 - 0.1 + (mood === 'cheer' ? jump : sway),
            sim.z - fz, FAN_W * PX, FAN_H * PX, side < 0 ? [u, v, w, h] : [u + w, v, -w, h], [1, 1, 1, fade(fz)]);
        }
      }
      if (i % 5 === 0) { stand('flag', edge + 0.6, i * 3); stand('flag', -edge - 0.3, i * 3); }
    }
    for (const z of [14, c.runLength]) {
      if (z < sim.z - 8 || z > sim.z + 150) continue;
      for (const side of [-1, 1]) stand('post', side * (edge + 1), z, 2);
      const [u, v, w, h] = PROPS.banner;
      r.billboard(0, base + 7, sim.z - z, edge * 2 + 2.6, 2.2, [u, v, w, h], [1, 1, 1, fade(z)]);
    }
  }

  /** Bubbles rising or seeds floating, the same ones in the same places every time. */
  drift(r, sim) {
    const { drift } = lookOf(sim);
    if (!drift) return;
    const { color, rise, size } = drift, t = this.calm ? 0 : sim.t;
    for (let i = Math.floor(sim.z / 1.5); i * 1.5 < sim.z + 55; i++) {
      const a = hash(i * 1.3), b = hash(i * 2.9), z = i * 1.5, y = mod(b * 14 + t * rise * (0.6 + a), 14);
      const seen = Math.max(0, Math.min(1, y, (14 - y) / 3, (z - sim.z + 2) / 4, (sim.z + 55 - z) / 15));
      const k = size * (0.6 + b);
      r.billboard((a - 0.5) * 26 + Math.sin(t + i) * 0.4, y, sim.z - z, k, k, null, [...color, seen * 0.75]);
    }
  }

  /** A boost on its way from someone in the crowd to the rider. */
  gifts(r, sim) {
    const { gift, c } = sim;
    if (!gift || gift.got || sim.mode !== 'air') return;
    const k = Math.min(1, sim.airT / gift.at), [x, y] = this.place(sim), [u, v, w, h] = PROPS[gift.kind];
    const from = [gift.fan.side * (c.flatHalf + c.radius + gift.fan.out), c.radius + 1.8, gift.fan.z];
    const at = [x, y + 0.6, sim.z].map((to, i) => from[i] + (to - from[i]) * k);
    r.billboard(at[0], at[1] + Math.sin(k * Math.PI) * 1.5, sim.z - at[2] + 0.42, w * PX * 1.1, h * PX * 1.1, [u, v, w, h], [1, 1, 1, 1], this.calm ? 0 : (1 - k) * 9);
  }

  stars(r, sim) {
    if (sim.mode !== 'air') return;
    const { c } = sim;
    for (const [i, star] of sim.stars.entries()) {
      if (star.got) continue;
      // They come out of the haze as the rider climbs towards them.
      const shows = sim.starShows(star);
      if (!shows) continue;
      const [u, v, w, h] = PROPS[star.big ? 'bigstar' : 'star'];
      const size = PX * (star.big ? 1.7 : 1.15), bob = this.calm ? 0 : Math.sin(sim.t * 5 + i) * 0.06;
      r.billboard(this.starX(sim, star), c.radius + star.h + bob, sim.z - star.z, w * size, h * size, [u, v, w, h],
        [1, 1, 1, shows], this.calm ? 0 : Math.sin(sim.t * 3 + i * 0.7) * 0.15);
    }
  }

  /** Spectators in the pipe, and those sent flying. */
  fallen(r, sim) {
    const { c } = sim, w = FAN_W * PX, h = FAN_H * PX;
    for (const f of sim.fallers) {
      const near = Math.max(0, Math.min(1, (f.z - sim.z + 2.5) / 2)); // gone before they block the view
      if (!near) continue;
      const [x, y] = surfaceAt(c, f.s), a = slopeAt(c, f.s), up = 0.95;
      // Head over heels while sliding fast, then sitting up and waving.
      const speed = Math.min(1, Math.abs(f.v) / 5), roll = this.calm ? a : a - Math.sign(f.v) * f.t * 7 * (speed > 0.5 ? 1 : 0);
      const cell = fanCell(f.outfit, speed > 0.5 || Math.sin(f.t * 9) > 0 ? 'shock' : 'cheer2');
      r.billboard(x - Math.sin(a) * up, y + Math.cos(a) * up, sim.z - f.z, w, h, cell, [1, 1, 1, near], roll);
    }
    for (const f of this.thrown) {
      r.billboard(f.x, f.y, sim.z - f.z, w, h, fanCell(f.outfit, 'shock'), [1, 1, 1, Math.min(1, (0.9 - f.t) * 4)], this.calm ? 0 : f.spin * f.t);
    }
  }

  /** How the rider is drawn just now: [x, y] of the middle of the cell, lean, pose and heading. */
  figure(sim) {
    const { c } = sim;
    const [x, y] = this.place(sim);
    let roll = slopeAt(c, sim.s), yaw = this.heading, pose = 'ride';
    if (sim.mode === 'air') {
      yaw -= sim.spin;
      roll *= 1 - 0.8 * Math.sin(Math.PI * Math.min(1, sim.airT / sim.airTime));
      pose = sim.grab || 'air';
    } else if (sim.mode === 'bail') {
      pose = 'bail';
      const left = Math.max(0, sim.timer / c.bailTime);
      if (!this.calm) roll += sim.side * left * left * 9;
      yaw += left * 500;
    } else if (sim.mode === 'stall' || (sim.dir && sim.dir === Math.sign(sim.v))) pose = 'crouch';
    const col = mod(Math.round((yaw * DEG) / ((Math.PI * 2) / YAWS)), YAWS);
    // The cell is centred on the body, about 17 pixels above the board.
    const up = (FOOT_Y - 17 - CELL / 2) * PX;
    return { x: x - Math.sin(roll) * up, y: y + Math.cos(roll) * up, roll, pose, col, special: Boolean(sim.levels.special) };
  }

  /** The free hand, and the way it points the blaster: at the last target, then back to rest. */
  gunAt(sim) {
    const f = this.figure(sim), [px, py, depth] = freeHand(lookOf(sim), f.pose, f.col, f.special);
    const dx = (px - CELL / 2) * PX, dy = (CELL / 2 - py) * PX, c = Math.cos(f.roll), s = Math.sin(f.roll);
    const rest = f.roll + (dx < 0 ? Math.PI - 0.4 : 0.4);
    return { hand: [f.x + dx * c - dy * s, f.y + dx * s + dy * c], aim: sim.t - this.aimed < 0.45 ? this.aim : rest, front: depth >= 0 };
  }

  /** Held in whichever hand is free, and turned to face what it shoots. */
  gun(r, sim) {
    for (const { from, to, t, fan } of this.bullets) {
      const at = from.map((a, i) => a + (to[i] - a) * t), k = fan.big ? 2.6 : 1, ball = fan.big ? hexRgb(lookOf(sim).ball) : YELLOW;
      const y = at[1] + (fan.big ? Math.sin(t * Math.PI) * 0.8 : 0);
      r.billboard(at[0], y, sim.z - at[2] + 0.5, 0.34 * k, 0.34 * k, null, [0.06, 0.1, 0.2, 1]);
      r.billboard(at[0], y, sim.z - at[2] + 0.51, 0.34 * k - 0.12, 0.34 * k - 0.12, null, [...ball, 1]);
    }
    if (!sim.levels.gun) return;
    const { hand, aim, front } = this.gunAt(sim), [name, gx, gy] = sim.levels.cannon ? ['cannon', 8, 7] : ['gun', 7, 5];
    const [u, v, w, h] = PROPS[name], left = Math.cos(aim) < 0, roll = left ? aim + Math.PI : aim;
    // From the grip to the middle of the picture, and back a little with each shot.
    const size = PX * 0.85, dx = (left ? -gx : gx) * size, dy = gy * size, c = Math.cos(roll), s = Math.sin(roll), back = this.kick * 0.3;
    r.billboard(hand[0] + dx * c - dy * s - Math.cos(aim) * back, hand[1] + dx * s + dy * c - Math.sin(aim) * back, front ? 0.41 : 0.39,
      w * size, h * size, left ? [u + w, v, -w, h] : [u, v, w, h], [1, 1, 1, 1], roll);
  }

  rider(r, sim) {
    const { x, y, roll, pose, col, special } = this.figure(sim);
    const cell = [col * CELL, (POSES.indexOf(pose) + (special ? POSES.length : 0)) * CELL, CELL, CELL];
    // From the third pick on, the rider is too fast for the eye.
    const heat = heatOf(sim), now = this.ghosts.at(-1);
    if (heat >= 3 && now && !this.calm && sim.mode !== 'bail') for (const [age, seen] of [[0.045, 0.4], [0.09, 0.25], [0.135, 0.13]].slice(0, Math.floor(heat) - 1)) {
      const g = this.ghosts.find((p) => p.t >= now.t - age);
      const [cr, cg, cb] = flames(heat)[0];
      if (g && g !== now) r.billboard(x + g.x - now.x, y + g.y - now.y, 0.36 - age, CELL * PX, CELL * PX, cell, [cr, cg, cb, seen], roll);
    }
    r.billboard(x, y, 0.4, CELL * PX, CELL * PX, cell, WHITE.concat(1), roll);
  }

  sparks(r, sim) {
    for (const p of this.particles) {
      const size = p.shrink ? p.size * Math.min(1, p.life / p.shrink + 0.15) : p.size;
      r.billboard(p.x, p.y, sim.z - p.z + 0.4, size, size, null, [...p.color, 1]);
    }
  }
}
