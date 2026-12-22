import { Declick, Fall, Filter, hz, Ladder, midi, mix, noise, Osc, Shape, TAU } from "./dsp";
import { note, type Knobs } from "./song";

export type Strike = {
  /** 0 to 1 */
  vel: number;
  accent: boolean;
  degree: number;
  /** seconds the note is held */
  hold: number;
  glide: boolean;
  root: number;
  scale: number;
};
export interface Voice {
  l: number;
  r: number;
  hit(s: Strike, k: Knobs): void;
  next(k: Knobs): void;
}

/** Pitch that falls into the note, a tick at the front and some saturation. */
class Kick implements Voice {
  l = 0;
  r = 0;
  private p = 0;
  private amp: Fall;
  private bend: Fall;
  private fast: Fall;
  private tick: Fall;
  private clean: Declick;
  private f = new Filter(this.sr);
  constructor(private sr: number) {
    this.amp = new Fall(sr);
    this.bend = new Fall(sr);
    this.fast = new Fall(sr);
    this.tick = new Fall(sr);
    this.clean = new Declick(sr);
    this.f.set(3200, 0.8);
  }
  hit(s: Strike, k: Knobs) {
    this.p = 0;
    this.amp.hit(s.vel, hz(k[2], 0.16, 1.5));
    this.bend.hit(1, 0.16);
    this.fast.hit(1, 0.028);
    this.tick.hit(s.vel, 0.012);
    this.clean.hit();
  }
  next(k: Knobs) {
    const base = hz(k[0], 36, 72);
    const f = base * (1 + this.bend.next() * mix(0.6, 3.2, k[1]) + this.fast.next() * mix(1, 9, k[1]));
    this.p += f / this.sr;
    if (this.p > 1) this.p -= 1;
    const body = Math.sin(TAU * this.p) * this.amp.next();
    const drive = hz(k[3], 1, 7);
    this.f.next(noise() * this.tick.next());
    const x = Math.tanh(body * drive) / Math.tanh(drive * 0.9) + this.f.band * mix(0.1, 0.7, k[1]);
    this.l = this.r = this.clean.next(x) * 0.66;
  }
}

/** Two drum modes under the rattle of the wires. */
class Snare implements Voice {
  l = 0;
  r = 0;
  private a = 0;
  private b = 0;
  private body: Fall;
  private bend: Fall;
  private wires: Fall;
  private snap: Fall;
  private hp = new Filter(this.sr);
  private hq = new Filter(this.sr);
  private clean: Declick;
  constructor(private sr: number) {
    this.body = new Fall(sr);
    this.bend = new Fall(sr);
    this.wires = new Fall(sr);
    this.snap = new Fall(sr);
    this.clean = new Declick(sr);
  }
  hit(s: Strike, k: Knobs) {
    this.a = this.b = 0;
    this.body.hit(s.vel, 0.17);
    this.bend.hit(1, 0.05);
    this.wires.hit(s.vel, hz(k[1], 0.09, 0.75));
    this.snap.hit(s.vel, 0.018);
    this.hp.set(hz(k[3], 700, 3200), 0.8);
    this.hq.set(hz(k[3], 2600, 7500), 1.1);
    this.clean.hit();
  }
  next(k: Knobs) {
    const f = hz(k[0], 135, 275) * (1 + this.bend.next() * 0.7);
    this.a += f / this.sr;
    this.b += (f * 1.78) / this.sr;
    const drum = (Math.sin(TAU * this.a) + 0.5 * Math.sin(TAU * this.b)) * this.body.next();
    const w = this.wires.next();
    const n = noise();
    this.hp.next(n);
    this.hq.next(n);
    const rattle = (this.hp.high * 0.45 + this.hq.band * 0.6) * w + n * this.snap.next() * 0.35;
    const x = this.clean.next(Math.tanh(drum * mix(1.2, 0.35, k[2]) + rattle * mix(0.25, 1.15, k[2])));
    this.l = this.r = x * 0.95;
  }
}

