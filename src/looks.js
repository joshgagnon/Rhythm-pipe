// How each level looks. The rules are in worlds.js.
//
// haze: colour things fade into, fog: distances it starts and ends at.
// tones: six shades of the pipe's surface, dark to light.
// surface: GLSL that adjusts `tone` for each kind of ground, using
//   s (metres across), wz (metres along), fine and broad (grain), kind (share of each of the 4 kinds)
// paint: GLSL that adjusts the colour `c`; deck: GLSL that sets `c` beyond the lip.
// sky: GLSL that adds to the sky colour `c`.
// rides: what is ridden to begin with, and the special one (sprites.js).
// scenery: [prop, metres back from the lip, spread, scale, spread, chance]
import { pine, sketch } from './sprites.js';

const flag = (light, dark) => (put, w, h) => sketch(put, w, h, ({ box }) => {
  box(4, 1, 2, 46, '#22305c');
  for (let y = 0; y < 14; y++) box(6, 2 + y, 15 - Math.abs(y - 7), 1, y < 7 ? light : dark);
});
/** A row of peaks. face(x, y, height, side of the ridge) gives the colour. */
function peaks(put, rnd, { count, h: [low, high], steep = 1, wander = 1.6 }, face) {
  for (let i = 0; i < count; i++) {
    const cx = ((i + rnd() * 0.6) / count) * 512, h = low + rnd() * (high - low);
    let left = 0, right = 0, ridge = 0;
    for (let y = 0; y < h; y++) {
      left += (0.5 + rnd()) * steep; right += (0.5 + rnd()) * steep; ridge += (rnd() - 0.47) * wander;
      ridge = Math.max(-left * 0.7, Math.min(right * 0.7, ridge));
      for (let x = -Math.round(left); x <= right; x++) put(cx + x, h - y, face(x, y, h, x < ridge, i));
    }
  }
}
const noise = (a, b, c = 0) => { const v = Math.sin(a * 12.9 + b * 78.2 + c) * 43758.5; return v - Math.floor(v); };

const snow = {
  id: 'snow',
  haze: '#dbf2fb', fog: [25, 170], high: '#1a8fcc',
  tones: ['#4187be', '#73b6df', '#a8daf1', '#d7f2fb', '#ffffff', '#ffffff'],
  dye: '#3385d1', edge: '#175cb8', trail: [0.3, 0.58, 0.8, 0.75], dust: [1, 1, 1], ball: '#ffffff', drift: null,
  surface: `
    // Powder is thick and lumpy, groomed is combed, choppy is rutted, ice is polished.
    float comb = s * 2.4, cw = fs * 2.4, groove = abs(fract(comb) - .5) * 2.;
    groove = smoothstep(.5 - cw, .5 + cw, groove) * (1. - smoothstep(.25, .7, cw));
    float ruts = smoothstep(.03, .05, broad) - smoothstep(-.05, -.07, broad) * 1.6;
    tone += dot(kind, vec4(.35 + broad * 2.6, fine * 1.4 - groove * .22, fine * 3.4 + ruts * .75 - .2, fine * .5));`,
  paint: `
    c = mix(c, c * vec3(.42, .84, .93) + gloss() * .11, kind.w);
    c = mix(c, c * vec3(.87, .89, .95), kind.z);
    c = mix(c, c * vec3(1., .975, .985) + .015, kind.x);`,
  deck: `c = mix(tones[3], tones[4], clamp((s < 0. ? 1. : .75) + broad * 2.6, 0., 1.)) * vec3(1., .985, .99);`,
  sky: `
    float r = length(px - vec2(size.x * .24 - shift * .2, horizon + size.y * .27));
    c = mix(c, vec3(1., .97, .8), .35 * disc(r, 17.));
    c = mix(c, vec3(1., .98, .86), disc(r, 11.));`,
  panorama(put, rnd) {
    for (const L of [
      { count: 9, h: [48, 88], lit: '#eaf7fc', dark: '#a5d3e8', rock: '#8fc0da' },
      { count: 11, h: [24, 52], lit: '#ffffff', dark: '#6fb0d4', rock: '#4787b3' },
    ]) peaks(put, rnd, L, (x, y, h, lit, i) => {
      const streak = y > h * 0.22 && noise(Math.floor((x + y) / 4), Math.floor((y - x) / 9), i) > 0.9 - (y / h) * 0.2;
      return lit ? (streak ? L.dark : L.lit) : streak ? L.rock : L.dark;
    });
  },
  rides: ['snowboard', 'skis'], pom: true, materials: {},
  scenery: [['tall1', 5, 17, 1.3, 0.9, 0.5], ['tall2', 5, 17, 1.3, 0.9, 0.5]],
  props: {
    tall1: (put, w, h) => pine(put, w, h, 11, ['#0e3b43', '#17585a', '#2a7f78', '#ffffff', '#c5e6f2']),
    tall2: (put, w, h) => pine(put, w, h, 977, ['#0e3b43', '#17585a', '#2a7f78', '#ffffff', '#c5e6f2']),
    tall3() {},
    flag: flag('#ff5a36', '#d63a28'),
  },
  crowd: [
    { coat: '#22b3d6', dark: '#147a9c', trim: '#ffffff', pants: '#22305c', hat: 'pom', hatColor: '#ff2e88', skin: '#f0b48c', hair: '#5a3424' },
    { coat: '#ffcf33', dark: '#cf9414', trim: '#22305c', pants: '#3b3f4d', hat: 'band', hatColor: '#f0452b', skin: '#8a5636', hair: '#1c1512' },
    { coat: '#8f5bd6', dark: '#6237a3', trim: '#ffcf33', pants: '#1d2b4f', hat: 'long', hatColor: '#e2a03a', skin: '#ffcaa3', hair: '#e2a03a' },
    { coat: '#f4f7fb', dark: '#b7c8da', trim: '#f0452b', pants: '#a82323', hat: 'helmet', hatColor: '#22305c', skin: '#c98658', hair: '#22305c' },
    { coat: '#39b27a', dark: '#1f7d56', trim: '#fff08a', pants: '#22305c', hat: 'pom', hatColor: '#ffcf33', skin: '#5f3a26', hair: '#1c1512' },
    { coat: '#ff7348', dark: '#c4421f', trim: '#dff3fb', pants: '#2d5c7a', hat: 'band', hatColor: '#22b3d6', skin: '#f3c09a', hair: '#a3421f' },
  ],
};

