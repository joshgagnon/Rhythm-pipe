import { DEFAULTS, TUNABLES } from './config.js';
import { Sim, STEP } from './sim.js';
import { Renderer } from './renderer.js';
import { View } from './view.js';
import { CUES } from './cues.js';
import { UPGRADES, byId, nameIn } from './upgrades.js';
import { WORLDS } from './worlds.js';
import { LOOKS } from './looks.js';
import { ICONS } from './sprites.js';
import { Input } from './input.js';
import { Audio } from './audio.js';

const $ = (id) => document.getElementById(id);
// Set on the copies made for testers by tools/playtest.js, such as "Playtest 1".
const playtest = document.documentElement.dataset.playtest || '';
const saves = playtest ? 'thats-good-pipe:playtest' : 'rhythm-pipe';
const store = {
  get(key, fallback) { try { return JSON.parse(localStorage.getItem(`${saves}:${key}`)) ?? fallback; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem(`${saves}:${key}`, JSON.stringify(value)); } catch { /* private mode */ } },
};

// Kept for the test report.
const errors = [], pace = { frames: 0, time: 0, slow: 0 };
const note = (message) => { if (message && errors.length < 5 && !errors.includes(message)) errors.push(message); };
window.addEventListener('error', (e) => note(e.message));
window.addEventListener('unhandledrejection', (e) => note(String(e.reason?.message || e.reason)));

// ---- Config: defaults plus whatever was tuned on this device
const TUNING = 'tuning-3'; // bump when the physics change so much that old values mislead
const config = { ...DEFAULTS };
for (const [key, , min, max] of TUNABLES) {
  const saved = store.get(TUNING, {})[key];
  if (Number.isFinite(saved)) config[key] = Math.min(max, Math.max(min, saved));
}
const changes = () => Object.fromEntries(TUNABLES.map(([k]) => [k, config[k]]).filter(([k, v]) => v !== DEFAULTS[k]));

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sim = new Sim(config);
const view = new View(calm, CUES.some(([id]) => id === store.get('cue', '')) ? store.get('cue', '') : 'meter');
const audio = new Audio();
const input = new Input($('touch'), config);
let renderer;
try {
  renderer = new Renderer($('view'));
} catch (error) {
  console.error(error);
  $('how').textContent = 'This game needs WebGL2, which this browser does not offer. Try a current version of Safari, Chrome or Firefox.';
  $('play').hidden = true;
}

// ---- Screens: demo (behind the title), play, upgrade, pause, results
let screen = 'demo';
let waiting = false; // at the start of a run, until the player moves
let start = Math.max(0, WORLDS.findIndex((w) => w.id === store.get('start', ''))); // level to begin runs on
const bestKey = () => (start ? `best-${WORLDS[start].id}` : 'best'); // one for each starting level
let best = store.get(bestKey(), 0);
let lessons = store.get('lessons', 0);
let starred = store.get('starred', false); // has landed with stars before

function show(next) {
  screen = next;
  if (next === 'pause') { showRun(); $('menu').scrollTop = 0; }
  $('start').hidden = next !== 'demo';
  $('menu').hidden = next !== 'pause';
  $('upgrade').hidden = next !== 'upgrade';
  $('results').hidden = next !== 'results';
  $('feedback').hidden = next !== 'feedback';
  document.body.classList.toggle('idle', next !== 'play' && next !== 'upgrade');
  document.body.classList.toggle('picking', next === 'upgrade');
  input.enabled = next === 'play';
  input.clear();
  if (next !== 'play') audio.quiet();
  $('bestLine').textContent = best ? `Best run ${best.toLocaleString()}` : '';
  if (renderer && lessons >= 3) $('how').textContent = 'Rock side to side for speed, then let go at the lip.';
  for (const b of document.querySelectorAll('[data-world]')) b.setAttribute('aria-pressed', b.dataset.world === WORLDS[start].id);
}

