// The car: a body with weight on four tyres that grip, slide, spin or lock, with an engine and a gearbox. It only moves because of the forces on the ground.
// The hands of the driver ask the front tyres for a push to one side and the steering finds the angle that gives it: that is why the wheels turn into the slide by themselves.
import { lerpAt, locate, type Place, type Road, STEP, surface } from "@/world/world";

export type V3 = [number, number, number];
/** `shift` asks for a gear: 1 up, -1 down. */
export type Input = { steer: number; gas: number; brake: number; hand: number; shift?: number };
export type Wheel = { spin: number; turn: number; squash: number; load: number; slide: number; x: number; y: number; z: number; off: boolean };
export const DIM = { front: 1.2, rear: 1.2, track: 0.71, radius: 0.31, high: 0.5, nose: 2.04, side: 0.87 };
/** Steps per second of the simulation, and forces worked out in each one. */
export const RATE = 120;
const FINE = 4;

/** Kilos, resistance to turning, and height of the centre of mass over the ground. */
const MASS = 1200, TURN = 1750, TALL = 0.32, BASE = DIM.front + DIM.rear, G = 9.81;
/** Radians: how far the front wheels turn, and the widest slide that the hands look for. */
const LOCK = 1.02, WIDE = 0.84;
/** Tyres: grip, what is left of it when they slide, and the slip where they hold the most. */
const FRONT = { mu: 1.76, c: 1.22, side: 0.13, along: 1 }, REAR = { mu: 1.47, c: 1.3, side: 0.15, along: 0.1 };
const GEARS = [3.4, 2.1, 1.52, 1.17, 0.94], FINAL = 4.3, REDLINE = 7600, IDLE = 1000;
/** Newton metres every 1000 turns per minute. */
const TORQUE = [90, 160, 215, 262, 292, 304, 300, 272, 190];

type Tyre = typeof FRONT;
/** Share of the grip that a tyre gives for a slip; 1 is the slip where it holds the most. */
const bite = (t: Tyre, slip: number) => Math.sin(t.c * Math.atan(Math.tan(Math.PI / (2 * t.c)) * slip));
/** The slip that gives a share of the grip. */
const slipFor = (t: Tyre, share: number) => Math.tan(Math.asin(Math.min(1, share)) / t.c) / Math.tan(Math.PI / (2 * t.c));
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const ease = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Share of the front grip that a full turn of the wheel asks for at a speed. */
export const reach = (u: number) => 0.99 - 0.25 * ease(17, 40, u);

export class Car {
  p: V3 = [0, 0, 0]; v: V3 = [0, 0, 0];
  /** Orientation as a quaternion (x, y, z, w); the car looks along its own +z, with +x to the left. */
  q: [number, number, number, number] = [0, 0, 0, 1];
  wheels: Wheel[] = [0, 1, 2, 3].map(() => ({ spin: 0, turn: 0, squash: 0.062, load: 2900, slide: 0, x: 0, y: 0, z: 0, off: false }));
  /** Angle of the front wheels (positive to the right). In a slide they point to where the car is going. */
  steer = 0; gear = 1; rpm = IDLE; gas = 0; brake = 0; reverse = false;
  /** Seconds left of a gear change, of the cut at the red line, and of a gear chosen by hand. */
  shift = 0; cut = 0; manual = 0;
  /** Pressure of the turbo, from 0 to 1: it comes when the wheels spin and the engine sings. */
  boost = 0;
  at: Place = { i: 0, s: 0, d: 0 };
  /** Angle between where it looks and where it goes (positive: nose to the left), forward speed and speed. */
  slip = 0; fwd = 0; speed = 0;
  /** Metres left between the closest corner and the rail or the rock. */
  room = 9;
  /** Strongest hit since the last look, and where. */
  hit = 0; hitAt: V3 = [0, 0, 0]; scrape = 0; /** What the rails still forgive: 1 is a light touch, 0 is a car that uses them to turn. */ private mercy = 1; /** Seconds without power after a hard blow. */ private stun = 0;
  /** Which way the ground looks. */
  N: V3 = [0, 1, 0];
  F: V3 = [0, 0, 1]; U: V3 = [0, 1, 0]; R: V3 = [-1, 0, 0];
  /** Direction of the nose on the map, how fast it turns to the right, speed on the map and turns of the rear axle. */
  private face = 0; private w = 0; private vx = 0; private vz = 0; private axle = 0;
  /** Push forwards and to the right on the body, how fast the path turns to the right, and the pull of the front that balances the rear. */
  ax = 0; ay = 0; way = 0; private even = 0; private lateral = 0;
  private pitch = [0, 0]; private roll = [0, 0];

