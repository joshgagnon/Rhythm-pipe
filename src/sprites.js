// Pixel sprites, generated in code. The rider is a small 3D figure rasterised
// at 32 headings per pose, so every spin frame stays consistent. No DOM here:
// output is a plain RGBA buffer (tools/export-sprites.js writes it as a PNG).
export const CELL = 48;
export const YAWS = 32;
export const POSES = ['ride', 'crouch', 'air', 'indy', 'melon', 'method', 'bail'];
export const FOOT_Y = 41; // row of the board's base within a cell

// Scenery sits on a row under the rider: [column, row, width, height] in pixels.
// Gaps between them stop neighbours bleeding in when they shrink with distance.
// The rider has every pose twice: on a board, then on skis.
const PROP_Y = POSES.length * 2 * CELL;
export const PROPS = {
  pine: [0, PROP_Y, 48, 80],
  pine2: [56, PROP_Y, 48, 80],
  flag: [112, PROP_Y, 24, 48],
  star: [144, PROP_Y, 24, 24],
  bigstar: [176, PROP_Y, 24, 24],
  banner: [928, PROP_Y, 312, 40],
  post: [440, PROP_Y, 12, 80],
  gun: [880, PROP_Y, 32, 20],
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
export const OUTFITS = [
  { coat: '#22b3d6', dark: '#147a9c', trim: '#ffffff', pants: '#22305c', hat: 'pom', hatColor: '#ff2e88', skin: '#f0b48c', hair: '#5a3424' },
  { coat: '#ffcf33', dark: '#cf9414', trim: '#22305c', pants: '#3b3f4d', hat: 'band', hatColor: '#f0452b', skin: '#8a5636', hair: '#1c1512' },
  { coat: '#8f5bd6', dark: '#6237a3', trim: '#ffcf33', pants: '#1d2b4f', hat: 'long', hatColor: '#e2a03a', skin: '#ffcaa3', hair: '#e2a03a' },
  { coat: '#f4f7fb', dark: '#b7c8da', trim: '#f0452b', pants: '#a82323', hat: 'helmet', hatColor: '#22305c', skin: '#c98658', hair: '#22305c' },
  { coat: '#39b27a', dark: '#1f7d56', trim: '#fff08a', pants: '#22305c', hat: 'pom', hatColor: '#ffcf33', skin: '#5f3a26', hair: '#1c1512' },
  { coat: '#ff7348', dark: '#c4421f', trim: '#dff3fb', pants: '#2d5c7a', hat: 'band', hatColor: '#22b3d6', skin: '#f3c09a', hair: '#a3421f' },
];
const FAN_Y = PROP_Y + 88;
export const fanCell = (outfit, mood) => [(outfit * MOODS.length + MOODS.indexOf(mood)) * FAN_W, FAN_Y, FAN_W, FAN_H];
export const ATLAS_H = FAN_Y + FAN_H + 8;

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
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
for (const k in MATERIALS) MATERIALS[k] = MATERIALS[k].map(hex);
const INK = hex('#0f1a33');
const AHEAD = ['ski', 'tip', 'face', 'beanie', 'pom', 'goggle'];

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

function rider(put, pose, yaw, skis = false) {
  const { hip, chest, hands, lift, crouch, ...body } = skeleton(pose);
  const head = skis ? [body.head[2], body.head[1], -body.head[0]] : body.head;
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const depth = new Float32Array(CELL * CELL).fill(-99);
  const mat = new Array(CELL * CELL);

  // Soft-shaded dot; many of them along a line make a limb.
  // On skis the body faces the way it travels, a quarter turn from a boarder's stance.
  // Skis and head already do: boarders look along the board too.
  const ball = (q0, r, m) => {
    const p = skis && !AHEAD.includes(m) ? [q0[2], q0[1], -q0[0]] : q0;
    const x = p[0] * cy + p[2] * sy, z = -p[0] * sy + p[2] * cy;
    const px = CELL / 2 + x, py = FOOT_Y - p[1] + z * 0.28;
    for (let j = Math.floor(py - r); j <= py + r; j++) {
      for (let i = Math.floor(px - r); i <= px + r; i++) {
        const dx = i + 0.5 - px, dy = j + 0.5 - py, q = r * r - dx * dx - dy * dy;
        if (q < 0 || i < 1 || j < 1 || i >= CELL - 1 || j >= CELL - 1) continue;
        const dz = z + Math.sqrt(q), k = j * CELL + i;
        if (dz <= depth[k]) continue;
        depth[k] = dz;
        const lit = (-dx * 0.65 - dy * 0.75 + Math.sqrt(q) * 0.25) / r;
        mat[k] = MATERIALS[m][lit > 0.55 ? 2 : lit < -0.2 ? 0 : 1];
      }
    }
  };
  const limb = (a, b, r0, r1, m) => {
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      ball(a.map((v, n) => v + (b[n] - v) * t), r0 + (r1 - r0) * t, m);
    }
  };

  const footZ = pose === 'method' ? -4 : 0;
  if (skis) for (const side of [1, -1]) for (let x = -14; x <= 17; x += 0.5) {
    const tip = Math.max(0, x - 13);
    ball([x, tip * 0.7 - lift * 0.6, side * 3.4], 1.35, x > 13 ? 'tip' : 'ski');
  }
  else for (let x = -15; x <= 15; x += 0.5) {
    const end = Math.max(0, Math.abs(x) - 12);
    const w = 2.6 - end * 0.35;
    for (let z = -w; z <= w; z += 0.6) {
      ball([x, end * 0.6 - lift * 0.6, z + footZ], 0.95, Math.abs(x) > 11 ? 'tip' : 'board');
    }
  }
  for (const side of [1, -1]) {
    const foot = [side * (skis ? 3.4 : 6.5), 2.4 - lift * 0.6, skis ? 0 : footZ];
    const knee = [side * (6 + crouch * 2), (foot[1] + hip[1]) / 2 + 1.5, 2.5 + crouch * 2.5 + footZ / 2];
    limb([foot[0], foot[1], foot[2] - 0.5], [foot[0], foot[1], foot[2] + 1.8], 2, 1.8, 'boot');
    limb(foot, knee, 2.1, 2.5, 'pants');
    limb(knee, [side * 2, hip[1], hip[2]], 2.6, 3, 'pants');
    const shoulder = [chest[0] + side * 3.6, chest[1] + 1.5, chest[2]];
    const hand = hands[side === 1 ? 0 : 1];
    const elbow = shoulder.map((v, n) => (v + hand[n]) / 2 + (n === 1 ? -1.2 : 0));
    limb(shoulder, elbow, 2.2, 2, 'sleeve');
    limb(elbow, hand, 2, 1.6, 'sleeve');
    ball(hand, 1.9, 'glove');
    if (skis) limb(hand, [hand[0] + side * 2, Math.max(1, hand[1] - 13), hand[2] - 9], 0.8, 0.8, 'pole');
  }
  limb(hip, chest, 3.7, 4.3, 'jacket');
  ball(head, 3.7, 'face');
  ball([head[0] - 0.3, head[1] + 1.4, head[2] - 0.7], 4, 'beanie');
  ball([head[0] - 0.3, head[1] + 5.6, head[2] - 0.7], 1.5, 'pom');
  for (let a = -0.9; a <= 0.9; a += 0.3) {
    ball([head[0] + Math.cos(a) * 2.9, head[1] - 0.2, head[2] + 0.8 + Math.sin(a) * 2.9], 1.4, 'goggle');
  }

  const solid = (i, j) => i >= 0 && j >= 0 && i < CELL && j < CELL && mat[j * CELL + i];
  for (let j = 0; j < CELL; j++) for (let i = 0; i < CELL; i++) {
    const m = mat[j * CELL + i];
    if (m) put(i, j, m);
    else if (solid(i - 1, j) || solid(i + 1, j) || solid(i, j - 1) || solid(i, j + 1)) put(i, j, INK);
  }
}

