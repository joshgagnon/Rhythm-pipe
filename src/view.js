// Turns simulation state into a scene: rider pose, camera, props, particles.
// Reads the sim, never changes it.
import { CELL, FOOT_Y, POSES, PROPS, YAWS } from './sprites.js';
import { surfaceAt, slopeAt, lipS } from './sim.js';

const PX = 1 / 21; // metres per sprite pixel
const DEG = Math.PI / 180;
const YELLOW = [1, 0.82, 0.2], ORANGE = [1, 0.35, 0.2], WHITE = [1, 1, 1];
const mod = (a, n) => ((a % n) + n) % n;
const near = (from, to) => from + mod(to - from + 180, 360) - 180;
const hash = (n) => mod(Math.sin(n * 127.1) * 43758.5453, 1);

export class View {
  constructor(reduceMotion) {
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
    this.lipHit = 0;
    this.shake = 0;
  }

  event(e, sim) {
    if (e.type === 'turn') this.dir = e.dir;
    if (e.type === 'land') {
      this.heading -= sim.spin;
      const plain = near(this.heading, this.target(false)), other = near(this.heading, this.target(true));
      this.fakie = Math.abs(other - this.heading) < Math.abs(plain - this.heading);
      this.burst(sim, e.quality === 'clean' ? 18 : 30, 3);
      if (!this.calm) this.shake = Math.min(0.25, e.height * 0.05);
    }
    if (e.type === 'launch') this.burst(sim, e.quality === 'perfect' ? 26 : 12, 4, e.quality === 'perfect' ? YELLOW : WHITE);
    if (e.type === 'pump' && e.quality === 'perfect') this.burst(sim, 14, 3, YELLOW);
    if (e.type === 'bail') {
      this.heading -= sim.spin;
      this.burst(sim, 50, 5);
      if (!this.calm) this.shake = 0.5;
    }
  }

  target(fakie) {
    return (this.dir > 0 ? 25 : 155) + (fakie ? 180 : 0);
  }

  place(sim) {
    const { c } = sim;
    if (sim.mode === 'air') {
      const x = c.flatHalf + c.radius - 0.8 - Math.min(sim.h, 3) * 0.2;
      return [sim.side * x, c.radius + sim.h];
    }
    const [x, y] = surfaceAt(c, sim.s), a = slopeAt(c, sim.s);
    return [x - Math.sin(a) * 0.8, y + Math.cos(a) * 0.8];
  }

  burst(sim, count, speed, color = WHITE) {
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
    const riding = sim.mode === 'ride' || sim.mode === 'stall';
    if (riding) {
      const to = near(this.heading, this.target(this.fakie));
      this.heading += (to - this.heading) * Math.min(1, dt * 7);
      if (Math.abs(sim.v) > 4 && Math.random() < Math.abs(sim.v) * dt * 5) this.burst(sim, 1, 1.2);
      const last = this.trail.at(-1);
      if (!last || sim.z - last.z > 0.12) this.trail.push({ s: sim.s, z: sim.z, cut: this.cut });
      this.cut = false;
    } else this.cut = true;
    while (this.trail.length && sim.z - this.trail[0].z > 12) this.trail.shift();

    for (const p of this.particles) {
      p.life -= dt; p.vy -= 9 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0).slice(-300);

    this.next = sim.predict();
    const ready = this.next?.lip && sim.dir === Math.sign(sim.v);
    this.ringColor = !ready ? WHITE : this.next.t <= sim.c.popPerfect ? YELLOW : ORANGE;
    this.glow = sim.mode === 'stall' ? 1 : ready ? 1 - this.next.t / 0.8 : 0;

    const [x, y] = this.place(sim), k = 1 - Math.exp(-dt * 7);
    cam.x += (x * 0.55 - cam.x) * k;
    cam.y += (3.4 + y * 0.62 - cam.y) * k;
    this.shake *= Math.exp(-dt * 9);
    cam.shake = this.shake;
  }

