// Rules of a descent: clock, points for sliding, curves passed and the recording of the car. No drawing here.
import type { Road } from "@/world/world";
import { Car, type Input } from "./car";
import type { Stage } from "./stages";

export type Bend = { from: number; to: number; n: number; side: 1 | -1 };
export type Note = { kind: "bank"; points: number; seconds: number; angle: number } | { kind: "curve"; n: number; points: number; angle: number } | { kind: "hit"; force: number; points: number };
/** Numbers kept for each moment: time, position, orientation, steering, speed, pedals and slide of the rear wheels. */
export const COLS = 14, RATE = 20;
/** Seconds without sliding before the points are kept, and the highest multiplier. */
export const CALM = 1.7, MOST = 5;
export type Tape = number[];
/** `duel` is how many seconds ahead of the rival you arrived; negative if it was first. */
export type Result = { duel?: number; time: number; points: number; hits: number; angle: number; longest: number; top: number; curves: { n: number; points: number; angle: number }[] };

export class Race {
  car: Car; time = 0; points = 0; hits = 0; over = false; notes: Note[] = [];
  combo = { points: 0, seconds: 0, angle: 0, calm: 0, times: 1, close: false, side: 0, turns: 0 };
  private knock = -9; tape: Tape = []; private next = 0; private inside: { n: number; to: number; points: number; angle: number } | null = null;
  best = { angle: 0, longest: 0, top: 0 }; curves: Result["curves"] = [];
  constructor(road: Road, public stage: Stage, private bends: Bend[], grip: number) { this.car = new Car(road, grip); this.car.place(stage.from, 0); }

  step(dt: number, k: Input) {
    const { car: c, combo } = this; c.step(dt, k);
    if (this.over) return;
    this.time += dt; this.best.top = Math.max(this.best.top, c.speed);
    if (this.time >= this.next) { this.record(); this.next += 1 / RATE; }
    const size = Math.abs(c.slip), i = c.at.i;
    // Scraping the rail is part of the style. A real blow ends the slide, but what it earned is kept: the price of a crash is time.
    if (c.hit > 5) {
      const points = this.bank(true); if (this.time - this.knock > 0.8) { this.hits++; this.notes.push({ kind: "hit", force: c.hit, points }); }
      this.knock = this.time;
    }
    if (size > 0.21 && c.speed > 6.5 && c.fwd > 0) {
      combo.close = c.room < 0.75;
      const gain = c.speed * Math.min(0.95, size) * dt * 12.5 * (combo.close ? 1.5 : 1); combo.points += gain; combo.seconds += dt; combo.calm = 0; combo.angle = Math.max(combo.angle, size);
      // Longer slides multiply more, and so does throwing the car from one side to the other without letting it settle.
      const side = Math.sign(c.slip); if (size > 0.35 && side !== combo.side) { if (combo.side) combo.turns++; combo.side = side; } combo.times = Math.min(MOST, 1 + (Math.floor(combo.seconds / 1.6) + combo.turns) * 0.5);
      if (this.inside) { this.inside.points += gain * combo.times; this.inside.angle = Math.max(this.inside.angle, size); }
    } else if (combo.points) { combo.close = false; combo.calm += dt; if (combo.calm > CALM) this.bank(); }
    if (!this.inside) { const b = this.bends.find((q) => i >= q.from && i < q.to); if (b) this.inside = { n: b.n, to: b.to, points: 0, angle: 0 }; }
    else if (i >= this.inside.to + 3) { const { n, points, angle } = this.inside, r = { n, points: Math.round(points), angle }; this.curves.push(r); this.notes.push({ kind: "curve", ...r }); this.inside = null; }
    if (c.at.s >= this.stage.to) { this.bank(); this.record(); this.over = true; }
  }
  private bank(quiet = false) {
    const { combo, best } = this, total = Math.round(combo.points * combo.times); if (total < 40) { this.drop(); return 0; }
    best.angle = Math.max(best.angle, combo.angle); best.longest = Math.max(best.longest, combo.seconds); this.points += total;
    if (!quiet) this.notes.push({ kind: "bank", points: total, seconds: combo.seconds, angle: combo.angle }); this.drop(); return total;
  }
  private drop() { Object.assign(this.combo, { points: 0, seconds: 0, angle: 0, calm: 0, times: 1, close: false, side: 0, turns: 0 }); }
  /** Puts the car back on the road, looking downhill. */
  rescue() { this.bank(); this.car.place(Math.max(this.stage.from, this.car.at.s - 4), 0, 3); }
  private record() { const c = this.car; this.tape.push(this.time, ...c.p, ...c.q, c.steer, c.fwd, c.at.s, (c.brake > 0.1 ? 1 : 0) + (c.reverse ? 2 : 0), (c.wheels[2].slide + c.wheels[3].slide) / 2, c.rpm); }
  result(): Result { return { time: this.time, points: Math.round(this.points), hits: this.hits, angle: this.best.angle, longest: this.best.longest, top: this.best.top, curves: this.curves }; }
}