let runs = 0;
// Upgrades set by hand in the pause menu: id -> level. Kept for new runs until cleared.
const kit = {};
let testing = false; // this run has used them, so its score is not a best
const useKit = () => { for (const [id, n] of Object.entries(kit)) sim.setLevel(id, n); testing = Object.keys(kit).length > 0; };
function ride() {
  audio.start();
  runs++;
  sim.reset(Math.floor(Math.random() * 1e9), start);
  useKit();
  shownScore = 0;
  dropIn();
}

function dropIn() {
  growing = null;
  view.reset();
  audio.place(sim.world);
  callout(sim.world.title, `Level ${sim.stage + 1}`, 'small');
  owed = 0;
  waiting = true;
  show('play');
}

/** The ride behind the title, on the chosen level, picked up already in the air. */
function demo() {
  best = store.get(bestKey(), 0);
  growing = null;
  sim.reset(1, start);
  view.reset();
  for (let i = 0; i < 40 / STEP && !(sim.mode === 'air' && sim.landed > 2 && sim.airT > 0.5); i++) {
    sim.step(autopilot());
    if (sim.choices) sim.choose(sim.choices[0]);
  }
  sim.drainEvents();
  show('demo');
}

for (const [i, { id, name }] of WORLDS.entries()) {
  const b = document.createElement('button');
  b.dataset.world = id;
  b.append(icon(id), name);
  b.onclick = () => { start = i; store.set('start', id); demo(); };
  $('worlds').append(b);
}

// ---- Upgrades: the run stops at a landing until one is picked, and the player steers again
let growing = null; // the pipe changing shape: { from, to, t }

function icon(id) {
  const art = document.createElement('canvas'), ink = art.getContext('2d');
  art.width = art.height = 16;
  // The special ride and the level itself look different on each level.
  for (const [x, y, w, h, color] of ICONS[id === 'special' ? LOOKS[sim.world.id].rides[1] : id]) { ink.fillStyle = color; ink.fillRect(x, y, w, h); }
  return art;
}

function offerUpgrades() {
  $('cards').replaceChildren(...sim.choices.map((id) => {
    const u = byId[id], next = (sim.levels[id] || 0) + 1;
    const card = document.createElement('button'), text = document.createElement('div');
    const name = document.createElement('strong'), level = document.createElement('em'), about = document.createElement('p');
    level.textContent = u.max === 1 ? 'Special' : next === u.max ? 'Max' : next > 1 ? `×${next}` : 'New';
    name.append(nameIn(sim.world, id), level);
    about.textContent = u.text;
    text.append(name, about);
    card.append(icon(id), text);
    card.classList.toggle('special', u.max === 1);
    card.onclick = () => take(id);
    return card;
  }));
  // A thumb still busy with the trick must not pick a card by accident.
  $('cards').inert = true;
  setTimeout(() => { $('cards').inert = false; }, 450);
  show('upgrade');
}

function take(id) {
  const { flatHalf, radius } = sim.c;
  sim.choose(id);
  const to = [sim.c.flatHalf, sim.c.radius];
  growing = to[0] !== flatHalf || to[1] !== radius ? { from: [flatHalf, radius], to, t: 0 } : null;
  if (growing) sim.resize(flatHalf, radius);
  for (const e of sim.drainEvents()) { view.event(e, sim); audio.event(e); }
  callout(nameIn(sim.world, id), sim.levels[id] > 1 ? `×${sim.levels[id]}` : '', 'small');
  if (sim.choices) return offerUpgrades();
  owed = 0;
  waiting = true;
  show('play');
}

/** Widen or raise the pipe smoothly; finish at once if the player is already off. */
function grow(dt) {
  if (!growing) return;
  growing.t = waiting ? Math.min(1, growing.t + dt / 0.6) : 1;
  const k = growing.t * growing.t * (3 - 2 * growing.t), { from, to } = growing;
  sim.resize(from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k);
  if (growing.t === 1) { sim.resize(...to); growing = null; }
}

