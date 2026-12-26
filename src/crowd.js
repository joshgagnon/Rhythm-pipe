// Who is standing along the pipe. Shared by the simulation, which can knock
// spectators over, and the view, which draws them. The same every time for the
// same place.

export const OUTFITS = 6; // different ones on every level
const mod = (a, n) => ((a % n) + n) % n;
export const hash = (n) => mod(Math.sin(n * 127.1) * 43758.5453, 1);
export const SLOT = 3; // metres of lip per slot

let cache = new Map(), cachedFor = 0;

/** Spectators in slot i on one side: { id, side, z, out, outfit, m }. out: metres back from the lip. */
export function crowdAt(i, side, runLength) {
  if (cachedFor !== runLength || cache.size > 2000) { cache = new Map(); cachedFor = runLength; }
  const key = i * 2 + (side > 0 ? 1 : 0);
  if (cache.has(key)) return cache.get(key);
  const z = i * SLOT, fans = [];
  // They bunch up, with a full house at the start and finish.
  const full = z < 40 || z > runLength - 50;
  const count = full ? 3 : Math.floor(hash(Math.floor(i / 4) * 3 + side * 9) * 4);
  for (let k = 0; k < count; k++) {
    const m = hash(i * 7 + k * 1.7 + side * 0.23); // each one's own bit of randomness
    fans.push({
      id: `${key}.${k}`, side, m, z: z + k + m * 0.8, out: 1.2 + (k % 2) * 0.9 + m * 0.5,
      outfit: Math.floor(hash(i * 3.3 + k * 5.1 + side) * OUTFITS),
    });
  }
  cache.set(key, fans);
  return fans;
}

/** Everyone between two distances down the pipe, nearest first. */
export function crowdBetween(from, to, runLength) {
  const fans = [];
  for (let i = Math.floor(from / SLOT) - 1; i * SLOT <= to; i++) {
    for (const side of [-1, 1]) fans.push(...crowdAt(i, side, runLength));
  }
  return fans.filter((f) => f.z >= from && f.z <= to).sort((a, b) => a.z - b.z);
}
