# That's good pipe

A mobile-first snowboard half pipe game with 3D snow and 2D pixel sprites. This is the WebGL2 and plain JavaScript prototype; the plan is to port it to Godot once the feel is right.

There is no build step and there are no dependencies.

```
npm start              # http://localhost:8080
npm test               # simulation tests, played by scripted bots
node tools/tune.js     # how a run goes for players of different skill
```

## How to play

| | Touch | Keyboard |
|---|---|---|
| Push left or right | Touch anywhere, then slide that way | Arrow keys, or A and D |
| Jump | Lift, or return to the middle, as you reach the lip | Same |
| Spin, in the air | Slide and hold | Same |
| Grab, in the air | Tap: Indy, then Melon, then Method. A second finger can tap while the first spins | J, K, L |
| Pause | Button | P or Esc |

1. **Pump.** You start standing still, so rock left and right a few times. Steer the way you are riding and reverse as you turn at the top of the wall. Well-timed switches add speed.
2. **Pop.** Past the Jump mark on the gauge you have enough speed to leave the pipe. Hold up the wall and let go just before the lip. Hold on too long and you tap the lip and drop back in.
3. **Trick.** Spin and grab, then let go so the board lines up before you land.

A timing cue shows the moment to act: purple for a switch, orange for a jump, yellow for now. The default is a meter under the rider: act when the marker reaches the bright band. It stops where you acted and says how you did: perfect, good, early, late or missed. Rings, line and arrow are alternatives in the pause menu (`src/cues.js`).

The snow sets how exact perfect has to be, and the bright band shrinks to match: powder is widest, then groomed, choppy and ice. Each looks different, so you can see it coming. `window` in `src/config.js` scales them all, and is the number for progression to grow. The first few are wider, and it tightens as your jumps get higher.

A switch is timed by when you let go of the old side, just like a jump, so crossing the stick never counts against you. The push comes when you reach the new side.

Stars hang high above the lip (`starFrom`), out of sight. Good jumps build on each other, and after a dozen or more in a row you climb high enough for the view to pull back and the stars to come out of the haze. Each is worth more than the last, a perfect jump finds a big one at its peak, and they only count if you land.

The bar is exactly what is graded: it stops where the marker was, and nothing on it moves back. The perfect moment sits slightly before the lip (`lead`), and letting go inside the good zone launches on that step, so the jump leaves as you let go.

## Upgrades

Landings, stars and spectators fill the purple bar. When it is full the run stops at the next landing and offers three upgrades (`src/upgrades.js`). They last until the run ends.

| Upgrade | Levels | What it does |
|---|---|---|
| Hang time | 5 | Floats longer at the top |
| Bigger good zone, Bigger perfect zone | 5 each | Widens that part of the bar |
| Wider pipe, Taller pipe | 3 each | Changes the pipe's shape for more speed or height |
| Faster board | 4 | More speed. Maxed out, it always offers skis next |
| Skis | 1 | Much faster and higher, easier landings, double points |
| Slippery edges | 4 | Spectators fall in, to be ridden into for points |
| Auto blaster | 4 | Shoots spectators along the lip |

`node tools/balance.js` plays each upgrade alone and in full runs, to check they are all worth picking.

## Code

| File | Job | In Godot |
|---|---|---|
| `src/config.js` | Every gameplay number | A `Resource` |
| `src/sim.js` | The whole game: physics, timing, tricks, score | `_physics_process` at 120 Hz |
| `src/upgrades.js`, `src/crowd.js` | Upgrades, and who stands where | Resources |
| `src/view.js`, `src/cues.js` | Pose, camera, crowd, particles, timing cues | Scene nodes, `Sprite3D` |
| `src/renderer.js` | WebGL2 pipe and sprites: pixel art textures at full resolution, smoothed edges | `MeshInstance3D`, `Sprite3D` with mipmaps, MSAA |
| `src/sprites.js` | Generates the pixel art | Import the PNGs from `tools/export-sprites.js` |
| `src/input.js`, `src/audio.js`, `src/main.js` | Controls, synth, screens | Input map, audio players, UI |

`sim.js` has no rendering, DOM or clock. It takes `{ dir, grab }`, advances one fixed step and emits events, so the bots in `test/bots.js` can check a port against it.

## Tuning

Pause and open **Tune the physics** to change values while playing. They are saved on that device. **Copy values** copies only what you changed, ready to put in `src/config.js`.

`tools/shots.cjs` and `tools/touch.cjs` check the page in a phone-sized browser. They need Playwright.