const city = {
  id: 'city',
  haze: '#ffd2a8', fog: [35, 190], high: '#5a4fa8',
  tones: ['#4d4668', '#756a88', '#a1949f', '#c9bab4', '#e9dccf', '#fff3e4'],
  dye: '#f09a1a', edge: '#2d5fd0', trail: [0.25, 0.22, 0.35, 0.5], dust: [0.86, 0.8, 0.76], ball: '#ff4f9a', drift: null,
  surface: `
    // Poured slabs. Rough is speckled, painted has colour laid over it, wet is dark and shiny.
    float joint = max(seam(wz / (TILE * .5), .02), seam((a - flatHalf) / 2.1, .02));
    tone += dot(kind, vec4(fine * .9 + broad, fine * 3.6 + broad * 1.6 - .15, fine * .6, fine * .5 - .2)) - joint * .75;`,
  paint: `
    float band = fract((s * .5 + wz) / TILE) * 4., bf = min(fwidth(band), 1.);
    vec3 paints[5] = vec3[5](vec3(1., .31, .6), vec3(1., .81, .2), vec3(.12, .72, .78), vec3(.98, .96, .93), vec3(1., .31, .6));
    int bi = int(band);
    vec3 p = mix(paints[bi], paints[bi + 1], smoothstep(1. - bf, 1., fract(band))) * (.5 + .13 * tone);
    c = mix(c, mix(p, c, smoothstep(.05, .09, broad + fine * .4) * .7), kind.z * .6);
    c = mix(c, c * vec3(.5, .52, .68) + gloss() * vec3(.2, .13, .11), kind.w);
    c = mix(c, c * vec3(.9, .87, .86), kind.y);`,
  deck: `
    float grid = max(seam(wz / (TILE * .25), .035), seam(s / 1.5, .035));
    c = mix(vec3(.56, .47, .55), vec3(.68, .57, .6), clamp(.5 + fine * 2. + broad * 2., 0., 1.)) * (1. - grid * .22);`,
  sky: `
    float r = length(px - vec2(size.x * .62 - shift * .2, horizon + size.y * .13));
    c = mix(c, vec3(1., .62, .45), .55 * clamp(1. - (px.y - horizon) / size.y * 2.2, 0., 1.));
    c = mix(c, vec3(1., .85, .5), .4 * disc(r, 27.));
    c = mix(c, vec3(1., .93, .65), disc(r, 19.));`,
  panorama(put, rnd) {
    for (const [count, low, high, wall, side, light, chance] of [
      [26, 28, 84, '#a87fa8', '#9a70a0', '#ffe0a0', 0.2], [30, 14, 50, '#5f4a86', '#503d78', '#ffcf6a', 0.36],
    ]) for (let i = 0; i < count; i++) {
      const x0 = Math.round((i / count) * 512 + rnd() * 8), w = 12 + Math.floor(rnd() * 14), h = low + rnd() * rnd() * (high - low), id = rnd() * 99;
      for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) {
        const window = x % 4 > 1 && Math.floor(y) % 5 > 2 && x < w - 2 && y < h - 3 && noise(x >> 2, Math.floor(y / 5), id) < chance;
        put(x0 + x, y, window ? light : x > w * 0.7 ? side : wall);
      }
      if (rnd() < 0.3) for (let y = 0; y < 9; y++) put(x0 + (w >> 1), h + y, wall);
    }
  },
  rides: ['skateboard', 'skates'],
  materials: {
    jacket: ['#4a2a8a', '#7a4fd0', '#a884f0'], sleeve: ['#dfe6f0', '#f4f7fb', '#ffffff'], pants: ['#1d2b4f', '#2d5fa0', '#5a93d0'],
    beanie: ['#1a1a24', '#34343f', '#6a6a78'], goggle: ['#1a1a24', '#34343f', '#ff4f9a'], board: ['#8a5a08', '#e2a03a', '#ffd98a'], tip: ['#6b4433', '#c98a4a', '#ffcf33'],
    ski: ['#c41f70', '#ff4f9a', '#ffd0e6'],
  },
  scenery: [['tall3', 17, 16, 3.4, 2.2, 0.55], ['tall1', 5, 8, 1.5, 0.4, 0.28], ['tall2', 4, 1, 1.35, 0, 0.2]],
  props: {
    // A palm, a street lamp and a block of flats.
    tall1: (put, w, h) => sketch(put, w, h, ({ box, line }) => {
      for (let y = 22; y < 79; y++) box(22 + Math.sin(y * 0.05) * 3, y, 4, 1, y % 5 ? '#9a6b4a' : '#6b4433');
      for (const [x, y] of [[4, 24], [10, 10], [24, 4], [38, 10], [44, 24], [14, 32], [35, 32]]) {
        line(25, 20, (25 + x) / 2, Math.min(y, 20) - 1, 4, '#2a7f3f'); line((25 + x) / 2, Math.min(y, 20) - 1, x, y, 3, '#3fae5a');
      }
    }),
    tall2: (put, w, h) => sketch(put, w, h, ({ box, disc }) => {
      box(22, 14, 3, 65, '#3b3f5d'); box(18, 74, 11, 5, '#22305c'); box(22, 8, 14, 3, '#3b3f5d');
      box(31, 10, 9, 3, '#22305c'); disc(35.5, 15, 5, 3.5, ['#fff8d8', '#ffe08a', '#ffcf33']);
    }),
    tall3: (put, w, h) => sketch(put, w, h, ({ box }) => {
      box(4, 8, 40, 72, '#c46a5a'); box(34, 8, 10, 72, '#8f4550'); box(2, 5, 44, 4, '#e8d0c0'); box(10, 1, 8, 5, '#8f4550');
      for (let y = 13; y < 70; y += 9) for (let x = 7; x < 42; x += 7) box(x, y, 4, 5, noise(x, y) < 0.4 ? '#ffe08a' : '#4a3f6a');
      box(18, 72, 8, 8, '#3b2a4a');
    }),
    flag: flag('#ff4f9a', '#c41f70'),
  },
  crowd: [
    { coat: '#f0452b', dark: '#a82323', trim: '#ffffff', pants: '#22305c', hat: 'cap', hatColor: '#22305c', skin: '#f0b48c', hair: '#5a3424' },
    { coat: '#3b3f4d', dark: '#22242e', trim: '#ffcf33', pants: '#5a93d0', hat: 'hood', hatColor: '#3b3f4d', skin: '#8a5636', hair: '#1c1512' },
    { coat: '#1fb8a0', dark: '#0f7f72', trim: '#ffffff', pants: '#3b3f4d', hat: 'long', hatColor: '#ff4f9a', skin: '#ffcaa3', hair: '#ff4f9a' },
    { coat: '#ffcf33', dark: '#cf9414', trim: '#0f1a33', pants: '#22305c', hat: 'helmet', hatColor: '#0f1a33', skin: '#c98658', hair: '#22305c' },
    { coat: '#f4f7fb', dark: '#b7c8da', trim: '#ff4f9a', pants: '#6b4433', hat: 'cap', hatColor: '#1fb8a0', skin: '#5f3a26', hair: '#1c1512' },
    { coat: '#7a4fd0', dark: '#4a2a8a', trim: '#dff3fb', pants: '#1d2b4f', hat: 'hood', hatColor: '#7a4fd0', skin: '#f3c09a', hair: '#a3421f' },
  ],
};

