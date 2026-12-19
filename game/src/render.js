// Chase-camera 3D renderer on 2D canvas: sky, sea, island terrain, runway,
// sky-rings, town, trees, clouds and the player's aircraft in frame.
import { VIEW, SKIES, RUNWAY } from './config.js';
import { clamp, lerp } from './random.js';
import { terrainHeight, PEAKS } from './world.js';

const W = VIEW.width, H = VIEW.height, FOCAL = 640;

// Camera basis from heading/pitch; the camera rolls at 55% of the bank so the
// horizon tilts with the turn but never fights the pilot.
export function makeCamera(s) {
  const ch = Math.cos(s.heading), sh = Math.sin(s.heading);
  const cp = Math.cos(s.pitch), sp = Math.sin(s.pitch);
  const fwd = { x: sh * cp, y: sp, z: -ch * cp };
  const right0 = { x: ch, y: 0, z: sh };
  const up0 = { x: -sh * sp, y: cp, z: ch * sp };
  const roll = s.roll * 0.55, cr = Math.cos(roll), sr = Math.sin(roll);
  const right = { x: right0.x * cr - up0.x * sr, y: right0.y * cr - up0.y * sr, z: right0.z * cr - up0.z * sr };
  const up = { x: right0.x * sr + up0.x * cr, y: right0.y * sr + up0.y * cr, z: right0.z * sr + up0.z * cr };
  return {
    pos: { x: s.x - fwd.x * 30, y: s.y - fwd.y * 30 + 9, z: s.z - fwd.z * 30 },
    fwd, right, up,
  };
}
export function project(cam, x, y, z) {
  const dx = x - cam.pos.x, dy = y - cam.pos.y, dz = z - cam.pos.z;
  const depth = dx * cam.fwd.x + dy * cam.fwd.y + dz * cam.fwd.z;
  if (depth < 4) return null;
  const sx = W / 2 + (dx * cam.right.x + dy * cam.right.y + dz * cam.right.z) * FOCAL / depth;
  const sy = H / 2 - (dx * cam.up.x + dy * cam.up.y + dz * cam.up.z) * FOCAL / depth;
  return { x: sx, y: sy, depth, scale: FOCAL / depth };
}
function poly(ctx, pts, fill) {
  ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
}
function fogged(sky, depth) { return clamp(depth / 3400, 0, 0.82); }

export function drawWorld(ctx, s, scenery, time, particles) {
  const sky = SKIES[s.mission.sky];
  drawSky(ctx, s, sky, time);
  const cam = makeCamera(s);
  // Sea base to the horizon line.
  const horizon = project(cam, cam.pos.x + cam.fwd.x * 6000, 0, cam.pos.z + cam.fwd.z * 6000);
  const hy = horizon ? horizon.y : H * 0.52;
  const seaGrad = ctx.createLinearGradient(0, hy - 40, 0, H);
  seaGrad.addColorStop(0, sky.seaHi); seaGrad.addColorStop(1, sky.sea);
  ctx.fillStyle = seaGrad; ctx.fillRect(0, Math.max(0, hy - 2), W, H);

  const drawList = [];
  collectTerrain(cam, sky, drawList);
  collectPeaks(cam, sky, drawList);
  collectRunway(cam, time, drawList);
  collectTown(cam, scenery, drawList);
  collectTrees(cam, scenery, drawList);
  collectBoats(cam, scenery, drawList);
  drawList.sort((a, b) => b.depth - a.depth);
  for (const item of drawList) item.draw(ctx);

  drawRings(ctx, cam, s, time);
  drawClouds(ctx, cam, scenery, time);
  particles.draw(ctx, cam);
  drawAircraft(ctx, s, time);
}