/** Set any upgrade to any level, for testing. */
const kitRows = playtest ? [] : UPGRADES.map(({ id, max }) => {
  const row = document.createElement('li'), name = document.createElement('span'), count = document.createElement('b');
  const step = (by, sign, word) => {
    const b = document.createElement('button');
    b.textContent = sign;
    b.setAttribute('aria-label', `${word} ${byId[id].name || id}`);
    b.onclick = () => {
      kit[id] = Math.max(0, Math.min(max || 20, (sim.levels[id] || 0) + by));
      testing = true;
      growing = null;
      sim.setLevel(id, kit[id]);
      showRun();
    };
    return b;
  };
  const less = step(-1, '−', 'Less'), more = step(1, '+', 'More');
  row.append(icon(id), name, less, count, more);
  $('kit').append(row);
  return () => {
    const n = sim.levels[id] || 0;
    row.firstChild.replaceWith(icon(id));
    name.textContent = nameIn(sim.world, id);
    count.textContent = n;
    less.disabled = !n;
    more.disabled = n >= (max || 20);
  };
});
$('kitBox').hidden = Boolean(playtest);
$('kitClear').onclick = () => {
  for (const id of Object.keys(sim.levels)) { sim.setLevel(id, 0); delete kit[id]; }
  for (const id of Object.keys(kit)) delete kit[id];
  showRun();
};

function pause() { if (screen === 'play') show('pause'); }

function finish() {
  const record = sim.score > best && !testing;
  if (record) store.set(bestKey(), (best = sim.score));
  const next = WORLDS[(start + sim.stage + 1) % WORLDS.length];
  $('done').textContent = `${sim.world.name} complete`;
  $('next').textContent = `Next: ${next.title}`;
  setTimeout(() => { if (screen === 'results') renderer.load(LOOKS[next.id]); }, 500); // ready before it is needed
  $('total').textContent = sim.score.toLocaleString();
  showStats($('stats'), [['Best run', testing ? 'Test run, not kept' : record ? 'New best!' : best.toLocaleString()], ...runStats(),
    ['Upgrades', `${sim.level}${sim.levels.special ? `, with ${sim.world.special}` : ''}`]]);
  show('results');
}

const runStats = () => [
  ['Best trick', sim.best ? `${sim.best.name}, ${sim.best.points.toLocaleString()}` : 'None yet'],
  ['Stars', sim.starsBanked.toLocaleString()],
  ...(sim.hits + sim.shots ? [['Spectators', (sim.hits + sim.shots).toLocaleString()]] : []),
  ['Highest air', `${sim.bestHeight.toFixed(1)} m`],
  ['Landed', `${sim.landed} of ${sim.landed + sim.bails}`],
  ['Perfect timing', sim.timed ? `${Math.round((100 * sim.perfects) / sim.timed)}%` : 'None yet'],
];

function showStats(list, rows) {
  list.replaceChildren(...rows.flatMap(([a, b]) => {
    const dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = a;
    dd.textContent = b;
    return [dt, dd];
  }));
}

/** The pause menu doubles as a look at how the run is going. */
function showRun() {
  const picked = Object.entries(sim.levels), left = sim.savesLeft;
  $('build').replaceChildren(...picked.map(([id, n]) => {
    const item = document.createElement('li'), name = document.createElement('span'), times = document.createElement('b');
    name.textContent = nameIn(sim.world, id);
    times.textContent = byId[id].max === 1 ? '' : n === byId[id].max ? 'Max' : `×${n}`;
    item.append(icon(id), name, times);
    return item;
  }));
  $('noBuild').hidden = picked.length > 0;
  kitRows.forEach((refresh) => refresh());
  showStats($('runStats'), [
    ['Level', `${sim.stage + 1}, ${sim.world.name}`],
    ['Score', sim.score.toLocaleString()],
    ['Multiplier', `×${sim.multiplier.toFixed(1)}`],
    ...(sim.c.saves ? [['Daredevil saves left', `${left} of ${sim.c.saves}`]] : []),
    ...runStats(),
  ]);
}

