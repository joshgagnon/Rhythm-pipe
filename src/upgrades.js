// Upgrades picked during a run, one of three at a time. They last until the run ends,
// from one level to the next. apply(c, n) changes the run's own copy of the config for
// n picks. Those without a max can be picked for ever, each time for a little less.
const soft = (n, most) => (n * (most + 1)) / (n + most); // 1 for the first, never past most + 1

export const UPGRADES = [
  {
    id: 'hang', name: 'Hang time', text: 'Float longer at the top of every jump',
    apply(c, n) { c.hangSpeed += 1.3 * soft(n, 7); c.hang = Math.min(0.92, c.hang + 0.025 * n); },
  },
  {
    id: 'zone', name: 'Bigger timing zone', text: 'Good and perfect both get wider, and good jumps go higher',
    apply(c, n) { const k = soft(n, 7); c.window *= 1 + 0.18 * k; c.goodSize += 0.15 * k; c.popGoodMul += 0.006 * k; },
  },
  {
    id: 'wide', name: 'Wider pipe', text: 'A longer run-up between walls builds more speed',
    apply(c, n) { const k = soft(n, 5); c.flatHalf += 0.9 * k; c.pump += 0.32 * k; },
  },
  {
    id: 'tall', name: 'Taller pipe', text: 'Bigger walls launch you higher',
    apply(c, n) { const k = soft(n, 5); c.radius += 0.6 * k; c.popPerfectMul += 0.03 * k; c.popGoodMul += 0.03 * k; },
  },
  {
    id: 'steep', name: 'Steeper hill', text: 'Builds speed much faster, but swings come quicker and zones shrink a little',
    apply(c, n) { const k = soft(n, 6); c.forwardSpeed += 1.3 * k; c.gravity *= 1 + 0.05 * k; c.pump += 0.75 * k; c.window *= 0.95 ** k; },
  },
  {
    id: 'board', name: 'Faster ride', text: 'Less drag and more speed. Pick it four times for something special',
    apply(c, n) { const k = soft(n, 8); c.forwardSpeed += k; c.pump += 0.13 * k; c.drag *= 0.955 ** k; },
  },
  {
    id: 'spin', name: 'Super spin', text: 'Spin faster and score more for it, but easier to overdo',
    apply(c, n) { const k = soft(n, 5); c.spinRate *= 1 + 0.22 * k; c.spinAccel *= 1 + 0.22 * k; c.spinPoints += 0.12 * k; },
  },
  {
    id: 'boost', name: 'Crowd boosts', max: 4, text: 'After a perfect jump, fans may throw you speed, points or a wider zone',
    apply(c, n) { c.boostChance = [0, 0.45, 0.65, 0.85, 1][n]; },
  },
  {
    id: 'save', name: 'Daredevil', max: 3, text: 'Saves you from a bail on every level. Until you need it, everything scores more',
    apply(c, n) { c.saves = n; },
  },
  {
    id: 'shock', name: 'Shockwave', max: 3, text: 'Big clean landings knock spectators into the pipe',
    apply(c, n) { c.shockCount = 2 * n; },
  },
  {
    id: 'tumble', name: 'Slippery edges', max: 3, text: 'Spectators fall in. Hit them for points',
    apply(c, n) { c.tumbleEvery = [0, 4, 2.4, 1.4][n]; },
  },
  {
    id: 'gun', name: 'Auto blaster', max: 3, text: 'Shoots spectators for you while you ride',
    apply(c, n) { c.shootEvery = [0, 1.7, 1, 0.6][n]; },
  },
  // Earned with others, so always on offer once their needs are met. Named after the level.
  {
    id: 'special', max: 1, needs: { board: 4 }, text: 'Much faster, higher and steadier. All points doubled',
    apply(c) {
      c.forwardSpeed += 3; c.pump *= 1.25; c.drag *= 0.92; c.pointsMul *= 2;
      c.popPerfectMul += 0.015; c.popGoodMul += 0.015; c.landClean += 12; c.landSketchy += 15;
    },
  },
  {
    id: 'cannon', max: 1, needs: { gun: 3, tumble: 3 }, text: 'Every shot knocks a whole group into the pipe',
    apply(c) { c.shootEvery = 1.2; c.cannonReach = 3.5; },
  },
];
export const byId = Object.fromEntries(UPGRADES.map((u) => [u.id, u]));
export const nameIn = (world, id) => byId[id].name || world[id];

/** Change config c by every upgrade picked so far. */
export function upgrade(c, levels) {
  for (const u of UPGRADES) if (levels[u.id]) u.apply(c, levels[u.id]);
  return c;
}

/** Three different upgrades to choose from. */
export function offer(levels, random) {
  const has = (id) => levels[id] || 0;
  const open = UPGRADES.filter((u) => has(u.id) < (u.max || Infinity) && Object.entries(u.needs || {}).every(([id, n]) => has(id) >= n));
  const picks = open.filter((u) => u.needs), rest = open.filter((u) => !u.needs);
  while (picks.length < 3) {
    // One already started is twice as likely, so builds can be finished.
    const weights = rest.map((u) => (has(u.id) ? 2 : 1));
    let r = random() * weights.reduce((a, b) => a + b, 0), i = 0;
    while (i < rest.length - 1 && (r -= weights[i]) > 0) i++;
    picks.push(rest.splice(i, 1)[0]);
  }
  return picks.map((u) => u.id);
}
