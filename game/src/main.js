// Aurelia Skies — Ring Runner. Game loop, screens and screenshot presets.
import { MISSIONS } from './config.js';
import { buildScenery } from './world.js';
import { newSortie, stepFlight } from './flight.js';
import { drawWorld, Particles } from './render.js';
import { drawHud, drawTitle, drawHelp, drawPause, drawResults } from './hud.js';
import { FlightInput } from './input.js';
import { FlightAudio } from './audio.js';

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');
const input = new FlightInput(canvas);
const audio = new FlightAudio();
const scenery = buildScenery(7);
const particles = new Particles();

let screen = 'title';           // title | help | playing | paused | results
let selected = 0;
let sortie = newSortie(MISSIONS[0]);
let best = loadBest();
let warnTimer = 0;

function loadBest() {
  try { return JSON.parse(localStorage.getItem('aurelia-best') || '[0,0,0]'); } catch { return [0, 0, 0]; }
}
function saveBest() {
  try { localStorage.setItem('aurelia-best', JSON.stringify(best)); } catch { /* private mode */ }
}
function startSortie(index) {
  selected = index;
  sortie = newSortie(MISSIONS[index]);
  particles.items.length = 0;
  screen = 'playing';
  audio.ensure();
}
function finishSortie() {
  screen = 'results';
  if (sortie.score > (best[selected] || 0)) { best[selected] = sortie.score; saveBest(); }
  if (sortie.landed) { audio.fanfare(); burstAtPlane('#ffd968', 60); }
  else { audio.thud(); burstAtPlane('#ff8a5e', 70); burstAtPlane('#5a6068', 40); }
}
function burstAtPlane(colour, count) { particles.burst(sortie.x, sortie.y, sortie.z, colour, count); }

// Screenshot presets (?shot=cover|title|canyon|results): real game states, frozen
// for the camera so makers can retake the dossier shots deterministically.
const shot = new URLSearchParams(location.search).get('shot');
if (shot) setupShot(shot);
function setupShot(name) {
  if (name === 'title') { sortie = newSortie(MISSIONS[0]); screen = 'title'; return; }
  if (name === 'canyon') {
    selected = 1; sortie = newSortie(MISSIONS[1]);
    Object.assign(sortie, { x: -740, y: 206, z: -1060, heading: -0.92, pitch: 0.03, roll: -0.52,
      speed: 74, throttle: 0.78, fuel: 64, hull: 92, ringIndex: 1, ringsHit: 1, score: 1840, time: 47 });
    screen = 'playing'; return;
  }
  if (name === 'results') {
    selected = 2; sortie = newSortie(MISSIONS[2]);
    Object.assign(sortie, { x: 10, y: 64, z: 600, heading: 0.02, pitch: -0.05, roll: 0.06,
      speed: 52, throttle: 0.3, fuel: 21, hull: 96, ringIndex: 7, ringsHit: 7, perfectRings: 3,
      score: 9860, time: 168, landed: true, mode: 'landed', landingGrade: 'GREASED IT',
      breakdown: { centreBonus: 264, softBonus: 352, ringBonus: 800, fuelBonus: 126, hullBonus: 384, timeBonus: 85 } });
    screen = 'results'; return;
  }
  // cover: dawn, banked toward the second gold ring over the coast.
  selected = 0; sortie = newSortie(MISSIONS[0]);
  Object.assign(sortie, { x: 150, y: 252, z: -1140, heading: 0.80, pitch: 0.04, roll: 0.46,
    speed: 76, throttle: 0.8, fuel: 88, hull: 100, ringIndex: 1, ringsHit: 1, perfectRings: 1,
    score: 2150, time: 38, message: 'PERFECT RING  +1080', messageUntil: 9999 });
  screen = 'playing';
}

let last = performance.now(), clock = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  clock += dt;
  if (!shot) update(dt);
  draw();
  input.endFrame();
}
requestAnimationFrame(frame);