// ---- Feedback: what the tester wrote, with the details that explain it. Copied by them, sent nowhere.
let cameFrom = 'pause';
function report() {
  const upgrades = Object.entries(sim.levels).map(([id, n]) => `${nameIn(sim.world, id)}${n > 1 ? ` ×${n}` : ''}`);
  const device = /iPhone|iPad|Android|Windows|Macintosh|Linux/.exec(navigator.userAgent)?.[0] || 'Unknown device';
  const fps = pace.time ? `${Math.round(pace.frames / pace.time)} frames a second, ${Math.round((100 * pace.slow) / pace.frames)}% slow` : 'frame rate unknown';
  return [
    `That's good pipe, ${playtest || 'development version'}`,
    '', $('thoughts').value.trim() || '(no comments)', '',
    `Runs: ${runs}, now on level ${sim.stage + 1} (${sim.world.name})`,
    `Score: ${sim.score.toLocaleString()}`,
    ...runStats().map(([a, b]) => `${a}: ${b}`),
    `Upgrades: ${upgrades.join(', ') || 'none'}`,
    `Device: ${device}, ${innerWidth}×${innerHeight}, ${fps}, drawn at ×${Math.min(devicePixelRatio || 1, renderer.maxRatio).toFixed(1)}`,
    `Problems: ${errors.join('; ') || 'none'}`,
  ].join('\n');
}
for (const id of ['tellPause', 'tellResults']) $(id).onclick = () => { cameFrom = screen; $('reportText').hidden = true; show('feedback'); };
$('tellBack').onclick = () => show(cameFrom);
$('thoughts').value = store.get('thoughts', '');
$('thoughts').oninput = () => store.set('thoughts', $('thoughts').value);
// Phones can hand the text straight to a messaging app. Where that is missing or refused, copy it.
$('tellShare').hidden = !navigator.share;
$('tellCopy').classList.toggle('main', !navigator.share);
$('tellShare').onclick = async () => {
  try { await navigator.share({ text: report() }); } catch (error) { if (error.name !== 'AbortError') $('tellCopy').click(); }
};
$('tellCopy').onclick = async () => {
  const text = report();
  let copied = true;
  try { await navigator.clipboard.writeText(text); } catch { copied = false; }
  $('reportText').value = text;
  $('reportText').hidden = copied;
  if (!copied) $('reportText').select();
  $('tellCopy').textContent = copied ? 'Copied, now paste it' : 'Copy the text below';
  setTimeout(() => { $('tellCopy').textContent = 'Copy feedback'; }, 4000);
};
$('version').textContent = playtest;
$('tuning').hidden = Boolean(playtest);

$('play').onclick = $('again').onclick = $('restart').onclick = ride;
$('pause').onclick = pause;
$('resume').onclick = () => { audio.start(); show('play'); };
$('next').onclick = () => { audio.start(); sim.next(); dropIn(); };
$('levels').onclick = $('leave').onclick = demo;
$('sound').onclick = () => {
  audio.mute(!audio.muted);
  $('sound').textContent = `Sound: ${audio.muted ? 'off' : 'on'}`;
};
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
window.addEventListener('keydown', (e) => {
  if (e.repeat || e.target.matches?.('textarea')) return;
  if (screen === 'upgrade' && /^Digit[123]$/.test(e.code) && !$('cards').inert) return $('cards').children[e.code[5] - 1]?.click();
  if (e.code === 'Escape' || e.code === 'KeyP') screen === 'pause' ? $('resume').click() : pause();
  if (e.code === 'KeyR' && screen !== 'demo') ride();
});

// ---- Timing cue picker, in the pause menu
for (const box of document.querySelectorAll('.cues')) {
  for (const [id, name] of CUES) {
    const b = document.createElement('button');
    b.textContent = name;
    b.dataset.cue = id;
    b.onclick = () => { view.cueStyle = id; store.set('cue', id); showCue(); };
    box.append(b);
  }
}
function showCue() {
  for (const b of document.querySelectorAll('[data-cue]')) b.setAttribute('aria-pressed', b.dataset.cue === view.cueStyle);
}
showCue();

