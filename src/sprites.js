// Pixel sprites, generated in code. The rider is a small 3D figure rasterised
// at 32 headings per pose, so every spin frame stays consistent. Each level has its
// own look (looks.js): what is ridden, colours, scenery and crowd. No DOM here:
// output is a plain RGBA buffer (tools/export-sprites.js writes it as a PNG).
export const CELL = 48;
export const YAWS = 32;
export const POSES = ['ride', 'crouch', 'air', 'indy', 'melon', 'method', 'bail'];
export const FOOT_Y = 41; // row of the board's base within a cell

// Scenery sits on a row under the rider: [column, row, width, height] in pixels.
// Gaps between them stop neighbours bleeding in when they shrink with distance.
// The rider has every pose twice: on the first ride, then on the special one.
const PROP_Y = POSES.length * 2 * CELL;
export const PROPS = {
  tall1: [0, PROP_Y, 48, 80],
  tall2: [56, PROP_Y, 48, 80],
  tall3: [1256, PROP_Y, 48, 80],
  flag: [112, PROP_Y, 24, 48],
  star: [144, PROP_Y, 24, 24],
  bigstar: [176, PROP_Y, 24, 24],
  banner: [928, PROP_Y, 312, 40],
  post: [440, PROP_Y, 12, 80],
  gun: [880, PROP_Y, 32, 20],
  cannon: [1320, PROP_Y + 32, 40, 26],
  speed: [1320, PROP_Y, 20, 20],
  points: [1352, PROP_Y, 20, 20],
  zone: [1384, PROP_Y, 20, 20],
};
export const ATLAS_W = CELL * YAWS;

// Words shown at the moment to act.
const words = [
  ['letgo', 'LET GO', '#ffcf33'], ['switch', 'SWITCH', '#ffcf33'],
  ['perfect', 'PERFECT!', '#ffcf33'], ['good', 'GOOD', '#ffffff'],
  ['early', 'EARLY', '#ff8052'], ['late', 'LATE', '#ff8052'], ['missed', 'MISSED', '#ff8052'],
];
export const LABELS = Object.fromEntries(words.map(([name, word], i) =>
  [name, [472 + Math.floor(i / 3) * 128, PROP_Y + (i % 3) * 28, word.length * 12 + 16, 20]]));

// Spectators: one row, every mood of every outfit. They face right; flip for left.
export const FAN_W = 32, FAN_H = 48;
export const MOODS = ['idle', 'watch', 'cheer', 'cheer2', 'shock'];
const FAN_Y = PROP_Y + 88;
export const fanCell = (outfit, mood) => [(outfit * MOODS.length + MOODS.indexOf(mood)) * FAN_W, FAN_Y, FAN_W, FAN_H];
export const ATLAS_H = FAN_Y + FAN_H + 8;

export const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
// Each material: shadow, base, light
const MATERIALS = {
  jacket: ['#a82323', '#f0452b', '#ff8052'],
  sleeve: ['#8f1c22', '#dc3a28', '#ff7348'],
  pants: ['#141d3a', '#22305c', '#3a4d85'],
  boot: ['#1a1a24', '#34343f', '#5b5b68'],
  glove: ['#1a1a24', '#2c2c38', '#4a4a58'],
  beanie: ['#c98a12', '#ffcf33', '#fff08a'],
  face: ['#b06a48', '#e8a47c', '#ffcaa3'],
  goggle: ['#0f5c78', '#22b3d6', '#b8f4ff'],
  board: ['#8d1457', '#ff2e88', '#ff86bb'],
  tip: ['#b8c4d8', '#ffffff', '#ffffff'],
  pom: ['#b8c4d8', '#ffffff', '#ffffff'],
  ski: ['#0f7f92', '#1fd0d6', '#a6fff4'],
  pole: ['#34343f', '#8b93a7', '#d5dbe8'],
};
Object.assign(MATERIALS, {
  wheel: ['#1a1a24', '#3b3f4d', '#f4f7fb'],
  frame: ['#1f6b3a', '#39b27a', '#a8f0c4'],
  glow: ['#1fd0d6', '#a6fff4', '#ffffff'],
  dolphin: ['#2d5c7a', '#5a93b8', '#a9d3ea'],
  belly: ['#9cc4d8', '#e4f4fb', '#ffffff'],
  hull: ['#8b93a7', '#d5dbe8', '#ffffff'],
  nose: ['#a82323', '#f0452b', '#ff8052'],
  flame: ['#f0452b', '#ffcf33', '#fff08a'],
});
const INK = hex('#0f1a33');

function skeleton(pose) {
  // Local axes: x to the nose, y up, z out over the toe edge.
  const crouch = { ride: 0.35, crouch: 0.95, air: 0.75, indy: 1.1, melon: 1.1, method: 0.7, bail: 0.2 }[pose];
  const lean = pose === 'method' ? -4 : 2 + crouch * 2;
  const lift = pose === 'method' ? -5 : 0;
  const hip = [0, 14.5 - crouch * 5.5, -1.5 - crouch * 2];
  const chest = [1, hip[1] + 9 - crouch, hip[2] + lean + 1];
  const head = [2, chest[1] + 7, chest[2] + (pose === 'method' ? 0 : 1)];
  const hands = {
    ride: [[12, chest[1] - 3, 3], [-11, chest[1] - 2, 1]],
    crouch: [[10, chest[1] - 6, 6], [-11, chest[1] - 1, -3]],
    air: [[13, chest[1] + 2, 1], [-13, chest[1] + 3, 0]],
    indy: [[12, chest[1] + 8, -2], [-1, 1, 5]],
    melon: [[2, 1, -6], [-13, chest[1] + 7, 0]],
    method: [[5, 2, -9], [-12, chest[1] + 9, 2]],
    bail: [[12, chest[1] + 9, 3], [-12, chest[1] + 7, -3]],
  }[pose];
  return { hip, chest, head, hands, lift, crouch };
}


/**
 * What is under the rider's feet, drawn along x, the way it travels.
 * raise: how far off the ground the feet are. ahead: the rider faces forwards, not
 * sideways like a boarder. feet: half the stance. y0: raised for a grab.
 */