/** Reads a recording at any moment. */
export function playAt(t: Tape, time: number) {
  const n = t.length / COLS; let a = 0, b = n - 1;
  while (b - a > 1) { const m = (a + b) >> 1; if (t[m * COLS] <= time) a = m; else b = m; }
  const A = a * COLS, B = Math.min(n - 1, a + 1) * COLS, Z = Math.max(0, a - 1) * COLS, C = Math.min(n - 1, a + 2) * COLS, k = Math.max(0, Math.min(1, (time - t[A]) / Math.max(1e-6, t[B] - t[A]))), mix = (c: number) => t[A + c] + (t[B + c] - t[A + c]) * k;
  const jump = Math.hypot(t[B + 1] - t[A + 1], t[B + 3] - t[A + 3]) > 5;
  // Positions follow a curve through the neighbours, so that the replay does not look jointed.
  const p = [1, 2, 3].map((c) => { if (jump) return t[A + c]; const [w, x, y, z] = [t[Z + c], t[A + c], t[B + c], t[C + c]]; return x + 0.5 * k * (y - w + k * (2 * w - 5 * x + 4 * y - z + k * (3 * (x - y) + z - w))); }) as [number, number, number];
  const flip = [4, 5, 6, 7].reduce((s, c) => s + t[A + c] * t[B + c], 0) < 0 ? -1 : 1, q = [4, 5, 6, 7].map((c) => t[A + c] * (1 - k) + t[B + c] * k * flip), l = Math.hypot(...q);
  return { p, q: q.map((v) => v / l) as [number, number, number, number], steer: mix(8), fwd: mix(9), s: mix(10), brake: t[A + 11] & 1, reverse: (t[A + 11] & 2) > 0, slide: mix(12), rpm: mix(13), end: t[(n - 1) * COLS] };
}
/** When a recording passed a point of the road. */
export function timeAt(t: Tape, s: number) {
  let a = 0, b = t.length / COLS - 1; if (s >= t[b * COLS + 10]) return t[b * COLS];
  while (b - a > 1) { const m = (a + b) >> 1; if (t[m * COLS + 10] <= s) a = m; else b = m; }
  const A = a * COLS, B = b * COLS; return t[A] + (t[B] - t[A]) * Math.max(0, Math.min(1, (s - t[A + 10]) / Math.max(0.01, t[B + 10] - t[A + 10])));
}
/** Recordings shrink to half the rate and three decimals before they are saved. */
export const pack = (t: Tape) => { const out: number[] = []; for (let i = 0; i < t.length / COLS; i += 2) for (let c = 0; c < COLS; c++) out.push(Math.round(t[i * COLS + c] * (c > 3 && c < 9 ? 1000 : c === 13 ? 1 : 100)) / (c > 3 && c < 9 ? 1000 : c === 13 ? 1 : 100)); return out; };