/** Several hands that never land together. */
class Clap implements Voice {
  l = 0;
  r = 0;
  private t = 1;
  private vel = 0;
  private tail: Fall;
  private fl = new Filter(this.sr);
  private fr = new Filter(this.sr);
  constructor(private sr: number) {
    this.tail = new Fall(sr);
  }
  hit(s: Strike, k: Knobs) {
    this.t = 0;
    this.vel = s.vel;
    this.tail.hit(0, 1);
    const f = hz(k[0], 750, 2300);
    this.fl.set(f, 1.7);
    this.fr.set(f * 1.09, 1.7);
  }
  next(k: Knobs) {
    if (this.t > 2) {
      this.l = this.r = 0;
      return;
    }
    const gap = mix(0.006, 0.019, k[2]);
    const i = Math.floor(this.t / gap);
    let e: number;
    if (i < 3) e = Math.exp(-(this.t - i * gap) / 0.0032) * (0.65 + i * 0.12);
    else {
      if (this.tail.v === 0) this.tail.hit(1, hz(k[1], 0.08, 0.9));
      e = this.tail.next();
    }
    this.t += 1 / this.sr;
    this.fl.next(noise());
    this.fr.next(noise());
    const air = mix(0.1, 0.8, k[3]);
    this.l = (this.fl.band + this.fl.high * air * 0.25) * e * this.vel * 2.5;
    this.r = (this.fr.band + this.fr.high * air * 0.25) * e * this.vel * 2.5;
  }
}

/** Six squares that share no harmony ring like metal. Closed and open share the design. */
class Hat implements Voice {
  l = 0;
  r = 0;
  private p = new Float64Array(6);
  private env: Fall;
  private bp = new Filter(this.sr);
  private hp = new Filter(this.sr);
  private clean: Declick;
  private static RATIO = [2, 3, 4.16, 5.43, 6.79, 8.21];
  constructor(private sr: number, private open: boolean) {
    this.env = new Fall(sr);
    this.clean = new Declick(sr);
  }
  hit(s: Strike, k: Knobs) {
    this.env.hit(s.vel, this.open ? hz(k[1], 0.12, 1.6) : hz(k[1], 0.022, 0.24));
    this.bp.set(hz(k[0], 5200, 11500), 0.9);
    this.hp.set(hz(k[0], 4800, 8800), 0.75);
    this.clean.hit();
  }
  choke() {
    this.env.time(0.03);
  }
  next(k: Knobs) {
    const e = this.env.next();
    if (e < 0.0001) {
      this.l = this.r = this.clean.next(0);
      return;
    }
    const base = hz(k[0], 38, 62) * 2.6;
    let m = 0;
    for (let i = 0; i < 6; i++) {
      this.p[i] += (base * mix(Hat.RATIO[i], 2 + i * 1.31, k[3])) / this.sr;
      this.p[i] -= Math.floor(this.p[i]);
      m += this.p[i] < 0.5 ? 1 : -1;
    }
    const src = mix(m / 3.4, noise() * 1.1, k[2]);
    this.bp.next(src);
    this.hp.next(this.bp.band * 1.3 + src * 0.25);
    const x = this.clean.next(this.hp.high * e * 1.1);
    this.l = x * 2.5;
    this.r = x * 2.8;
  }
}

/** Skin or wood, depending on how the second oscillator bends the first. */
class Perc implements Voice {
  l = 0;
  r = 0;
  private a = 0;
  private b = 0;
  private amp: Fall;
  private bend: Fall;
  private clean: Declick;
  private low = false;
  constructor(private sr: number) {
    this.amp = new Fall(sr);
    this.bend = new Fall(sr);
    this.clean = new Declick(sr);
  }
  hit(s: Strike, k: Knobs) {
    this.a = this.b = 0;
    this.low = s.accent;
    this.amp.hit(s.vel, hz(k[1], 0.05, 0.7));
    this.bend.hit(1, 0.06);
    this.clean.hit();
  }
  next(k: Knobs) {
    const e = this.amp.next();
    const f = hz(k[0], 110, 900) * (this.low ? 0.72 : 1) * (1 + this.bend.next() * mix(0, 1.1, k[3]));
    this.b += (f * mix(1.41, 3.52, k[2])) / this.sr;
    this.a += f / this.sr;
    const x = this.clean.next(Math.sin(TAU * this.a + Math.sin(TAU * this.b) * mix(0.1, 2.6, k[2]) * e) * e);
    this.l = x * 1.1;
    this.r = x * 0.9;
  }
}