const RIDES = {
  snowboard: { raise: 0, draw({ ball }, y0) {
    for (let x = -15; x <= 15; x += 0.5) {
      const end = Math.max(0, Math.abs(x) - 12), w = 2.6 - end * 0.35;
      for (let z = -w; z <= w; z += 0.6) ball([x, end * 0.6 + y0[0], z + y0[1]], 0.95, Math.abs(x) > 11 ? 'tip' : 'board');
    }
  } },
  skateboard: { raise: 3, draw({ ball }, y0) {
    for (const x of [-7.5, 7.5]) for (const z of [-2.2, 2.2]) ball([x, 1.2 + y0[0], z + y0[1]], 1.6, 'wheel');
    for (let x = -13; x <= 13; x += 0.5) {
      const end = Math.max(0, Math.abs(x) - 9), w = 2.6 - end * 0.3;
      for (let z = -w; z <= w; z += 0.6) ball([x, 3.4 + end * 0.5 + y0[0], z + y0[1]], 0.95, Math.abs(x) > 11 ? 'tip' : 'board');
    }
  } },
  mountainboard: { raise: 4, draw({ ball }, y0) {
    for (const x of [-13, 13]) for (const z of [-3.4, 3.4]) { ball([x, 2.4 + y0[0], z + y0[1]], 2.6, 'wheel'); ball([x, 2.4 + y0[0], z * 1.4 + y0[1]], 1.1, 'tip'); }
    for (let x = -13; x <= 13; x += 0.5) {
      const w = 2.6 - Math.max(0, Math.abs(x) - 9) * 0.35;
      for (let z = -w; z <= w; z += 0.6) ball([x, 4 + y0[0], z + y0[1]], 0.95, 'board');
    }
  } },
  surfboard: { raise: 0, draw({ ball }, y0) {
    for (let x = -18; x <= 18; x += 0.5) {
      const w = 3.4 * Math.sqrt(Math.max(0, 1 - (x / 18.5) ** 2));
      for (let z = -w; z <= w; z += 0.6) ball([x, Math.max(0, x - 11) * 0.35 + y0[0], z + y0[1]], 0.95, Math.abs(z) < 0.7 ? 'tip' : 'board');
    }
    ball([-15, -1.4 + y0[0], y0[1]], 1.2, 'nose');
  } },
  hoverboard: { raise: 3, draw({ ball }, y0) {
    for (const x of [-8, 8]) for (let k = -2; k <= 2; k++) ball([x + k, 1 + y0[0], y0[1]], 1.4, 'glow');
    for (let x = -14; x <= 14; x += 0.5) {
      const end = Math.max(0, Math.abs(x) - 11), w = 3 - end * 0.4;
      for (let z = -w; z <= w; z += 0.6) ball([x, 3.4 + y0[0], z + y0[1]], 1, Math.abs(x) > 11.5 ? 'glow' : 'board');
    }
  } },
  skis: { raise: 0, ahead: true, poles: true, draw({ ball }, y0) {
    for (const side of [1, -1]) for (let x = -14; x <= 17; x += 0.5) ball([x, Math.max(0, x - 13) * 0.7 + y0[0], side * 3.4], 1.35, x > 13 ? 'tip' : 'ski');
  } },
  skates: { raise: 2.6, ahead: true, draw({ ball, limb }, y0) {
    for (const side of [1, -1]) {
      for (const x of [-4.5, -1.5, 1.5, 4.5]) ball([x, 1.2 + y0[0], side * 3.4], 1.5, 'wheel');
      limb([-4, 3 + y0[0], side * 3.4], [4.5, 3 + y0[0], side * 3.4], 1.3, 1.3, 'ski');
    }
  } },
  bike: { raise: 4.5, ahead: true, bars: [7, 17.5, 5], draw({ ball, limb }, y0) {
    const at = (x, y, z = 0) => [x, y + y0[0], z];
    for (const x of [-10, 10]) for (let k = 0; k < 30; k++) ball(at(x + Math.cos(k * 0.21) * 4.8, 5.4 + Math.sin(k * 0.21) * 4.8), 1, 'wheel');
    for (const [a, b] of [[[-10, 5.4], [-4, 12]], [[-4, 12], [6.5, 13]], [[-1, 5.4], [6.5, 13]], [[-1, 5.4], [-4, 12]], [[-10, 5.4], [-1, 5.4]], [[7, 16], [10, 5.4]]]) limb(at(...a), at(...b), 0.9, 0.9, 'frame');
    limb(at(7, 17, -5.5), at(7, 17, 5.5), 0.8, 0.8, 'pole');
    limb(at(-6, 13), at(-2, 13), 1.2, 1, 'boot');
    limb(at(-1, 5.4, -3), at(-1, 5.4, 3), 0.9, 0.9, 'pole');
  } },
  dolphin: { raise: 5.5, draw({ ball, limb }, y0) {
    const at = (x, y, z = 0) => [x, y + y0[0], z + y0[1]];
    for (let x = -15; x <= 14; x += 0.7) {
      const r = 3.9 * Math.sqrt(Math.max(0, 1 - ((x - 2) / 18) ** 2));
      ball(at(x, 4, 0), r, 'dolphin');
      if (x > -6) ball(at(x, 3, 0), r * 0.93, 'belly');
    }
    limb(at(13, 3.4), at(19, 2.6), 1.9, 1.1, 'dolphin');
    limb(at(0, 7), at(-3, 11), 1.6, 0.6, 'dolphin');
    for (const side of [1, -1]) {
      limb(at(-15, 4), at(-20, 5, side * 5), 1.4, 0.8, 'dolphin');
      limb(at(6, 3, side * 3), at(2, 1, side * 7), 1.4, 0.7, 'dolphin');
      ball(at(13, 4.6, side * 2.4), 0.8, 'boot');
    }
  } },
  rocket: { raise: 5, draw({ ball, limb }, y0) {
    const at = (x, y, z = 0) => [x, y + y0[0], z + y0[1]];
    for (let x = -14; x <= 11; x += 0.7) ball(at(x, 4), 3.5, x > 5 && x < 8 ? 'ski' : 'hull');
    for (let x = 11; x <= 18; x += 0.7) ball(at(x, 4), 3.6 * Math.sqrt(1 - ((x - 11) / 8) ** 2), 'nose');
    for (let x = -15; x >= -21; x -= 0.7) ball(at(x, 4), 2.8 * (1 - (-15 - x) / 8), 'flame');
    for (const [y, z] of [[4, 7], [4, -7], [-1, 0]]) limb(at(-8, 4, 0), at(-14, y, z), 1.6, 1.2, 'nose');
  } },
};

