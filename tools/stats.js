// Sums up what playtests sent in:
//   node tools/stats.js responses.csv [build]
// The file is the form's spreadsheet, downloaded as CSV. `build` keeps one build: "Playtest 1", say.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function parseCsv(text) {
  const rows = [[]];
  let cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',' || c === '\n') {
      rows.at(-1).push(cell.replace(/\r$/, ''));
      cell = '';
      if (c === '\n') rows.push([]);
    } else cell += c;
  }
  rows.at(-1).push(cell);
  return rows;
}

// Anyone can post to the form, so believe nothing about what is in it.
const num = (v) => (Number.isFinite(v) ? v : 0);
const str = (v) => String(v ?? '').replace(/[^\x20-\x7e]/g, '?').slice(0, 200);
const list = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);

/** The newest report of each visit. */
export function visits(rows, build = '') {
  const found = new Map();
  for (const cell of rows.flat()) {
    if (!cell.startsWith('{')) continue;
    let r;
    try { r = JSON.parse(cell); } catch { continue; }
    if (r.v !== 1 || typeof r.id !== 'string' || !str(r.build).startsWith(build)) continue;
    const old = found.get(r.id);
    if (!old || num(r.secs) >= num(old.secs)) found.set(r.id, r);
  }
  return [...found.values()];
}

const middle = (values) => { const v = [...values].sort((a, b) => a - b); return v.length ? v[Math.floor(v.length / 2)] : 0; };
const share = (n, of) => (of ? `${Math.round((100 * n) / of)}%` : '-');
const groups = (items, key) => { const m = new Map(); for (const i of items) m.set(key(i), [...(m.get(key(i)) || []), i]); return [...m].sort((a, b) => b[1].length - a[1].length); };

export function summary(all) {
  if (!all.length) return 'No reports found.';
  const out = [], levels = all.flatMap((v) => list(v.levels)), played = all.filter((v) => num(v.runs) > 0);
  const cut = all.filter((v) => v.end === 'cut off'), minutes = all.reduce((t, v) => t + list(v.levels).reduce((s, l) => s + num(l.secs), 0), 0) / 60;
  out.push(`${new Set(all.map((v) => str(v.player))).size} players, ${all.length} visits, ${Math.round(minutes)} minutes of play`);
  out.push(`${share(played.length, all.length)} of visits started a run`);
  out.push('', 'STABILITY', `Cut off mid-visit (likely crashes): ${cut.length} of ${all.length}`);
  for (const v of cut) { const l = list(v.levels).at(-1); out.push(`  ${str(v.device?.model || v.device?.os)}, ${str(v.device?.browser)}: ${l ? `${str(l.world)}, ${num(l.far)}% through` : 'before a run'}`); }
  out.push(`Lost the graphics: ${all.filter((v) => num(v.lost) > 0).length} visits`);
  const errors = groups(all.flatMap((v) => list(v.errors)), (e) => str(e.text));
  out.push(`Errors: ${errors.length ? '' : 'none'}`, ...errors.map(([text, e]) => `  ${e.length} visits: ${text}`));
  out.push('', 'FRAME RATE (middle visit of each)');
  for (const [name, v] of groups(played, (x) => `${str(x.device?.model || x.device?.os)}, ${str(x.device?.browser)}`)) {
    out.push(`  ${name}: ${middle(v.map((x) => num(x.fps)))} fps, ${middle(v.map((x) => num(x.slow)))}% slow, worst ${Math.max(...v.map((x) => num(x.worst)))} ms, ${v.length} visits`);
  }
  out.push('', 'LEVELS');
  for (const [name, l] of groups(levels, (x) => str(x.world))) {
    const sum = (key) => l.reduce((t, x) => t + num(x[key]), 0), left = l.filter((x) => !x.done);
    const fps = middle(l.filter((x) => num(x.secs) > 5).map((x) => Math.round(num(x.frames) / num(x.secs))));
    out.push(`  ${name}: played ${l.length}, finished ${share(l.length - left.length, l.length)}${left.length ? ` (the rest got ${middle(left.map((x) => num(x.far)))}% through)` : ''}, points ${middle(l.map((x) => num(x.score))).toLocaleString('en')}, landed ${share(sum('landed'), sum('landed') + sum('bails'))}, perfect ${share(sum('perfects'), sum('timed'))}, ${fps} fps`);
  }
  const cards = new Map();
  for (const l of levels) for (const pick of Array.isArray(l.picks) ? l.picks : []) str(pick).split('>').forEach((card, i) => {
    const c = cards.get(card) || cards.set(card, { taken: 0, seen: 0 }).get(card);
    c.seen++;
    if (!i) c.taken++;
  });
  out.push('', 'UPGRADES (taken when offered)');
  for (const [card, c] of [...cards].sort((a, b) => b[1].taken / b[1].seen - a[1].taken / a[1].seen)) out.push(`  ${card}: ${share(c.taken, c.seen)} of ${c.seen}`);
  return out.join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.argv[2]) throw new Error('Which file? For example: node tools/stats.js responses.csv');
  console.log(summary(visits(parseCsv(readFileSync(process.argv[2], 'utf8')), process.argv[3])));
}