// ---- Tune panel
const refreshers = TUNABLES.map(([key, label, min, max, step]) => {
  const row = document.createElement('label'), out = document.createElement('output'), slider = document.createElement('input');
  Object.assign(slider, { type: 'range', id: `tune-${key}`, min, max, step });
  row.append(label, out, slider);
  $('sliders').append(row);
  const refresh = () => {
    slider.value = config[key];
    out.textContent = config[key];
    row.classList.toggle('changed', config[key] !== DEFAULTS[key]);
  };
  slider.oninput = () => {
    config[key] = Number(slider.value);
    store.set(TUNING, changes());
    sim.refresh();
    refresh();
  };
  refresh();
  return refresh;
});
$('defaults').onclick = () => {
  for (const [key] of TUNABLES) config[key] = DEFAULTS[key];
  store.set(TUNING, {});
  sim.refresh();
  refreshers.forEach((f) => f());
};
$('copy').onclick = async () => {
  const text = JSON.stringify(changes(), null, 1);
  $('values').value = text;
  try {
    await navigator.clipboard.writeText(text);
    $('copy').textContent = 'Copied';
  } catch {
    $('values').hidden = false;
    $('values').select();
    $('copy').textContent = 'Copy from the box';
  }
  setTimeout(() => { $('copy').textContent = 'Copy values'; }, 1800);
};

// ---- Heads-up display
let shownScore = 0, shownGrab = null;
function callout(title, detail = '', kind = '') {
  const box = document.createElement('div'), strong = document.createElement('strong');
  box.className = kind;
  strong.textContent = title;
  box.append(strong);
  if (detail) {
    const span = document.createElement('span');
    span.textContent = detail;
    box.append(span);
  }
  $('callout').replaceChildren(box);
}

const starCount = (n) => `${n} star${n === 1 ? '' : 's'}`;
function announce(e) {
  if (e.type === 'land') callout(e.name, `+${e.points.toLocaleString()}${e.quality === 'sketchy' ? ' sketchy' : e.stale ? ' repeat' : ''}${e.stars ? `, ${starCount(e.stars)}` : ''}`);
  if (e.type === 'hit') callout('Bonk!', `+${e.points.toLocaleString()}`, 'small');
  if (e.type === 'boost') callout({ speed: 'Speed boost!', points: 'Bonus!', zone: 'Bigger zone!' }[e.kind], e.points ? `+${e.points.toLocaleString()}` : e.kind === 'zone' ? `for ${config.boostJumps} jumps` : '', 'small');
  if (e.type === 'shockwave' && e.count) callout('Shockwave!', '', 'small');
  if (e.type === 'saved') callout('Saved!', e.left ? `${e.left} left` : 'That was the last one', 'small');
  if (e.type === 'bail') callout('Bail!', sim.starsHeld ? `${starCount(sim.starsHeld)} lost` : 'Stop spinning before you land', 'bad');
  const buzz = e.type === 'bail' ? [60, 40, 90] : e.type === 'land' ? 25 : e.type === 'act' && e.quality === 'perfect' ? 15 : 0;
  if (buzz) try { navigator.vibrate?.(buzz); } catch { /* blocked */ }
}

// Hints follow what the player is doing until they have landed a few tricks.
function hint() {
  if (waiting) return sim.z ? 'Slide to carry on' : 'Touch anywhere and slide left or right to push off';
  if (sim.mode === 'air' && sim.starsHeld && !starred) return 'Land to keep your stars';
  if (lessons >= 3) return '';
  if (sim.mode === 'air') return sim.airTime - sim.airT < 0.5 ? 'Let go and land' : 'Slide to spin, tap to grab';
  if (sim.mode !== 'ride') return '';
  if (sim.energy < 0.3 && !view.cue) return 'Rock left and right to build speed';
  const when = CUES.find(([id]) => id === view.cueStyle)[2];
  return sim.energy >= 1 || view.cue?.jump ? `Keep pushing, let go ${when}` : `Slide the other way ${when}`;
}