  constructor(public road: Road, public grip = 1) {}

  place(s: number, d = 0, speed = 0) {
    const r = this.road, i = Math.round(s / STEP), tx = r.tx[i], tz = r.tz[i];
    this.at = { i, s, d }; this.face = Math.atan2(tx, tz); this.vx = tx * speed; this.vz = tz * speed; this.axle = speed / DIM.radius;
    const x = lerpAt(r.x, s) - tz * d, z = lerpAt(r.z, s) + tx * d; this.p = [x, surface(r, this.at) + DIM.high, z];
    this.w = this.ax = this.ay = this.way = this.even = this.lateral = this.steer = this.shift = this.cut = this.manual = this.boost = this.hit = this.scrape = this.gas = this.brake = this.stun = 0; this.mercy = 1;
    this.pitch = [0, 0]; this.roll = [0, 0]; this.gear = speed > 26 ? 3 : speed > 11 ? 2 : 1; this.rpm = Math.max(IDLE, this.axle * GEARS[this.gear - 1] * FINAL * 9.549); this.reverse = false;
    for (const w of this.wheels) { w.spin = speed / DIM.radius; w.slide = 0; }
    this.stand(0); this.measure();
  }
  /** How fast the nose turns to the right beyond the turn of the path: the angle of a slide opens or closes at this rate. */
  get swing() { return this.w - this.way; }
  /** Turns the car around on the spot, for checks. */
  spin(a: number) { this.face = wrap(this.face - a); this.stand(0); this.measure(); }
  private measure() {
    const fx = Math.sin(this.face), fz = Math.cos(this.face); this.fwd = this.vx * fx + this.vz * fz; this.lateral = -this.vx * fz + this.vz * fx;
    this.speed = Math.hypot(this.vx, this.vz); this.slip = this.speed > 2.5 && this.fwd > 0 ? Math.atan2(this.lateral, this.fwd) : 0;
  }

  step(dt: number, k: Input) {
    const { p } = this; this.at = locate(this.road, p[0], p[2], this.at.i);
    // Pedals. Braking when stopped engages reverse.
    if (!this.reverse && this.fwd < 0.6 && this.speed < 1.5 && k.brake > 0.4 && k.gas < 0.1) this.reverse = true;
    else if (this.reverse && (k.gas > 0.1 || this.fwd > 1)) this.reverse = false;
    this.stun = Math.max(0, this.stun - dt); const gas = this.stun ? 0 : this.reverse ? k.brake * 0.55 : k.gas, foot = this.reverse ? k.gas : k.brake;
    this.gas += (gas - this.gas) * Math.min(1, dt * 11); this.brake += (foot - this.brake) * Math.min(1, dt * 13); if (this.brake < 0.02) this.brake = 0;
    this.scrape = Math.max(0, this.scrape - dt * 6);
    for (let i = 0; i < FINE; i++) this.push(dt / FINE, k);
    this.walls(dt); this.change(dt, k);

    // Weight: the body leans away from the turn, sits when it accelerates and dives when it brakes.
    const lean = (s: number[], to: number, f: number, z: number) => { s[1] += (f * f * (to - s[0]) - 2 * z * f * s[1]) * dt; s[0] += s[1] * dt; };
    lean(this.pitch, clamp(-this.ax * 0.0068, -0.06, 0.085), 10.5, 0.36); lean(this.roll, clamp(-this.ay * 0.0076, -0.12, 0.12), 8.6, 0.36);
    this.measure(); this.stand(dt); this.roll4(dt);
  }