/** One voice through a ladder: saw or square, a sine underneath, and slides. */
class Bass implements Voice {
  l = 0;
  r = 0;
  private f = 55;
  private to = 55;
  private o: Osc;
  private sub = 0;
  private amp: Shape;
  private env: Fall;
  private lad: Ladder;
  private slow: number;
  private vel = 0;
  private hot = 0;
  constructor(private sr: number) {
    this.o = new Osc(sr);
    this.amp = new Shape(sr);
    this.env = new Fall(sr);
    this.lad = new Ladder(sr);
    this.slow = 1 - Math.exp(-1 / (0.045 * sr));
  }
  hit(s: Strike, k: Knobs) {
    const n = 24 + s.root + note(s.scale, s.degree);
    this.to = midi(n < 28 ? n + 12 : n);
    if (!s.glide) this.f = this.to;
    this.vel = s.vel;
    this.hot = s.accent ? 1 : 0;
    this.amp.hit(0.002, s.hold * 0.92, 0.06);
    if (!s.glide) this.env.hit(1, hz(k[2], 0.07, 1.3) * (s.accent ? 0.7 : 1));
  }
  next(k: Knobs) {
    this.f += (this.to - this.f) * this.slow;
    const a = this.amp.next();
    this.sub += this.f / this.sr;
    if (this.sub > 1) this.sub -= 1;
    const e = this.env.next();
    const raw = this.o.next(this.f, k[3]) * 0.62;
    const cut = hz(k[0], 70, 2600) * (1 + e * (5.5 + this.hot * 5));
    const y = this.lad.next(raw * 1.5, cut, mix(0, 0.98, k[1]));
    const x = Math.tanh((y * mix(1.25, 2.1, k[1]) + Math.sin(TAU * this.sub) * 0.42) * 1.25) * a * this.vel;
    this.l = this.r = x * 0.54;
  }
}

/** Four notes at a time, two saws each, wide. The last chord keeps ringing under the next. */
class Chord implements Voice {
  l = 0;
  r = 0;
  private sets: { o: Osc[]; f: number[]; amp: Shape; env: Fall; fl: Filter; fr: Filter; vel: number }[];
  private now = 0;
  private t = 0;
  private cl: Line2;
  constructor(private sr: number) {
    this.sets = [0, 1].map((s) => ({
      o: Array.from({ length: 8 }, (_, i) => new Osc(sr, (i * 0.37 + s * 0.21) % 1)),
      f: [220, 262, 330, 392], amp: new Shape(sr), env: new Fall(sr), fl: new Filter(sr), fr: new Filter(sr), vel: 0,
    }));
    this.cl = new Line2(sr);
  }
  hit(s: Strike, k: Knobs) {
    this.now ^= 1;
    const v = this.sets[this.now];
    const tones = s.scale === 4 ? [0, 2, 3, 4] : [0, 2, 4, 6];
    v.f = tones.map((d) => {
      let n = 48 + s.root + note(s.scale, s.degree + d);
      // the closest octave to the middle, so chords move by small steps
      while (n > 70) n -= 12;
      while (n < 55) n += 12;
      return midi(n);
    });
    v.vel = s.vel;
    v.amp.hit(hz(k[1], 0.003, 0.5), s.hold * 0.96, hz(k[2], 0.06, 2.4));
    v.env.hit(1, hz(k[2], 0.12, 1.6));
  }
  next(k: Knobs) {
    let l = 0;
    let r = 0;
    const wide = mix(0.0008, 0.011, k[3]);
    for (const v of this.sets) {
      const a = v.amp.next();
      const e = v.env.next();
      if (a < 0.0001) continue;
      let x = 0;
      let y = 0;
      for (let i = 0; i < 4; i++) {
        x += v.o[i * 2].next(v.f[i] * (1 - wide), 0.25);
        y += v.o[i * 2 + 1].next(v.f[i] * (1 + wide), 0);
      }
      const cut = hz(k[0], 160, 7000) * (1 + e * 1.6 * v.vel);
      v.fl.set(cut, 0.95);
      v.fr.set(cut, 0.95);
      l += v.fl.next(x + y * 0.35) * a * v.vel;
      r += v.fr.next(y + x * 0.35) * a * v.vel;
    }
    this.t += 1 / this.sr;
    this.cl.next(l, r, this.t, k[3]);
    this.l = this.cl.l * 0.15;
    this.r = this.cl.r * 0.15;
  }
}