function drawSky(ctx, s, sky, time) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, sky.top); g.addColorStop(0.45, sky.mid); g.addColorStop(0.62, sky.horizon); g.addColorStop(1, sky.horizon);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // Sun with halo, drifting with heading for parallax.
  const sunX = W * sky.sunX - Math.sin(s.heading) * 90, sunY = H * sky.sunY + s.pitch * 160;
  const halo = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 240);
  halo.addColorStop(0, sky.sun); halo.addColorStop(0.18, sky.fog + '0.55)'); halo.addColorStop(1, sky.fog + '0)');
  ctx.fillStyle = halo; ctx.fillRect(sunX - 240, sunY - 240, 480, 480);
  ctx.beginPath(); ctx.arc(sunX, sunY, 30, 0, Math.PI * 2); ctx.fillStyle = sky.sun; ctx.fill();
  // Distant island silhouettes.
  ctx.fillStyle = sky.fog + '0.35)';
  ctx.beginPath(); ctx.moveTo(0, H * 0.56);
  for (let x = 0; x <= W; x += 64) {
    const n = Math.sin(x * 0.006 + s.heading * 3.1) * 26 + Math.sin(x * 0.017 + s.heading * 6.0) * 13;
    ctx.lineTo(x, H * 0.56 - Math.max(0, n) - 8);
  }
  ctx.lineTo(W, H * 0.60); ctx.lineTo(0, H * 0.60); ctx.closePath(); ctx.fill();
  // Birds: two-stroke gulls wheeling far off.
  ctx.strokeStyle = 'rgba(20,40,60,0.55)'; ctx.lineWidth = 2;
  for (let i = 0; i < 7; i++) {
    const bx = ((i * 197 + time * (9 + i * 2)) % (W + 120)) - 60;
    const by = 90 + (i % 4) * 34 + Math.sin(time * 1.3 + i * 2.1) * 7;
    const flap = Math.sin(time * 7 + i * 1.7) * 5;
    ctx.beginPath(); ctx.moveTo(bx - 9, by + flap); ctx.quadraticCurveTo(bx, by - 4, bx + 1, by);
    ctx.quadraticCurveTo(bx + 3, by - 4, bx + 11, by + flap); ctx.stroke();
  }
}

function terrainColour(h, checker, sky, depth) {
  let rgb;
  if (h < 1.5) rgb = checker ? [29, 104, 138] : [24, 92, 126];            // shallows
  else if (h < 7) rgb = checker ? [232, 205, 150] : [222, 192, 132];      // beach
  else if (h < 60) rgb = checker ? [92, 160, 84] : [78, 146, 74];         // meadow
  else if (h < 150) rgb = checker ? [64, 128, 72] : [54, 114, 64];        // forest slopes
  else if (h < 260) rgb = checker ? [112, 116, 104] : [98, 102, 94];      // rock
  else rgb = checker ? [238, 242, 246] : [222, 230, 238];                 // snow caps
  const f = fogged(sky, depth);
  const fogRgb = sky === SKIES.sunset ? [255, 158, 94] : sky === SKIES.dawn ? [246, 201, 139] : [223, 243, 251];
  const mix = rgb.map((c, i) => Math.round(lerp(c, fogRgb[i], f)));
  return `rgb(${mix[0]},${mix[1]},${mix[2]})`;
}

function collectTerrain(cam, sky, list) {
  const step = 240, range = 2640;
  const cx = Math.round(cam.pos.x / step) * step, cz = Math.round(cam.pos.z / step) * step;
  for (let gx = cx - range; gx < cx + range; gx += step) {
    for (let gz = cz - range; gz < cz + range; gz += step) {
      const corners = [[gx, gz], [gx + step, gz], [gx + step, gz + step], [gx, gz + step]];
      const heights = corners.map(([x, z]) => Math.max(terrainHeight(x, z), 0));
      const avgH = heights.reduce((a, b) => a + b, 0) / 4;
      const centreDepth = Math.hypot(gx + step / 2 - cam.pos.x, gz + step / 2 - cam.pos.z);
      if (avgH < 0.6 && centreDepth > 1500) continue; // open sea is the base fill
      const pts = corners.map(([x, z], i) => project(cam, x, heights[i], z));
      if (pts.some((p) => !p)) continue;
      if (pts.every((p) => p.x < -80 || p.x > W + 80 || p.y < -80 || p.y > H + 80)) continue;
      const checker = ((gx / step + gz / step) % 2 + 2) % 2 === 0;
      const depth = pts.reduce((a, p) => a + p.depth, 0) / 4;
      const colour = terrainColour(avgH, checker, sky, depth);
      list.push({ depth, draw: (ctx) => poly(ctx, pts, colour) });
    }
  }
}

