// Instrument HUD and menu screens: speed/altitude tapes, compass, attitude
// indicator, fuel & hull gauges, minimap, objective banner, title/results.
import { VIEW, MISSIONS, PLANE } from './config.js';
import { clamp, headingDegrees } from './random.js';
import { objectiveText, distanceToTarget, bearingToTarget } from './flight.js';
import { terrainHeight } from './world.js';

const W = VIEW.width, H = VIEW.height;
const FONT = '"Trebuchet MS", "Segoe UI", sans-serif';

function panel(ctx, x, y, w, h, alpha = 0.52) {
  ctx.fillStyle = `rgba(8,22,36,${alpha})`;
  ctx.strokeStyle = 'rgba(160,215,245,0.45)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill(); ctx.stroke();
}
function label(ctx, text, x, y, size = 13, colour = '#bfe3f5', align = 'center', weight = 700) {
  ctx.font = `${weight} ${size}px ${FONT}`; ctx.textAlign = align; ctx.fillStyle = colour;
  ctx.fillText(text, x, y);
}

export function drawHud(ctx, s, time, muted, mouseSteer) {
  drawCompass(ctx, s);
  drawTape(ctx, 34, H / 2 - 150, 'SPEED', Math.round(s.speed * 1.944), 'kt', 0, 240, 20,
    (v) => v < PLANE.stallSpeed * 1.944 ? '#ff6b5e' : '#eaf7ff');
  drawTape(ctx, W - 118, H / 2 - 150, 'ALTITUDE', Math.round(s.y * 3.281), 'ft', 0, 3000, 250, () => '#eaf7ff');
  drawAttitude(ctx, s);
  drawGauges(ctx, s);
  drawMinimap(ctx, s);
  drawObjective(ctx, s, time);
  // Score + clock, top-left; controls hint, bottom centre.
  panel(ctx, 24, 22, 196, 64);
  label(ctx, 'SCORE', 42, 46, 12, '#8fc7e8', 'left');
  label(ctx, String(s.score).padStart(6, '0'), 42, 74, 27, '#ffffff', 'left');
  label(ctx, formatTime(s.time), 204, 74, 19, '#ffe1a0', 'right');
  label(ctx, 'Arrows/WASD fly · hold mouse to steer · Shift/F throttle · P pause · M ' + (muted ? 'unmute' : 'mute'),
    W / 2, H - 16, 13.5, 'rgba(230,245,255,0.78)');
  if (s.message && s.time < s.messageUntil) {
    ctx.font = `800 34px ${FONT}`; ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(8,22,36,0.45)';
    const w = ctx.measureText(s.message).width + 52;
    ctx.beginPath(); ctx.roundRect(W / 2 - w / 2, 118, w, 52, 14); ctx.fill();
    label(ctx, s.message, W / 2, 154, 32, '#ffd968');
  }
  if (s.warning && Math.floor(time * 2.4) % 2 === 0) {
    label(ctx, '⚠ ' + s.warning, W / 2, 204, 23, '#ff7a6b');
  }
  // Vertical-speed readout beside the altimeter.
  const vs = Math.round(s.verticalSpeed * 196.85);
  label(ctx, (vs >= 0 ? '▲ +' : '▼ ') + vs + ' fpm', W - 76, H / 2 + 196, 13, vs < -900 ? '#ff7a6b' : '#bfe3f5');
  const agl = Math.max(0, Math.round((s.y - Math.max(terrainHeight(s.x, s.z), 0)) * 3.281));
  label(ctx, 'AGL ' + agl + ' ft', W - 76, H / 2 + 216, 13, agl < 160 ? '#ffd968' : '#bfe3f5');
}