const face = ([x, y, z]) => [z, y, -x]; // a quarter turn, from a boarder's stance to facing forwards

/** The figure's hands, and whether each is on something: [front, back]. */
function stance(pose, ride) {
  const body = skeleton(pose), { raise, ahead, bars } = RIDES[ride];
  for (const p of [body.hip, body.chest, body.head, ...body.hands]) p[1] += raise;
  const reaching = { indy: 1, melon: 0, method: 0 }[pose];
  if (reaching !== undefined) body.hands[reaching][1] -= raise * 0.4;
  if (bars && pose !== 'bail') body.hands.forEach((_, i) => { if (i !== reaching) body.hands[i] = [i ? -bars[2] : bars[2], bars[1], bars[0]]; });
  return { ...body, reaching, raise, ahead };
}

const onCell = ([x, y, z], cy, sy) => {
  const depth = -x * sy + z * cy;
  return [CELL / 2 + x * cy + z * sy, FOOT_Y - y + depth * 0.28, depth];
};

/** Where in its cell the hand that is free to hold something is, and whether it is in front of the body. */
export function freeHand(look, pose, col, special) {
  const { hands, reaching, ahead } = stance(pose, look.rides[special ? 1 : 0]), yaw = (col / YAWS) * Math.PI * 2;
  const hand = hands[reaching === 0 ? 1 : 0];
  return onCell(ahead ? face(hand) : hand, Math.cos(yaw), Math.sin(yaw));
}

function rider(put, look, pose, yaw, ride) {
  const { hip, chest, head: head0, hands, lift, crouch, raise, ahead } = stance(pose, ride);
  // Boarders look the way they travel too, so the head never needs turning.
  const head = ahead ? face(head0) : head0;
  const cy = Math.cos(yaw), sy = Math.sin(yaw), colors = { ...MATERIALS, ...look.materials };
  const depth = new Float32Array(CELL * CELL).fill(-99);
  const mat = new Array(CELL * CELL);

  // Soft-shaded dot; many of them along a line make a limb.
  const ball = (p, r, m) => {
    const [px, py, z] = onCell(p, cy, sy);
    for (let j = Math.floor(py - r); j <= py + r; j++) {
      for (let i = Math.floor(px - r); i <= px + r; i++) {
        const dx = i + 0.5 - px, dy = j + 0.5 - py, q = r * r - dx * dx - dy * dy;
        if (q < 0 || i < 1 || j < 1 || i >= CELL - 1 || j >= CELL - 1) continue;
        const dz = z + Math.sqrt(q), k = j * CELL + i;
        if (dz <= depth[k]) continue;
        depth[k] = dz;
        const lit = (-dx * 0.65 - dy * 0.75 + Math.sqrt(q) * 0.25) / r;
        mat[k] = colors[m][lit > 0.55 ? 2 : lit < -0.2 ? 0 : 1];
      }
    }
  };
  const line = (dot) => (a, b, r0, r1, m) => {
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      dot(a.map((v, n) => v + (b[n] - v) * t), r0 + (r1 - r0) * t, m);
    }
  };

  const footZ = pose === 'method' && !ahead ? -4 : 0;
  RIDES[ride].draw({ ball, limb: line(ball) }, [-lift * 0.6, footZ]);
  // The body, turned to face forwards on some rides.
  const part = ahead ? (p, r, m) => ball(face(p), r, m) : ball, limb = line(part);
  for (const side of [1, -1]) {
    const foot = [side * (ahead ? 3.4 : 6.5), 2.4 + raise - lift * 0.6, footZ];
    const knee = [side * (6 + crouch * 2), (foot[1] + hip[1]) / 2 + 1.5, 2.5 + crouch * 2.5 + footZ / 2];
    limb([foot[0], foot[1], foot[2] - 0.5], [foot[0], foot[1], foot[2] + 1.8], 2, 1.8, 'boot');
    limb(foot, knee, 2.1, 2.5, 'pants');
    limb(knee, [side * 2, hip[1], hip[2]], 2.6, 3, 'pants');
    const shoulder = [chest[0] + side * 3.6, chest[1] + 1.5, chest[2]];
    const hand = hands[side === 1 ? 0 : 1];
    const elbow = shoulder.map((v, n) => (v + hand[n]) / 2 + (n === 1 ? -1.2 : 0));
    limb(shoulder, elbow, 2.2, 2, 'sleeve');
    limb(elbow, hand, 2, 1.6, 'sleeve');
    part(hand, 1.9, 'glove');
    if (RIDES[ride].poles) limb(hand, [hand[0] + side * 2, Math.max(1, hand[1] - 13), hand[2] - 9], 0.8, 0.8, 'pole');
  }
  limb(hip, chest, 3.7, 4.3, 'jacket');
  if (look.pack) limb([hip[0], hip[1] + 3, hip[2] - 4], [chest[0], chest[1], chest[2] - 4.5], 2.6, 2.8, 'pack');
  const [hx, hy, hz] = head;
  if (look.dome) {
    // A round helmet with a big visor, for places without air.
    ball([hx, hy + 0.8, hz], 5.4, 'beanie');
    for (let a = -0.8; a <= 0.8; a += 0.2) for (const y of [-0.6, 1, 2.4]) ball([hx + Math.cos(a) * 3.4, hy + y, hz + Math.sin(a) * 3.4], 2.3, 'goggle');
  } else {
    ball(head, 3.7, 'face');
    ball([hx - 0.3, hy + 1.4, hz - 0.7], 4, 'beanie');
    if (look.pom) ball([hx - 0.3, hy + 5.6, hz - 0.7], 1.5, 'pom');
    for (let a = -0.9; a <= 0.9; a += 0.3) ball([hx + Math.cos(a) * 2.9, hy - 0.2, hz + 0.8 + Math.sin(a) * 2.9], 1.4, 'goggle');
  }

  const solid = (i, j) => i >= 0 && j >= 0 && i < CELL && j < CELL && mat[j * CELL + i];
  for (let j = 0; j < CELL; j++) for (let i = 0; i < CELL; i++) {
    const m = mat[j * CELL + i];
    if (m) put(i, j, hex(m));
    else if (solid(i - 1, j) || solid(i + 1, j) || solid(i, j - 1) || solid(i, j + 1)) put(i, j, INK);
  }
}

