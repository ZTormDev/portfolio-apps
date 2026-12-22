// The house driver: the widest path inside the road and a slide in every hairpin, with the same car and the same pedals as you.
import { type Road, STEP } from "@/world/world";
import { type Car, type Input, reach } from "./car";

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** The style of the driver, found by trying hundreds of them down the pass (`deriva-house.ts`): seconds it looks ahead for the bend, slide that ends the handbrake, how much too fast it may pull it; angle it wants, more of it when the car runs wide or comes in fast, and the most; how hard it chases that angle, how much it calms the swing and how much it minds the path; throttle, less of it when too fast or running wide, and the least; when it brakes sideways, and the grip it counts on. */
export const STYLE = { see: 0.403, pull: 0.375, late: 2.145, angle: 0.733, wider: 0.992, faster: 0.012, most: 0.824, chase: 1.411, calm: 0.333, path: 2.365, gas: 1.268, ease: 0.155, tuck: 0.637, least: 0.418, brake: 0.64, grip: 11.773 };
/** Position across the road and speed for every point, braking in time for what comes next. */
export type Plan = { v: Float32Array; line: Float32Array };
export function plan(r: Road, grip = 1): Plan {
  const n = r.n, at = (j: number) => [r.x[j] - r.tz[j] * line[j], r.z[j] + r.tx[j] * line[j]];
  // Hairpins are taken from the outside, close to the inside past the middle, and out again. In between it goes from one side to the other.
  const marks: [number, number][] = [[0, 0]]; for (let i = 0; i < n; i++) { if (Math.abs(r.k[i]) < 1 / 48) continue; const way = Math.sign(r.k[i]), from = i; let turn = 0; while (i < n && r.k[i] * way > 1 / 60) turn += Math.abs(r.k[i++]) * STEP; if (turn > 1.2) marks.push([from - 7, -way * 2.2], [Math.round(from + (i - from) * 0.56), way * 2.3], [i + 4, -way * 2]); } marks.push([n, 0]);
  let line: Float32Array = new Float32Array(n); for (let m = 1; m < marks.length; m++) { const [a, u] = marks[m - 1], [b, v] = marks[m]; for (let i = Math.max(0, a); i < b && i < n; i++) { const t = (i - a) / (b - a); line[i] = u + (v - u) * t * t * (3 - 2 * t); } }
  for (let k = 0; k < 24; k++) line = line.map((v, i) => { const l = r.w[i] - 2; return clamp((line[Math.max(0, i - 1)] + 2 * v + line[Math.min(n - 1, i + 1)]) / 4, -l, l); });
  // What the tyres hold in a slide decides the speed of each bend of that path.
  const v = new Float32Array(n), way = (i: number) => { const [ax, az] = at(i - 1), [bx, bz] = at(i + 1); return Math.atan2(bx - ax, bz - az); }, W = 4;
  for (let i = 0; i < n; i++) { const a = Math.max(1, i - W), b = Math.min(n - 2, i + W), k = Math.abs(wrap(way(b) - way(a))) / ((b - a) * STEP); let u = 40; for (let m = 0; m < 8; m++) u = (u + Math.sqrt((STYLE.grip * grip * reach(u)) / Math.max(1e-3, k))) / 2; v[i] = Math.min(60, u); }
  for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * 8.2 * grip * STEP));
  return { v, line };
}
/** Metres per second over what the road ahead allows; below zero there is room to accelerate. */
export function excess(c: Car, p: Plan) {
  let safe = 99; for (let m = 0; m < 5; m++) safe = Math.min(safe, p.v[Math.min(c.road.n - 1, Math.round((c.at.s + c.speed * 0.18 * m) / STEP))]); return c.speed - safe;
}
/** Pedals for a screen, where there is no throttle to press: it goes as fast as the road allows. The brake button still works. */
export function pedals(c: Car, p: Plan, k: Input): Input {
  const over = excess(c, p), sideways = Math.abs(c.slip) > 0.24; return { ...k, gas: k.brake ? 0 : clamp(1 - over * 0.3, sideways ? 0.35 : 0, 1), brake: Math.max(k.brake, clamp((over - (sideways ? 5 : 1)) * 0.4, 0, 1)) };
}
/** Seconds that a car has been stopped or looking uphill, to put it back on the road when it cannot get out by itself. */
export function lost(c: Car, was: number, dt: number) { const r = c.road, i = c.at.i; return c.speed < 1.5 || c.F[0] * r.tx[i] + c.F[2] * r.tz[i] < -0.1 ? was + dt : 0; }
/** With another car on the road it leaves room for it, and it neither runs away nor stays behind: a race is more fun in company. With `left` metres to go it stops waiting, and the best one wins. */
export function drive(c: Car, p: Plan, other?: Car, left = 1e9): Input {
  const r = c.road, n = r.n - 1, u = Math.max(4, c.speed), at = (m: number) => clamp(Math.round((c.at.s + m) / STEP), 0, n), j = at(5 + u * 0.55);
  let goal = p.line[j], hurry = 1, near = false;
  if (other) {
    const ds = other.at.s - c.at.s, d = other.at.d, lim = r.w[j] - 1.6; hurry = left < 560 ? clamp(0.9 + ds * 0.002, 0.8, 0.98) : ds < 0 ? clamp(1 + (ds + 4) * 0.0085, 0.45, 1) : clamp(1 + ds * 0.002, 1, 1.05);
    if (ds > -4.5 && ds < 6 + u * 0.6 && Math.abs(d - goal) < 2.5) goal = clamp(d + (d > (Math.abs(d) < 0.8 ? c.at.d : 0) ? -2.6 : 2.6), -lim, lim);
    near = ds > 0 && ds < 5 + Math.max(0, c.speed - other.speed) * 0.6 && Math.abs(d - c.at.d) < 1.9;
  }
  // Where the next bit of its path is, seen from where it is going, and the turn that takes it there.
  const course = c.speed > 1.5 ? Math.atan2(c.v[0], c.v[2]) : Math.atan2(c.F[0], c.F[2]), dx = r.x[j] - r.tz[j] * goal - c.p[0], dz = r.z[j] + r.tx[j] * goal - c.p[2], off = wrap(course - c.way * 0.12 - Math.atan2(dx, dz)), need = ((2 * Math.sin(off)) / Math.max(4, Math.hypot(dx, dz))) * u * u;
  const K = STYLE, k = r.k[at(u * K.see)], here = r.k[at(u * 0.25)], way = Math.sign(k), tight = Math.abs(k) > 1 / 46, side = Math.abs(c.slip), inside = -Math.sign(c.slip), pace = p.v[at(u * 0.25)], block = near ? other!.speed - 1.5 : 99, fast = c.speed - Math.min(pace * hurry, block);
  // The handbrake throws the rear out a moment before the bend.
  if (tight && -c.slip * way < K.pull && c.speed > 11 && fast < K.late && Math.abs(here) < 1 / 30 && need * way > -3) return { steer: way, gas: 0.6, brake: 0, hand: 1 };
  if (side > 0.14) {
    // Sideways: the arrow looks after the angle, and the throttle after the path. It waits for others on the straights, never in the middle of a slide.
    const bend = Math.abs(here) > 1 / 60 && Math.sign(here) === inside, wide = off * inside, hot = Math.max(0, c.speed - Math.min(pace, block)), want = bend || (tight && inside === way) ? clamp(K.angle + wide * K.wider + hot * K.faster, 0.3, K.most) : 0.02, steer = clamp((want - side) * K.chase - c.swing * inside * K.calm + wide * K.path - Math.max(0, side - 0.8) * 5, -1, 1) * inside;
    return { steer, gas: clamp(K.gas - hot * K.ease - Math.max(0, wide) * K.tuck, K.least, 1), brake: clamp((hot - K.brake) * 0.2, 0, 0.6), hand: 0 };
  }
  return { steer: clamp(need / (15.2 * c.grip * reach(u)), -1, 1), gas: fast > 0.5 ? 0 : 1 - clamp((1 - hurry) * 1.9, 0, 0.55), brake: clamp((fast - 0.5) * 0.4, 0, 1), hand: 0 };
}
