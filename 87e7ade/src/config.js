// Every gameplay number lives here. Units: metres, seconds, degrees.
export const DEFAULTS = {
  // Pipe shape: flat bottom, then a quarter circle up each wall to vertical.
  flatHalf: 2,
  radius: 4,

  // Floating stick, in screen pixels
  stickDead: 10, // slide this far from the middle to steer
  stickReach: 22, // the middle follows the thumb beyond this, so sliding back responds at once

  // Riding
  gravity: 28,
  pump: 2, // push from holding a direction
  slowBoost: 4, // extra push when slow: 1 doubles it at a standstill, fading out at jump speed
  drag: 0.0065, // quadratic, sets the top speed
  forwardSpeed: 11,
  runLength: 1000,

  // Timing. The snow sets the perfect window (see SNOW); this scales it, and is
  // the number for progression to grow.
  window: 1,
  goodSize: 1, // scales the good zone
  easyStart: 0.8, // share of the ground's window to begin with
  tighten: 0.25, // share of that lost by the time jumps reach tightenAt metres
  tightenAt: 12,
  leanest: 0.016, // never narrower than this, about one frame either side
  switchTime: 0.35, // after letting go for a switch, how long to reach the other side
  lead: 0.06, // the exact moment comes this long before the lip or turn, so jumps leave as you let go

  // Pumping: change direction as you turn at the top of the wall
  pumpPerfectBoost: 0.6,
  pumpGoodBoost: 0.2,

  // Popping: let go just before the lip
  popLate: 0.12, // grace after touching the lip while still holding
  popPerfectMul: 1.03,
  popGoodMul: 1,
  popLateMul: 0.94,
  popEarlyMul: 0.86,
  minLaunch: 2.5,
  lipTapKeep: 0.88,

  // Air: rise, float around the top, then drop
  airGravity: 16, // on the way up
  fallGravity: 30, // on the way down
  hang: 0.75, // how much gravity eases off at the very top, 0 to 1
  hangSpeed: 5, // the float covers vertical speeds below this
  spinRate: 600,
  spinAccel: 4500,
  spinPoints: 1, // multiplies points for spinning
  spinAssist: 120, // pull towards the nearest 180 when not steering
  minGrab: 0.2,
  grabTime: 0.4, // how long one tap holds a grab; keep the finger down for longer

  // Stars: high above the lip, so it takes many good jumps in a row to climb to
  // them. Banked by landing. `node tools/tune.js` shows how many jumps it takes.
  starFrom: 9.5, // metres above the lip of the first star
  starGap: 1.3,
  starSight: 2.4, // how far below a star it starts to show
  starPoints: 150, // the first; each one higher is worth this much more
  bigStarPoints: 800, // at the top of a perfect jump

  // Levelling up: landings fill the bar, then pick one of three upgrades (upgrades.js)
  xpFirst: 45, // for the first upgrade
  xpMore: 18, // extra for each one after
  xpSteady: 10, // and after this many, a third as much extra
  pointsMul: 1,

  // Spectators in the way: off until the upgrades turn them on
  tumbleEvery: 0, // seconds between spectators falling in, 0 for never
  shootEvery: 0, // seconds between shots, 0 for never
  cannonReach: 0, // metres either side of a shot that go down with it
  shockCount: 0, // spectators knocked in by a big clean landing
  shockFrom: 4, // how high the jump has to be
  hitPoints: 300,
  shotPoints: 70,

  // Thrown by the crowd after a perfect jump, see upgrades.js
  boostChance: 0,
  boostSpeed: 1.1, // a speed boost multiplies landing speed by this
  boostPoints: 500,
  boostWindow: 1.5, // a zone boost widens the timing by this
  boostJumps: 3, // for this many landings

  // Each level finished makes the next one harder
  stageWindow: 0.95,
  stageDrag: 1.06,
  stageStars: 1.5, // metres higher

  // Landing
  saves: 0, // bails turned into rough landings, per level
  dareBonus: 0.3, // added to the multiplier for each one not used yet
  landClean: 22,
  landSketchy: 55,
  sketchyKeep: 0.75,
  bailTime: 1.1,
};

// Conditions on the snow level; worlds.js has the others. window: seconds either side of the exact moment that count as
// perfect. drag: multiplies drag, so ice is hard but fast. kind: look, see looks.js.
export const SNOW = {
  powder: { name: 'Powder', window: 0.045, drag: 1.12, kind: 0 },
  groomed: { name: 'Groomed', window: 0.034, drag: 1, kind: 1 },
  choppy: { name: 'Choppy', window: 0.026, drag: 1.05, kind: 2 },
  ice: { name: 'Ice', window: 0.018, drag: 0.85, kind: 3 },
};

// Sliders in the Tune panel: key, label, min, max, step
export const TUNABLES = [
  ['pump', 'Push strength', 0.5, 10, 0.1],
  ['slowBoost', 'Extra push when slow', 0, 5, 0.1],
  ['stickDead', 'Stick dead zone', 4, 20, 1],
  ['grabTime', 'Grab time per tap', 0.2, 1, 0.05],
  ['gravity', 'Pipe gravity', 6, 40, 0.5],
  ['drag', 'Drag', 0, 0.04, 0.0005],
  ['pumpPerfectBoost', 'Perfect push boost', 0, 2.5, 0.05],
  ['window', 'Perfect window size', 0.4, 3, 0.1],
  ['easyStart', 'Window at the start', 0.5, 1.5, 0.05],
  ['tighten', 'Tighter with height', 0, 0.8, 0.05],
  ['lead', 'Act this early', 0, 0.08, 0.01],
  ['popPerfectMul', 'Perfect jump power', 1, 1.5, 0.01],
  ['airGravity', 'Gravity going up', 4, 30, 0.5],
  ['fallGravity', 'Gravity falling', 4, 50, 1],
  ['hang', 'Hang at the top', 0, 0.9, 0.05],
  ['hangSpeed', 'Hang length', 1, 10, 0.5],
  ['starFrom', 'Star height', 3, 16, 0.5],
  ['spinRate', 'Spin speed', 180, 1200, 10],
  ['spinAssist', 'Spin assist', 0, 250, 5],
  ['landClean', 'Clean landing angle', 5, 60, 1],
  ['landSketchy', 'Bail angle', 20, 90, 1],
  ['forwardSpeed', 'Downhill speed', 2, 24, 0.5],
  ['xpFirst', 'First upgrade cost', 10, 200, 5],
  ['xpMore', 'Extra cost per upgrade', 0, 60, 1],
  ['runLength', 'Run length', 100, 2000, 20],
];