function collectPeaks(cam, sky, list) {
  for (const peak of PEAKS) {
    const apex = project(cam, peak.x, peak.h + 26, peak.z);
    if (!apex || apex.depth > 5200) continue;
    const base = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.4;
      const bx = peak.x + Math.cos(a) * peak.r * 0.92, bz = peak.z + Math.sin(a) * peak.r * 0.92;
      base.push(project(cam, bx, Math.max(terrainHeight(bx, bz), 0), bz));
    }
    if (base.some((p) => !p)) continue;
    list.push({
      depth: apex.depth + 40,
      draw: (ctx) => {
        for (let i = 0; i < 8; i++) {
          const shade = i % 2 ? '#5d7268' : '#48655a';
          poly(ctx, [apex, base[i], base[(i + 1) % 8]], shade);
        }
        // Snow cap.
        const capL = { x: lerp(apex.x, base[2].x, 0.30), y: lerp(apex.y, base[2].y, 0.30) };
        const capR = { x: lerp(apex.x, base[6].x, 0.30), y: lerp(apex.y, base[6].y, 0.30) };
        poly(ctx, [apex, capL, { x: apex.x, y: lerp(apex.y, (capL.y + capR.y) / 2, 0.75) }, capR], 'rgba(244,248,252,0.95)');
      },
    });
  }
}

