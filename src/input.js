// Touch, mouse and keyboard to { dir, grab }.
// The left half of the screen steers left, the right half right. The most recent
// finger wins, and sliding across the middle switches side, so one thumb works too.
const KEYS = {
  ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1,
  KeyJ: 'indy', KeyK: 'melon', KeyL: 'method', Digit1: 'indy', Digit2: 'melon', Digit3: 'method',
};

export class Input {
  constructor(surface, grabButtons) {
    this.held = new Map(); // pointer id or key code -> -1 | 1 | grab name
    this.enabled = false;
    const sideOf = (e) => {
      const box = surface.getBoundingClientRect();
      return e.clientX < box.left + box.width / 2 ? -1 : 1;
    };
    const capture = (el, id) => { try { el.setPointerCapture(id); } catch { /* finger already gone */ } };

    surface.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (!this.enabled) return;
      capture(surface, e.pointerId);
      this.held.set(e.pointerId, sideOf(e));
    });
    surface.addEventListener('pointermove', (e) => {
      const now = this.held.get(e.pointerId);
      const side = sideOf(e);
      if (typeof now !== 'number' || now === side) return;
      this.held.delete(e.pointerId); // re-add as the most recent
      this.held.set(e.pointerId, side);
    });
    for (const b of grabButtons) {
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!this.enabled) return;
        capture(b, e.pointerId);
        this.held.set(e.pointerId, b.dataset.grab);
      });
    }
    for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, (e) => this.held.delete(e.pointerId));
    window.addEventListener('blur', () => this.clear());
    window.addEventListener('contextmenu', (e) => { if (this.enabled) e.preventDefault(); });
    window.addEventListener('keydown', (e) => {
      if (!this.enabled || !(e.code in KEYS)) return;
      e.preventDefault();
      if (!e.repeat) this.held.set(e.code, KEYS[e.code]);
    });
    window.addEventListener('keyup', (e) => this.held.delete(e.code));
  }

  clear() { this.held.clear(); }

  read() {
    let dir = 0, grab = null;
    for (const v of this.held.values()) typeof v === 'number' ? (dir = v) : (grab = v);
    return { dir, grab };
  }
}