  scene(sim) {
    const side = Math.sign(sim.v) || sim.side;
    return {
      config: sim.c, z: sim.z,
      glow: this.glow, glowSide: side, glowColor: this.glow ? (sim.mode === 'stall' ? YELLOW : this.ringColor) : WHITE,
      ground: (r) => this.ground(r, sim),
      sprites: (r) => { this.props(r, sim); this.rider(r, sim); this.sparks(r, sim); },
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
    const w = 0.11, blue = [0.3, 0.58, 0.8, 0.75], lip = lipS(sim.c);
    for (let i = 1; i < this.trail.length; i++) {
      const a = this.trail[i - 1], b = this.trail[i];
      if (!b.cut) this.patch(r, sim.c, [a.s - w, a.s + w], [b.s - w, b.s + w], sim.z - a.z, sim.z - b.z, blue);
    }
    const s = sim.mode === 'air' ? sim.side * (lip - 0.5) : sim.s;
    const size = sim.mode === 'air' ? Math.max(0.25, 0.7 - sim.h * 0.07) : 0.7;
    for (const [hw, hd] of [[1, 0.25], [0.75, 0.42]]) {
      this.patch(r, sim.c, [s - size * hw, s + size * hw], [s - size * hw, s + size * hw], size * hd, -size * hd, [0.1, 0.25, 0.45, 0.35]);
    }
  }

  props(r, sim) {
    const { c } = sim, edge = c.flatHalf + c.radius, base = c.radius;
    const stand = (name, x, z, k = 1, hop = 0) => {
      const [u, v, w, h] = PROPS[name];
      r.billboard(x, base + (h * PX * k) / 2 - 0.1 + hop, sim.z - z, w * PX * k, h * PX * k, [u, v, w, h], [1, 1, 1, fade(z)]);
    };
    // Scenery fades in far away and out as it reaches the camera.
    const fade = (z) => Math.max(0, Math.min(1, (sim.z + 150 - z) / 40, (z - sim.z + 7.5) / 2.5));
    for (let i = Math.ceil((sim.z + 150) / 3); i * 3 > sim.z - 10; i--) {
      for (const side of [-1, 1]) {
        const n = hash(i * 2 + side * 0.31);
        const z = i * 3 + n * 2;
        stand(n > 0.5 ? 'pine' : 'pine2', side * (edge + 4.5 + n * 17), z, 1.3 + hash(i + side) * 0.9);
        const crowd = z < 25 || z > c.runLength - 35 || hash(Math.floor(i / 6) + side * 9) > 0.72;
        if (crowd && hash(i * 5 + side) > 0.35) {
          const hop = this.calm ? 0 : Math.abs(Math.sin(sim.t * 5 + n * 9)) * 0.16;
          stand((n * 10) % 1 > 0.5 ? 'fan' : 'fan2', side * (edge + 1.3 + n * 2), z, 1, hop);
        }
      }
      if (i % 5 === 0) { stand('flag', edge + 0.6, i * 3); stand('flag', -edge - 0.3, i * 3); }
    }
    for (const z of [14, c.runLength]) {
      if (z < sim.z - 8 || z > sim.z + 150) continue;
      for (const side of [-1, 1]) stand('post', side * (edge + 1), z, 2);
      const [u, v, w, h] = PROPS.banner;
      r.billboard(0, base + 7, sim.z - z, edge * 2 + 2.6, 2.6, [u, v, w, h], [1, 1, 1, fade(z)]);
    }
  }

  rider(r, sim) {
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
    r.billboard(x - Math.sin(roll) * up, y + Math.cos(roll) * up, 0.4, CELL * PX, CELL * PX,
      [col * CELL, POSES.indexOf(pose) * CELL, CELL, CELL], WHITE.concat(1), roll);
  }

  sparks(r, sim) {
    for (const p of this.particles) r.billboard(p.x, p.y, sim.z - p.z + 0.4, p.size, p.size, null, [...p.color, 1]);
    // Timing ring: closes onto the rider as the turn or the lip arrives.
    if (!this.next || sim.energy < 0.12) return;
    const [x, y] = this.place(sim), radius = 1.25 + this.next.t * 3.2, z = 0.6;
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      r.billboard(x + Math.cos(a) * radius, y + Math.sin(a) * radius, z, 0.15, 0.15, null, [0.06, 0.1, 0.2, 1]);
      r.billboard(x + Math.cos(a) * radius, y + Math.sin(a) * radius, z + 0.01, 0.1, 0.1, null, [...this.ringColor, 1]);
    }
  }
}
