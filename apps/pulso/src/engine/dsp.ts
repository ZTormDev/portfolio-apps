/** Small building blocks. Everything runs sample by sample and keeps no memory it could leak. */
export const TAU = Math.PI * 2;
export const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** From a control to hertz, evenly to the ear. */
export const hz = (t: number, low: number, high: number) => low * Math.pow(high / low, t);
export const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

let seed = 0x2f6e2b1;
export const noise = () => {
  seed ^= seed << 13;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  return (seed >>> 0) / 2147483648 - 1;
};

/** Falls to a thousandth in `time` seconds. */
export class Fall {
  v = 0;
  private k = 0;
  constructor(private sr: number) {}
  hit(level: number, time: number) {
    this.v = level;
    this.time(time);
  }
  time(t: number) {
    this.k = Math.exp(-6.9078 / (Math.max(0.0005, t) * this.sr));
  }
  next() {
    return (this.v *= this.k);
  }
}

/** Rises in a straight line, holds while the note lasts and falls. */
export class Shape {
  v = 0;
  private gate = 0;
  private up = 0;
  private down = 0;
  private rising = false;
  constructor(private sr: number) {}
  hit(attack: number, hold: number, release: number) {
    this.up = 1 / Math.max(1, attack * this.sr);
    this.down = Math.exp(-6.9078 / (Math.max(0.004, release) * this.sr));
    this.gate = Math.max(1, Math.round(hold * this.sr));
    this.rising = true;
  }
  next() {
    if (this.rising) {
      this.v += this.up;
      if (this.v >= 1) {
        this.v = 1;
        this.rising = false;
      }
    }
    if (this.gate > 0) this.gate--;
    else {
      this.rising = false;
      this.v *= this.down;
    }
    return this.v;
  }
}

/** Saw and square without the harsh folded overtones (polyBLEP). */
export class Osc {
  private p: number;
  constructor(private sr: number, phase = 0) {
    this.p = phase;
  }
  reset(p = 0) {
    this.p = p;
  }
  private edge(t: number, d: number) {
    if (t < d) {
      t /= d;
      return t + t - t * t - 1;
    }
    if (t > 1 - d) {
      t = (t - 1) / d;
      return t * t + t + t + 1;
    }
    return 0;
  }
  /** `form`: 0 saw, 1 square. */
  next(f: number, form: number) {
    const d = Math.min(0.45, f / this.sr);
    this.p += d;
    if (this.p >= 1) this.p -= 1;
    const p = this.p;
    const saw = 2 * p - 1 - this.edge(p, d);
    if (form <= 0) return saw;
    let q = p + 0.5;
    if (q >= 1) q -= 1;
    const other = 2 * q - 1 - this.edge(q, d);
    return saw * (1 - form) + (saw - other) * form;
  }
}

/** State variable filter (trapezoidal). Stays stable while the cutoff moves fast. */
export class Filter {
  low = 0;
  band = 0;
  high = 0;
  private a = 0;
  private b = 0;
  private g = 0;
  private k = 1;
  private d = 1;
  constructor(private sr: number) {}
  set(f: number, q: number) {
    this.g = Math.tan(Math.PI * clamp(f / this.sr, 0.0002, 0.47));
    this.k = 1 / q;
    this.d = 1 / (1 + this.g * (this.g + this.k));
  }
  next(x: number) {
    const v3 = x - this.b;
    const v1 = this.d * (this.a + this.g * v3);
    const v2 = this.b + this.g * v1;
    this.a = 2 * v1 - this.a;
    this.b = 2 * v2 - this.b;
    this.low = v2;
    this.band = v1;
    this.high = x - this.k * v1 - v2;
    return v2;
  }
}

/** Four poles in a row with feedback, soft inside: the round, singing low-pass of old basses. */
export class Ladder {
  private s = [0, 0, 0, 0];
  constructor(private sr: number) {}
  next(x: number, f: number, res: number) {
    const g = 1 - Math.exp((-TAU * clamp(f, 20, this.sr * 0.42)) / this.sr);
    const s = this.s;
    for (let k = 0; k < 2; k++) {
      // twice per sample, so high resonance keeps its pitch
      const h = 1 - Math.sqrt(1 - g);
      const u = Math.tanh(x * (1 + res * 0.5) - 3.9 * res * s[3]);
      s[0] += h * (u - s[0]);
      s[1] += h * (s[0] - s[1]);
      s[2] += h * (s[1] - s[2]);
      s[3] += h * (s[2] - s[3]);
    }
    return s[3];
  }
}

