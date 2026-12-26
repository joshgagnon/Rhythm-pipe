// Touch, mouse and keyboard to { dir, grab }.
// Touch anywhere to place the stick, slide left or right of that point to steer.
// In the air, a quick tap grabs: each tap in the same jump moves to the next one.
// Tap with the same thumb, or with a second finger while the first keeps spinning.
import { GRABS } from './sim.js';

const TAP_TIME = 260; // milliseconds
const KEYS = {
  ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1,
  KeyJ: 'indy', KeyK: 'melon', KeyL: 'method', Digit1: 'indy', Digit2: 'melon', Digit3: 'method',
};

export class Input {
  constructor(surface, config) {
    this.config = config;
    this.held = new Map(); // key code -> -1 | 1 | grab name
    this.enabled = false;
    this.stick = null; // { id, x, y, dx, dy }; drawn where it was placed, id is null once lifted
    this.changedAt = 0; // when the latest steering event happened, in milliseconds
    this.reset();
    const capture = (id) => { try { surface.setPointerCapture(id); } catch { /* finger already gone */ } };

    surface.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (!this.enabled) return;
      capture(e.pointerId);
      if (this.airborne && this.stick?.id != null) {
        this.taps++;
        this.tapFinger = e.pointerId;
        return;
      }
      this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY, cx: e.clientX, dx: 0, dy: 0, at: e.timeStamp, moved: false };
    });
    surface.addEventListener('pointermove', (e) => {
      const k = this.stick;
      if (!k || k.id !== e.pointerId) return;
      this.changedAt = e.timeStamp;
      // Past its reach the middle is dragged along, so turning back never has to
      // retrace a long slide. The drawn stick stays where it was placed.
      const { stickDead } = config, reach = Math.max(config.stickReach, stickDead + 6), x = e.clientX - k.cx;
      const was = Math.abs(k.dx) >= stickDead ? Math.sign(k.dx) : 0;
      if (Math.abs(x) > reach) k.cx = e.clientX - Math.sign(x) * reach;
      // Sliding back out of a direction: already most of the way to the other one.
      else if (was && x * was < stickDead && x * was > -stickDead) k.cx = e.clientX + was * stickDead * 0.2;
      k.dx = e.clientX - k.cx;
      k.dy = e.clientY - k.y;
      if (Math.hypot(k.dx, k.dy) >= config.stickDead) k.moved = true;
    });
    for (const type of ['pointerup', 'pointercancel']) {
      window.addEventListener(type, (e) => {
        if (this.tapFinger === e.pointerId) this.tapFinger = null;
        const k = this.stick;
        if (!k || k.id !== e.pointerId) return;
        if (type === 'pointerup' && this.airborne && !k.moved && e.timeStamp - k.at < TAP_TIME) this.taps++;
        this.changedAt = e.timeStamp;
        Object.assign(k, { id: null, dx: 0, dy: 0 });
      });
    }
    window.addEventListener('blur', () => this.clear());
    window.addEventListener('contextmenu', (e) => { if (this.enabled) e.preventDefault(); });
    window.addEventListener('keydown', (e) => {
      if (!this.enabled || !(e.code in KEYS)) return;
      e.preventDefault();
      if (e.repeat) return;
      this.changedAt = e.timeStamp;
      this.held.set(e.code, KEYS[e.code]);
    });
    window.addEventListener('keyup', (e) => { if (this.held.delete(e.code)) this.changedAt = e.timeStamp; });
  }

  /** Forget held keys, fingers and taps, but leave the stick where it is. */
  clear() {
    this.held.clear();
    if (this.stick) Object.assign(this.stick, { id: null, dx: 0, dy: 0 });
    this.reset();
  }

  reset() {
    this.airborne = false;
    this.taps = 0; // not yet turned into grabs
    this.count = 0; // grabs so far this jump
    this.tapFinger = null; // a second finger still down keeps its grab
    this.tapGrab = null;
    this.tapUntil = 0;
  }

  read(sim) {
    const k = this.stick;
    let dir = k && Math.abs(k.dx) >= this.config.stickDead ? Math.sign(k.dx) : 0, grab = null;
    for (const v of this.held.values()) typeof v === 'number' ? (dir = v) : (grab = v);

    if (sim.mode !== 'air') this.reset();
    else {
      this.airborne = true;
      for (; this.taps > 0; this.taps--) {
        this.tapGrab = GRABS[this.count++ % GRABS.length];
        this.tapUntil = sim.t + this.config.grabTime;
      }
      if (sim.t > this.tapUntil && this.tapFinger === null) this.tapGrab = null;
    }
    return { dir, grab: grab || this.tapGrab };
  }
}