function pine(put, w, h, seed) {
  const cx = w / 2, green = ['#0e3b43', '#17585a', '#2a7f78', '#ffffff', '#c5e6f2'].map(hex);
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
  const grid = new Map();
  const dot = (x, y, c) => { if (x > 0 && y > 0 && x < FAN_W - 1 && y < FAN_H - 1) grid.set(y * FAN_W + x, c); };
  const box = (x, y, w, h, c) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) dot(x + i, y + j, c); };
  // An arm from shoulder to hand, three pixels thick, with a mitten on the end.
  const arm = (x0, y0, x1, y1, c) => {
    for (let i = 0; i <= 12; i++) box(Math.round(x0 + ((x1 - x0) * i) / 12) - 1, Math.round(y0 + ((y1 - y0) * i) / 12) - 1, 3, 3, c);
    box(x1 - 1, y1 - 2, 4, 4, look.trim);
  };
  const { coat, dark, trim, pants, hat, hatColor, skin, hair } = look;
  const up = mood === 'cheer' || mood === 'cheer2', y = up ? 0 : 1;

  // Far arm goes behind the body.
  if (mood === 'cheer') arm(20, 21, 26, 7, dark);
  if (mood === 'cheer2') arm(20, 21, 22, 5, dark);
  if (mood === 'watch') arm(20, 22, 27, 14, dark);
  if (hat === 'long') { box(10, 11 + y, 4, 13, hair); box(9, 14 + y, 2, 8, hair); }

  box(11, 35, 4, 9, pants); box(17, 35, 4, 9, pants);
  box(11, 35, 1, 9, '#0f1a33'); box(17, 35, 1, 9, '#0f1a33');
  box(10, 43, 6, 3, '#4a3b36'); box(17, 43, 6, 3, '#4a3b36');
  box(10, 20 + y, 12, 16, coat); box(10, 20 + y, 3, 16, dark); box(11, 34, 11, 2, dark);
  box(16, 21 + y, 1, 14, trim); // zip
  if (outfit % 2) box(10, 26 + y, 12, 3, trim); // chest stripe
  else { box(12, 29 + y, 3, 1, dark); box(18, 29 + y, 3, 1, dark); } // pockets
  box(11, 18 + y, 10, 3, hatColor); // scarf
  if (outfit % 3 === 0) box(11, 21 + y, 3, 6, hatColor);

  // Head, turned slightly towards the pipe.
  box(12, 9 + y, 10, 9, skin);
  box(12, 9 + y, 2, 8, hair);
  box(17, 12 + y, 1, 2, '#0f1a33'); box(20, 12 + y, 1, 2, '#0f1a33');
  if (up) { box(17, 15 + y, 4, 2, '#7a1f2b'); dot(18, 15 + y, '#ffffff'); dot(19, 15 + y, '#ffffff'); }
  else if (mood === 'shock') { box(18, 15 + y, 2, 3, '#7a1f2b'); box(17, 11 + y, 1, 3, '#0f1a33'); box(20, 11 + y, 1, 3, '#0f1a33'); }
  else box(18, 16 + y, 3, 1, '#8c4636');

  if (hat === 'pom') { box(11, 5 + y, 11, 5, hatColor); box(12, 4 + y, 9, 1, hatColor); box(11, 8 + y, 12, 2, trim); box(15, 1 + y, 4, 3, trim); }
  if (hat === 'band') { box(12, 5 + y, 10, 4, hair); box(11, 7 + y, 3, 8, hair); box(12, 8 + y, 10, 2, hatColor); }
  if (hat === 'long') { box(11, 5 + y, 11, 4, hair); box(12, 4 + y, 9, 1, hair); }
  if (hat === 'helmet') { box(11, 4 + y, 12, 6, hatColor); box(12, 3 + y, 10, 1, hatColor); box(11, 9 + y, 2, 6, hatColor); box(16, 6 + y, 7, 3, '#22b3d6'); box(17, 6 + y, 2, 1, '#ffffff'); }

  if (mood === 'idle') { arm(11, 23, 9, 33, dark); arm(21, 23, 23, 33, coat); }
  if (mood === 'watch') arm(11, 23, 9, 33, dark);
  if (mood === 'cheer') arm(11, 21, 5, 7, coat);
  if (mood === 'cheer2') arm(11, 21, 9, 5, coat);
  if (mood === 'shock') { arm(11, 23, 7, 17, dark); arm(8, 17, 11, 10, coat); arm(21, 23, 26, 17, coat); arm(25, 17, 22, 10, coat); }

  for (let j = 0; j < FAN_H; j++) for (let i = 0; i < FAN_W; i++) {
    const c = grid.get(j * FAN_W + i), has = (di, dj) => grid.has((j + dj) * FAN_W + i + di);
    if (c) put(i, j, hex(c));
    else if (has(-1, 0) || has(1, 0) || has(0, -1) || has(0, 1)) put(i, j, INK);
  }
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