/** Draws with boxes, discs and lines in hex colours, then puts a dark outline round the lot. */
export function sketch(put, w, h, draw) {
  const grid = new Map();
  const dot = (x, y, c) => { if (x > 0 && y > 0 && x < w - 1 && y < h - 1) grid.set(y * w + x, c); };
  const box = (x, y, bw, bh, c) => { for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) dot(Math.round(x) + i, Math.round(y) + j, c); };
  // shades: [light, base, dark], lit from the top left.
  const disc = (cx, cy, rx, ry, shades) => {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const a = (x + 0.5 - cx) / rx, b = (y + 0.5 - cy) / ry;
      if (a * a + b * b <= 1) dot(x, y, shades[a + b < -0.55 ? 0 : a + b < 0.6 ? 1 : 2] || shades[0]);
    }
  };
  const line = (x0, y0, x1, y1, t, c) => {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0));
    for (let i = 0; i <= n; i++) box(x0 + ((x1 - x0) * i) / n - t / 2, y0 + ((y1 - y0) * i) / n - t / 2, t, t, c);
  };
  draw({ box, disc, line, dot });
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const c = grid.get(j * w + i), has = (di, dj) => i + di >= 0 && i + di < w && grid.has((j + dj) * w + i + di);
    if (c) put(i, j, hex(c));
    else if (has(-1, 0) || has(1, 0) || has(0, -1) || has(0, 1)) put(i, j, INK);
  }
}

/** needles: dark, base, light, then two for whatever lies on top. */
export function pine(put, w, h, seed, needles) {
  const cx = w / 2, green = needles.map(hex);
  let n = seed;
  const rnd = () => ((n = (n * 16807) % 2147483647) / 2147483647);
  for (let y = h - 8; y < h; y++) for (let x = cx - 2; x < cx + 2; x++) put(x, y, hex(x < cx ? '#6b4433' : '#432a26'));
  const tiers = 6;
  for (let t = tiers - 1; t >= 0; t--) {
    const top = 2 + t * (h - 14) / tiers * 0.95, len = (h - 14) / tiers * 1.75, base = 5 + t * 3.1;
    for (let y = 0; y < len; y++) {
      const half = (y / len) * base + 1 + rnd() * 1.4;
      for (let x = -half; x <= half; x++) {
        const f = x / half, snow = y < len * 0.45 + rnd() * 3 - Math.abs(f) * 2;
        const c = snow ? (f < 0.25 ? 3 : 4) : f < -0.3 ? 2 : f < 0.35 ? 1 : 0;
        put(Math.round(cx + x), Math.round(top + y), green[c]);
      }
    }
  }
}