/** Chorus of the chords. */
class Line2 {
  l = 0;
  r = 0;
  private b = [new Float32Array(4096), new Float32Array(4096)];
  private i = 0;
  constructor(private sr: number) {}
  next(l: number, r: number, t: number, depth: number) {
    this.i = (this.i + 1) & 4095;
    this.b[0][this.i] = l;
    this.b[1][this.i] = r;
    const read = (b: Float32Array, ms: number) => {
      const d = (ms / 1000) * this.sr;
      const n = Math.floor(d);
      const a = b[(this.i - n) & 4095];
      return a + (b[(this.i - n - 1) & 4095] - a) * (d - n);
    };
    const w = 0.55 * depth;
    this.l = l + w * read(this.b[1], 12 + 4 * Math.sin(TAU * 0.43 * t));
    this.r = r + w * read(this.b[0], 13 + 4 * Math.sin(TAU * 0.51 * t + 2));
  }
}

/** Two operators: from a soft flute to a struck bell. Four notes can ring at once. */
class Lead implements Voice {
  l = 0;
  r = 0;
  private v: { f: number; a: number; b: number; amp: Shape; env: Fall; vel: number; pan: number }[];
  private now = 0;
  private t = 0;
  private static RATIO = [1, 2, 3, 3.5, 5, 7.01];
  constructor(private sr: number) {
    this.v = [0, 1, 2, 3].map((i) => ({ f: 440, a: 0, b: 0, amp: new Shape(sr), env: new Fall(sr), vel: 0, pan: (i & 1 ? 1 : -1) * 0.22 }));
  }
  hit(s: Strike, k: Knobs) {
    this.now = (this.now + 1) % 4;
    const v = this.v[this.now];
    v.f = midi(60 + s.root + note(s.scale, s.degree) - (s.root > 6 ? 12 : 0));
    v.a = v.b = 0;
    v.vel = s.vel;
    v.amp.hit(0.002, s.hold * 0.5, hz(k[2], 0.09, 2.2));
    v.env.hit(1, hz(k[2], 0.06, 1.2));
  }
  next(k: Knobs) {
    this.t += 1 / this.sr;
    let l = 0;
    let r = 0;
    const at = k[1] * (Lead.RATIO.length - 1);
    const ratio = Lead.RATIO[Math.round(at)];
    const vib = 1 + Math.sin(TAU * 5.3 * this.t) * 0.006 * k[3];
    for (const v of this.v) {
      const a = v.amp.next();
      const e = v.env.next();
      if (a < 0.0001) continue;
      const f = v.f * vib;
      v.b += (f * ratio) / this.sr;
      v.a += f / this.sr;
      if (v.a > 1) v.a -= 1;
      if (v.b > 1) v.b -= 1;
      const m = Math.sin(TAU * v.b) * k[0] * 5 * (0.12 + e * 0.88) * (0.5 + 0.5 * v.vel);
      const x = Math.sin(TAU * v.a + m) * a * v.vel;
      l += x * (1 - v.pan);
      r += x * (1 + v.pan);
    }
    this.l = l * 0.42;
    this.r = r * 0.42;
  }
}

export const makeVoices = (sr: number) => {
  const open = new Hat(sr, true);
  return { list: [new Kick(sr), new Snare(sr), new Clap(sr), new Hat(sr, false), open, new Perc(sr), new Bass(sr), new Chord(sr), new Lead(sr)] as Voice[], open };
};