function drawCompass(ctx, s) {
  const cx = W / 2, w = 430;
  panel(ctx, cx - w / 2, 20, w, 52);
  const heading = headingDegrees(s.heading);
  ctx.save(); ctx.beginPath(); ctx.roundRect(cx - w / 2 + 4, 24, w - 8, 44, 9); ctx.clip();
  for (let degAbs = Math.floor((heading - 62) / 5) * 5; degAbs <= heading + 62; degAbs += 5) {
    const deg = ((degAbs % 360) + 360) % 360;
    const x = cx + (degAbs - heading) * 3.4;
    if (deg % 30 === 0) {
      const name = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[deg] ?? String(deg / 10).padStart(2, '0');
      label(ctx, name, x, 52, deg % 90 === 0 ? 20 : 14, deg === 0 ? '#ffd968' : '#eaf7ff');
    } else {
      ctx.fillStyle = 'rgba(190,225,245,0.6)'; ctx.fillRect(x - 0.7, 44, 1.4, 9);
    }
  }
  // Target bug on the compass.
  const rel = bearingToTarget(s) * 180 / Math.PI;
  if (Math.abs(rel) < 62) {
    const x = cx + rel * 3.4;
    ctx.fillStyle = '#ffc440';
    ctx.beginPath(); ctx.moveTo(x, 64); ctx.lineTo(x - 7, 52); ctx.lineTo(x + 7, 52); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = '#ffd968';
  ctx.beginPath(); ctx.moveTo(cx, 20); ctx.lineTo(cx - 8, 8); ctx.lineTo(cx + 8, 8); ctx.closePath(); ctx.fill();
  label(ctx, String(heading).padStart(3, '0') + '°', cx, 92, 16, '#ffffff');
}

function drawTape(ctx, x, y, title, value, unit, min, max, step, colourFor) {
  const w = 84, h = 300;
  panel(ctx, x, y, w, h);
  label(ctx, title, x + w / 2, y + 24, 11.5, '#8fc7e8');
  ctx.save(); ctx.beginPath(); ctx.roundRect(x + 4, y + 32, w - 8, h - 84, 8); ctx.clip();
  const pxPerUnit = (h - 110) / (step * 4);
  const first = Math.floor((value - step * 2.2) / step) * step;
  for (let v = first; v <= value + step * 2.2; v += step) {
    if (v < min || v > max) continue;
    const ty = y + h / 2 - (v - value) * pxPerUnit;
    ctx.fillStyle = 'rgba(190,225,245,0.55)'; ctx.fillRect(x + 10, ty - 0.7, 14, 1.4);
    label(ctx, String(v), x + w - 12, ty + 5, 13.5, '#cfeafb', 'right', 600);
  }
  ctx.restore();
  // Current-value window.
  ctx.fillStyle = 'rgba(255,196,64,0.92)';
  ctx.beginPath(); ctx.roundRect(x + 8, y + h / 2 - 19, w - 16, 38, 8); ctx.fill();
  label(ctx, String(value), x + w / 2, y + h / 2 + 8, 24, colourFor(value) === '#ff6b5e' ? '#7a1608' : '#152a3a');
  label(ctx, unit, x + w / 2, y + h - 14, 12, '#8fc7e8');
}

function drawAttitude(ctx, s) {
  const cx = 112, cy = H - 104, r = 62;
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy); ctx.rotate(-s.roll); ctx.translate(0, s.pitch * 74);
  ctx.fillStyle = '#3d8fc4'; ctx.fillRect(-r - 20, -r - 90, (r + 20) * 2, r + 90);
  ctx.fillStyle = '#8a6a48'; ctx.fillRect(-r - 20, 0, (r + 20) * 2, r + 90);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(-r - 20, -1.4, (r + 20) * 2, 2.8);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  for (const dy of [-36, -18, 18, 36]) ctx.fillRect(-22, dy - 1, 44, 2);
  ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(160,215,245,0.7)'; ctx.lineWidth = 2.4; ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = '#ffd968'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx - 38, cy); ctx.lineTo(cx - 12, cy); ctx.lineTo(cx, cy + 9);
  ctx.lineTo(cx + 12, cy); ctx.lineTo(cx + 38, cy); ctx.stroke();
  label(ctx, 'ATTITUDE', cx, cy + r + 18, 11, '#8fc7e8');
}

