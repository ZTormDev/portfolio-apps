/** A value that follows another without jumps. */
export class Smoothed {
  constructor(public value: number, private rate: number) {}
  to(v: number, dt: number) { this.value += (v - this.value) * (1 - Math.exp(-dt * this.rate)); return this.value; }
}
/** A weight on a spring: it goes a little past its mark and comes back. `stiff` is how quick it is (radians per second), `damp` how soon it settles (1: without going past). */
export class Spring {
  speed = 0;
  constructor(public value: number, private stiff: number, private damp = 0.5) {}
  to(v: number, dt: number) { for (let left = dt; left > 1e-6; left -= 1 / 120) { const h = Math.min(left, 1 / 120); this.speed += (this.stiff * this.stiff * (v - this.value) - 2 * this.damp * this.stiff * this.speed) * h; this.value += this.speed * h; } return this.value; }
  set(v: number) { this.value = v; this.speed = 0; }
}
