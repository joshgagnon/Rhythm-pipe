// Upgrades picked during a run, one of three at a time. They last until the run ends.
// apply(c, n) changes the run's own copy of the config for level n.
export const UPGRADES = [
  {
    id: 'hang', name: 'Hang time', max: 5, text: 'Float longer at the top of every jump',
    apply(c, n) { c.hangSpeed += 1.3 * n; c.hang = Math.min(0.92, c.hang + 0.025 * n); },
  },
  {
    id: 'good', name: 'Bigger good zone', max: 5, text: 'The good zone grows by a fifth, and good jumps go higher',
    apply(c, n) { c.goodSize += 0.2 * n; c.popGoodMul += 0.007 * n; },
  },
  {
    id: 'perfect', name: 'Bigger perfect zone', max: 5, text: 'The perfect zone grows by a fifth',
    apply(c, n) { c.window *= 1 + 0.2 * n; },
  },
  {
    id: 'wide', name: 'Wider pipe', max: 3, text: 'A longer run-up between walls builds more speed',
    apply(c, n) { c.flatHalf += 0.9 * n; c.pump += 0.32 * n; },
  },
  {
    id: 'tall', name: 'Taller pipe', max: 3, text: 'Bigger walls launch you higher',
    apply(c, n) { c.radius += 0.6 * n; c.popPerfectMul += 0.035 * n; c.popGoodMul += 0.035 * n; },
  },
  {
    id: 'board', name: 'Faster board', max: 4, text: 'Less drag and more speed. Max it out for a surprise',
    apply(c, n) { c.forwardSpeed += n; c.pump += 0.12 * n; c.drag *= 0.96 ** n; },
  },
  {
    id: 'skis', name: 'Skis', max: 1, needs: 'board', text: 'Much faster, higher and steadier. All points doubled',
    apply(c) {
      c.forwardSpeed += 3; c.pump *= 1.25; c.drag *= 0.92; c.pointsMul *= 2;
      c.popPerfectMul += 0.015; c.popGoodMul += 0.015; c.landClean += 12; c.landSketchy += 15;
    },
  },
  {
    id: 'tumble', name: 'Slippery edges', max: 4, text: 'Spectators fall in. Hit them for points',
    apply(c, n) { c.tumbleEvery = [0, 4.5, 3, 2, 1.3][n]; },
  },
  {
    id: 'gun', name: 'Auto blaster', max: 4, text: 'Shoots spectators for you while you ride',
    apply(c, n) { c.shootEvery = [0, 1.8, 1.2, 0.8, 0.5][n]; },
  },
];
export const byId = Object.fromEntries(UPGRADES.map((u) => [u.id, u]));

/** The config a run plays with: the base one plus every level picked so far. */
export function upgraded(base, levels) {
  const c = { ...base };
  for (const u of UPGRADES) if (levels[u.id]) u.apply(c, levels[u.id]);
  return c;
}

/** Three different upgrades to choose from, fewer once most are maxed out. */
export function offer(levels, random) {
  const open = UPGRADES.filter((u) => (levels[u.id] || 0) < u.max && (!u.needs || levels[u.needs] === byId[u.needs].max));
  const picks = open.filter((u) => u.needs); // earned the hard way, so always on the table
  const rest = open.filter((u) => !u.needs);
  while (picks.length < 3 && rest.length) {
    // One already started is twice as likely, so builds can be finished.
    const weights = rest.map((u) => (levels[u.id] ? 2 : 1));
    let r = random() * weights.reduce((a, b) => a + b, 0), i = 0;
    while (i < rest.length - 1 && (r -= weights[i]) > 0) i++;
    picks.push(rest.splice(i, 1)[0]);
  }
  return picks.map((u) => u.id);
}