const forest = {
  id: 'forest',
  haze: '#e6f0b8', fog: [22, 150], high: '#3f9fc0',
  tones: ['#4a2a24', '#6f4230', '#96603c', '#b98350', '#d6a86c', '#ecc88e'],
  dye: '#f3e3b0', edge: '#3a7a2e', trail: [0.24, 0.13, 0.1, 0.55], dust: [0.72, 0.5, 0.32], ball: '#6b4433', drift: { color: [0.96, 0.98, 0.62], rise: 0.25, size: 0.09 },
  surface: `
    // Packed is raked smooth, loose is crumbly, roots cross it, mud lies in pools.
    float root = smoothstep(.035, .05, abs(broad)) * smoothstep(.13, .1, abs(broad));
    tone += dot(kind, vec4(fine * 1.7 + broad, fine * 4.2 + broad * 2. + .1, fine * 2. + .2 - root * 1.5, fine * .8 - .5));`,
  paint: `
    float pool = smoothstep(-.03, -.01, broad);
    c = mix(c, c * mix(vec3(.66, .6, .58), vec3(.52, .5, .56) + gloss() * .5, pool), kind.w);
    c = mix(c, c * vec3(1.04, .98, .88), kind.y);
    c = mix(c, c * vec3(.94, .97, .9), kind.z);`,
  deck: `
    float g = clamp(.5 + fine * 2.6 + broad * 3.4, 0., 1.);
    c = mix(vec3(.23, .47, .2), vec3(.47, .68, .27), floor(g * 4. + .5) / 4.);`,
  sky: `
    float r = length(px - vec2(size.x * .3 - shift * .2, horizon + size.y * .33));
    c = mix(c, vec3(1., .98, .75), .5 * disc(r, 20.));
    c = mix(c, vec3(1., 1., .88), disc(r, 12.));`,
  panorama(put, rnd) {
    peaks(put, rnd, { count: 6, h: [50, 84], steep: 1.6 }, (x, y, h, lit) => (lit ? '#a9cfae' : '#93bfa2'));
    // Rows of conifers, nearer ones darker.
    for (const [count, low, high, light, dark] of [[64, 26, 46, '#6fa574', '#5b9168'], [58, 14, 32, '#3f7d4c', '#2f6a42']]) {
      for (let x = 0; x < 512; x++) for (let y = 0; y < low * 0.6; y++) put(x, y, dark);
      for (let i = 0; i < count; i++) {
        const cx = (i / count) * 512 + rnd() * 5, h = low + rnd() * (high - low);
        for (let y = 0; y < h; y++) { const half = Math.max(0.5, (y % 7) * 0.45 + y * 0.13); for (let x = -half; x <= half; x++) put(cx + x, h - y, x < 0 ? light : dark); }
      }
    }
  },
  rides: ['mountainboard', 'bike'],
  materials: {
    jacket: ['#1f5a6b', '#2f93a8', '#7fd0dc'], sleeve: ['#c98a12', '#ffcf33', '#fff08a'], pants: ['#2a2a30', '#4a4a50', '#7a7a80'],
    beanie: ['#a83a12', '#ff7a2a', '#ffc08a'], goggle: ['#1a1a24', '#34343f', '#b8f4ff'], board: ['#1f6b3a', '#5fd07a', '#c0f8c8'],
    frame: ['#a82323', '#f0452b', '#ff9a72'],
  },
  scenery: [['tall1', 4, 15, 1.8, 1.4, 0.6], ['tall2', 5, 18, 1.8, 1.2, 0.45], ['tall3', 3.2, 2, 0.75, 0.4, 0.5]],
  props: {
    // A fir, a broad oak, and a log pile with toadstools.
    tall1: (put, w, h) => pine(put, w, h, 31, ['#17452e', '#1f6b3a', '#3a8f4a', '#7ab84e', '#4f9a44']),
    tall2: (put, w, h) => sketch(put, w, h, ({ box, disc, line }) => {
      box(20, 40, 7, 39, '#6b4433'); box(20, 40, 2, 39, '#8f6044'); line(23, 52, 12, 36, 3, '#6b4433'); line(24, 50, 36, 34, 3, '#4f3226');
      for (const [x, y, r] of [[14, 30, 12], [34, 28, 12], [24, 15, 14], [24, 30, 13]]) disc(x, y, r, r * 0.9, ['#8fc84e', '#4f9a44', '#2a7040']);
    }),
    tall3: (put, w, h) => sketch(put, w, h, ({ box, disc }) => {
      for (const [x, y] of [[4, 66], [18, 66], [11, 55]]) { disc(x + 7, y + 6, 7, 6, ['#b98350', '#96603c', '#6b4433']); disc(x + 7, y + 6, 4, 3.4, ['#ecc88e', '#d6a86c', '#b98350']); }
      box(38, 68, 4, 10, '#fff3e0'); disc(40, 66, 7, 5, ['#ff8052', '#f0452b', '#a82323']); box(36, 65, 2, 2, '#ffffff'); box(42, 66, 2, 2, '#ffffff'); box(39, 62, 2, 2, '#ffffff');
    }),
    flag: (put, w, h) => sketch(put, w, h, ({ box }) => {
      box(10, 8, 4, 39, '#8f6044'); box(10, 8, 1, 39, '#b98350'); box(3, 6, 15, 8, '#d6a86c'); box(18, 8, 3, 4, '#d6a86c'); box(5, 9, 11, 2, '#f0452b');
    }),
  },
  crowd: [
    // Half campers, half locals.
    { coat: '#f0452b', dark: '#a82323', trim: '#ffcf33', pants: '#4a4a50', hat: 'ears', hatColor: '#ffcf33', skin: '#8f6044', hair: '#d6a86c' },
    { coat: '#ffcf33', dark: '#cf9414', trim: '#22305c', pants: '#2d5c7a', hat: 'cap', hatColor: '#39b27a', skin: '#8a5636', hair: '#1c1512' },
    { coat: '#39b27a', dark: '#1f7d56', trim: '#ffffff', pants: '#22305c', hat: 'ears', hatColor: '#f4f7fb', skin: '#ff8a3a', hair: '#fff3e0' },
    { coat: '#22b3d6', dark: '#147a9c', trim: '#ffffff', pants: '#6b4433', hat: 'long', hatColor: '#ff7348', skin: '#ffcaa3', hair: '#a3421f' },
    { coat: '#8f5bd6', dark: '#6237a3', trim: '#fff08a', pants: '#3b3f4d', hat: 'ears', hatColor: '#ff4f9a', skin: '#a9aebc', hair: '#e4e8f0' },
    { coat: '#ff7348', dark: '#c4421f', trim: '#dff3fb', pants: '#2d5c7a', hat: 'band', hatColor: '#22b3d6', skin: '#5f3a26', hair: '#1c1512' },
  ],
};

