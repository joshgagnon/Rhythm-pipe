// The levels, in the order a run visits them. Rules only: how each one looks is in looks.js.
// ground: easy and hard stretches. window: seconds either side that count as perfect,
// drag: multiplies drag, kind: which look, see looks.js. A level starts on easy[1].
// tune(c) changes the physics, before upgrades.
import { SNOW } from './config.js';

const kinds = (...list) => list.map(([name, window, drag, kind]) => ({ name, window, drag, kind }));

export const WORLDS = [
  {
    id: 'snow', name: 'Snow', title: 'Alpine half pipe', special: 'Skis', cannon: 'Snowball cannon', key: 0,
    easy: [SNOW.powder, SNOW.groomed], hard: [SNOW.choppy, SNOW.ice],
    tune() {},
  },
  {
    id: 'city', name: 'City', title: 'City skatepark', special: 'Inline skates', cannon: 'Paint cannon', key: -2,
    ...split(kinds(['Rough', 0.042, 1.15, 1], ['Smooth', 0.034, 0.95, 0], ['Painted', 0.025, 1, 2], ['Wet', 0.018, 0.9, 3])),
    // Wide flat, tight walls: quick, snappy swings.
    tune(c) { c.flatHalf += 0.7; c.radius -= 0.4; c.pump += 0.2; c.airGravity += 1; },
  },
  {
    id: 'forest', name: 'Forest', title: 'Forest dirt jumps', special: 'BMX', cannon: 'Mud cannon', key: 3,
    ...split(kinds(['Loose', 0.044, 1.25, 1], ['Packed', 0.033, 1, 0], ['Roots', 0.024, 1.1, 2], ['Mud', 0.02, 1.35, 3])),
    // Deep, round and slow going.
    tune(c) { c.flatHalf -= 0.4; c.radius += 0.5; c.pump += 0.3; },
  },
  {
    id: 'ocean', name: 'Ocean', title: 'Deep sea trench', special: 'Dolphin', cannon: 'Bubble cannon', key: -5,
    ...split(kinds(['Sand', 0.044, 1.1, 0], ['Shells', 0.034, 1, 1], ['Coral', 0.025, 1.1, 2], ['Kelp', 0.019, 1.2, 3])),
    // Water holds you up, and holds you back.
    tune(c) { c.airGravity = 11; c.fallGravity = 17; c.gravity *= 0.88; c.drag *= 1.3; c.spinRate *= 0.85; },
  },
  {
    id: 'space', name: 'Space', title: 'Space station', special: 'Rocket', cannon: 'Plasma cannon', key: 5,
    ...split(kinds(['Deck', 0.04, 1, 0], ['Grating', 0.032, 1.1, 1], ['Glass', 0.023, 0.9, 2], ['Plasma', 0.017, 0.8, 3])),
    // Low gravity, high speed.
    tune(c) { c.airGravity = 10; c.fallGravity = 15; c.drag *= 1.2; c.forwardSpeed += 3; c.radius += 0.3; },
  },
];

function split(list) {
  return { easy: list.slice(0, 2), hard: list.slice(2) };
}
