// Flight model and sortie rules: throttle, stall, wind, fuel, hull, rings, landing.
import { PLANE, RUNWAY } from './config.js';
import { clamp, wrapAngle } from './random.js';
import { terrainHeight, onRunway } from './world.js';

export function newSortie(mission) {
  return {
    mission, mode: 'flying', time: 0, score: 0,
    x: 0, y: 210, z: 1250, heading: 0, pitch: 0, roll: 0,
    speed: 68, throttle: 0.72, verticalSpeed: 0,
    fuel: mission.fuel, hull: 100, ringIndex: 0, ringsHit: 0, perfectRings: 0,
    message: '', messageUntil: 0, warning: '', shake: 0, landed: false, crashed: false,
    landingGrade: '', stall: false, gearDown: true, prevRingDist: Infinity,
  };
}

// Advance one step. events: array the caller drains for sound / banners.
export function stepFlight(s, axes, throttleDelta, dt, events) {
  if (s.mode !== 'flying') return;
  s.time += dt;
  s.throttle = clamp(s.throttle + throttleDelta * dt * 0.55, 0, 1);
  const authority = clamp(s.speed / 55, 0.35, 1.15); // controls answer less when slow
  const targetRoll = axes.roll * PLANE.maxRoll;
  s.roll += (targetRoll - s.roll) * Math.min(1, dt * 3.2);
  s.pitch = clamp(s.pitch + axes.pitch * dt * 0.85 * authority, -PLANE.maxPitch, PLANE.maxPitch);
  if (axes.pitch === 0) s.pitch += (0 - s.pitch) * Math.min(1, dt * 0.55); // gentle self-level
  s.heading = wrapAngle(s.heading + Math.sin(s.roll) * PLANE.turnRate * authority * dt * (62 / Math.max(34, s.speed)) * 0.72);

  // Energy: throttle pushes, climbing and hard turns bleed speed, diving gains it.
  const thrust = s.fuel > 0 ? s.throttle : 0;
  const target = PLANE.minThrottleSpeed + thrust * (PLANE.maxSpeed - PLANE.minThrottleSpeed);
  s.speed += (target - s.speed) * dt * 0.22;
  s.speed -= Math.sin(s.pitch) * 21 * dt;
  s.speed -= Math.abs(Math.sin(s.roll)) * 3.2 * dt;
  s.speed = clamp(s.speed, 12, 132);
  s.stall = s.speed < PLANE.stallSpeed;
  if (s.stall) { s.pitch = clamp(s.pitch - dt * 0.55, -PLANE.maxPitch, PLANE.maxPitch); s.warning = 'STALL — nose down, add throttle'; }
  else if (s.fuel <= 0) s.warning = 'FUEL EMPTY — glide to the runway';
  else if (s.fuel < 14) s.warning = 'LOW FUEL';
  else if (s.hull < 35) s.warning = 'HULL CRITICAL';
  else s.warning = '';

  s.fuel = Math.max(0, s.fuel - dt * (0.32 + s.throttle * 1.05));
  const windX = s.mission.wind * Math.sin(s.time * 0.35) + s.mission.wind * 0.6 * Math.sin(s.time * 1.7);
  const cosP = Math.cos(s.pitch);
  const vx = Math.sin(s.heading) * cosP * s.speed + windX;
  const vz = -Math.cos(s.heading) * cosP * s.speed;
  let vy = Math.sin(s.pitch) * s.speed;
  if (s.stall) vy -= 13;
  if (Math.abs(s.roll) > 0.85) vy -= 4; // steep bank sinks
  s.verticalSpeed = vy;
  const prevY = s.y;
  s.x += vx * dt; s.z += vz * dt; s.y += vy * dt;
  s.y = Math.min(s.y, 900);
  s.shake = Math.max(0, s.shake - dt * 2.4);

  checkRing(s, events);
  checkGround(s, prevY, events);
}