  /** Forces of a moment and what they do to the body. */
  private push(dt: number, k: Input) {
    const { road: r, at } = this, dry = this.grip, fx = Math.sin(this.face), fz = Math.cos(this.face), w = this.w, u = this.vx * fx + this.vz * fz, s = -this.vx * fz + this.vz * fx, speed = Math.hypot(u, s);
    const verge = Math.abs(at.d) > lerpAt(r.w, at.s) + 0.15 ? 0.84 : 1, over = clamp((MASS * this.ax * TALL) / BASE, -0.3 * MASS * G, 0.3 * MASS * G), front = (MASS * G) / 2 - over, rear = (MASS * G) / 2 + over;

    // Hands. They ask for a share of what the front tyres can hold, less of it at speed, where nobody wants to cross the road with a touch of a key.
    const slip = speed > 2.5 && u > 0 ? Math.atan2(s, u) : 0, wide = Math.abs(slip), inside = -Math.sign(slip), going = ease(3.5, 8, u), slide = ease(0.1, 0.26, wide) * going, turn = (w - this.way) * inside, more = k.steer * inside;
    let ask = k.steer * reach(u);
    if (slide) {
      // In a slide the throttle holds the angle where it is, one arrow opens it up to its limit and the other closes it. When the throttle lifts, the rear catches the road and the car lines up.
      const widest = WIDE + 0.4 * k.hand, push = more > 0 ? more * clamp(2.4 * (widest - wide), -1, 1) : more, held = push + this.even * inside * (0.25 + 0.68 * this.gas) * (1 - k.hand) - (0.72 - 0.5 * k.hand) * turn;
      // They stop the turn by letting go, not by pushing outwards, unless the car is about to spin or the other arrow asks for it.
      ask += ((more < 0 ? held : Math.max(held, -0.05)) * inside - 2.4 * Math.max(0, wide - widest) * inside - ask) * slide;
    } else ask -= 0.16 * (w - this.way) * going;
    const share = clamp(ask, -1, 1), sf = s + DIM.front * w, roll = Math.atan2(sf, Math.max(0.5, u)), low = k.steer * 0.6;
    const want = u < 0 ? low : low + (roll + Math.sign(share) * Math.atan(FRONT.side * slipFor(FRONT, Math.abs(share))) - low) * going;
    this.steer += clamp(clamp(want, -LOCK, LOCK) - this.steer, -8 * dt, 8 * dt);

    // Front tyres.
    const cs = Math.cos(this.steer), sn = Math.sin(this.steer), uf = u * cs + sf * sn, lf = -u * sn + sf * cs, capF = FRONT.mu * dry * verge * front, stop = Math.min(this.brake * 0.7 * MASS * G * 1.2, capF * 0.94) * clamp(uf / 0.6, -1, 1), slipF = lf / Math.max(3, Math.abs(uf));
    const pullF = -Math.sign(slipF) * Math.sqrt(capF * capF - stop * stop) * bite(FRONT, Math.abs(slipF) / FRONT.side), Xf = -pullF * sn - stop * cs, Yf = pullF * cs - stop * sn;

    // Rear tyres, engine and brakes. The axle is locked: both wheels turn together.
    const free = this.shift > 0 || k.hand > 0.3, ratio = GEARS[this.gear - 1] * FINAL * (this.reverse ? -1 : 1), capR = REAR.mu * dry * verge * rear, sr = s - DIM.rear * w, vr = Math.max(3, Math.abs(u)), kx = (this.axle * DIM.radius - u) / vr / REAR.along, ky = sr / vr / REAR.side, mag = Math.hypot(kx, ky) + 1e-6, hold = (capR * bite(REAR, mag)) / mag;
    const turns = this.rpm / 1000, i = Math.min(TORQUE.length - 2, turns | 0), power = this.cut > 0 ? -40 : (TORQUE[i] + (TORQUE[i + 1] - TORQUE[i]) * (turns - i)) * this.gas * (0.58 + 0.62 * this.boost) - (12 + 5.5 * turns) * (1 - this.gas), drive = free ? 0 : power * ratio * 0.9, inertia = 2.6 + (free ? 0 : 0.13 * ratio * ratio);
    const grab = (hold / vr / REAR.along) * DIM.radius * DIM.radius, slack = this.axle * DIM.radius < u - 0.16 * Math.abs(u) - 0.4 ? 0.25 : 1, drum = (this.brake * 0.3 * MASS * G * 1.2 * DIM.radius * slack + k.hand * 3400) * dt, sum = inertia + dt * grab;
    let axle = (inertia * this.axle + dt * drive + (dt * grab * u) / DIM.radius) / sum; axle = Math.abs(axle) <= drum / sum ? 0 : axle - (Math.sign(axle) * drum) / sum; this.axle = axle;
    const Xr = (grab * (axle - u / DIM.radius)) / DIM.radius, Yr = -hold * ky; this.even = clamp((DIM.rear * Yr) / Math.max(500, DIM.front * capF), -1, 1);

    // Air, rolling, what a slide scrubs off and the slope of the road.
    const air = 0.8 * speed + (1100 * slide * Math.min(1, wide)) / Math.max(4, speed) + (speed > 0.1 ? (0.014 * MASS * G + (verge < 1 ? 700 : 0)) / speed : 0), X = Xf + Xr, Y = Yf + Yr, ax = (X * fx - Y * fz - air * this.vx) / MASS + G * this.N[0], az = (X * fz + Y * fx - air * this.vz) / MASS + G * this.N[2];
    this.vx += ax * dt; this.vz += az * dt; this.w += ((DIM.front * Yf - DIM.rear * Yr) / TURN) * dt; this.w -= this.w * (0.25 + 3 * (1 - ease(0.5, 4, speed))) * dt;
    // Past the widest slide the turn dies out, so that it takes a real mistake to spin.
    if (turn > 0) this.w -= (w - this.way) * ease(0.85, 1.25, wide) * going * 7 * dt;
    if (speed < 0.7 && this.gas < 0.05) { this.vx *= 0.94; this.vz *= 0.94; this.w *= 0.9; }
    const m = Math.min(1, dt * 11); this.ax += (X / MASS - this.ax) * m; this.ay += (Y / MASS - this.ay) * m; this.way += ((speed > 3 ? (this.vz * ax - this.vx * az) / -(speed * speed) : 0) - this.way) * Math.min(1, dt * 30);
    this.face = wrap(this.face - this.w * dt); this.p[0] += this.vx * dt; this.p[2] += this.vz * dt;
  }