const ocean = {
  id: 'ocean',
  haze: '#2f9fb0', fog: [12, 105], high: '#7fe0d8',
  tones: ['#14506e', '#22738a', '#42989c', '#7cbca6', '#bcd8ac', '#f0eec4'],
  dye: '#ff8a72', edge: '#ff6a5a', trail: [0.9, 1, 1, 0.5], dust: [0.85, 1, 1], ball: '#a6fff4', drift: { color: [0.85, 1, 1], rise: 1.3, size: 0.13 },
  surface: `
    // Rippled sand, broken shells, coral crust, and kelp laid flat by the current.
    float ripple = sin((wz + sin(s * 1.3) * .5) / TILE * 50.265) * (1. - smoothstep(.1, .35, fa));
    tone += dot(kind, vec4(ripple * .16 + broad + fine * .8, fine * 2.6, broad * 4. + fine * 2., fine * 1.2 - .35));`,
  paint: `
    vec2 w = vec2(s, wz) / TILE * 6.2832;
    float shell = step(.115, abs(fine));
    c = mix(c, mix(c, fine > 0. ? vec3(1., .95, .9) : vec3(.95, .6, .62), shell * .75), kind.y);
    c = mix(c, mix(c, vec3(.95, .42, .48) * (.35 + tone * .2), smoothstep(-.02, .0, broad) * .8), kind.z);
    float frond = seam(s * .7 + .17 * sin(w.y * 2. + time * .9 + s), .5);
    c = mix(c, mix(c, vec3(.16, .5, .3) * (.55 + tone * .17), .35 + frond * .55), kind.w);
    // Sunlight, focused into a net by the waves above.
    float net = sin(w.x * 1.5 + sin(w.y + time * .7) * 1.6) + sin(w.y * 2. + sin(w.x * 1.7 - time * .6) * 1.6);
    c += vec3(.16, .2, .15) * smoothstep(.3, .0, abs(net)) * clamp((34. - dist) / 24., 0., 1.);`,
  deck: `
    vec2 w = vec2(s, wz) / TILE * 6.2832;
    float net = sin(w.x * 1.5 + sin(w.y + time * .7) * 1.6) + sin(w.y * 2. + sin(w.x * 1.7 - time * .6) * 1.6);
    c = mix(vec3(.45, .72, .62), vec3(.72, .84, .66), clamp(.5 + broad * 4. + fine * 1.4, 0., 1.));
    c += vec3(.12, .14, .1) * smoothstep(.3, .0, abs(net)) * clamp((34. - dist) / 24., 0., 1.);`,
  sky: `
    // Shafts of light from the surface.
    float up = clamp((px.y - horizon) / size.y * 1.6, 0., 1.), x = px.x + (px.y - horizon) * .35 - shift * .3;
    float ray = smoothstep(.55, .75, sin(x * .055 + sin(time * .25)) * .6 + sin(x * .13 - time * .2) * .4);
    c += vec3(.16, .2, .17) * ray * up;`,
  panorama(put, rnd) {
    peaks(put, rnd, { count: 7, h: [36, 80], steep: 0.8, wander: 3 }, (x, y, h, lit) => (lit ? '#3a93a4' : '#328a9c'));
    peaks(put, rnd, { count: 10, h: [14, 40], steep: 1, wander: 3 }, (x, y, h, lit) => (lit ? '#257a8c' : '#1d6c80'));
    // Kelp and coral in silhouette.
    for (let i = 0; i < 46; i++) {
      const cx = rnd() * 512, h = 16 + rnd() * 42, sway = rnd() * 6;
      for (let y = 0; y < h; y++) { const x = cx + Math.sin(y * 0.16 + sway) * 2.5; put(x, y, '#1a6076'); put(x + 1, y, '#1a6076'); if (y % 6 < 3) put(x + (y % 12 < 6 ? 2 : -1), y, '#1a6076'); }
    }
  },
  rides: ['surfboard', 'dolphin'], dome: true, pack: true,
  materials: {
    jacket: ['#c4421f', '#ff7a2a', '#ffb072'], sleeve: ['#141d3a', '#2a3658', '#52618f'], pants: ['#141d3a', '#22305c', '#3a4d85'],
    beanie: ['#c98a12', '#ffcf33', '#fff08a'], goggle: ['#1a6f8f', '#5fd6ee', '#e0fbff'], pack: ['#8b93a7', '#d5dbe8', '#ffffff'],
    board: ['#c9d8e0', '#ffffff', '#ffffff'], tip: ['#a82323', '#f0452b', '#ff8052'], glove: ['#1a1a24', '#34343f', '#5b5b68'],
  },
  scenery: [['tall1', 3.5, 12, 1.1, 1, 0.6], ['tall2', 3.5, 16, 1, 0.9, 0.55], ['tall3', 5, 16, 1.6, 1.8, 0.3]],
  props: {
    // Kelp, branching coral, and a rock with an anemone.
    tall1: (put, w, h) => sketch(put, w, h, ({ line }) => {
      for (const [x, top, c, d] of [[13, 14, '#2f8f5a', '#4fc07a'], [24, 2, '#3fa866', '#7ae08a'], [35, 20, '#2a7f50', '#4fb070']]) {
        for (let y = 78; y > top; y -= 2) { const at = x + Math.sin(y * 0.13 + x) * 4; line(at, y, x + Math.sin((y - 2) * 0.13 + x) * 4, y - 2, 3, c); if (y % 8 === 0) line(at, y, at + (y % 16 ? 6 : -6), y - 5, 3, d); }
      }
    }),
    tall2: (put, w, h) => sketch(put, w, h, ({ line, disc }) => {
      const grow = (x, y, a, l, t) => {
        const x1 = x + Math.sin(a) * l, y1 = y - Math.cos(a) * l;
        line(x, y, x1, y1, t, '#f0567a'); line(x - 1, y, x1 - 1, y1, 1, '#ff9ab0');
        if (l > 7) { grow(x1, y1, a - 0.5, l * 0.72, t - 1); grow(x1, y1, a + 0.45, l * 0.72, t - 1); } else disc(x1, y1, 2.5, 2.5, ['#ffd0e6', '#ff9ab0', '#f0567a']);
      };
      grow(24, 79, 0, 19, 6);
    }),
    tall3: (put, w, h) => sketch(put, w, h, ({ line, disc }) => {
      disc(23, 74, 21, 14, ['#6fa8a8', '#47808c', '#2d5c70']); disc(33, 68, 12, 11, ['#6fa8a8', '#47808c', '#2d5c70']);
      for (let i = 0; i < 9; i++) line(20 + (i - 4) * 0.8, 62, 20 + (i - 4) * 4, 46 + Math.abs(i - 4) * 1.6, 2, i % 2 ? '#c39bff' : '#8f5bd6');
    }),
    flag: (put, w, h) => sketch(put, w, h, ({ line, disc }) => {
      line(10, 47, 10, 14, 2, '#d5dbe8'); disc(12, 8, 7, 7, ['#ff8052', '#f0452b', '#a82323']); line(6, 8, 18, 8, 3, '#ffffff');
    }),
  },
  crowd: [
    { coat: '#ff7348', dark: '#c4421f', trim: '#ffcf33', pants: '#1fb8a0', tail: '#0f7f72', hat: 'long', hatColor: '#ffcf33', skin: '#f0b48c', hair: '#ff4f9a' },
    { coat: '#22305c', dark: '#141d3a', trim: '#ffcf33', pants: '#22305c', hat: 'dome', hatColor: '#ffcf33', skin: '#8a5636', hair: '#1c1512' },
    { coat: '#8f5bd6', dark: '#6237a3', trim: '#ffffff', pants: '#5a93b8', tail: '#2d5c7a', hat: 'crown', hatColor: '#ffcf33', skin: '#8fd8c0', hair: '#1f7d56' },
    { coat: '#f0452b', dark: '#a82323', trim: '#ffffff', pants: '#3b3f4d', hat: 'dome', hatColor: '#d5dbe8', skin: '#ffcaa3', hair: '#a3421f' },
    { coat: '#ff4f9a', dark: '#c41f70', trim: '#fff08a', pants: '#8f5bd6', tail: '#6237a3', hat: 'long', hatColor: '#1fd0d6', skin: '#5f3a26', hair: '#22b3d6' },
    { coat: '#ffcf33', dark: '#cf9414', trim: '#0f1a33', pants: '#0f1a33', hat: 'dome', hatColor: '#0f1a33', skin: '#c98658', hair: '#5a3424' },
  ],
};

