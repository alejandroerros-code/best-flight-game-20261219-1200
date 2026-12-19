// Deterministic seeded random so the island, clouds and screenshots are stable.
export function makeRandom(seed = 1) {
  let state = (seed * 2654435761) >>> 0 || 1;
  return function next() {
    state ^= state << 13; state >>>= 0;
    state ^= state >> 17;
    state ^= state << 5; state >>>= 0;
    return state / 4294967296;
  };
}
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const TAU = Math.PI * 2;
export function wrapAngle(a) { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; }
export function headingDegrees(heading) { return ((Math.round(heading * 180 / Math.PI) % 360) + 360) % 360; }