function collectRunway(cam, time, list) {
  const hw = RUNWAY.halfWidth, hl = RUNWAY.halfLength, y = RUNWAY.elevation + 0.6;
  const corners = [[-hw, -hl], [hw, -hl], [hw, hl], [-hw, hl]].map(([x, z]) => project(cam, x, y, z));
  if (corners.some((p) => !p)) return;
  const depth = corners.reduce((a, p) => a + p.depth, 0) / 4;
  list.push({
    depth,
    draw: (ctx) => {
      // Apron + asphalt strip.
      const apron = [[-hw - 26, -hl - 30], [hw + 26, -hl - 30], [hw + 26, hl + 30], [-hw - 26, hl + 30]]
        .map(([x, z]) => project(cam, x, y - 0.3, z));
      if (apron.every(Boolean)) poly(ctx, apron, '#8d9291');
      poly(ctx, corners, '#33393f');
      // Threshold bars, centreline dashes, edge lights.
      ctx.fillStyle = '#f4f7f9';
      for (const endZ of [-hl + 26, hl - 26]) {
        for (let i = -2; i <= 2; i++) {
          const bar = [[i * 9 - 2.4, endZ - 16], [i * 9 + 2.4, endZ - 16], [i * 9 + 2.4, endZ + 16], [i * 9 - 2.4, endZ + 16]]
            .map(([x, z]) => project(cam, x, y + 0.2, z));
          if (bar.every(Boolean)) poly(ctx, bar, '#f4f7f9');
        }
      }
      for (let z = -hl + 90; z < hl - 60; z += 78) {
        const dash = [[-1.6, z], [1.6, z], [1.6, z + 34], [-1.6, z + 34]].map(([x, zz]) => project(cam, x, y + 0.2, zz));
        if (dash.every(Boolean)) poly(ctx, dash, 'rgba(244,247,249,0.92)');
      }
      const blink = 0.55 + 0.45 * Math.sin(time * 4);
      for (let z = -hl; z <= hl; z += 86) {
        for (const x of [-hw - 4, hw + 4]) {
          const p = project(cam, x, y + 1.5, z);
          if (!p) continue;
          const r = clamp(2.6 * p.scale, 1.2, 6);
          ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255,214,120,${blink})`; ctx.fill();
        }
      }
      // Control tower + hangar beside the strip.
      drawBox(ctx, cam, 96, y, 190, 16, 16, 54, '#e8e2d4', '#7a4a3a');
      const cab = project(cam, 96, y + 60, 190);
      if (cab) { ctx.fillStyle = '#20303e'; const w = clamp(20 * cab.scale, 4, 60); ctx.fillRect(cab.x - w / 2, cab.y - w * 0.32, w, w * 0.36); }
      drawBox(ctx, cam, -120, y, -80, 64, 90, 24, '#b9c4c9', '#5d737e');
      drawBox(ctx, cam, -120, y, 130, 64, 90, 24, '#c9b8a6', '#7a5c44');
    },
  });
}

function drawBox(ctx, cam, x, groundY, z, w, d, h, wall, roof) {
  const c = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
  const top = c.map(([dx, dz]) => project(cam, x + dx, groundY + h, z + dz));
  const bot = c.map(([dx, dz]) => project(cam, x + dx, groundY, z + dz));
  if (top.some((p) => !p) || bot.some((p) => !p)) return;
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    poly(ctx, [bot[i], bot[j], top[j], top[i]], i % 2 ? wall : shade(wall, -18));
  }
  poly(ctx, top, roof);
}
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp((n >> 16) + amt, 0, 255), g = clamp(((n >> 8) & 255) + amt, 0, 255), b = clamp((n & 255) + amt, 0, 255);
  return `rgb(${r},${g},${b})`;
}

function collectTown(cam, scenery, list) {
  for (const house of scenery.houses) {
    const p = project(cam, house.x, house.h + house.tall, house.z);
    if (!p || p.depth > 2600) continue;
    const walls = ['#f2e3c8', '#e8cfae', '#dfe9ec', '#f0d5c0'][Math.floor(house.tone * 4) % 4];
    const roofs = ['#a24b38', '#7a4a3a', '#5d737e', '#8c5a44'][Math.floor(house.tone * 7) % 4];
    list.push({ depth: p.depth, draw: (ctx) => drawBox(ctx, cam, house.x, house.h, house.z, house.w, house.d, house.tall, walls, roofs) });
  }
}
function collectTrees(cam, scenery, list) {
  for (const tree of scenery.trees) {
    const p = project(cam, tree.x, tree.h, tree.z);
    if (!p || p.depth > 1900 || p.x < -40 || p.x > W + 40) continue;
    const size = clamp(15 * tree.s * p.scale, 1.5, 46);
    list.push({
      depth: p.depth,
      draw: (ctx) => {
        ctx.fillStyle = '#5a4030'; ctx.fillRect(p.x - size * 0.05, p.y - size * 0.34, size * 0.1, size * 0.34);
        ctx.fillStyle = tree.tone > 0.8 ? '#c97b3d' : tree.tone > 0.45 ? '#2e6b3e' : '#3c7d46';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - size); ctx.lineTo(p.x - size * 0.42, p.y - size * 0.22); ctx.lineTo(p.x + size * 0.42, p.y - size * 0.22);
        ctx.closePath(); ctx.fill();
      },
    });
  }
}
function collectBoats(cam, scenery, list) {
  for (const boat of scenery.boats) {
    const p = project(cam, boat.x, 2, boat.z);
    if (!p || p.depth > 4200) continue;
    const size = clamp(26 * p.scale, 3, 40);
    list.push({
      depth: p.depth,
      draw: (ctx) => {
        ctx.fillStyle = '#f4f7f9';
        ctx.beginPath(); ctx.moveTo(p.x, p.y - size * 1.5); ctx.lineTo(p.x, p.y); ctx.lineTo(p.x + size * 0.8, p.y); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#a24b38'; ctx.fillRect(p.x - size * 0.7, p.y, size * 1.5, size * 0.22);
      },
    });
  }
}

function drawRings(ctx, cam, s, time) {
  const rings = s.mission.rings;
  // Far rings first so the active gate sits on top.
  const order = rings.map((r, i) => ({ r, i })).sort((a, b) => {
    const da = Math.hypot(a.r[0] - s.x, a.r[2] - s.z), db = Math.hypot(b.r[0] - s.x, b.r[2] - s.z);
    return db - da;
  });
  for (const { r, i } of order) {
    const p = project(cam, r[0], r[1], r[2]);
    if (!p) continue;
    const radius = s.mission.ringRadius * p.scale;
    if (radius < 3 || radius > 300 || p.x < -radius || p.x > W + radius || p.y < -radius || p.y > H + radius) continue;
    const active = i === s.ringIndex, done = i < s.ringIndex;
    const pulse = active ? 1 + Math.sin(time * 4.2) * 0.045 : 1;
    // Light pillar so the gate reads from far away.
    if (active) {
      const ground = project(cam, r[0], Math.max(terrainHeight(r[0], r[2]), 0), r[2]);
      if (ground) {
        const grad = ctx.createLinearGradient(0, p.y, 0, ground.y);
        grad.addColorStop(0, 'rgba(255,196,64,0.30)'); grad.addColorStop(1, 'rgba(255,196,64,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(p.x - Math.max(3, radius * 0.10), p.y, Math.max(6, radius * 0.20), ground.y - p.y);
      }
    }
    ctx.beginPath(); ctx.arc(p.x, p.y, radius * pulse, 0, Math.PI * 2);
    ctx.strokeStyle = done ? 'rgba(110,231,160,0.35)' : active ? '#ffc440' : 'rgba(110,210,255,0.55)';
    ctx.lineWidth = clamp(radius * 0.13, 2.5, 17); ctx.stroke();
    ctx.beginPath(); ctx.arc(p.x, p.y, radius * pulse * 0.88, 0, Math.PI * 2);
    ctx.strokeStyle = active ? 'rgba(255,240,200,0.9)' : 'rgba(255,255,255,0.28)';
    ctx.lineWidth = clamp(radius * 0.045, 1.2, 6); ctx.stroke();
    // Rotating chevrons on the active gate.
    if (active && radius > 26) {
      ctx.fillStyle = '#fff3cf';
      for (let k = 0; k < 4; k++) {
        const a = time * 1.6 + k * Math.PI / 2;
        const cxp = p.x + Math.cos(a) * radius * pulse, cyp = p.y + Math.sin(a) * radius * pulse;
        ctx.save(); ctx.translate(cxp, cyp); ctx.rotate(a + Math.PI / 2);
        const cs = clamp(radius * 0.16, 6, 26);
        ctx.beginPath(); ctx.moveTo(0, -cs * 0.6); ctx.lineTo(cs * 0.55, cs * 0.45); ctx.lineTo(-cs * 0.55, cs * 0.45); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      ctx.font = `700 ${clamp(radius * 0.34, 13, 34)}px "Trebuchet MS", sans-serif`;
      ctx.textAlign = 'center'; ctx.fillStyle = '#fff8e2';
      ctx.fillText(String(i + 1), p.x, p.y - radius * pulse - 12);
    }
  }
}

function drawClouds(ctx, cam, scenery, time) {
  const sorted = [...scenery.clouds].sort((a, b) =>
    Math.hypot(b.x - cam.pos.x, b.z - cam.pos.z) - Math.hypot(a.x - cam.pos.x, a.z - cam.pos.z));
  for (const cloud of sorted) {
    const driftX = ((cloud.x + time * cloud.drift + 3600) % 7200) - 3600;
    const p = project(cam, driftX, cloud.y, cloud.z);
    if (!p || p.depth > 5200) continue;
    const w = cloud.s * p.scale;
    if (w < 8 || p.x < -w || p.x > W + w) continue;
    ctx.fillStyle = 'rgba(255,252,246,0.82)';
    for (const [ox, oy, r] of [[0, 0, 0.34], [-0.34, 0.06, 0.24], [0.34, 0.05, 0.26], [0.1, -0.12, 0.26], [-0.14, -0.1, 0.22]]) {
      ctx.beginPath(); ctx.ellipse(p.x + ox * w, p.y + oy * w, r * w, r * w * 0.46, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = 'rgba(190,205,225,0.35)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y + w * 0.10, w * 0.42, w * 0.10, 0, 0, Math.PI * 2); ctx.fill();
  }
}

// The player's aircraft, chase view: banking wings, spinning prop, lit nav lights.
export function drawAircraft(ctx, s, time) {
  const shakeX = s.shake ? (Math.random() - 0.5) * 9 * s.shake : 0;
  const shakeY = s.shake ? (Math.random() - 0.5) * 7 * s.shake : 0;
  const cx = W / 2 + s.roll * 46 + shakeX;
  const cy = H * 0.665 + s.pitch * 92 + Math.sin(time * 2.1) * 2.4 + shakeY;
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(s.roll * 0.78);
  const wingFlex = Math.abs(s.roll) * 7;
  // Main wing (behind fuselage), ailerons deflect against the bank.
  const wing = ctx.createLinearGradient(-215, 0, 215, 0);
  wing.addColorStop(0, '#c8432b'); wing.addColorStop(0.5, '#e85d3d'); wing.addColorStop(1, '#c8432b');
  ctx.fillStyle = wing;
  ctx.beginPath();
  ctx.moveTo(-218, 16 - wingFlex); ctx.lineTo(-46, -8); ctx.lineTo(46, -8); ctx.lineTo(218, 16 - wingFlex);
  ctx.lineTo(206, 34 - wingFlex); ctx.lineTo(40, 20); ctx.lineTo(-40, 20); ctx.lineTo(-206, 34 - wingFlex);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,246,230,0.92)';
  ctx.fillRect(-218, 12 - wingFlex, 44, 7); ctx.fillRect(174, 12 - wingFlex, 44, 7); // wing tips
  // Tailplane + fin.
  ctx.fillStyle = '#c8432b';
  ctx.beginPath(); ctx.moveTo(-82, 92); ctx.lineTo(82, 92); ctx.lineTo(72, 106); ctx.lineTo(-72, 106); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-7, 108); ctx.lineTo(0, 52); ctx.lineTo(9, 108); ctx.closePath(); ctx.fillStyle = '#e85d3d'; ctx.fill();
  ctx.fillStyle = '#fff6e6'; ctx.beginPath(); ctx.arc(1, 84, 6, 0, Math.PI * 2); ctx.fill();
  // Fuselage.
  const body = ctx.createLinearGradient(-30, 0, 30, 0);
  body.addColorStop(0, '#d8dde2'); body.addColorStop(0.5, '#f7f9fa'); body.addColorStop(1, '#c3ccd4');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -96); ctx.quadraticCurveTo(27, -70, 25, -6); ctx.quadraticCurveTo(23, 62, 11, 108);
  ctx.lineTo(-11, 108); ctx.quadraticCurveTo(-23, 62, -25, -6); ctx.quadraticCurveTo(-27, -70, 0, -96);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e85d3d'; ctx.fillRect(-25, 34, 50, 9); // cheatline stripe
  // Canopy with a sky reflection and the pilot's helmet.
  const canopy = ctx.createLinearGradient(0, -72, 0, -8);
  canopy.addColorStop(0, '#bfe6f7'); canopy.addColorStop(0.55, '#4d84a8'); canopy.addColorStop(1, '#274b63');
  ctx.fillStyle = canopy;
  ctx.beginPath(); ctx.ellipse(0, -38, 17, 36, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f2c14e'; ctx.beginPath(); ctx.arc(0, -30, 8.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.beginPath(); ctx.ellipse(-6, -56, 5, 15, 0.35, 0, Math.PI * 2); ctx.fill();
  // Propeller blur disc + blades, speed follows throttle.
  const propAngle = time * (14 + s.throttle * 46);
  ctx.beginPath(); ctx.ellipse(0, -98, 58, 13, 0, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(30,36,42,${0.10 + s.throttle * 0.13})`; ctx.fill();
  ctx.strokeStyle = 'rgba(30,36,42,0.55)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const a = propAngle + i * Math.PI * 2 / 3;
    ctx.beginPath(); ctx.moveTo(0, -98);
    ctx.lineTo(Math.cos(a) * 56, -98 + Math.sin(a) * 12); ctx.stroke();
  }
  ctx.fillStyle = '#e85d3d'; ctx.beginPath(); ctx.ellipse(0, -98, 9, 7, 0, 0, Math.PI * 2); ctx.fill();
  // Nav lights: red left, green right, strobing tail.
  const strobe = (time % 1.1) < 0.09;
  glowDot(ctx, -214, 20 - wingFlex, '#ff4b4b', 7);
  glowDot(ctx, 214, 20 - wingFlex, '#3dff7a', 7);
  if (strobe) glowDot(ctx, 0, 108, '#ffffff', 9);
  ctx.restore();
}
function glowDot(ctx, x, y, colour, r) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 2.6);
  g.addColorStop(0, colour); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = colour; ctx.beginPath(); ctx.arc(x, y, r * 0.42, 0, Math.PI * 2); ctx.fill();
}

// Lightweight particles: wingtip vapour, ring bursts, landing dust, smoke.
export class Particles {
  constructor() { this.items = []; }
  spawn(x, y, z, vx, vy, vz, life, size, colour) {
    if (this.items.length > 420) this.items.shift();
    this.items.push({ x, y, z, vx, vy, vz, life, maxLife: life, size, colour });
  }
  burst(x, y, z, colour, count = 42) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, r = 14 + Math.random() * 30;
      this.spawn(x, y, z, Math.cos(a) * r, Math.sin(a) * r, (Math.random() - 0.5) * 22, 0.9 + Math.random() * 0.7, 2.6, colour);
    }
  }
  update(dt) {
    for (const p of this.items) { p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vy -= 3 * dt; p.life -= dt; }
    this.items = this.items.filter((p) => p.life > 0);
  }
  draw(ctx, cam) {
    for (const p of this.items) {
      const q = project(cam, p.x, p.y, p.z);
      if (!q) continue;
      const alpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.globalAlpha = alpha * 0.85;
      ctx.fillStyle = p.colour;
      ctx.beginPath(); ctx.arc(q.x, q.y, clamp(p.size * q.scale, 1, 15), 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}
