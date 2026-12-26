// Every gameplay number lives here. Units: metres, seconds, degrees.
export const DEFAULTS = {
  // Pipe shape: flat bottom, then a quarter circle up each wall to vertical.
  flatHalf: 2,
  radius: 4,

  // Floating stick, in screen pixels
  stickDead: 12, // slide this far from where you touched to steer
  stickReach: 40, // how far the knob is drawn moving; steering is on or off

  // Riding
  gravity: 12,
  pump: 2.3, // push from holding a direction
  slowBoost: 1, // extra push when slow: 1 doubles it at a standstill, fading out at jump speed
  dropIn: 0.75, // where a run starts, as a share of the way up the wall
  drag: 0.0205, // quadratic, sets the top speed
  forwardSpeed: 6.5,
  runLength: 420,

  // Pumping: change direction as you turn at the top of the wall
  pumpPerfect: 0.1,
  pumpGood: 0.22,
  pumpPerfectBoost: 1.4,
  pumpGoodBoost: 0.5,

  // Popping: let go just before the lip
  popPerfect: 0.1,
  popGood: 0.24,
  popLate: 0.12, // grace after touching the lip while still holding
  popPerfectMul: 1.12,
  popGoodMul: 0.98,
  popLateMul: 0.9,
  popEarlyMul: 0.8,
  minLaunch: 2,
  lipTapKeep: 0.88,

  // Air
  airGravity: 9,
  spinRate: 430,
  spinAccel: 2600,
  spinAssist: 60, // pull towards the nearest 180 when not steering
  minGrab: 0.2,
  grabTime: 0.4, // how long one tap holds a grab; keep the finger down for longer

  // Landing
  landClean: 22,
  landSketchy: 55,
  sketchyKeep: 0.75,
  bailTime: 1.3,
};

// Sliders in the Tune panel: key, label, min, max, step
export const TUNABLES = [
  ['pump', 'Push strength', 0.5, 5, 0.1],
  ['slowBoost', 'Extra push when slow', 0, 3, 0.1],
  ['dropIn', 'Drop-in height', 0, 0.95, 0.05],
  ['stickDead', 'Stick dead zone', 4, 40, 1],
  ['grabTime', 'Grab time per tap', 0.2, 1, 0.05],
  ['gravity', 'Pipe gravity', 6, 20, 0.5],
  ['drag', 'Drag', 0, 0.04, 0.0005],
  ['pumpPerfectBoost', 'Perfect push boost', 0, 2.5, 0.1],
  ['pumpPerfect', 'Perfect push window', 0.03, 0.25, 0.01],
  ['popPerfect', 'Perfect jump window', 0.03, 0.25, 0.01],
  ['popPerfectMul', 'Perfect jump power', 1, 1.5, 0.01],
  ['airGravity', 'Air gravity', 4, 16, 0.5],
  ['spinRate', 'Spin speed', 180, 900, 10],
  ['spinAssist', 'Spin assist', 0, 150, 5],
  ['landClean', 'Clean landing angle', 5, 60, 1],
  ['landSketchy', 'Bail angle', 20, 90, 1],
  ['forwardSpeed', 'Downhill speed', 2, 14, 0.5],
  ['runLength', 'Run length', 100, 1500, 20],
];
