// Keyboard + mouse + touch flight controls. Exposes axes and one-shot key events.
export class FlightInput {
  constructor(canvas) {
    this.keys = new Set(); this.pressed = new Set();
    this.mouse = { x: 0, y: 0, active: false };
    this.touch = { x: 0, y: 0, active: false, throttleUp: false, throttleDown: false };
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (!this.keys.has(k)) this.pressed.add(k);
      this.keys.add(k);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('pointermove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      this.mouse.y = ((e.clientY - r.top) / r.height) * 2 - 1;
      if (e.pointerType === 'mouse') this.mouse.active = true;
      if (e.pointerType === 'touch' && this.touch.active) { this.touch.x = this.mouse.x; this.touch.y = this.mouse.y; }
    });
    canvas.addEventListener('pointerdown', (e) => {
      this.pressed.add('click'); this.mouseDown = true;
      const r = canvas.getBoundingClientRect();
      const nx = (e.clientX - r.left) / r.width, ny = (e.clientY - r.top) / r.height;
      this.clickAt = { x: nx, y: ny };
      if (e.pointerType === 'touch') {
        this.touch.active = true; this.touch.x = nx * 2 - 1; this.touch.y = ny * 2 - 1;
        this.touch.throttleUp = nx > 0.86 && ny < 0.5;
        this.touch.throttleDown = nx > 0.86 && ny >= 0.5;
      }
    });
    const endTouch = () => { this.touch.active = false; this.touch.throttleUp = this.touch.throttleDown = false; this.mouseDown = false; };
    canvas.addEventListener('pointerup', endTouch);
    canvas.addEventListener('pointercancel', endTouch);
    canvas.addEventListener('mouseleave', () => { this.mouse.active = false; });
  }
  down(...names) { return names.some((n) => this.keys.has(n)); }
  wasPressed(...names) { return names.some((n) => this.pressed.has(n)); }
  endFrame() { this.pressed.clear(); this.clickAt = null; }
  // Pitch axis: +1 nose up. Roll axis: +1 bank right. Mouse steers gently toward the pointer.
  axes(useMouse) {
    let pitch = 0, roll = 0;
    if (this.down('arrowup', 'w')) pitch += 1;
    if (this.down('arrowdown', 's')) pitch -= 1;
    if (this.down('arrowright', 'd')) roll += 1;
    if (this.down('arrowleft', 'a')) roll -= 1;
    if (pitch === 0 && roll === 0 && useMouse && this.mouse.active) {
      const dead = 0.08;
      if (Math.abs(this.mouse.x) > dead) roll = Math.max(-1, Math.min(1, this.mouse.x * 1.15));
      if (Math.abs(this.mouse.y) > dead) pitch = Math.max(-1, Math.min(1, -this.mouse.y * 1.05));
    }
    if (this.touch.active) { roll = this.touch.x; pitch = -this.touch.y; }
    return { pitch, roll };
  }
  throttleDelta() {
    let d = 0;
    if (this.down('shift', 'r', '=')) d += 1;
    if (this.down('control', 'f', '-')) d -= 1;
    if (this.touch.throttleUp) d += 1;
    if (this.touch.throttleDown) d -= 1;
    return d;
  }
}
