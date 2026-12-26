# That's good pipe

A mobile-first half pipe rhythm game with 3D pipes and 2D pixel sprites, from snowboarding to riding a rocket. This is the WebGL2 and plain JavaScript prototype; the plan is to port it to Godot once the feel is right.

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

The ground sets how exact perfect has to be, and the bright band shrinks to match: on snow, powder is widest, then groomed, choppy and ice. Each looks different, so you can see it coming. `window` in `src/config.js` scales them all, and is the number for progression to grow. It tightens as your jumps get higher.

A switch is timed by when you let go of the old side, just like a jump, so crossing the stick never counts against you. The push comes when you reach the new side.

Stars hang high above the lip (`starFrom`), out of sight. Good jumps build on each other, and after a dozen or more in a row you climb high enough for the view to pull back and the stars to come out of the haze. Each is worth more than the last, a perfect jump finds a big one at its peak, and they only count if you land.

The bar is exactly what is graded: it stops where the marker was, and nothing on it moves back. The perfect moment sits slightly before the lip (`lead`), and letting go inside the good zone launches on that step, so the jump leaves as you let go.

## Levels

A run goes through five levels, keeping score and upgrades: snow, a city skatepark, forest dirt, the deep sea and a space station, then round again. Each is a little harder than the last, with its own physics and four kinds of ground (`src/worlds.js`) and its own art (`src/looks.js`). Runs can start on any of them from the title screen.

## Upgrades

Landings, stars and spectators fill the purple bar. When it is full the run stops at the next landing and offers three upgrades (`src/upgrades.js`). They last until the run ends.

| Upgrade | Picks | What it does |
|---|---|---|
| Hang time, Bigger timing zone, Wider pipe, Taller pipe, Faster ride | No limit | Each pick helps a little less than the last |
| Steeper hill | No limit | Builds speed much faster, but swings come quicker and zones shrink |
| Super spin | No limit | Spins faster and scores more, but is easier to overdo |
| Crowd boosts | 4 | Perfect jumps get thrown speed, points or a wider zone |
| Daredevil | 3 | Turns a bail into a rough landing, once per level for each pick. Each one unused adds to the multiplier |
| Shockwave | 3 | Big clean landings knock spectators in |
| Slippery edges | 3 | Spectators fall in, to be ridden into for points |
| Auto blaster | 3 | Shoots spectators along the lip |
| Skis, inline skates, BMX, dolphin or rocket | 1 | After four picks of Faster ride |
| Snowball, paint, mud, bubble or plasma cannon | 1 | After three each of Slippery edges and Auto blaster |

`node tools/balance.js` plays each upgrade alone, each level alone and full runs, to check they are all worth picking.

"Test any upgrade" in the pause menu sets any of them to any level. It is left out of playtest copies.

## Playtests

`node tools/playtest.js 2` puts a copy for testers in `export/playtest`: no tuning tools, its own saves, and its number and commit on the title screen. "Feedback" on the pause and results screens puts what the tester wrote together with their stats, device and frame rate, to send from their phone's share menu or paste in a message. That part sends nothing itself.

`sh tools/pages.sh` then puts that copy on the `gh-pages` branch, for GitHub Pages to serve at <https://joshgagnon.github.io/Rhythm-pipe/>.

Check the copy itself before sending it out: serve that folder on another port, then run `tools/touch.cjs` and `tools/shots.cjs` with `GAME='http://localhost:8082/?debug'`.

### Stats

A copy can report by itself: visits cut off part-way (likely crashes), errors, frame rate, levels finished and upgrades picked, with the device type and a random number for each player. It says so on the title screen. Reports go to a Google Form with one paragraph question: save the form's pre-filled link in `tools/collector.txt` before running `tools/playtest.js`. Without that file nothing is sent.

Download the form's spreadsheet as CSV, then `node tools/stats.js responses.csv "Playtest 1"` sums it up.

## Code

| File | Job | In Godot |
|---|---|---|
| `src/config.js` | Every gameplay number | A `Resource` |
| `src/sim.js` | The whole game: physics, timing, tricks, score | `_physics_process` at 120 Hz |
| `src/worlds.js`, `src/upgrades.js`, `src/crowd.js` | Levels, upgrades, and who stands where | Resources |
| `src/looks.js` | Colours, ground, sky, scenery and crowd of each level | Themes and materials |
| `src/view.js`, `src/cues.js` | Pose, camera, crowd, particles, timing cues | Scene nodes, `Sprite3D` |
| `src/renderer.js` | WebGL2 pipe and sprites: pixel art textures at full resolution, smoothed edges | `MeshInstance3D`, `Sprite3D` with mipmaps, MSAA |
| `src/sprites.js` | Generates the pixel art | Import the PNGs from `tools/export-sprites.js` |
| `src/input.js`, `src/audio.js`, `src/main.js` | Controls, synth, screens | Input map, audio players, UI |

`sim.js` has no rendering, DOM or clock. It takes `{ dir, grab }`, advances one fixed step and emits events, so the bots in `test/bots.js` can check a port against it.

## Tuning

Pause and open **Tune the physics** to change values while playing. They are saved on that device. **Copy values** copies only what you changed, ready to put in `src/config.js`.

`tools/shots.cjs` and `tools/touch.cjs` check the page in a phone-sized browser. They need Playwright.
