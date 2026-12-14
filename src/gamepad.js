// Controller support (Xbox / PlayStation / most USB pads, standard mapping).
// Walk: left stick move, right stick look, A use station, X throw away, Start pause.
// At a station: stick moves a cursor, A (or RT) is the mouse button, LB/RB pick a tool, Y uses it, B steps back.
// Menus: D-pad / stick to move, A to press.
const DEAD = 0.18;
const dz = (v) => (Math.abs(v) < DEAD ? 0 : (v - Math.sign(v) * DEAD) / (1 - DEAD));

export const BTN = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };

export class Pad {
  constructor() {
    this.prev = [];
    this.now = [];
    this.move = { x: 0, y: 0 };
    this.look = { x: 0, y: 0 };
    this.active = false;
    this.connected = false;
    this.lastUse = 0;
    addEventListener('gamepadconnected', () => (this.connected = true));
    addEventListener('gamepaddisconnected', () => {
      this.connected = false;
      this.active = false;
    });
    addEventListener('mousemove', () => (this.active = false));
    addEventListener('keydown', () => (this.active = false));
  }

  poll() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = [...pads].find((p) => p && p.connected);
    this.prev = this.now;
    if (!gp) {
      this.now = [];
      this.move = { x: 0, y: 0 };
      this.look = { x: 0, y: 0 };
      return;
    }
    this.now = gp.buttons.map((b) => b.pressed || b.value > 0.5);
    this.move = { x: dz(gp.axes[0] || 0), y: dz(gp.axes[1] || 0) };
    this.look = { x: dz(gp.axes[2] || 0), y: dz(gp.axes[3] || 0) };
    if (this.now.some(Boolean) || this.move.x || this.move.y || this.look.x || this.look.y) {
      this.active = true;
      this.lastUse = performance.now();
    }
  }

  down(b) { return !!this.now[b]; }
  pressed(b) { return !!this.now[b] && !this.prev[b]; }
  released(b) { return !this.now[b] && !!this.prev[b]; }
}