function spectator(put, look, mood, outfit) {
  sketch(put, FAN_W, FAN_H, ({ box, disc, dot, line }) => {
    // An arm from shoulder to hand, three pixels thick, with a mitten on the end.
    const arm = (x0, y0, x1, y1, c) => { line(x0 + 0.5, y0 + 0.5, x1 + 0.5, y1 + 0.5, 3, c); box(x1 - 1, y1 - 2, 4, 4, look.trim); };
    const { coat, dark, trim, pants, hat, hatColor, skin, hair, tail, eye = '#0f1a33' } = look;
    const up = mood === 'cheer' || mood === 'cheer2', y = up ? 0 : 1, shock = mood === 'shock';

    // Far arm goes behind the body.
    if (mood === 'cheer') arm(20, 21, 26, 7, dark);
    if (mood === 'cheer2') arm(20, 21, 22, 5, dark);
    if (mood === 'watch') arm(20, 22, 27, 14, dark);
    if (hat === 'long' || hat === 'crown') { box(10, 11 + y, 4, 13, hair); box(9, 14 + y, 2, 8, hair); }

    if (tail) {
      // Merfolk stand on their tails.
      for (let i = 0; i < 10; i++) box(11 + i * 0.35, 34 + i, 10 - i * 0.7, 1, i % 3 ? pants : tail);
      box(9, 43, 5, 3, tail); box(18, 43, 5, 3, tail); box(13, 42, 6, 3, pants);
    } else {
      box(11, 35, 4, 9, pants); box(17, 35, 4, 9, pants);
      box(11, 35, 1, 9, '#0f1a33'); box(17, 35, 1, 9, '#0f1a33');
      box(10, 43, 6, 3, '#4a3b36'); box(17, 43, 6, 3, '#4a3b36');
    }
    box(10, 20 + y, 12, 16, coat); box(10, 20 + y, 3, 16, dark); box(11, 34, 11, 2, dark);
    box(16, 21 + y, 1, 14, trim); // zip
    if (outfit % 2) box(10, 26 + y, 12, 3, trim); // chest stripe
    else { box(12, 29 + y, 3, 1, dark); box(18, 29 + y, 3, 1, dark); } // pockets
    box(11, 18 + y, 10, 3, hatColor); // scarf
    if (outfit % 3 === 0) box(11, 21 + y, 3, 6, hatColor);

    // Head, turned slightly towards the pipe.
    if (hat === 'dome') disc(17, 11.5 + y, 8, 8.5, ['#dff8ff', '#a9dcec', '#7fbfd8']);
    if (hat === 'hood') { box(10, 5 + y, 12, 14, hatColor); box(11, 4 + y, 10, 1, hatColor); }
    box(12, 9 + y, 10, 9, skin);
    if (hat !== 'ears' && hat !== 'antenna') box(12, 9 + y, 2, 8, hair);
    if (hat === 'antenna') {
      box(11, 6 + y, 12, 9, skin); box(12, 5 + y, 10, 1, skin);
      box(13, 1 + y, 1, 5, dark); box(20, 1 + y, 1, 5, dark); box(12, y, 3, 2, hatColor); box(19, y, 3, 2, hatColor);
      box(15, 9 + y, 3, shock ? 5 : 4, eye); box(20, 9 + y, 3, shock ? 5 : 4, eye); dot(15, 9 + y, '#ffffff'); dot(20, 9 + y, '#ffffff');
    } else {
      box(17, (shock ? 11 : 12) + y, 1, shock ? 3 : 2, eye); box(20, (shock ? 11 : 12) + y, 1, shock ? 3 : 2, eye);
    }
    if (hat === 'ears') { box(17, 14 + y, 6, 4, hair); box(20, 14 + y, 3, 2, '#0f1a33'); }
    if (up) { box(17, 16 + y, 4, 2, '#7a1f2b'); dot(18, 16 + y, '#ffffff'); dot(19, 16 + y, '#ffffff'); }
    else if (shock) box(18, 16 + y, 2, 2, '#7a1f2b');
    else box(18, 16 + y, 3, 1, '#8c4636');

    if (hat === 'pom') { box(11, 5 + y, 11, 5, hatColor); box(12, 4 + y, 9, 1, hatColor); box(11, 8 + y, 12, 2, trim); box(15, 1 + y, 4, 3, trim); }
    if (hat === 'band') { box(12, 5 + y, 10, 4, hair); box(11, 7 + y, 3, 8, hair); box(12, 8 + y, 10, 2, hatColor); }
    if (hat === 'long') { box(11, 5 + y, 11, 4, hair); box(12, 4 + y, 9, 1, hair); }
    if (hat === 'crown') { box(11, 6 + y, 11, 3, hair); box(12, 3 + y, 9, 3, hatColor); for (const x of [12, 16, 20]) box(x, 1 + y, 1, 2, hatColor); }
    if (hat === 'helmet') { box(11, 4 + y, 12, 6, hatColor); box(12, 3 + y, 10, 1, hatColor); box(11, 9 + y, 2, 6, hatColor); box(16, 6 + y, 7, 3, '#22b3d6'); box(17, 6 + y, 2, 1, '#ffffff'); }
    if (hat === 'cap') { box(11, 5 + y, 11, 4, hatColor); box(12, 4 + y, 9, 1, hatColor); box(18, 8 + y, 8, 2, trim); }
    if (hat === 'hood') box(12, 9 + y, 1, 9, hatColor);
    if (hat === 'ears') { box(12, 6 + y, 10, 4, skin); box(11, 3 + y, 4, 5, skin); box(19, 3 + y, 4, 5, skin); box(12, 4 + y, 2, 3, hair); box(20, 4 + y, 2, 3, hair); }
    if (hat === 'dome') { box(12, 6 + y, 10, 3, hair); box(12, 5 + y, 3, 1, '#ffffff'); box(11, 6 + y, 1, 4, '#ffffff'); }

    if (mood === 'idle') { arm(11, 23, 9, 33, dark); arm(21, 23, 23, 33, coat); }
    if (mood === 'watch') arm(11, 23, 9, 33, dark);
    if (mood === 'cheer') arm(11, 21, 5, 7, coat);
    if (mood === 'cheer2') arm(11, 21, 9, 5, coat);
    if (shock) { arm(11, 23, 7, 17, dark); arm(8, 17, 11, 10, coat); arm(21, 23, 26, 17, coat); arm(25, 17, 22, 10, coat); }
  });
}

// 5x7 letters, only the ones the banner and labels need.
const FONT = {
  F: '11111100001000011110100001000010000', D: '11110100011000110001100011000111110',
  A: '01110100011000111111100011000110001', "'": '00100001000100000000000000000000000', '!': '00100001000010000100001000000000100',
  L: '10000100001000010000100001000011111', O: '01110100011000110001100011000101110',
  G: '01111100001000010011100011000101111', S: '01111100001000001110000010000111110',
  W: '10001100011000110101101011101110001', C: '01111100001000010000100001000001111',
  R: '11110100011000111110101001001010001', H: '10001100011000111111100011000110001',
  Y: '10001100010101000100001000010000100', T: '11111001000010000100001000010000100',
  M: '10001110111010110101100011000110001', P: '11110100011000111110100001000010000',
  I: '11111001000010000100001000010011111', E: '11111100001000011110100001000011111',
};

