export type Body = { id: string; x: number; y: number; z: number; vx: number; vy: number; vz: number; r: number; /** grows from 0 to 1 when it enters the room */ born: number; goal: number; /** seconds before it starts to grow */ wait: number; /** place it is pulled to, in the layout of a route */ pin?: [number, number, number] };
export type Spring = { a: Body; b: Body; length: number; strength: number };

/** Small spring and repulsion solver. The room is wider than deep, so the piece flattens a little. */
export class Sim {
  bodies: Body[] = [];
  springs: Spring[] = [];
  heat = 0;
  private step = 1 / 60;

  tick(dt: number) {
    for (const b of this.bodies) {
      if (b.wait > 0) {
        b.wait -= dt;
        continue;
      }
      const k = 1 - Math.exp(-dt * 5);
      b.born += (1 - b.born) * k;
      b.r += (b.goal - b.r) * k;
    }
    if (this.heat < 0.004) return false;
    const n = Math.min(3, Math.max(1, Math.round(dt / this.step)));
    for (let i = 0; i < n; i++) this.move();
    return true;
  }

  settle(times: number) {
    this.heat = 1;
    for (let i = 0; i < times; i++) this.move();
  }

  private move() {
    const { bodies, springs } = this;
    const h = this.heat;
    const n = bodies.length;
    for (let i = 0; i < n; i++) {
      const a = bodies[i];
      for (let j = i + 1; j < n; j++) {
        const b = bodies[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let dz = b.z - a.z;
        let d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < 1e-4) {
          dx = (i % 7) * 0.01 - 0.03;
          dy = (j % 5) * 0.01 - 0.02;
          dz = 0.01;
          d2 = dx * dx + dy * dy + dz * dz;
        }
        if (d2 > 400) continue;
        const d = Math.sqrt(d2);
        let f = (-0.06 * h * (0.6 + a.goal) * (0.6 + b.goal)) / Math.max(0.16, d2);
        // plates must not touch, seen from the front above all
        const flat = Math.hypot(dx, dy);
        const gap = (a.goal + b.goal) * 1.12 - (flat * 0.6 + d * 0.4);
        if (gap > 0) f -= gap * 0.05 * Math.min(1, h * 3);
        const k = f / d;
        const ma = 1 / (0.4 + a.goal);
        const mb = 1 / (0.4 + b.goal);
        a.vx += dx * k * ma;
        a.vy += dy * k * ma;
        a.vz += dz * k * ma;
        b.vx -= dx * k * mb;
        b.vy -= dy * k * mb;
        b.vz -= dz * k * mb;
      }
    }
    for (const s of springs) {
      const dx = s.b.x - s.a.x;
      const dy = s.b.y - s.a.y;
      const dz = s.b.z - s.a.z;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-3;
      const k = ((d - s.length) / d) * s.strength * h;
      const ma = 1 / (0.4 + s.a.goal);
      const mb = 1 / (0.4 + s.b.goal);
      s.a.vx += dx * k * ma;
      s.a.vy += dy * k * ma;
      s.a.vz += dz * k * ma;
      s.b.vx -= dx * k * mb;
      s.b.vy -= dy * k * mb;
      s.b.vz -= dz * k * mb;
    }
    let mx = 0;
    let my = 0;
    let mz = 0;
    let pinned = false;
    for (const b of bodies) {
      if (b.pin) {
        pinned = true;
        b.vx += (b.pin[0] - b.x) * 0.06 * h;
        b.vy += (b.pin[1] - b.y) * 0.06 * h;
        b.vz += (b.pin[2] - b.z) * 0.06 * h;
      } else {
        b.vx -= b.x * 0.0013 * h;
        b.vy -= b.y * 0.0034 * h;
        b.vz -= b.z * 0.003 * h;
      }
      b.vx *= 0.86;
      b.vy *= 0.86;
      b.vz *= 0.86;
      const v = Math.hypot(b.vx, b.vy, b.vz);
      const cap = v > 0.35 ? 0.35 / v : 1;
      b.x += b.vx * cap;
      b.y += b.vy * cap;
      b.z += b.vz * cap;
      mx += b.x / n;
      my += b.y / n;
      mz += b.z / n;
    }
    if (!pinned) for (const b of bodies) {
      b.x -= mx;
      b.y -= my;
      b.z -= mz;
    }
    this.heat *= 0.9925;
  }
}