const space = {
  id: 'space',
  haze: '#2c2358', fog: [40, 210], high: '#0a0820',
  tones: ['#171433', '#252049', '#393268', '#524a8c', '#7a72b4', '#aaa4dc'],
  dye: '#ff4fd0', edge: '#2ff0ff', trail: [0.2, 0.95, 1, 0.55], dust: [0.65, 0.95, 1], ball: '#ff4fd0', drift: null,
  surface: `
    // Deck plates with lit seams, open grating, glass over the stars, and live plasma.
    float plate = max(seam(wz / (TILE * .5), .016), seam((a - flatHalf) / 1.55, .02));
    float mesh = max(seam(wz / (TILE / 12.), .3), seam(s * 2., .3)) * clamp((30. - dist) / 18., 0., 1.);
    tone += dot(kind, vec4(fine * .8 + broad * 1.4 - plate * .8, fine * .4 - mesh * .8 + .25, -.5, fine * .3 - .4));`,
  paint: `
    c = mix(c, c + vec3(.1, .55, .62) * plate * .55, kind.x);
    vec2 cell = floor(vec2(s, wz) / TILE * 14.); cell.y = mod(cell.y, 56.);
    vec2 in_ = fract(vec2(s, wz) / TILE * 14.) - .5;
    float star = step(.93, rand(cell)) * step(max(abs(in_.x), abs(in_.y)), .16) * clamp((26. - dist) / 14., 0., 1.);
    c = mix(c, mix(vec3(.04, .05, .16), c, .35) + star * .8 + gloss() * vec3(.12, .2, .3), kind.z);
    float flow = sin((wz + sin(s * 1.7 + time * 1.3) * .7) / TILE * 12.566 - time * 4.);
    c = mix(c, mix(vec3(.42, .08, .5), vec3(1., .42, .82), smoothstep(-.2, .9, flow)) * (.45 + tone * .2), kind.w * .85);`,
  deck: `
    float grid = max(seam(wz / (TILE * .5), .02), seam(s / 3., .02));
    c = mix(vec3(.13, .11, .27), vec3(.2, .17, .37), clamp(.5 + broad * 5. + fine, 0., 1.)) + vec3(.35, .12, .5) * grid * .5;`,
  sky: `
    vec2 cell = floor((px + vec2(shift * .3, 0.)) / 9.), at = fract((px + vec2(shift * .3, 0.)) / 9.) * 9.;
    float n = rand(cell);
    if (n > .55) { vec2 d = abs(at - 1.5 - 6. * vec2(rand(cell + 7.), rand(cell + 3.))); c += step(max(d.x, d.y), n > .95 ? 1. : .5) * mix(vec3(.6, .7, 1.), vec3(1., .85, .7), rand(cell + 1.)) * (.35 + n * .5); }
    // A ringed planet, banded and lit from the left.
    vec2 g = px - vec2(size.x * .68 - shift * .25, horizon + size.y * .25); float r = length(g);
    vec2 tilt = vec2(g.x * .94 + g.y * .34, (g.y * .94 - g.x * .34) * 3.6); float ring = length(tilt);
    float band = disc(ring, 45.) * (1. - disc(ring, 32.));
    vec3 planet = mix(vec3(.98, .55, .5), vec3(.99, .74, .52), step(.0, sin((g.y + g.x * .36) * .55)));
    planet *= mix(.45, 1., smoothstep(3., -3., g.x - g.y * .6 - 6.));
    if (g.y - g.x * .36 > 0.) c = mix(c, vec3(.75, .62, .95), band * .85);
    c = mix(c, planet, disc(r, 23.));
    if (g.y - g.x * .36 <= 0.) c = mix(c, vec3(.75, .62, .95), band * .85);`,
  panorama(put, rnd) {
    peaks(put, rnd, { count: 8, h: [18, 46], steep: 2.2, wander: 3 }, (x, y, h, lit) => (lit ? '#5b4a8c' : '#443671'));
    peaks(put, rnd, { count: 9, h: [8, 24], steep: 3, wander: 3 }, (x, y, h, lit) => (lit ? '#3d3168' : '#2f2555'));
    // Domes and masts of the base.
    for (let i = 0; i < 12; i++) {
      const cx = (i / 12) * 512 + rnd() * 20, r = 8 + rnd() * 12;
      for (let x = -r; x <= r; x++) for (let y = 0; y < Math.sqrt(r * r - x * x) * 1.1; y++) put(cx + x, y, y % 5 === 2 && Math.abs(Math.round(x)) % 4 < 2 ? '#7af0ff' : x < -r * 0.2 ? '#8f86c8' : '#665c9c');
      const mast = 26 + rnd() * 34;
      for (let y = 0; y < mast; y++) { put(cx + r + 5, y, '#8f86c8'); if (y % 6 === 0) put(cx + r + 6, y, '#8f86c8'); }
      put(cx + r + 5, mast, '#ff4f6a'); put(cx + r + 5, mast + 1, '#ff4f6a');
    }
  },
  rides: ['hoverboard', 'rocket'], dome: true, pack: true,
  materials: {
    jacket: ['#9aa4bc', '#e8ecf4', '#ffffff'], sleeve: ['#8b93a7', '#d5dbe8', '#ffffff'], pants: ['#8b93a7', '#cfd6e4', '#ffffff'], boot: ['#a83a12', '#ff7a2a', '#ffc08a'],
    glove: ['#a83a12', '#ff7a2a', '#ffc08a'], beanie: ['#aab2c4', '#f4f7fb', '#ffffff'], goggle: ['#a85a08', '#ffb02a', '#fff2a8'], pack: ['#5b5b78', '#8b93a7', '#d5dbe8'],
    board: ['#4a2a8a', '#8f5bd6', '#d0b0ff'],
  },
  scenery: [['tall1', 4.5, 12, 1.3, 0.8, 0.25], ['tall2', 5, 16, 1.2, 1, 0.4], ['tall3', 13, 18, 2.2, 1.6, 0.13]],
  props: {
    // An aerial, glowing crystals, and a landed ship.
    tall1: (put, w, h) => sketch(put, w, h, ({ box, line, disc }) => {
      line(24, 79, 24, 26, 3, '#8b93a7'); line(24, 60, 14, 79, 2, '#6a7088'); line(24, 60, 34, 79, 2, '#6a7088');
      disc(24, 22, 17, 9, ['#ffffff', '#d5dbe8', '#8b93a7']); disc(25, 19, 12, 5, ['#8b93a7', '#a9b2c8', '#d5dbe8']); line(25, 19, 31, 7, 2, '#8b93a7'); box(30, 4, 4, 4, '#ff4f6a');
    }),
    tall2: (put, w, h) => sketch(put, w, h, ({ line }) => {
      for (const [x, top, lean, c, d] of [[14, 40, -5, '#1fd0d6', '#a6fff4'], [34, 34, 6, '#1fb0d6', '#a6e8ff'], [24, 12, 1, '#2ff0e0', '#e0fffa']]) {
        for (let y = top; y < 79; y++) { const half = Math.min(6, (y - top) * 0.6 + 0.5), cx = x + lean * (1 - (y - top) / (79 - top)); line(cx - half, y, cx, y, 1, d); line(cx, y, cx + half, y, 1, c); }
      }
    }),
    tall3: (put, w, h) => sketch(put, w, h, ({ box, line, disc }) => {
      disc(24, 38, 11, 34, ['#ffffff', '#d5dbe8', '#8b93a7']); disc(24, 12, 7, 10, ['#ff8052', '#f0452b', '#a82323']); disc(24, 32, 5, 5, ['#e0fbff', '#5fd6ee', '#1a6f8f']);
      line(15, 52, 5, 74, 5, '#f0452b'); line(33, 52, 43, 74, 5, '#a82323'); box(20, 66, 8, 7, '#5b5b78'); box(16, 46, 16, 2, '#f0452b');
    }),
    flag: (put, w, h) => sketch(put, w, h, ({ box, disc }) => {
      box(10, 16, 4, 31, '#5b5b78'); box(7, 42, 10, 5, '#8b93a7'); disc(12, 10, 6, 7, ['#ffffff', '#7af0ff', '#1fd0d6']);
    }),
  },
  crowd: [
    { coat: '#8f5bd6', dark: '#6237a3', trim: '#ffcf33', pants: '#22305c', hat: 'antenna', hatColor: '#ffcf33', skin: '#7ae05a', hair: '#3a8f3a' },
    { coat: '#f4f7fb', dark: '#b7c8da', trim: '#f0452b', pants: '#d5dbe8', hat: 'dome', hatColor: '#f0452b', skin: '#8a5636', hair: '#1c1512' },
    { coat: '#ffcf33', dark: '#cf9414', trim: '#0f1a33', pants: '#3b3f4d', hat: 'antenna', hatColor: '#ff4f9a', skin: '#5fd6ee', hair: '#1f7f9c' },
    { coat: '#ff7a2a', dark: '#a83a12', trim: '#ffffff', pants: '#ff7a2a', hat: 'dome', hatColor: '#ffffff', skin: '#ffcaa3', hair: '#e2a03a' },
    { coat: '#1fb8a0', dark: '#0f7f72', trim: '#ffffff', pants: '#22305c', hat: 'antenna', hatColor: '#7af0ff', skin: '#ff8ac0', hair: '#c41f70' },
    { coat: '#d5dbe8', dark: '#8b93a7', trim: '#22b3d6', pants: '#f4f7fb', hat: 'dome', hatColor: '#22b3d6', skin: '#c98658', hair: '#5a3424' },
  ],
};

export const LOOKS = { snow, city, forest, ocean, space };