export function buildAtlas(look) {
  const data = new Uint8ClampedArray(ATLAS_W * ATLAS_H * 4);
  const at = (ox, oy) => (x, y, c) => {
    const k = ((oy + y) * ATLAS_W + ox + x) * 4;
    data[k] = c[0]; data[k + 1] = c[1]; data[k + 2] = c[2]; data[k + 3] = 255;
  };
  const colors = { glove: look.materials?.glove?.[1] || MATERIALS.glove[1] };
  POSES.forEach((pose, row) => {
    for (let i = 0; i < YAWS; i++) {
      rider(at(i * CELL, row * CELL), look, pose, (i / YAWS) * Math.PI * 2, look.rides[0]);
      rider(at(i * CELL, (row + POSES.length) * CELL), look, pose, (i / YAWS) * Math.PI * 2, look.rides[1]);
    }
  });
  const box = (put, x, y, w, h, c) => {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(x + i, y + j, hex(c));
  };
  const put = (name) => at(PROPS[name][0], PROPS[name][1]);
  for (const name of ['tall1', 'tall2', 'tall3', 'flag']) look.props[name](put(name), ...PROPS[name].slice(2));

  look.crowd.forEach((look, outfit) => {
    for (const mood of MOODS) {
      const [x, y] = fanCell(outfit, mood);
      spectator(at(x, y), look, mood, outfit);
    }
  });

  // Pointing right, with the hand that holds them on the grip.
  sketch(put('gun'), 32, 20, ({ box }) => {
    box(3, 5, 19, 7, '#8f5bd6'); box(3, 5, 19, 2, '#c39bff'); box(3, 10, 19, 2, '#6237a3'); box(7, 12, 4, 6, '#6237a3');
    box(22, 7, 7, 3, '#ffcf33'); box(8, 7, 3, 3, '#1fd0d6'); box(13, 7, 3, 3, '#1fd0d6'); box(6, 13, 6, 4, colors.glove);
  });
  sketch(put('cannon'), 40, 26, ({ box }) => {
    box(3, 5, 26, 12, '#3a4d85'); box(3, 5, 26, 3, '#6f86c9'); box(3, 14, 26, 3, '#22305c'); box(10, 17, 5, 7, '#22305c');
    box(28, 3, 9, 16, '#ffcf33'); box(28, 3, 9, 3, '#fff08a'); box(28, 16, 9, 3, '#c98a12'); box(34, 6, 3, 10, '#0f1a33');
    box(7, 9, 4, 4, look.ball); box(14, 9, 4, 4, look.ball); box(21, 9, 4, 4, look.ball); box(9, 18, 7, 4, colors.glove);
  });
  // What the crowd throws.
  sketch(put('speed'), 20, 20, ({ disc, box }) => { disc(10, 10, 9, 9, ['#a6fff4', '#1fd0d6', '#0f7f92']); for (let i = 0; i < 4; i++) { box(5 + i, 6 + i, 2, 8 - i * 2, '#ffffff'); box(10 + i, 6 + i, 2, 8 - i * 2, '#ffffff'); } });
  sketch(put('points'), 20, 20, ({ disc, box }) => { disc(10, 10, 9, 9, ['#fff2a8', '#ffcf33', '#c98a12']); disc(10, 10, 6, 6, ['#ffcf33', '#ffcf33', '#ffcf33']); box(9, 5, 2, 10, '#8a5a08'); box(5, 9, 10, 2, '#8a5a08'); });
  sketch(put('zone'), 20, 20, ({ disc }) => { disc(10, 10, 9, 9, ['#ff8052', '#f0452b', '#a82323']); disc(10, 10, 6, 6, ['#ffffff']); disc(10, 10, 3, 3, ['#f0452b']); });
  star(put('star'), ['#fff2a8', '#ffcf33', '#f09a1a']);
  star(put('bigstar'), ['#ffd0e6', '#ff4f9a', '#c41f70']);

  const b = put('banner');
  box(b, 0, 0, 312, 40, '#0f1a33'); box(b, 2, 2, 308, 36, '#f0452b'); box(b, 2, 32, 308, 6, '#a82323');
  [..."THAT'S GOOD PIPE"].forEach((ch, n) => {
    [...(FONT[ch] || '')].forEach((bit, k) => {
      if (bit === '1') box(b, 14 + n * 18 + (k % 5) * 3, 6 + Math.floor(k / 5) * 3, 3, 3, '#ffffff');
    });
  });
  for (const [name, word, color] of words) {
    const [x, y, w, h] = LABELS[name], p = at(x, y);
    box(p, 0, 0, w, h, '#0f1a33');
    [...word].forEach((ch, n) => [...(FONT[ch] || '')].forEach((bit, k) => {
      if (bit === '1') box(p, 9 + n * 12 + (k % 5) * 2, 3 + Math.floor(k / 5) * 2, 2, 2, color);
    }));
  }
  box(put('post'), 0, 0, 12, 80, '#0f1a33');
  for (let y = 0; y < 80; y++) box(put('post'), 2, y, 8, 1, y % 16 < 8 ? '#ffffff' : '#f0452b');
  return { data, width: ATLAS_W, height: ATLAS_H };
}

/** A chunky five-pointed star, lit from the top left. */
function star(put, [light, mid, dark]) {
  const inside = (x, y) => {
    const dx = x - 11.5, dy = y - 12.3, a = Math.atan2(dx, -dy), turn = (Math.PI * 2) / 5;
    const off = Math.abs(((a % turn) + turn * 1.5) % turn - turn / 2); // 0 on a point
    // Straight edge from the tip at radius 10.5 to the notch at 5.2.
    const [tx, ty] = [10.5, 0], [nx, ny] = [5.2 * Math.cos(turn / 2), 5.2 * Math.sin(turn / 2)];
    const r = Math.hypot(dx, dy), [px, py] = [r * Math.cos(off), r * Math.sin(off)];
    return (nx - tx) * (py - ty) - (ny - ty) * (px - tx) >= 0;
  };
  for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) {
    if (inside(x, y)) put(x, y, hex(x + y < 19 ? light : x + y < 28 ? mid : dark));
    else if (inside(x - 1, y) || inside(x + 1, y) || inside(x, y - 1) || inside(x, y + 1)) put(x, y, INK);
  }
}

/** Tiling snow, read as brighter or darker than mid grey. Red is flecks and shovel cuts,
 * green is broad lumps and ruts. */
export const SNOW_SIZE = 128;
export function buildSnow() {
  const n = SNOW_SIZE, data = new Uint8ClampedArray(n * n * 4).fill(255);
  let seed = 99;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const r = (k) => Math.floor(rnd() * k);
  const shade = new Float32Array(n * n);
  const patch = (x, y, w, h, v) => {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) shade[((y + j) % n) * n + ((x + i) % n)] += v;
  };
  for (let i = 0; i < 70; i++) patch(r(n), r(n), 6 + r(16), 2 + r(5), rnd() < 0.5 ? -0.07 : 0.07);
  for (let i = 0; i < 150; i++) patch(r(n), r(n), 1 + r(4), 1, rnd() < 0.6 ? -0.16 : 0.12);
  for (const y of [0, 64]) for (let x = 0; x < n; x += 8) if (rnd() < 0.85) patch(x, y + r(2), 8, 2, -0.2);
  const bake = (channel) => shade.forEach((v, i) => { data[i * 4 + channel] = 128 + Math.max(-0.35, Math.min(0.25, v)) * 127; });
  bake(0);
  shade.fill(0);
  for (let i = 0; i < 26; i++) patch(r(n), r(n), 14 + r(30), 5 + r(9), i % 2 ? -0.09 : 0.09);
  bake(1);
  return { data, width: n, height: n };
}

