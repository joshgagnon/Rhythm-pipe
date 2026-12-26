import { DEFAULTS, TUNABLES } from './config.js';
import { Sim, STEP } from './sim.js';
import { Renderer } from './renderer.js';
import { View } from './view.js';
import { Input } from './input.js';
import { Audio } from './audio.js';

const $ = (id) => document.getElementById(id);
const store = {
  get(key, fallback) { try { return JSON.parse(localStorage.getItem(`rhythm-pipe:${key}`)) ?? fallback; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem(`rhythm-pipe:${key}`, JSON.stringify(value)); } catch { /* private mode */ } },
};

// ---- Config: defaults plus whatever was tuned on this device
const config = { ...DEFAULTS };
for (const [key, , min, max] of TUNABLES) {
  const saved = store.get('tuning', {})[key];
  if (Number.isFinite(saved)) config[key] = Math.min(max, Math.max(min, saved));
}
const changes = () => Object.fromEntries(TUNABLES.map(([k]) => [k, config[k]]).filter(([k, v]) => v !== DEFAULTS[k]));

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sim = new Sim(config);
const view = new View(calm);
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

// ---- Screens: demo (behind the title), play, pause, results
let screen = 'demo';
let waiting = false; // at the top of a run, until the player drops in
let best = store.get('best', 0);
let lessons = store.get('lessons', 0);

function show(next) {
  screen = next;
  $('start').hidden = next !== 'demo';
  $('menu').hidden = next !== 'pause';
  $('results').hidden = next !== 'results';
  document.body.classList.toggle('idle', next !== 'play');
  input.enabled = next === 'play';
  input.clear();
  if (next !== 'play') audio.quiet();
  $('bestLine').textContent = best ? `Best run ${best.toLocaleString()}` : '';
}

function ride() {
  audio.start();
  sim.reset();
  view.reset();
  $('callout').replaceChildren();
  shownScore = 0;
  owed = 0;
  waiting = true;
  show('play');
}

function pause() { if (screen === 'play') show('pause'); }

function finish() {
  const record = sim.score > best;
  if (record) store.set('best', (best = sim.score));
  $('total').textContent = sim.score.toLocaleString();
  const rows = [
    ['Best run', record ? 'New best!' : best.toLocaleString()],
    ['Best trick', sim.best ? `${sim.best.name}, ${sim.best.points.toLocaleString()}` : 'None yet'],
    ['Highest air', `${sim.bestHeight.toFixed(1)} m`],
    ['Landed', `${sim.landed} of ${sim.landed + sim.bails}`],
  ];
  $('stats').replaceChildren(...rows.flatMap(([a, b]) => {
    const dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = a;
    dd.textContent = b;
    return [dt, dd];
  }));
  show('results');
}