const set = (el, text) => { if (el.textContent !== text) el.textContent = text; };
function hud(state) {
  shownScore += (sim.score - shownScore) * 0.2;
  if (Math.abs(sim.score - shownScore) < 5) shownScore = sim.score;
  set($('score'), Math.round(shownScore).toLocaleString());
  set($('flow'), sim.multiplier > 1 ? `×${sim.multiplier.toFixed(1)}` : '');
  $('progress').firstChild.style.transform = `scaleX(${Math.min(1, sim.z / sim.c.runLength)})`;
  $('xp').firstChild.style.transform = `scaleX(${Math.min(1, sim.xp / sim.cost)})`;
  set($('xp').lastChild, `Upgrade ${sim.level + 1}`);
  $('gauge').firstChild.style.transform = `scaleX(${Math.min(1, sim.energy / 2)})`;
  $('gauge').classList.toggle('ready', sim.energy >= 1);
  const ground = sim.groundAt();
  if ($('ground').textContent !== ground.name) {
    $('ground').textContent = ground.name;
    $('ground').dataset.hard = sim.world.hard.indexOf(ground) + 1;
    $('ground').getAnimations().forEach((a) => { a.cancel(); a.play(); });
  }
  document.body.classList.toggle('air', sim.mode === 'air');
  const k = input.stick;
  $('stick').hidden = !k;
  if (k) {
    const pull = Math.min(1, 40 / (Math.hypot(k.dx, k.dy) || 1));
    $('stick').style.transform = `translate(${k.x}px, ${k.y}px)`;
    $('stick').firstChild.style.transform = `translate(${k.dx * pull}px, ${k.dy * pull}px)`;
    $('stick').classList.toggle('held', k.id !== null);
    $('stick').classList.toggle('on', k.id !== null && state.dir !== 0);
  }
  if (state.grab && state.grab !== shownGrab) callout(state.grab[0].toUpperCase() + state.grab.slice(1), '', 'small');
  shownGrab = state.grab;
  set($('hint'), hint());
}

// Rides behind the title screen.
let demoDir = 1;
function autopilot() {
  if (sim.mode === 'air') {
    const left = sim.airTime - sim.airT;
    return { dir: left > 0.42 ? -sim.side : 0, grab: left > 0.4 && sim.airT > 0.25 ? ['indy', 'melon', 'method'][sim.landed % 3] : null };
  }
  const next = sim.predict();
  if (next && next.t - config.lead < 0.01) demoDir = next.lip ? 0 : -Math.sign(sim.v);
  else if (!next) demoDir = Math.sign(sim.v) || 1;
  return { dir: demoDir, grab: null };
}

// ---- Loop: fixed simulation steps, one draw per frame
let last = 0, owed = 0, lastDir = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000 || 0);
  last = now;
  requestAnimationFrame(frame); // first, so that one bad frame does not end the game
  if (screen === 'play' && dt && dt < 0.1) { pace.frames++; pace.time += dt; if (dt > 0.03) pace.slow++; }
  renderer.pace(dt);
  renderer.cam.lift = screen === 'demo' ? Math.min(0.35, $('start').offsetHeight / innerHeight / 2) : 0;
  if (screen === 'play') grow(dt);
  if (screen === 'play' || screen === 'demo') {
    const demoing = screen === 'demo';
    const state = input.read(sim), { dir } = state;
    if (waiting && state.dir) waiting = false;
    if (!demoing && waiting) owed = 0;
    else for (owed += dt; owed >= STEP; owed -= STEP) {
      // Steering changed part-way through this frame: steps before then keep the old way.
      state.dir = now - owed * 1000 < input.changedAt - STEP * 1000 ? lastDir : dir;
      sim.step(demoing ? autopilot() : state);
      for (const e of sim.drainEvents()) {
        view.event(e, sim);
        if (demoing) continue;
        audio.event(e);
        announce(e);
        if (e.type === 'land' && e.stars && !starred) store.set('starred', (starred = true));
        if (e.type === 'land' && e.name !== 'Straight air' && lessons < 3) store.set('lessons', ++lessons);
      }
    }
    lastDir = state.dir = dir;
    view.update(sim, dt, renderer.cam);
    if (demoing) {
      if (sim.choices) sim.choose(sim.choices[0]);
      if (sim.mode === 'done') demo();
    } else {
      audio.update(sim);
      hud(state);
      if (sim.mode === 'done') finish();
      else if (sim.choices) offerUpgrades();
    }
  } else view.update(sim, dt, renderer.cam); // the ride has stopped: let the camera come to rest
  renderer.draw(view.scene(sim));
}

demo();
if (renderer) requestAnimationFrame(frame);
if (new URLSearchParams(location.search).has('debug')) window.game = { demo, sim, view, renderer, input, show };