function drawGauges(ctx, s) {
  const x = W - 252, y = H - 148, w = 228;
  panel(ctx, x, y, w, 126);
  gauge(ctx, x + 16, y + 18, w - 32, 'THROTTLE', s.throttle, '#ffc440');
  gauge(ctx, x + 16, y + 56, w - 32, 'FUEL', s.fuel / 100, s.fuel < 15 ? '#ff6b5e' : '#6ee7a0');
  gauge(ctx, x + 16, y + 94, w - 32, 'HULL', s.hull / 100, s.hull < 35 ? '#ff6b5e' : '#7ec8f2');
}
function gauge(ctx, x, y, w, name, frac, colour) {
  label(ctx, name, x, y + 4, 11.5, '#8fc7e8', 'left');
  label(ctx, Math.round(clamp(frac, 0, 1) * 100) + '%', x + w, y + 4, 12.5, '#ffffff', 'right');
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath(); ctx.roundRect(x, y + 9, w, 11, 5); ctx.fill();
  ctx.fillStyle = colour;
  if (frac > 0.005) { ctx.beginPath(); ctx.roundRect(x, y + 9, Math.max(9, w * clamp(frac, 0, 1)), 11, 5); ctx.fill(); }
}

function drawMinimap(ctx, s) {
  const cx = W - 112, cy = 116, r = 76, range = 2900;
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = 'rgba(16,74,104,0.88)'; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  ctx.fillStyle = 'rgba(96,164,92,0.95)';
  ctx.beginPath(); ctx.ellipse(cx, cy, r * 0.86, r * 0.76, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(70,130,76,0.9)';
  ctx.beginPath(); ctx.ellipse(cx - r * 0.34, cy - r * 0.2, r * 0.34, r * 0.3, 0.4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(cx + r * 0.4, cy + r * 0.28, r * 0.3, r * 0.26, -0.3, 0, Math.PI * 2); ctx.fill();
  // Runway + rings.
  ctx.fillStyle = '#e8f2f8'; ctx.fillRect(cx - 2.4, cy - 15, 4.8, 30);
  s.mission.rings.forEach((ring, i) => {
    const px = cx + ring[0] / range * r, py = cy + ring[2] / range * r;
    ctx.beginPath(); ctx.arc(px, py, i === s.ringIndex ? 6 : 4, 0, Math.PI * 2);
    ctx.strokeStyle = i < s.ringIndex ? '#6ee7a0' : i === s.ringIndex ? '#ffc440' : 'rgba(140,220,255,0.8)';
    ctx.lineWidth = 2.2; ctx.stroke();
  });
  // Player arrow, rotated to heading (north up).
  const px = cx + s.x / range * r, py = cy + s.z / range * r;
  ctx.save(); ctx.translate(px, py); ctx.rotate(s.heading);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3.4); ctx.lineTo(-6, 7); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(160,215,245,0.7)'; ctx.lineWidth = 2.2; ctx.stroke();
  label(ctx, 'N', cx, cy - r - 8, 13, '#ffd968');
}

function drawObjective(ctx, s, time) {
  const text = objectiveText(s);
  const dist = Math.round(distanceToTarget(s));
  const w = 470;
  panel(ctx, W / 2 - w / 2, H - 92, w, 58, 0.58);
  label(ctx, text, W / 2, H - 58, 20, '#ffffff');
  label(ctx, dist + ' m   ·   rings ' + s.ringsHit + '/' + s.mission.rings.length + '   ·   ' + s.mission.name,
    W / 2, H - 38, 13.5, '#ffe1a0');
  // Edge arrow pointing at the target when it is off to the side.
  const rel = bearingToTarget(s);
  if (Math.abs(rel) > 0.5) {
    const ax = W / 2 + Math.sign(rel) * (W / 2 - 150), ay = H / 2 - 40 + Math.sin(time * 3) * 6;
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(Math.sign(rel) * Math.PI / 2);
    ctx.fillStyle = 'rgba(255,196,64,0.92)';
    ctx.beginPath(); ctx.moveTo(0, -24); ctx.lineTo(17, 12); ctx.lineTo(-17, 12); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}

export function formatTime(seconds) {
  const m = Math.floor(seconds / 60), sec = Math.floor(seconds % 60);
  return m + ':' + String(sec).padStart(2, '0');
}

// ---- Screens ---------------------------------------------------------------
function dim(ctx, alpha = 0.42) { ctx.fillStyle = `rgba(5,16,28,${alpha})`; ctx.fillRect(0, 0, W, H); }

export function drawTitle(ctx, selected, time, best) {
  dim(ctx, 0.42);
  label(ctx, 'AURELIA SKIES', W / 2, 118, 76, '#ffffff');
  label(ctx, 'R I N G   R U N N E R', W / 2, 156, 24, '#ffd968');
  label(ctx, 'Thread the sky-rings over Aurelia island, mind your fuel, and grease the landing on runway 36.',
    W / 2, 192, 18, '#dff2fd', 'center', 600);
  MISSIONS.forEach((mission, i) => {
    const x = W / 2 - 510 + i * 348, y = 232, w = 324, h = 196;
    const active = i === selected;
    ctx.fillStyle = active ? 'rgba(66,52,20,0.88)' : 'rgba(8,22,36,0.86)';
    ctx.strokeStyle = active ? '#ffc440' : 'rgba(160,215,245,0.45)';
    ctx.lineWidth = active ? 3 : 1.6;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 16); ctx.fill(); ctx.stroke();
    // Mini ring glyph per card.
    ctx.beginPath(); ctx.arc(x + w / 2, y + 52, 30, 0, Math.PI * 2);
    ctx.strokeStyle = active ? '#ffc440' : '#7ec8f2'; ctx.lineWidth = 7; ctx.stroke();
    label(ctx, String(mission.rings.length), x + w / 2, y + 62, 26, '#ffffff');
    label(ctx, mission.name, x + w / 2, y + 112, 21, '#ffffff');
    wrapText(ctx, mission.tagline, x + w / 2, y + 138, w - 40, 19, 14.5, '#cfeafb');
    label(ctx, 'par ' + formatTime(mission.par) + '  ·  fuel ' + mission.fuel + '%' + (mission.wind ? '  ·  wind' : '  ·  calm'),
      x + w / 2, y + h - 16, 13, '#ffe1a0');
    if (best[i]) label(ctx, 'best ' + best[i], x + w / 2, y - 12, 13, '#6ee7a0');
  });
  panel(ctx, W / 2 - 300, 462, 600, 52, 0.72);
  const pulse = 0.72 + Math.sin(time * 3.2) * 0.28;
  ctx.globalAlpha = pulse;
  label(ctx, 'Press ENTER or click to take off', W / 2, 496, 27, '#ffd968');
  ctx.globalAlpha = 1;
  label(ctx, '← → or 1/2/3 choose mission      H help      M mute', W / 2, 532, 16, '#dff2fd', 'center', 600);
  drawControlsCard(ctx, 566);
}
function drawControlsCard(ctx, y) {
  panel(ctx, W / 2 - 430, y, 860, 118, 0.60);
  const rows = [
    ['↑ / W · ↓ / S', 'climb / descend'], ['← → / A D', 'bank & turn'], ['Shift / R', 'more throttle'],
    ['Ctrl / F', 'less throttle'], ['Mouse', 'steer (optional)'], ['P · M · H', 'pause · mute · help'],
  ];
  rows.forEach(([key, what], i) => {
    const x = W / 2 - 400 + (i % 3) * 288, yy = y + 40 + Math.floor(i / 3) * 44;
    label(ctx, key, x, yy, 16, '#ffd968', 'left');
    label(ctx, what, x, yy + 21, 13.5, '#cfeafb', 'left', 600);
  });
}
function wrapText(ctx, text, cx, y, maxWidth, lineHeight, size, colour) {
  ctx.font = `600 ${size}px ${FONT}`; ctx.textAlign = 'center'; ctx.fillStyle = colour;
  const words = text.split(' '); let line = '', yy = y;
  for (const word of words) {
    if (ctx.measureText(line + ' ' + word).width > maxWidth && line) { ctx.fillText(line, cx, yy); yy += lineHeight; line = word; }
    else line = line ? line + ' ' + word : word;
  }
  if (line) ctx.fillText(line, cx, yy);
}

export function drawHelp(ctx) {
  dim(ctx, 0.55);
  panel(ctx, W / 2 - 400, 92, 800, 536, 0.88);
  label(ctx, 'HOW TO FLY', W / 2, 150, 36, '#ffd968');
  const lines = [
    'Take off already airborne, south of the island, heading north.',
    'Fly through the gold ring, then the next — the compass bug, minimap',
    'and edge arrow always point at your target. Dead-centre rings pay more.',
    '',
    'Throttle (Shift / Ctrl) trades fuel for speed. Climbing bleeds speed;',
    'below about 58 kt you stall — nose down and add power to recover.',
    'Bank with ← → to turn; steep banks sink. Watch fuel and hull gauges.',
    '',
    'After the last ring, line up on runway 36 (the lit strip by the tower),',
    'come in slow and flat, wings level, and touch down gently. A hard or',
    'crooked arrival bounces and bends the airframe; a fast one ends the sortie.',
    '',
    'Score: rings, centre accuracy, soft centred landing, fuel and hull',
    'remaining, and beating par time. Three sorties, dawn to sunset.',
  ];
  lines.forEach((line, i) => label(ctx, line, W / 2, 196 + i * 27, 17.5, '#eaf7ff', 'center', 600));
  label(ctx, 'Press H or ENTER to return', W / 2, 596, 18, '#ffd968');
}

export function drawPause(ctx) {
  dim(ctx, 0.5);
  label(ctx, 'PAUSED', W / 2, H / 2 - 30, 56, '#ffffff');
  label(ctx, 'P or ENTER to resume · R restart sortie · Q quit to title', W / 2, H / 2 + 22, 19, '#dff2fd', 'center', 600);
}

export function drawResults(ctx, s, best) {
  dim(ctx, 0.46);
  const landed = s.landed;
  label(ctx, landed ? 'SORTIE COMPLETE' : 'SORTIE LOST', W / 2, 128, 54, landed ? '#6ee7a0' : '#ff7a6b');
  label(ctx, landed
    ? s.landingGrade + ' — runway 36, ' + s.ringsHit + '/' + s.mission.rings.length + ' rings, ' + formatTime(s.time)
    : 'The Aurelia rescue boat is already on its way. ' + s.ringsHit + '/' + s.mission.rings.length + ' rings before the end.',
    W / 2, 168, 19, '#dff2fd', 'center', 600);
  panel(ctx, W / 2 - 300, 200, 600, 300, 0.82);
  const rows = landed ? [
    ['Rings threaded', s.ringsHit + ' / ' + s.mission.rings.length + (s.perfectRings ? '  (' + s.perfectRings + ' perfect)' : '')],
    ['Landing', s.landingGrade + '  ·  centre +' + s.breakdown.centreBonus + '  ·  soft +' + s.breakdown.softBonus],
    ['All-rings bonus', '+' + s.breakdown.ringBonus],
    ['Fuel remaining', Math.round(s.fuel) + '%  (+' + s.breakdown.fuelBonus + ')'],
    ['Hull remaining', Math.round(s.hull) + '%  (+' + s.breakdown.hullBonus + ')'],
    ['Time vs par', formatTime(s.time) + ' / ' + formatTime(s.mission.par) + '  (+' + s.breakdown.timeBonus + ')'],
  ] : [
    ['Rings threaded', s.ringsHit + ' / ' + s.mission.rings.length],
    ['Time aloft', formatTime(s.time)],
    ['Fuel remaining', Math.round(s.fuel) + '%'],
    ['Hull', Math.round(s.hull) + '%'],
    ['Tip', s.fuel <= 0 ? 'Ease the throttle back on long legs.' : 'Slow, flat and wings-level for touchdown.'],
  ];
  rows.forEach(([k, v], i) => {
    label(ctx, k, W / 2 - 262, 248 + i * 38, 17, '#8fc7e8', 'left', 600);
    label(ctx, v, W / 2 + 262, 248 + i * 38, 17, '#ffffff', 'right');
  });
  label(ctx, 'SCORE  ' + s.score, W / 2, 478, 34, '#ffd968');
  if (best) label(ctx, 'mission best  ' + best, W / 2, 510, 15, '#6ee7a0');
  label(ctx, 'ENTER fly again · ← → next mission · Q title', W / 2, 566, 19, '#ffffff', 'center', 600);
}