function update(dt) {
  if (input.wasPressed('m')) { audio.ensure(); audio.toggleMute(); }
  if (screen === 'title') {
    // Slow scenic drift behind the menu.
    sortie.heading += dt * 0.03; sortie.roll = Math.sin(clock * 0.4) * 0.22;
    sortie.x += Math.sin(sortie.heading) * 26 * dt;
    sortie.z += -Math.cos(sortie.heading) * 26 * dt;
    if (input.wasPressed('arrowleft', 'a')) selected = (selected + MISSIONS.length - 1) % MISSIONS.length;
    if (input.wasPressed('arrowright', 'd')) selected = (selected + 1) % MISSIONS.length;
    for (let i = 0; i < 3; i++) if (input.wasPressed(String(i + 1))) selected = i;
    if (input.wasPressed('h')) screen = 'help';
    else if (input.wasPressed('enter', ' ')) startSortie(selected);
    else if (input.wasPressed('click') && input.clickAt) {
      const { x, y } = input.clickAt;
      const card = Math.floor((x * 1280 - (1280 / 2 - 510)) / 348);
      if (y * 720 > 232 && y * 720 < 428 && card >= 0 && card < 3) startSortie(card);
      else startSortie(selected);
    }
    if (sortie.mission !== MISSIONS[selected]) {
      const keep = { x: sortie.x, y: sortie.y, z: sortie.z, heading: sortie.heading };
      sortie = newSortie(MISSIONS[selected]); Object.assign(sortie, keep);
    }
    return;
  }
  if (screen === 'help') {
    if (input.wasPressed('h', 'enter', 'escape', 'click')) screen = 'title';
    return;
  }
  if (screen === 'paused') {
    if (input.wasPressed('p', 'enter', 'escape')) screen = 'playing';
    else if (input.wasPressed('r')) startSortie(selected);
    else if (input.wasPressed('q')) { screen = 'title'; sortie = newSortie(MISSIONS[selected]); }
    return;
  }
  if (screen === 'results') {
    particles.update(dt);
    if (input.wasPressed('arrowright', 'd')) selected = (selected + 1) % MISSIONS.length;
    if (input.wasPressed('arrowleft', 'a')) selected = (selected + MISSIONS.length - 1) % MISSIONS.length;
    if (input.wasPressed('enter', ' ', 'click')) startSortie(selected);
    else if (input.wasPressed('q', 'escape')) { screen = 'title'; sortie = newSortie(MISSIONS[selected]); }
    return;
  }
  // playing
  if (input.wasPressed('p', 'escape')) { screen = 'paused'; audio.update(0, 0, false); return; }
  if (input.wasPressed('h')) { screen = 'paused'; return; }
  audio.ensure();
  const axes = input.axes(input.mouseDown);
  const events = [];
  const ringsBefore = sortie.ringIndex;
  stepFlight(sortie, axes, input.throttleDelta(), dt, events);
  for (const event of events) {
    if (event === 'ring' || event === 'perfect') {
      audio.ringChime(event === 'perfect');
      const ring = sortie.mission.rings[ringsBefore];
      if (ring) particles.burst(ring[0], ring[1], ring[2], event === 'perfect' ? '#ffd968' : '#7ee2ff', 46);
    }
    if (event === 'thud') { audio.thud(); burstAtPlane('#d8c9a8', 34); }
    if (event === 'landed' || event === 'crashed') finishSortie();
  }
  // Wingtip vapour in hard banks, exhaust shimmer at high throttle.
  if (Math.abs(sortie.roll) > 0.55 && Math.random() < 0.75) {
    const side = Math.sign(sortie.roll);
    particles.spawn(sortie.x + Math.cos(sortie.heading) * 17 * side, sortie.y - 1,
      sortie.z + Math.sin(sortie.heading) * 17 * side, 0, -1.5, 0, 0.8, 2.2, 'rgba(255,255,255,0.9)');
  }
  if (sortie.throttle > 0.82 && Math.random() < 0.5) {
    particles.spawn(sortie.x - Math.sin(sortie.heading) * 8, sortie.y - 1.6,
      sortie.z + Math.cos(sortie.heading) * 8, 0, 1, 0, 0.5, 1.8, 'rgba(200,215,228,0.8)');
  }
  particles.update(dt);
  warnTimer -= dt;
  if (sortie.warning && warnTimer <= 0) { audio.warning(); warnTimer = 1.15; }
  audio.update(sortie.throttle, sortie.speed, screen === 'playing');
}

function draw() {
  drawWorld(ctx, sortie, scenery, clock, particles);
  if (screen === 'title') drawTitle(ctx, selected, clock, best);
  else if (screen === 'help') drawHelp(ctx);
  else if (screen === 'paused') { drawHud(ctx, sortie, clock, audio.muted, input.mouseDown); drawPause(ctx); }
  else if (screen === 'results') drawResults(ctx, sortie, best[selected]);
  else drawHud(ctx, sortie, clock, audio.muted, input.mouseDown);
}

// Exposed for local play-testing in the console; not used by the game itself.
window.aurelia = { get screen() { return screen; }, get sortie() { return sortie; }, startSortie };