$('play').onclick = $('again').onclick = $('restart').onclick = ride;
$('pause').onclick = pause;
$('resume').onclick = () => { audio.start(); show('play'); };
$('toTune').onclick = () => { sim.reset(); view.reset(); show('pause'); $('tune').open = true; };
$('sound').onclick = () => {
  audio.mute(!audio.muted);
  $('sound').textContent = `Sound: ${audio.muted ? 'off' : 'on'}`;
};
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code === 'Escape' || e.code === 'KeyP') screen === 'pause' ? $('resume').click() : pause();
  if (e.code === 'KeyR' && screen !== 'demo') ride();
});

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
    store.set('tuning', changes());
    refresh();
  };
  refresh();
  return refresh;
});
$('defaults').onclick = () => {
  for (const [key] of TUNABLES) config[key] = DEFAULTS[key];
  store.set('tuning', {});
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

function announce(e) {
  if (e.type === 'pump') callout(e.quality === 'perfect' ? 'Perfect!' : 'Good', '', 'small');
  if (e.type === 'launch') callout({ perfect: 'Perfect pop!', good: 'Good pop', late: 'Late', early: 'Early' }[e.quality], '', 'small');
  if (e.type === 'land') callout(e.name, `+${e.points.toLocaleString()}${e.quality === 'sketchy' ? ' sketchy' : e.stale ? ' repeat' : ''}`);
  if (e.type === 'bail') callout('Bail!', 'Stop spinning before you land', 'bad');
  if (e.type === 'land' || e.type === 'bail') try { navigator.vibrate?.(e.type === 'bail' ? [60, 40, 90] : 25); } catch { /* blocked */ }
}

// Hints follow what the player is doing until they have landed a few tricks.
function hint() {
  if (waiting) return 'Touch anywhere and slide right to drop in';
  if (lessons >= 3) return '';
  if (sim.mode === 'air') return sim.airTime - sim.airT < 0.6 ? 'Let go and land' : 'Slide to spin, tap to grab';
  if (sim.mode !== 'ride') return '';
  if (sim.energy < 0.05) return 'Slide right to get moving';
  if (sim.energy >= 1 || view.next?.lip) return 'Keep pushing, let go as the ring closes';
  return 'Slide the other way as the ring closes';
}

const set = (el, text) => { if (el.textContent !== text) el.textContent = text; };
function hud(state) {
  shownScore += (sim.score - shownScore) * 0.2;
  if (Math.abs(sim.score - shownScore) < 5) shownScore = sim.score;
  set($('score'), Math.round(shownScore).toLocaleString());
  set($('flow'), sim.flow ? `×${sim.multiplier.toFixed(1)}` : '');
  $('progress').firstChild.style.transform = `scaleX(${Math.min(1, sim.z / config.runLength)})`;
  $('gauge').firstChild.style.transform = `scaleX(${Math.min(1, sim.energy / 2)})`;
  $('gauge').classList.toggle('ready', sim.energy >= 1);
  document.body.classList.toggle('air', sim.mode === 'air');
  const k = input.stick;
  $('stick').hidden = !k;
  if (k) {
    const pull = Math.min(1, config.stickReach / (Math.hypot(k.dx, k.dy) || 1));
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
    return { dir: left > 0.5 ? -sim.side : 0, grab: left > 0.45 && sim.airT > 0.25 ? ['indy', 'melon', 'method'][sim.landed % 3] : null };
  }
  const next = sim.predict();
  if (next?.lip && next.t < 0.06) demoDir = 0;
  else if (!next) demoDir = Math.sign(sim.v) || 1;
  return { dir: demoDir, grab: null };
}

// ---- Loop: fixed simulation steps, one draw per frame
let last = 0, owed = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000 || 0);
  last = now;
  renderer.pace(dt);
  if (screen === 'play' || screen === 'demo') {
    const demo = screen === 'demo';
    const state = input.read(sim);
    if (waiting && state.dir > 0) waiting = false;
    if (!demo && waiting) owed = 0;
    else for (owed += dt; owed >= STEP; owed -= STEP) {
      sim.step(demo ? autopilot() : state);
      for (const e of sim.drainEvents()) {
        view.event(e, sim);
        if (demo) continue;
        audio.event(e);
        announce(e);
        if (e.type === 'land' && e.name !== 'Straight air' && lessons < 3) store.set('lessons', ++lessons);
      }
    }
    view.update(sim, dt, renderer.cam);
    if (demo) {
      if (sim.mode === 'done') { sim.reset(); view.reset(); }
    } else {
      audio.update(sim);
      hud(state);
      if (sim.mode === 'done') finish();
    }
  }
  renderer.draw(view.scene(sim));
  requestAnimationFrame(frame);
}

show('demo');
if (renderer) {
  // Start the demo mid-run, already in the air.
  for (let i = 0; i < 40 / STEP && !(sim.mode === 'air' && sim.landed > 2 && sim.airT > 0.5); i++) sim.step(autopilot());
  sim.drainEvents();
  requestAnimationFrame(frame);
}
if (new URLSearchParams(location.search).has('debug')) window.game = { sim, view, renderer, input, show };