  /** Engine and gearbox: automatic, but a gear chosen by hand stays for a while. */
  private change(dt: number, k: Input) {
    const u = Math.abs(this.fwd), geared = (n: number, v: number) => (v / DIM.radius) * GEARS[n - 1] * FINAL * 9.549; this.boost += (this.gas * ease(0.08, 0.5, (Math.abs(this.axle) * DIM.radius - u) / Math.max(6, u)) - this.boost) * Math.min(1, dt * 7); this.shift = Math.max(0, this.shift - dt); this.cut = Math.max(0, this.cut - dt); this.manual = Math.max(0, this.manual - dt);
    const free = this.shift > 0 || k.hand > 0.3, turned = Math.abs(this.axle) * GEARS[this.gear - 1] * FINAL * 9.549;
    // Pulling away the clutch slips and lets the engine breathe.
    const aim = free ? Math.max(IDLE, Math.min(REDLINE, IDLE + this.gas * 6700)) : Math.max(turned, this.gear === 1 || this.reverse ? IDLE + this.gas * 3300 : IDLE); this.rpm += clamp(aim - this.rpm, -(free ? 9000 : 60000) * dt, (free ? 15000 : 60000) * dt);
    if (this.rpm > REDLINE && !this.cut) this.cut = 0.055;
    if (this.reverse) { this.gear = 1; return; }
    const to = (n: number, wait: number) => { this.gear = n; this.shift = wait; };
    if (k.shift && !this.shift) { const n = this.gear + k.shift; if (n >= 1 && n <= GEARS.length && geared(n, u) < REDLINE + 500) { to(n, 0.13); this.manual = 5; } return; }
    if (this.shift || k.hand > 0.3 || (this.manual > 0 && this.rpm > 2400)) return;
    const sideways = Math.abs(this.slip) > 0.2;
    // Up when the road, not the smoke, says so. In a slide it stays on the red line.
    if (this.gear < GEARS.length && (sideways ? u > [0, 11, 22.5, 32, 41][this.gear] : geared(this.gear, u) > 6900 - 900 * (1 - this.gas))) to(this.gear + 1, 0.15);
    else if (this.gear > 1 && u < [0, 7, sideways ? 19 : 18.5, 27, 36][this.gear - 1] - (this.gas > 0.5 ? 0 : 1.5)) to(this.gear - 1, 0.12);
  }

