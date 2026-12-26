// Timing cues: different ways to show the same moment. Each draws from
//   cue = { t, jump, dir, s, from }
// t: seconds until the moment, negative once it has passed.
// jump: let go now; otherwise switch to steering in `dir`.
// s, from: where on the wall the moment falls, and where its perfect window opens.
import { surfaceAt, slopeAt } from './sim.js';
import { LABELS } from './sprites.js';

const INK = [0.06, 0.1, 0.2, 1];
const JUMP = [1, 0.36, 0.18, 1];
const SWITCH = [0.36, 0.2, 0.86, 1];
const NOW = [1, 0.82, 0.12, 1];
const PALE = [1, 1, 1, 1];
const PX = 1 / 21;

export const CUES = [
  ['meter', 'Meter', 'in the bright zone'],
  ['rings', 'Rings', 'when the rings meet'],
  ['line', 'Line', 'as you cross the glowing band'],
  ['arrow', 'Arrow', 'when the arrow fills up'],
];

const base = (cue) => (cue.jump ? JUMP : SWITCH);
const isNow = (cue, c) => cue.t <= (cue.jump ? c.popPerfect : c.pumpPerfect) && cue.t >= -(cue.jump ? c.popLate : c.pumpPerfect);

function circle(r, x, y, z, radius, thick, color) {
  const n = 36, w = ((2 * Math.PI * (radius + thick / 2)) / n) * 1.08;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 2 * Math.PI;
    r.billboard(x + Math.cos(a) * radius, y + Math.sin(a) * radius, z, w, thick, null, color, a - Math.PI / 2);
  }
}

const styles = {
  /** A bar under the rider. The marker runs along it; the wide band is good, the bright one perfect. */
  meter(r, cue, c, [x, y]) {
    const good = cue.jump ? c.popGood : c.pumpGood, perfect = cue.jump ? c.popPerfect : c.pumpPerfect;
    const goodLate = cue.jump ? 0 : good, late = cue.jump ? c.popLate : perfect;
    const lead = 0.6, tail = 0.26, wide = 4.2, per = wide / (lead + tail);
    const cx = x * 0.55, cy = y - 2, left = cx - wide / 2, at = (t) => left + (lead - t) * per;
    const span = (t0, t1, h, z, color) => r.billboard((at(t0) + at(t1)) / 2, cy, z, at(t1) - at(t0), h, null, color);
    r.billboard(cx, cy, 0.6, wide + 0.16, 0.66, null, INK);
    span(lead, -tail, 0.5, 0.61, PALE);
    span(good, -goodLate || -late, 0.5, 0.62, cue.jump ? [1, 0.7, 0.58, 1] : [0.76, 0.7, 0.97, 1]);
    span(perfect, -late, 0.5, 0.63, isNow(cue, c) ? NOW : base(cue));
    const m = at(Math.max(-tail, Math.min(lead, cue.t)));
    r.billboard(m, cy, 0.64, 0.3, 1.06, null, INK);
    r.billboard(m, cy, 0.65, 0.16, 0.92, null, isNow(cue, c) ? NOW : PALE);
  },

  /** A bold ring closing on a fixed one. Act when they touch. */
  rings(r, cue, c, [x, y]) {
    const now = isNow(cue, c), radius = 1.35, t = Math.max(0, cue.t);
    circle(r, x, y, 0.6, radius, 0.3, INK);
    circle(r, x, y, 0.61, radius, 0.18, now ? NOW : PALE);
    if (now) return;
    circle(r, x, y, 0.62, radius + t * 4.5, 0.32, INK);
    circle(r, x, y, 0.63, radius + t * 4.5, 0.2, base(cue));
  },

  /** A band painted on the wall exactly where the moment happens. Drawn on the snow, see ground(). */
  line() {},

  /** A big arrow that fills: up to jump, sideways to switch. */
  arrow(r, cue, c, [x, y]) {
    const now = isNow(cue, c), fill = now ? 1 : Math.max(0, 1 - cue.t / 0.6), k = now ? 0.3 : 0.25;
    const cx = x * 0.8, cy = y + 2.7;
    // Nine steps along the arrow: a five-step head on a four-step shaft.
    const half = (i) => (i < 4 ? 1.1 : 4.6 - (i - 4));
    const bar = (i, w, len, z, color) => {
      const along = (i - 4) * k;
      if (cue.jump) r.billboard(cx, cy + along, z, w, len, null, color);
      else r.billboard(cx + cue.dir * along, cy, z, len, w, null, color);
    };
    for (let i = 0; i < 9; i++) bar(i, (half(i) * 2 + 1) * k, k + 0.24, 0.6, INK);
    for (let i = 0; i < 9; i++) bar(i, half(i) * 2 * k, k * 1.02, 0.61, now ? NOW : i / 9 < fill ? base(cue) : PALE);
  },
};

/** The painted band, on the snow so it is drawn under the rider. */
export function drawGround(style, r, cue, c) {
  if (style !== 'line' || !cue) return;
  const now = isNow(cue, c), sign = Math.sign(cue.s) || 1;
  const end = Math.abs(cue.s), start = Math.min(Math.abs(cue.from), end - 0.7);
  const strip = (s0, s1, color) => {
    const edge = (s) => {
      const [x, y] = surfaceAt(c, s * sign), a = slopeAt(c, s * sign);
      return [x - Math.sin(a) * 0.05, y + Math.cos(a) * 0.05];
    };
    // Follow the curve of the wall in short pieces.
    for (let i = 0; i < 4; i++) {
      const [a, b] = [edge(s0 + ((s1 - s0) * i) / 4), edge(s0 + ((s1 - s0) * (i + 1)) / 4)];
      r.quad([[...a, 5], [...a, -16], [...b, 5], [...b, -16]], null, color);
    }
  };
  strip(start - 0.16, end + (cue.jump ? 0 : 0.16), INK);
  strip(start, end, now ? NOW : base(cue));
}

export function drawCue(style, r, cue, c, place) {
  if (!cue) return;
  styles[style](r, cue, c, place);
  if (!isNow(cue, c)) return;
  const uv = LABELS[cue.jump ? 'letgo' : 'switch'], k = PX * 0.8;
  r.billboard(place[0] * 0.55, place[1] + (style === 'arrow' ? -2 : 2.1), 0.7, uv[2] * k, uv[3] * k, uv);
}
