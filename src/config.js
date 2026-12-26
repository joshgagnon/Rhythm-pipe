// Every gameplay number lives here. Units: metres, seconds, degrees.
export const DEFAULTS = {
  // Pipe shape: flat bottom, then a quarter circle up each wall to vertical.
  flatHalf: 2,
  radius: 4,

  // Floating stick, in screen pixels
  stickDead: 12, // slide this far from the middle to steer
  stickReach: 30, // the middle follows the thumb beyond this, so sliding back responds at once
  screenDelay: 0.06, // seconds the cue is drawn ahead, to cancel the delay of screen and touch

  // Riding
  gravity: 28,
  pump: 5, // push from holding a direction
  slowBoost: 0.7, // extra push when slow: 1 doubles it at a standstill, fading out at jump speed
  drag: 0.0195, // quadratic, sets the top speed
  forwardSpeed: 11,
  runLength: 680,

  // Timing. The snow sets the perfect window (see SNOW); this scales it, and is
  // the number for progression to grow.
  window: 1,

  // Pumping: change direction as you turn at the top of the wall
  pumpPerfectBoost: 1.8,
  pumpGoodBoost: 0.7,

  // Popping: let go just before the lip
  popLate: 0.12, // grace after touching the lip while still holding
  popPerfectMul: 1.12,
  popGoodMul: 0.98,
  popLateMul: 0.9,
  popEarlyMul: 0.8,
  minLaunch: 2.5,
  lipTapKeep: 0.88,

  // Air: rise, float around the top, then drop
  airGravity: 16, // on the way up
  fallGravity: 30, // on the way down
  hang: 0.75, // how much gravity eases off at the very top, 0 to 1
  hangSpeed: 5, // the float covers vertical speeds below this
  spinRate: 600,
  spinAccel: 4500,
  spinAssist: 120, // pull towards the nearest 180 when not steering
  minGrab: 0.2,
  grabTime: 0.4, // how long one tap holds a grab; keep the finger down for longer

  // Stars: a trail up big jumps, banked by landing
  starFrom: 3, // metres above the lip of the first star
  starGap: 1.5,
  starPoints: 50, // the first; each one higher is worth this much more
  bigStarPoints: 400, // at the top of a perfect jump

  // Landing
  landClean: 22,
  landSketchy: 55,
  sketchyKeep: 0.75,
  bailTime: 1.1,
};

// Snow conditions. window: seconds either side of the exact moment that count as
// perfect. drag: multiplies drag, so ice is hard but fast. kind: look, see renderer.js.
export const SNOW = {
  powder: { name: 'Powder', window: 0.06, drag: 1.12, kind: 0 },
  groomed: { name: 'Groomed', window: 0.045, drag: 1, kind: 1 },
  choppy: { name: 'Choppy', window: 0.032, drag: 1.05, kind: 2 },
  ice: { name: 'Ice', window: 0.021, drag: 0.85, kind: 3 },
};

// Sliders in the Tune panel: key, label, min, max, step
export const TUNABLES = [
  ['pump', 'Push strength', 0.5, 10, 0.1],
  ['slowBoost', 'Extra push when slow', 0, 5, 0.1],
  ['screenDelay', 'Screen delay', 0, 0.15, 0.01],
  ['stickDead', 'Stick dead zone', 4, 25, 1],
  ['grabTime', 'Grab time per tap', 0.2, 1, 0.05],
  ['gravity', 'Pipe gravity', 6, 40, 0.5],
  ['drag', 'Drag', 0, 0.04, 0.0005],
  ['pumpPerfectBoost', 'Perfect push boost', 0, 2.5, 0.1],
  ['window', 'Perfect window size', 0.4, 3, 0.1],
  ['popPerfectMul', 'Perfect jump power', 1, 1.5, 0.01],
  ['airGravity', 'Gravity going up', 4, 30, 0.5],
  ['fallGravity', 'Gravity falling', 4, 50, 1],
  ['hang', 'Hang at the top', 0, 0.9, 0.05],
  ['hangSpeed', 'Hang length', 1, 10, 0.5],
  ['spinRate', 'Spin speed', 180, 1200, 10],
  ['spinAssist', 'Spin assist', 0, 250, 5],
  ['landClean', 'Clean landing angle', 5, 60, 1],
  ['landSketchy', 'Bail angle', 20, 90, 1],
  ['forwardSpeed', 'Downhill speed', 2, 24, 0.5],
  ['runLength', 'Run length', 100, 1500, 20],
];