function checkRing(s, events) {
  const ring = s.mission.rings[s.ringIndex];
  if (!ring) return;
  const [rx, ry, rz] = ring;
  const dist = Math.hypot(s.x - rx, s.y - ry, s.z - rz);
  const radius = s.mission.ringRadius;
  if (dist < radius) {
    const centre = 1 - dist / radius;
    const perfect = centre > 0.72;
    const points = Math.round(400 + centre * 600 + s.speed * 2);
    s.score += points; s.ringsHit++; if (perfect) s.perfectRings++;
    s.ringIndex++; s.prevRingDist = Infinity;
    s.message = perfect ? `PERFECT RING  +${points}` : `RING ${s.ringsHit}/${s.mission.rings.length}  +${points}`;
    s.messageUntil = s.time + 2.2;
    events.push(perfect ? 'perfect' : 'ring');
  } else if (s.prevRingDist < radius * 1.7 && dist > s.prevRingDist && dist < radius * 2.1 && s.time > 2) {
    // flew past close but outside: nudge, no punishment beyond the turn back
    if (s.messageUntil < s.time) { s.message = 'MISSED THE GATE — circle back'; s.messageUntil = s.time + 1.6; }
  }
  s.prevRingDist = dist;
}

function checkGround(s, prevY, events) {
  const ground = Math.max(terrainHeight(s.x, s.z), 0);
  const clearance = s.y - ground;
  if (clearance > 3.2) return;
  const sink = -s.verticalSpeed;
  const aligned = Math.abs(wrapAngle(s.heading - RUNWAY.heading)) < 0.22 || Math.abs(wrapAngle(s.heading - Math.PI)) < 0.22;
  const gentle = sink < 7 && Math.abs(s.roll) < 0.28 && s.pitch > -0.16;
  if (onRunway(s.x, s.z) && aligned && gentle && s.speed < 78) {
    // Touchdown: roll out, score the landing, finish the sortie.
    s.y = ground + 3.2; s.landed = true; s.mode = 'landed';
    const centreBonus = Math.round(300 * (1 - Math.abs(s.x - RUNWAY.x) / RUNWAY.halfWidth));
    const softBonus = Math.round(400 * clamp(1 - sink / 7, 0, 1));
    const ringBonus = s.ringIndex >= s.mission.rings.length ? 800 : 0;
    const fuelBonus = Math.round(s.fuel * 6), hullBonus = Math.round(s.hull * 4);
    const timeBonus = Math.max(0, Math.round((s.mission.par - s.time) * 5));
    s.score += 600 + centreBonus + softBonus + ringBonus + fuelBonus + hullBonus + timeBonus;
    s.landingGrade = sink < 2.2 && Math.abs(s.x) < 9 ? 'GREASED IT' : sink < 4.5 ? 'SMOOTH' : 'FIRM';
    s.breakdown = { centreBonus, softBonus, ringBonus, fuelBonus, hullBonus, timeBonus };
    events.push('landed');
    return;
  }
  if (clearance <= 3.2 && prevY - ground > 3.2 || clearance < 1.2) {
    const impact = sink + Math.max(0, s.speed - 55) * 0.55 + (onRunway(s.x, s.z) ? 0 : 9);
    if (impact > 26 || sink > 17) {
      s.crashed = true; s.mode = 'crashed'; s.y = ground + 3; s.shake = 1;
      events.push('crashed');
    } else {
      // Hard arrival / terrain scrape: bounce, bend the airframe, keep flying if hull allows.
      s.hull = Math.max(0, s.hull - Math.round(impact * 1.5));
      s.y = ground + 9; s.pitch = Math.max(s.pitch, 0.14); s.speed *= 0.78; s.shake = 0.8;
      s.message = onRunway(s.x, s.z) ? 'HARD BOUNCE — go around!' : 'TERRAIN STRIKE!';
      s.messageUntil = s.time + 2.2;
      events.push('thud');
      if (s.hull <= 0) { s.crashed = true; s.mode = 'crashed'; events.push('crashed'); }
    }
  }
}

export function objectiveText(s) {
  if (s.ringIndex < s.mission.rings.length) return `Fly through ring ${s.ringIndex + 1} of ${s.mission.rings.length}`;
  return 'All rings clear — land on runway 36';
}
export function distanceToTarget(s) {
  const ring = s.mission.rings[s.ringIndex];
  const [tx, ty, tz] = ring ?? [RUNWAY.x, RUNWAY.elevation + 30, RUNWAY.z];
  return Math.hypot(s.x - tx, s.y - ty, s.z - tz);
}
export function bearingToTarget(s) {
  const ring = s.mission.rings[s.ringIndex];
  const [tx, , tz] = ring ?? [RUNWAY.x, 0, RUNWAY.z];
  return wrapAngle(Math.atan2(tx - s.x, -(tz - s.z)) - s.heading);
}
