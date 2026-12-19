// Aurelia island: terrain height field, peaks, town, trees, clouds, runway geometry.
import { RUNWAY } from './config.js';
import { makeRandom, clamp } from './random.js';

export const PEAKS = [
  { x: -1550, z: -900, h: 430, r: 620 }, { x: -1150, z: 350, h: 330, r: 520 },
  { x: 1450, z: -1250, h: 390, r: 580 }, { x: 1750, z: 250, h: 300, r: 500 },
  { x: 350, z: -2100, h: 470, r: 700 }, { x: -500, z: 1900, h: 340, r: 560 },
  { x: 1250, z: 1500, h: 260, r: 460 }, { x: -2100, z: -200, h: 360, r: 600 },
];

// Height of the ground (metres). 0 = sea. Flattened around the runway and the harbour town.
export function terrainHeight(x, z) {
  const dIsland = Math.hypot(x / 2650, z / 2350);
  if (dIsland > 1.18) return -6;
  let h = 26 * Math.max(0, 1 - dIsland)
    + 16 * Math.sin(x * 0.0016 + 1.7) * Math.cos(z * 0.0019)
    + 9 * Math.sin(x * 0.0042) * Math.sin(z * 0.0036 + 2.1);
  for (const p of PEAKS) {
    const d = Math.hypot(x - p.x, z - p.z) / p.r;
    if (d < 1) h += p.h * Math.pow(1 - d, 1.7);
  }
  h *= clamp((1.18 - dIsland) / 0.35, 0, 1);
  // Runway plateau and town flat.
  const runwayBlend = Math.max(
    clamp((Math.abs(x - RUNWAY.x) - 90) / 260, 0, 1),
    clamp((Math.abs(z - RUNWAY.z) - 560) / 320, 0, 1));
  h = RUNWAY.elevation + (h - RUNWAY.elevation) * runwayBlend;
  const townBlend = clamp((Math.hypot(x - 620, z - 640) - 240) / 280, 0, 1);
  if (townBlend < 1) h = 6 + (h - 6) * Math.max(townBlend, runwayBlend);
  return Math.max(h, -6);
}

export function onRunway(x, z) {
  return Math.abs(x - RUNWAY.x) <= RUNWAY.halfWidth && Math.abs(z - RUNWAY.z) <= RUNWAY.halfLength;
}

// Scattered dressing, generated once from a fixed seed.
export function buildScenery(seed = 7) {
  const rnd = makeRandom(seed);
  const trees = [], houses = [], clouds = [], boats = [];
  for (let i = 0; i < 900 && trees.length < 420; i++) {
    const x = (rnd() - 0.5) * 4800, z = (rnd() - 0.5) * 4400;
    const h = terrainHeight(x, z);
    if (h > 9 && h < 210 && !onRunway(x, z) && Math.abs(x) > 70) trees.push({ x, z, h, s: 0.7 + rnd() * 0.9, tone: rnd() });
  }
  for (let i = 0; i < 46; i++) { // harbour town south-east of the field
    const x = 620 + (rnd() - 0.5) * 460, z = 640 + (rnd() - 0.5) * 420;
    houses.push({ x, z, h: terrainHeight(x, z), w: 22 + rnd() * 26, d: 20 + rnd() * 24, tall: 14 + rnd() * 30, tone: rnd() });
  }
  for (let i = 0; i < 70; i++) {
    clouds.push({ x: (rnd() - 0.5) * 7000, y: 430 + rnd() * 320, z: (rnd() - 0.5) * 7000, s: 90 + rnd() * 190, drift: 2 + rnd() * 4 });
  }
  for (let i = 0; i < 9; i++) {
    const a = rnd() * Math.PI * 2, r = 2900 + rnd() * 900;
    boats.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, a: rnd() * Math.PI * 2 });
  }
  return { trees, houses, clouds, boats };
}