  /** Sets the body over the road, with its lean. */
  private stand(dt: number) {
    const { road: r, p, at } = this, i = at.i, bank = lerpAt(r.bank, at.s), rise = (lerpAt(r.y, at.s + 1.5) - lerpAt(r.y, at.s - 1.5)) / 3, tx = r.tx[i], tz = r.tz[i], N = (this.N = unit([-tx * rise + tz * bank, 1, -tz * rise - tx * bank])), way = this.face;
    const loose = Math.abs(at.d) > lerpAt(r.w, at.s) + 0.2 ? 0.02 : 0.0035, rough = loose * Math.sin(p[0] * 3.1) * Math.sin(p[2] * 2.7) * Math.min(1, this.speed / 6), ground = surface(r, at) + rough;
    if (dt) { p[1] += this.v[1] * dt; p[1] += (ground + DIM.high - p[1]) * (1 - Math.exp(-dt * 38)); } else p[1] = ground + DIM.high;
    const h: V3 = [Math.sin(way), 0, Math.cos(way)], hn = dot(h, N), f = unit([h[0] - N[0] * hn, h[1] - N[1] * hn, h[2] - N[2] * hn]), a = this.pitch[0], b = this.roll[0], ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), s = cross(f, N);
    const F: V3 = [f[0] * ca - N[0] * sa, f[1] * ca - N[1] * sa, f[2] * ca - N[2] * sa], u: V3 = [N[0] * ca + f[0] * sa, N[1] * ca + f[1] * sa, N[2] * ca + f[2] * sa];
    const U: V3 = [u[0] * cb + s[0] * sb, u[1] * cb + s[1] * sb, u[2] * cb + s[2] * sb], R: V3 = cross(F, U); this.F = F; this.U = U; this.R = R;
    this.v = [this.vx, -(N[0] * this.vx + N[2] * this.vz) / N[1], this.vz];
    // The quaternion of the axes: left, up and forward.
    const m00 = -R[0], m10 = -R[1], m20 = -R[2], m01 = U[0], m11 = U[1], m21 = U[2], m02 = F[0], m12 = F[1], m22 = F[2], t = m00 + m11 + m22; let q: Car["q"];
    if (t > 0) { const e = Math.sqrt(t + 1) * 2; q = [(m21 - m12) / e, (m02 - m20) / e, (m10 - m01) / e, e / 4]; }
    else if (m00 > m11 && m00 > m22) { const e = Math.sqrt(1 + m00 - m11 - m22) * 2; q = [e / 4, (m01 + m10) / e, (m02 + m20) / e, (m21 - m12) / e]; }
    else if (m11 > m22) { const e = Math.sqrt(1 + m11 - m00 - m22) * 2; q = [(m01 + m10) / e, e / 4, (m12 + m21) / e, (m02 - m20) / e]; }
    else { const e = Math.sqrt(1 + m22 - m00 - m11) * 2; q = [(m02 + m20) / e, (m12 + m21) / e, e / 4, (m10 - m01) / e]; }
    if (q[0] * this.q[0] + q[1] * this.q[1] + q[2] * this.q[2] + q[3] * this.q[3] < 0) q = [-q[0], -q[1], -q[2], -q[3]];
    this.q = q;
  }

  /** Where every wheel is, how it turns and how much it slides: smoke, marks and sound come from here. */
  private roll4(dt: number) {
    const { road: r, p, F, U, R, wheels, fwd: u, lateral: s, w: turn } = this, sf = s + DIM.front * turn, sr = s - DIM.rear * turn, cs = Math.cos(this.steer), sn = Math.sin(this.steer), over = (MASS * this.ax * TALL) / BASE / 2, tip = (MASS * this.ay * TALL) / (4 * DIM.track);
    for (let w = 0; w < 4; w++) {
      const front = w < 2, left = w % 2 === 0 ? 1 : -1, a = front ? DIM.front : -DIM.rear, wheel = wheels[w], x = p[0] + F[0] * a - R[0] * left * DIM.track, z = p[2] + F[2] * a - R[2] * left * DIM.track, spot = locate(r, x, z, this.at.i), edge = r.w[spot.i] - Math.abs(spot.d), ground = surface(r, spot);
      wheel.x = x; wheel.z = z; wheel.y = ground; wheel.off = edge < -0.15; wheel.squash = 0.062 + clamp(ground - (p[1] + F[1] * a - R[1] * left * DIM.track - U[1] * DIM.high), -0.09, 0.1); wheel.load = Math.max(0, (MASS * G) / 4 + (front ? -over : over) + left * tip);
      const roll = front ? (u * cs + sf * sn) / DIM.radius : this.axle, lost = front ? Math.abs(-u * sn + sf * cs) : Math.hypot(this.axle * DIM.radius - u, sr);
      wheel.spin = front ? roll * (this.brake > 0.9 && this.speed > 8 ? 0.4 : 1) : roll; wheel.turn += wheel.spin * dt; wheel.slide += (clamp((lost - (front ? 1.6 : 1.3)) / (front ? 9 : 6.5), 0, 1) * (front ? 0.6 : 1) - wheel.slide) * Math.min(1, dt * 25);
    }
  }

  /** An impulse on a point of the body: it changes where the car goes and how it turns. */
  private kick(ox: number, oz: number, jx: number, jz: number, turn = TURN) { this.vx += jx / MASS; this.vz += jz / MASS; this.w += (jz * ox - jx * oz) / turn; }
  /** Two cars that meet. */
  static meet(a: Car, b: Car) {
    if ((a.p[0] - b.p[0]) ** 2 + (a.p[2] - b.p[2]) ** 2 > 24) return;
    let deep = 0, nx = 0, nz = 0, x = 0, z = 0;
    for (const i of [1.18, 0, -1.18]) for (const j of [1.18, 0, -1.18]) {
      const ax = a.p[0] + a.F[0] * i, az = a.p[2] + a.F[2] * i, dx = b.p[0] + b.F[0] * j - ax, dz = b.p[2] + b.F[2] * j - az, d = Math.hypot(dx, dz) || 1e-3, over = 1.76 - d;
      if (over > deep) { deep = over; nx = dx / d; nz = dz / d; x = ax + dx / 2; z = az + dz / 2; }
    }
    if (!deep) return;
    const push = Math.min(deep, 0.12) / 2; a.p[0] -= nx * push; a.p[2] -= nz * push; b.p[0] += nx * push; b.p[2] += nz * push;
    // Point of contact seen from each car, and how fast they close on it. Knocks between cars turn them a third of what they should: a race, not a pile-up.
    const ox = x - a.p[0], oz = z - a.p[2], qx = x - b.p[0], qz = z - b.p[2], rx = a.vx - a.w * oz - (b.vx - b.w * qz), rz = a.vz + a.w * ox - (b.vz + b.w * qx), into = rx * nx + rz * nz; if (into <= 0) return;
    const la = nz * ox - nx * oz, lb = nz * qx - nx * qz, j = (1.12 * into) / (2 / MASS + (la * la + lb * lb) / (3 * TURN)), side = clamp((-rx * nz + rz * nx) * MASS * 0.3, -0.18 * j, 0.18 * j);
    a.kick(ox, oz, -nx * j + nz * side, -nz * j - nx * side, 3 * TURN); b.kick(qx, qz, nx * j - nz * side, nz * j + nx * side, 3 * TURN);
    for (const c of [a, b]) if (into * 0.6 > c.hit) { c.hit = into * 0.6; c.hitAt = [x, c.p[1], z]; }
  }
  /** Guard rails and rock, exactly where they are drawn: each corner that reaches them is stopped and rubs. The nose ends up looking along the rail, so the car can go on. A touch is forgiven; leaning on the rail to take a bend, or arriving without braking, costs most of the speed. */
  private walls(dt: number) {
    const { road: r, p } = this, fx = Math.sin(this.face), fz = Math.cos(this.face), hint = this.at.i, before = Math.hypot(this.vx, this.vz); let room = 9, along = 0; this.mercy = Math.min(1, this.mercy + dt * 0.45);
    for (const a of [DIM.nose, -DIM.nose, 0]) for (const b of [DIM.side, -DIM.side]) {
      // The right of the car is (-fz, fx).
      const ox = fx * a - fz * b, oz = fz * a + fx * b, spot = locate(r, p[0] + ox, p[2] + oz, hint), side = spot.d > 0 ? 1 : 0, over = Math.abs(spot.d) - (lerpAt(r.sides[side].lim, spot.s) - 0.06);
      room = Math.min(room, -over); if (over <= 0) continue;
      const q = side ? 1 : -1, tx = lerpAt(r.tx, spot.s), tz = lerpAt(r.tz, spot.s), nx = q * tz, nz = -q * tx; p[0] += nx * over; p[2] += nz * over;
      const cx = this.vx - this.w * oz, cz = this.vz + this.w * ox, into = -(cx * nx + cz * nz), rub = cx * tx + cz * tz;
      if (into > 0) {
        const turn = TURN * 2.4, arm = nz * ox - nx * oz, j = into / (1 / MASS + (arm * arm) / turn), way = Math.sign(rub);
        this.mercy = Math.max(0, this.mercy - into / 9); const soft = this.mercy;
        // The rail gives way and leads the car: part of the blow becomes speed along it.
        const push = soft * Math.min(0.3 * j, 0.22 * MASS * into) * ease(0.3, 1.2, Math.abs(rub) / into) - Math.min(Math.abs(rub) * MASS * 0.3, (0.7 - 0.6 * soft) * j);
        this.kick(ox, oz, nx * j, nz * j, turn); this.vx += (tx * way * push) / MASS; this.vz += (tz * way * push) / MASS; if (into > this.hit) this.hit = into;
        // A real crash almost stops the car: otherwise not braking would be the fastest way down.
        if (into > 6) { const keep = 1 - 0.75 * ease(6, 18, into); this.vx *= keep; this.vz *= keep; this.stun = Math.max(this.stun, Math.min(1.1, (into - 5) * 0.075)); }
      }
      if (a > 0) along = this.vx * tx + this.vz * tz < -2 ? -1 : 1;
      this.scrape = Math.min(1, Math.max(this.scrape, clamp(this.speed / 14, 0, 1))); this.hitAt = [p[0] + ox, p[1] - 0.05, p[2] + oz];
    }
    // A rail never makes a car faster.
    const after = Math.hypot(this.vx, this.vz); if (after > before) { this.vx *= before / after; this.vz *= before / after; }
    if (along && !this.reverse) { const i = this.at.i, off = wrap(this.face - Math.atan2(r.tx[i] * along, r.tz[i] * along)); if (Math.abs(off) < 2) this.w += (clamp(off * 3, -1.7, 1.7) - this.w) * Math.min(1, dt * (this.speed < 5 ? 9 : 5)); }
    this.room = Math.max(0, room);
  }
}
