// Timing cues: different ways to show the same moment. Each draws from
//   cue = { t, w, jump, dir, s, from }
// t: seconds until the moment, negative once it has passed.
// w: seconds either side that count, from sim.windows(). The snow sets them.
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
const isNow = (cue) => Math.abs(cue.t) <= cue.w.perfect;

function circle(r, x, y, z, radius, thick, color) {
  const n = 36, w = ((2 * Math.PI * (radius + thick / 2)) / n) * 1.08;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 2 * Math.PI;
    r.billboard(x + Math.cos(a) * radius, y + Math.sin(a) * radius, z, w, thick, null, color, a - Math.PI / 2);
  }
}

const LEAD = 0.5, TAIL = 0.2; // seconds shown before and after the moment
const WIDE = 4.2;
const clampT = (t) => Math.max(-TAIL, Math.min(LEAD, t));
/** How far right of the bar's centre a time falls, at size 1. */
const along = (t) => (LEAD - clampT(t)) * (WIDE / (LEAD + TAIL)) - WIDE / 2;

/**
 * A bar with a marker running along it; the wide band is good, the bright one perfect.
 * look: { k: size, alpha, band: colour of the perfect band, marker: colour }
 */
function bar(r, cue, cx, cy, { k = 1, alpha = 1, band, marker }) {
  const { perfect, good, goodLate } = cue.w;
  const wide = WIDE * k, per = wide / (LEAD + TAIL), left = cx - wide / 2, at = (t) => left + (LEAD - t) * per;
  const fade = (color) => [color[0], color[1], color[2], alpha];
  const span = (t0, t1, z, color) => r.billboard((at(t0) + at(t1)) / 2, cy, z, at(t1) - at(t0), 0.5 * k, null, fade(color));
  r.billboard(cx, cy, 0.6, wide + 0.16, 0.5 * k + 0.16, null, fade(INK));
  span(LEAD, -TAIL, 0.61, PALE);
  span(good, -goodLate, 0.62, cue.jump ? [1, 0.7, 0.58] : [0.76, 0.7, 0.97]);
  span(perfect, -perfect, 0.63, band);
  const m = at(clampT(cue.t));
  r.billboard(m, cy, 0.64, 0.24 * k, 1.1 * k, null, fade(INK));
  r.billboard(m, cy, 0.65, 0.24 * k - 0.13, 1.1 * k - 0.13, null, fade(marker));
}

/** Where the bar sits for a rider at [x, y]. */
export const meterSpot = ([x, y]) => [x * 0.55, y - 2];

const styles = {
  meter(r, cue, c, place) {
    const now = isNow(cue);
    bar(r, cue, ...meterSpot(place), { band: now ? NOW : base(cue), marker: now ? NOW : PALE });
  },

  /** A bold ring closing on a fixed one. Act when they touch. */
  rings(r, cue, c, [x, y]) {
    const now = isNow(cue), radius = 1.35, t = Math.max(0, cue.t);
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
    const now = isNow(cue), fill = now ? 1 : Math.max(0, 1 - cue.t / 0.6), k = now ? 0.3 : 0.25;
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
  const now = isNow(cue), sign = Math.sign(cue.s) || 1;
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
  // The word covers the wider good zone: the perfect one can be too brief to read.
  if (cue.t > cue.w.good || cue.t < -cue.w.goodLate) return;
  const uv = LABELS[cue.jump ? 'letgo' : 'switch'], k = PX * 0.8;
  // Below the bar, where the verdict will land: clear of the rider and the score.
  r.billboard(place[0] * 0.55, place[1] - 3, 0.7, uv[2] * k, uv[3] * k, uv);
}

// How each verdict looks: size of the bar, how long it stays, marker colour.
const VERDICTS = {
  perfect: { k: 1.4, time: 0.95, marker: NOW },
  good: { k: 1.1, time: 0.7, marker: PALE },
  early: { k: 0.92, time: 0.7, marker: JUMP },
  late: { k: 0.92, time: 0.7, marker: JUMP },
  missed: { k: 0.92, time: 0.7, marker: JUMP },
};

export const verdictTime = (quality) => VERDICTS[quality].time;

/**
 * The cue stopped where the player acted. verdict: { t, seen, w, jump, quality, age }.
 * t is the graded moment, seen the slightly later one the marker had been drawn at.
 * x, y, scale: where the bar was. The marker holds still; the bar settles around it.
 */
export function drawVerdict(style, r, verdict, x0, y, scale, calm) {
  const { quality, age } = verdict, v = VERDICTS[quality], perfect = quality === 'perfect';
  // Snap past full size, then settle. Perfect overshoots the most.
  const grow = calm ? 1 : Math.min(1, age / 0.07), settle = calm ? 0 : Math.max(0, 1 - Math.max(0, age - 0.07) / 0.14);
  const k = (1 + (v.k - 1) * grow + (perfect ? 0.3 : 0.06) * grow * settle) * scale;
  const shift = calm ? 1 : Math.min(1, age / 0.12), t = verdict.seen + (verdict.t - verdict.seen) * shift;
  const x = style === 'meter' ? x0 + along(verdict.seen) * scale - along(t) * k : x0;
  const alpha = Math.max(0, Math.min(1, (v.time - age) / 0.18));
  if (perfect) {
    // A burst of rays from behind the bar.
    const out = calm ? 0.6 : Math.min(1, age / 0.3), ease = 1 - (1 - out) ** 3;
    for (let i = 0; i < 16; i++) {
      const a = ((i + 0.5) / 16) * Math.PI * 2, from = 0.75 + ease * 0.55, long = (i % 2 ? 0.5 : 0.85) * (1.1 - ease * 0.5);
      const px = x + Math.cos(a) * from * 2.75, py = y - 0.3 + Math.sin(a) * from * 1.7;
      const roll = Math.atan2(Math.sin(a) * 1.7, Math.cos(a) * 2.75);
      r.billboard(px, py, 0.5, long + 0.12, 0.3, null, [INK[0], INK[1], INK[2], alpha], roll);
      r.billboard(px, py, 0.51, long, 0.18, null, [NOW[0], NOW[1], NOW[2], alpha], roll);
    }
  }
  if (style === 'meter') bar(r, { ...verdict, t }, x, y, { k, alpha, band: perfect ? NOW : base(verdict), marker: v.marker });
  const uv = LABELS[quality], size = PX * (perfect ? 0.8 : 0.72) * k;
  // Below the bar, so it never hides the rider.
  r.billboard(x, y - 0.55 * k - uv[3] * size * 0.5 - 0.12, 0.7, uv[2] * size, uv[3] * size, uv, [1, 1, 1, alpha]);
}
