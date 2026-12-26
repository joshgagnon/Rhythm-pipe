// Touch, mouse and keyboard to { dir, grab }.
// A floating stick: touch anywhere, slide left or right to steer, lift or return
// to the middle to let go. A second finger can hold a grab button.
const KEYS = {
  ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1,
  KeyJ: 'indy', KeyK: 'melon', KeyL: 'method', Digit1: 'indy', Digit2: 'melon', Digit3: 'method',
};

export class Input {
  constructor(surface, grabButtons, config) {
    this.held = new Map(); // pointer id or key code -> -1 | 1 | grab name
    this.enabled = false;
    this.stick = null; // { id, x, y, dx, dy }: centre, and thumb offset from it
    const capture = (el, id) => { try { el.setPointerCapture(id); } catch { /* finger already gone */ } };

    surface.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (!this.enabled) return;
      capture(surface, e.pointerId);
      this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
    });
    surface.addEventListener('pointermove', (e) => {
      const k = this.stick;
      if (k?.id !== e.pointerId) return;
      // Browsers merge fast moves into one event; replay each so a quick flick
      // out and back still drags the stick.
      const points = e.getCoalescedEvents?.() ?? [];
      for (const p of points.length ? points : [e]) {
        k.dx = p.clientX - k.x;
        k.dy = p.clientY - k.y;
        // Past its reach the stick is dragged along behind the thumb.
        const over = Math.hypot(k.dx, k.dy) / Math.max(config.stickReach, config.stickDead + 4);
        if (over > 1) {
          k.x += k.dx * (1 - 1 / over);
          k.y += k.dy * (1 - 1 / over);
          k.dx /= over;
          k.dy /= over;
        }
      }
    });
    this.steer = () => (this.stick && Math.abs(this.stick.dx) >= config.stickDead ? Math.sign(this.stick.dx) : 0);
    for (const b of grabButtons) {
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!this.enabled) return;
        capture(b, e.pointerId);
        this.held.set(e.pointerId, b.dataset.grab);
      });
    }
    for (const type of ['pointerup', 'pointercancel']) {
      window.addEventListener(type, (e) => {
        this.held.delete(e.pointerId);
        if (this.stick?.id === e.pointerId) this.stick = null;
      });
    }
    window.addEventListener('blur', () => this.clear());
    window.addEventListener('contextmenu', (e) => { if (this.enabled) e.preventDefault(); });
    window.addEventListener('keydown', (e) => {
      if (!this.enabled || !(e.code in KEYS)) return;
      e.preventDefault();
      if (!e.repeat) this.held.set(e.code, KEYS[e.code]);
    });
    window.addEventListener('keyup', (e) => this.held.delete(e.code));
  }

  clear() { this.held.clear(); this.stick = null; }

  read() {
    let dir = this.steer(), grab = null;
    for (const v of this.held.values()) typeof v === 'number' ? (dir = v) : (grab = v);
    return { dir, grab };
  }
}