/** Scenery on the horizon, tiles horizontally, clear above the skyline. draw(put, random): put(x, y from the bottom, colour). */
export const PANORAMA = [512, 96];
export function buildPanorama(look) {
  const [width, height] = PANORAMA, data = new Uint8ClampedArray(width * height * 4);
  let n = 4242;
  const rnd = () => ((n = (n * 16807) % 2147483647) / 2147483647);
  const put = (x, y, c) => {
    if (y < 0 || y >= height) return;
    const k = ((height - 1 - Math.floor(y)) * width + (((Math.round(x) % width) + width) % width)) * 4, v = hex(c);
    data[k] = v[0]; data[k + 1] = v[1]; data[k + 2] = v[2]; data[k + 3] = 255;
  };
  look.panorama(put, rnd);
  return { data, width, height };
}

// Icons for the upgrade cards, 16 by 16: [x, y, width, height, colour] boxes.
const K = '#0f1a33';
export const ICONS = {
  hang: [[3, 2, 10, 1, K], [2, 3, 12, 4, K], [3, 3, 10, 3, '#f0452b'], [6, 3, 4, 3, '#fff'], [3, 7, 1, 3, K], [12, 7, 1, 3, K], [5, 9, 1, 2, K], [10, 9, 1, 2, K], [6, 10, 4, 4, K], [7, 11, 2, 2, '#ffcf33']],
  zone: [[0, 5, 16, 6, K], [1, 6, 14, 4, '#fff'], [3, 6, 10, 4, '#ffb394'], [5, 6, 6, 4, '#ffcf33'], [7, 3, 2, 10, K], [2, 1, 2, 2, '#f09a1a'], [12, 1, 2, 2, '#f09a1a'], [2, 13, 2, 2, '#f09a1a'], [12, 13, 2, 2, '#f09a1a']],
  wide: [[0, 3, 2, 7, K], [14, 3, 2, 7, K], [1, 9, 2, 3, K], [13, 9, 2, 3, K], [2, 11, 12, 2, K], [3, 6, 10, 2, '#f0452b'], [4, 5, 1, 4, '#f0452b'], [11, 5, 1, 4, '#f0452b'], [5, 4, 1, 6, '#f0452b'], [10, 4, 1, 6, '#f0452b']],
  tall: [[0, 1, 2, 11, K], [14, 1, 2, 11, K], [1, 11, 2, 2, K], [13, 11, 2, 2, K], [2, 13, 12, 2, K], [7, 2, 2, 9, '#f0452b'], [6, 3, 4, 1, '#f0452b'], [5, 4, 6, 1, '#f0452b'], [4, 5, 8, 1, '#f0452b']],
  board: [[1, 8, 14, 4, K], [0, 6, 3, 4, K], [13, 6, 3, 4, K], [2, 9, 12, 2, '#ff2e88'], [1, 7, 1, 2, '#fff'], [14, 7, 1, 2, '#fff'], [4, 7, 3, 1, K], [9, 7, 3, 1, K], [2, 3, 6, 1, '#22b3d6'], [5, 5, 7, 1, '#22b3d6'], [4, 14, 8, 1, '#22b3d6']],
  steep: [...Array.from({ length: 14 }, (_, i) => [1, 1 + i, 1 + i, 1, i % 4 ? '#6fb7dc' : '#dff3fb']), [1, 14, 15, 1, K], [0, 1, 1, 14, K], ...Array.from({ length: 7 }, (_, i) => [6 + i, 2 + i, 2, 1, '#f0452b']), [10, 9, 5, 1, '#f0452b'], [14, 5, 1, 5, '#f0452b']],
  spin: [[5, 1, 6, 2, K], [3, 2, 3, 2, K], [2, 4, 2, 4, K], [2, 8, 2, 3, K], [3, 11, 3, 2, K], [5, 13, 6, 2, K], [10, 11, 3, 2, K], [12, 7, 2, 4, K], [9, 2, 2, 2, K], [10, 4, 6, 1, '#f0452b'], [11, 5, 4, 1, '#f0452b'], [12, 6, 2, 1, '#f0452b'], [6, 6, 4, 4, '#ffcf33'], [7, 5, 2, 6, '#ffcf33']],
  boost: [[2, 6, 12, 9, K], [3, 9, 10, 5, '#22b3d6'], [2, 5, 12, 4, K], [3, 6, 10, 2, '#5fd6ee'], [7, 6, 2, 8, '#ffcf33'], [4, 2, 3, 3, '#ffcf33'], [9, 2, 3, 3, '#ffcf33'], [7, 4, 2, 2, '#f09a1a']],
  save: [[2, 2, 5, 3, K], [9, 2, 5, 3, K], [1, 4, 14, 5, K], [2, 8, 12, 2, K], [3, 10, 10, 1, K], [4, 11, 8, 1, K], [5, 12, 6, 1, K], [6, 13, 4, 1, K], [7, 14, 2, 1, K], [3, 3, 3, 2, '#ff4f9a'], [10, 3, 3, 2, '#ff4f9a'], [2, 5, 12, 3, '#ff4f9a'], [4, 8, 8, 2, '#ff4f9a'], [5, 10, 6, 1, '#ff4f9a'], [6, 11, 4, 1, '#ff4f9a'], [7, 12, 2, 1, '#ff4f9a'], [3, 4, 2, 2, '#ffd0e6']],
  shock: [[7, 1, 2, 7, '#f0452b'], [5, 6, 6, 1, '#f0452b'], [6, 7, 4, 1, '#f0452b'], [7, 8, 2, 1, '#f0452b'], [1, 10, 3, 1, K], [12, 10, 3, 1, K], [3, 9, 2, 1, K], [11, 9, 2, 1, K], [0, 13, 5, 1, '#22b3d6'], [11, 13, 5, 1, '#22b3d6'], [4, 12, 8, 1, '#22b3d6'], [2, 6, 2, 2, '#22b3d6'], [12, 6, 2, 2, '#22b3d6'], [0, 4, 2, 2, '#22b3d6'], [14, 4, 2, 2, '#22b3d6']],
  cannon: [[0, 4, 11, 8, K], [1, 5, 9, 6, '#3a4d85'], [1, 5, 9, 2, '#6f86c9'], [9, 2, 5, 12, K], [10, 3, 3, 10, '#ffcf33'], [3, 11, 4, 4, K], [4, 11, 2, 3, '#22305c'], [14, 6, 2, 4, '#dff3fb']],
  snow: [[7, 1, 2, 14, '#22b3d6'], [1, 7, 14, 2, '#22b3d6'], [3, 3, 2, 2, '#22b3d6'], [11, 3, 2, 2, '#22b3d6'], [3, 11, 2, 2, '#22b3d6'], [11, 11, 2, 2, '#22b3d6'], [5, 5, 6, 6, '#22b3d6'], [7, 7, 2, 2, '#fff'], [5, 2, 6, 1, '#22b3d6'], [5, 13, 6, 1, '#22b3d6'], [2, 5, 1, 6, '#22b3d6'], [13, 5, 1, 6, '#22b3d6']],
  city: [[1, 6, 5, 9, K], [6, 2, 5, 13, K], [11, 8, 4, 7, K], ...[[2, 8], [4, 8], [2, 11], [4, 11], [7, 4], [9, 4], [7, 7], [9, 7], [7, 10], [9, 10], [12, 10], [12, 12]].map(([x, y]) => [x, y, 1, 2, '#ffcf33'])],
  forest: [[7, 13, 2, 3, '#6b4433'], [6, 1, 4, 3, '#2a7f3f'], [5, 4, 6, 2, '#2a7f3f'], [4, 6, 8, 2, '#1f6b3a'], [3, 8, 10, 2, '#2a7f3f'], [2, 10, 12, 3, '#1f6b3a']],
  ocean: [[4, 5, 8, 6, '#ff7348'], [3, 6, 10, 4, '#ff7348'], [5, 4, 5, 1, '#ff7348'], [0, 4, 3, 3, '#ff7348'], [0, 9, 3, 3, '#ff7348'], [1, 7, 3, 2, '#ff7348'], [7, 4, 2, 8, '#fff'], [11, 6, 1, 2, K], [13, 2, 2, 2, '#22b3d6'], [11, 0, 1, 1, '#22b3d6']],
  space: [[5, 3, 6, 10, '#8f5bd6'], [3, 5, 10, 6, '#8f5bd6'], [4, 4, 8, 8, '#8f5bd6'], [5, 4, 3, 2, '#c39bff'], [0, 9, 3, 1, K], [13, 6, 3, 1, K], [1, 10, 5, 1, K], [5, 9, 5, 1, K], [9, 8, 4, 1, K], [12, 7, 3, 1, K], [13, 1, 1, 1, K], [2, 2, 1, 1, K]],
  skates: [[4, 1, 5, 9, K], [4, 7, 10, 4, K], [5, 2, 3, 8, '#1fd0d6'], [5, 8, 8, 2, '#1fd0d6'], [3, 11, 12, 1, K], [3, 12, 3, 3, K], [7, 12, 3, 3, K], [11, 12, 3, 3, K], [4, 13, 1, 1, '#fff'], [8, 13, 1, 1, '#fff'], [12, 13, 1, 1, '#fff']],
  bike: [[0, 8, 6, 6, K], [10, 8, 6, 6, K], [1, 9, 4, 4, '#fff'], [11, 9, 4, 4, '#fff'], [2, 10, 2, 2, K], [12, 10, 2, 2, K], [4, 5, 7, 1, '#1f8a4c'], [4, 6, 1, 4, '#1f8a4c'], [5, 9, 3, 1, '#1f8a4c'], [8, 7, 1, 3, '#1f8a4c'], [9, 6, 1, 2, '#1f8a4c'], [11, 3, 1, 6, '#1f8a4c'], [10, 2, 4, 1, K], [3, 4, 4, 1, K]],
  dolphin: [[4, 5, 8, 5, K], [2, 7, 4, 4, K], [11, 6, 4, 3, K], [0, 9, 3, 5, K], [7, 2, 3, 3, K], [5, 6, 7, 2, '#5a93b8'], [3, 8, 4, 2, '#5a93b8'], [12, 7, 2, 1, '#5a93b8'], [6, 8, 6, 1, '#fff'], [11, 6, 1, 1, '#fff'], [8, 3, 1, 3, '#5a93b8'], [1, 10, 1, 3, '#5a93b8'], [4, 13, 11, 1, '#22b3d6']],
  rocket: [[4, 5, 8, 6, K], [12, 6, 2, 4, K], [14, 7, 1, 2, K], [5, 6, 7, 4, '#d5dbe8'], [11, 6, 2, 4, '#f0452b'], [13, 7, 1, 2, '#f0452b'], [8, 7, 2, 2, '#22b3d6'], [3, 3, 3, 3, '#f0452b'], [3, 10, 3, 3, '#f0452b'], [0, 7, 4, 2, '#ffcf33'], [1, 6, 3, 4, '#f09a1a']],
  skis: [[3, 1, 4, 14, K], [9, 1, 4, 14, K], [4, 2, 2, 12, '#1fd0d6'], [10, 2, 2, 12, '#1fd0d6'], [4, 2, 2, 2, '#fff'], [10, 2, 2, 2, '#fff'], [3, 8, 4, 2, K], [9, 8, 4, 2, K]],
  tumble: [[2, 3, 5, 5, K], [3, 4, 3, 3, '#f0b48c'], [5, 6, 7, 6, K], [6, 7, 5, 4, '#22b3d6'], [10, 10, 5, 2, K], [9, 4, 2, 3, K], [3, 9, 3, 2, K], [0, 14, 16, 1, '#6fb7dc'], [12, 1, 1, 3, '#f0452b'], [14, 3, 1, 3, '#f0452b']],
  gun: [[1, 4, 11, 6, K], [11, 5, 5, 4, K], [3, 9, 4, 5, K], [2, 5, 9, 4, '#8f5bd6'], [2, 5, 9, 1, '#c39bff'], [11, 6, 4, 2, '#ffcf33'], [4, 9, 2, 4, '#6237a3'], [5, 6, 2, 2, '#1fd0d6']],
};