/** Hides the jump when a sound starts again before it ended. */
export class Declick {
  private last = 0;
  private off = 0;
  private due = false;
  private k: number;
  constructor(sr: number) {
    this.k = Math.exp(-1 / (0.0012 * sr));
  }
  hit() {
    this.due = true;
  }
  next(x: number) {
    if (this.due) {
      this.off = this.last - x;
      this.due = false;
    }
    this.off *= this.k;
    return (this.last = x + this.off);
  }
}

export class Line {
  private b: Float32Array;
  private i = 0;
  private m: number;
  constructor(size: number) {
    const n = 2 ** Math.ceil(Math.log2(size + 4));
    this.b = new Float32Array(n);
    this.m = n - 1;
  }
  put(x: number) {
    this.i = (this.i + 1) & this.m;
    this.b[this.i] = x;
  }
  at(d: number) {
    const n = Math.floor(d);
    const f = d - n;
    const a = this.b[(this.i - n) & this.m];
    return a + (this.b[(this.i - n - 1) & this.m] - a) * f;
  }
}

/** Eight delay lines that feed each other: a hall. */
export class Hall {
  private lines: Line[];
  private len: number[];
  private damp = new Float32Array(8);
  private out = new Float32Array(8);
  private pre: Line;
  private t = 0;
  private g = new Float32Array(8);
  private tone = 0.3;
  l = 0;
  r = 0;
  constructor(private sr: number) {
    this.len = [1187, 1361, 1559, 1777, 1993, 2311, 2657, 2999].map((n) => (n * sr) / 44100);
    this.lines = this.len.map((n) => new Line(n + 40));
    this.pre = new Line(0.05 * sr);
  }
  size(t: number) {
    const seconds = hz(t, 0.5, 5.5);
    for (let i = 0; i < 8; i++) this.g[i] = Math.pow(10, (-3 * this.len[i]) / this.sr / seconds);
    this.tone = mix(0.42, 0.24, t);
  }
  next(x: number) {
    this.pre.put(x);
    const input = this.pre.at(0.018 * this.sr) * 0.35;
    this.t += 1 / this.sr;
    const o = this.out;
    let sum = 0;
    for (let i = 0; i < 8; i++) {
      const move = i < 4 ? Math.sin(TAU * (0.31 + i * 0.13) * this.t + i) * 7 : 0;
      const y = this.lines[i].at(this.len[i] + move);
      this.damp[i] += (y - this.damp[i]) * (1 - this.tone);
      o[i] = this.damp[i] * this.g[i];
      sum += o[i];
    }
    sum *= 0.25;
    for (let i = 0; i < 8; i++) this.lines[i].put(input * (i & 1 ? -1 : 1) + o[i] - sum);
    this.l = o[0] + o[2] - o[4] + o[6];
    this.r = o[1] + o[3] - o[5] + o[7];
  }
}

/** Echo that jumps from side to side and gets darker each time. */
export class Echo {
  private a: Line;
  private b: Line;
  private da = 0;
  private db = 0;
  private time = 0;
  private want = 1;
  private back = 0;
  l = 0;
  r = 0;
  constructor(sr: number) {
    this.a = new Line(sr * 1.6);
    this.b = new Line(sr * 1.6);
  }
  set(samples: number, feedback: number) {
    this.want = samples;
    if (!this.time) this.time = samples;
    this.back = feedback;
  }
  next(x: number) {
    this.time += (this.want - this.time) * 0.0002;
    const l = this.a.at(this.time);
    const r = this.b.at(this.time);
    this.da += (l - this.da) * 0.35;
    this.db += (r - this.db) * 0.35;
    this.a.put(x + this.db * this.back);
    this.b.put(this.da * Math.max(0.55, this.back));
    this.l = l;
    this.r = r;
  }
}