export function buildAtlas() {
  const data = new Uint8ClampedArray(ATLAS_W * ATLAS_H * 4);
  const at = (ox, oy) => (x, y, c) => {
    const k = ((oy + y) * ATLAS_W + ox + x) * 4;
    data[k] = c[0]; data[k + 1] = c[1]; data[k + 2] = c[2]; data[k + 3] = 255;
  };
  POSES.forEach((pose, row) => {
    for (let i = 0; i < YAWS; i++) {
      rider(at(i * CELL, row * CELL), pose, (i / YAWS) * Math.PI * 2);
      rider(at(i * CELL, (row + POSES.length) * CELL), pose, (i / YAWS) * Math.PI * 2, true);
    }
  });
  const box = (put, x, y, w, h, c) => {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(x + i, y + j, hex(c));
  };
  const put = (name) => at(PROPS[name][0], PROPS[name][1]);
  pine(put('pine'), 48, 80, 11);
  pine(put('pine2'), 48, 80, 977);

  box(put('flag'), 3, 0, 2, 48, '#22305c');
  for (let y = 0; y < 14; y++) box(put('flag'), 5, 1 + y, 16 - Math.abs(y - 7), 1, y < 7 ? '#ff5a36' : '#d63a28');

  OUTFITS.forEach((look, outfit) => {
    for (const mood of MOODS) {
      const [x, y] = fanCell(outfit, mood);
      spectator(at(x, y), look, mood, outfit);
    }
  });

  // The blaster, pointing right.
  const g = put('gun');
  box(g, 1, 3, 23, 11, '#0f1a33'); box(g, 23, 5, 8, 7, '#0f1a33'); box(g, 5, 13, 8, 7, '#0f1a33');
  box(g, 3, 5, 19, 7, '#8f5bd6'); box(g, 3, 5, 19, 2, '#c39bff'); box(g, 3, 10, 19, 2, '#6237a3');
  box(g, 7, 12, 4, 6, '#6237a3'); box(g, 22, 7, 7, 3, '#ffcf33'); box(g, 8, 7, 3, 3, '#1fd0d6'); box(g, 13, 7, 3, 3, '#1fd0d6');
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

/** Mountain panorama, tiles horizontally. Transparent above the peaks. */
export function buildMountains() {
  const width = 512, height = 96, data = new Uint8ClampedArray(width * height * 4);
  let n = 4242;
  const rnd = () => ((n = (n * 16807) % 2147483647) / 2147483647);
  const layers = [
    { count: 9, h: [48, 88], lit: '#eaf7fc', dark: '#a5d3e8', rock: '#8fc0da' },
    { count: 11, h: [24, 52], lit: '#ffffff', dark: '#6fb0d4', rock: '#4787b3' },
  ];
  for (const L of layers) {
    const [lit, dark, rock] = [L.lit, L.dark, L.rock].map(hex);
    for (let i = 0; i < L.count; i++) {
      const cx = ((i + rnd() * 0.6) / L.count) * width, h = L.h[0] + rnd() * (L.h[1] - L.h[0]);
      let left = 0, right = 0, ridge = 0;
      for (let y = 0; y < h; y++) {
        left += 0.5 + rnd(); right += 0.5 + rnd(); ridge += rnd() * 1.6 - 0.75;
        ridge = Math.max(-left * 0.7, Math.min(right * 0.7, ridge));
        for (let x = -Math.round(left); x <= right; x++) {
          const cell = Math.sin(Math.floor((x + y) / 4) * 12.9 + Math.floor((y - x) / 9) * 78.2 + i) * 43758.5;
          const streak = y > h * 0.22 && cell - Math.floor(cell) > 0.9 - (y / h) * 0.2;
          const c = x < ridge ? (streak ? dark : lit) : streak ? rock : dark;
          const k = ((Math.floor(height - h) + y) * width + ((Math.round(cx) + x + width) % width)) * 4;
          data[k] = c[0]; data[k + 1] = c[1]; data[k + 2] = c[2]; data[k + 3] = 255;
        }
      }
    }
  }
  return { data, width, height };
}

// Icons for the upgrade cards, 16 by 16: [x, y, width, height, colour] boxes.
const K = '#0f1a33';
export const ICONS = {
  hang: [[3, 2, 10, 1, K], [2, 3, 12, 4, K], [3, 3, 10, 3, '#f0452b'], [6, 3, 4, 3, '#fff'], [3, 7, 1, 3, K], [12, 7, 1, 3, K], [5, 9, 1, 2, K], [10, 9, 1, 2, K], [6, 10, 4, 4, K], [7, 11, 2, 2, '#ffcf33']],
  good: [[0, 5, 16, 6, K], [1, 6, 14, 4, '#fff'], [3, 6, 10, 4, '#ffb394'], [7, 3, 2, 10, K]],
  perfect: [[0, 5, 16, 6, K], [1, 6, 14, 4, '#fff'], [4, 6, 8, 4, '#ffcf33'], [7, 3, 2, 10, K], [2, 1, 2, 2, '#f09a1a'], [12, 1, 2, 2, '#f09a1a'], [2, 13, 2, 2, '#f09a1a'], [12, 13, 2, 2, '#f09a1a']],
  wide: [[0, 3, 2, 7, K], [14, 3, 2, 7, K], [1, 9, 2, 3, K], [13, 9, 2, 3, K], [2, 11, 12, 2, K], [3, 6, 10, 2, '#f0452b'], [4, 5, 1, 4, '#f0452b'], [11, 5, 1, 4, '#f0452b'], [5, 4, 1, 6, '#f0452b'], [10, 4, 1, 6, '#f0452b']],
  tall: [[0, 1, 2, 11, K], [14, 1, 2, 11, K], [1, 11, 2, 2, K], [13, 11, 2, 2, K], [2, 13, 12, 2, K], [7, 2, 2, 9, '#f0452b'], [6, 3, 4, 1, '#f0452b'], [5, 4, 6, 1, '#f0452b'], [4, 5, 8, 1, '#f0452b']],
  board: [[1, 8, 14, 4, K], [0, 6, 3, 4, K], [13, 6, 3, 4, K], [2, 9, 12, 2, '#ff2e88'], [1, 7, 1, 2, '#fff'], [14, 7, 1, 2, '#fff'], [4, 7, 3, 1, K], [9, 7, 3, 1, K], [2, 3, 6, 1, '#22b3d6'], [5, 5, 7, 1, '#22b3d6'], [4, 14, 8, 1, '#22b3d6']],
  skis: [[3, 1, 4, 14, K], [9, 1, 4, 14, K], [4, 2, 2, 12, '#1fd0d6'], [10, 2, 2, 12, '#1fd0d6'], [4, 2, 2, 2, '#fff'], [10, 2, 2, 2, '#fff'], [3, 8, 4, 2, K], [9, 8, 4, 2, K]],
  tumble: [[2, 3, 5, 5, K], [3, 4, 3, 3, '#f0b48c'], [5, 6, 7, 6, K], [6, 7, 5, 4, '#22b3d6'], [10, 10, 5, 2, K], [9, 4, 2, 3, K], [3, 9, 3, 2, K], [0, 14, 16, 1, '#6fb7dc'], [12, 1, 1, 3, '#f0452b'], [14, 3, 1, 3, '#f0452b']],
  gun: [[1, 4, 11, 6, K], [11, 5, 5, 4, K], [3, 9, 4, 5, K], [2, 5, 9, 4, '#8f5bd6'], [2, 5, 9, 1, '#c39bff'], [11, 6, 4, 2, '#ffcf33'], [4, 9, 2, 4, '#6237a3'], [5, 6, 2, 2, '#1fd0d6']],
};
