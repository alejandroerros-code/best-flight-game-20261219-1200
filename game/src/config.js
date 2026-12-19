// Aurelia Skies — missions, aircraft limits and palette. One clear job: data.
export const VIEW = { width: 1280, height: 720 };
export const PLANE = {
  stallSpeed: 30,        // m/s; below this the nose drops and lift fades
  cruiseSpeed: 72,
  maxSpeed: 118,
  minThrottleSpeed: 18,
  maxPitch: 0.62,        // radians
  maxRoll: 1.15,
  turnRate: 0.85,        // rad/s at full bank
  ringRadius: 46,
};
export const RUNWAY = { x: 0, z: 0, halfWidth: 26, halfLength: 430, elevation: 3, heading: 0 };

// Each sortie: a chain of sky-rings over Aurelia island, then land back on runway 36.
// Ring = [x, altitude, z]. Par time, fuel and wind make each mission a different decision.
export const MISSIONS = [
  {
    id: 'dawn', name: '1 · Dawn Rings', tagline: 'Learn the island. Six wide rings, calm air, generous fuel.',
    sky: 'dawn', fuel: 100, wind: 0, par: 150, ringRadius: 52,
    rings: [[0, 190, -900], [520, 240, -1500], [1150, 300, -1050], [1050, 260, -180], [420, 210, 520], [-260, 170, 980]],
  },
  {
    id: 'canyon', name: '2 · Canyon Slalom', tagline: 'Low gates between the peaks. Crosswind gusts push you off line.',
    sky: 'day', fuel: 82, wind: 7, par: 170, ringRadius: 44,
    rings: [[-420, 150, -760], [-980, 180, -1250], [-1500, 230, -760], [-1420, 190, 60], [-900, 150, 620], [-240, 170, 1080], [520, 210, 900], [760, 180, 180]],
  },
  {
    id: 'sunset', name: '3 · Sunset Delivery', tagline: 'Tight fuel, long legs, fading light. Throttle discipline wins.',
    sky: 'sunset', fuel: 58, wind: 4, par: 185, ringRadius: 46,
    rings: [[640, 260, -980], [1500, 330, -1500], [2050, 300, -520], [1650, 240, 620], [700, 210, 1250], [-520, 230, 1150], [-980, 190, 260]],
  },
];

export const SKIES = {
  dawn:   { top: '#274b7a', mid: '#7fa8c9', horizon: '#f6c98b', sun: '#ffd9a0', sunX: 0.78, sunY: 0.30, fog: 'rgba(246,201,139,', sea: '#1d5f7a', seaHi: '#3d93ad' },
  day:    { top: '#1f6fb8', mid: '#6db6e8', horizon: '#dff3fb', sun: '#fff6d8', sunX: 0.82, sunY: 0.16, fog: 'rgba(223,243,251,', sea: '#146b8c', seaHi: '#2fa3c4' },
  sunset: { top: '#2c2a5e', mid: '#8a4f7d', horizon: '#ff9e5e', sun: '#ffb37a', sunX: 0.20, sunY: 0.42, fog: 'rgba(255,158,94,', sea: '#274b73', seaHi: '#7a5f8e' },
};
