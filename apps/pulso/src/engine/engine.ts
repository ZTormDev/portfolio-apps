import { clamp, Echo, Filter, Hall, hz, mix } from "./dsp";
import { CHANCE, isBlank, STEPS, type Song } from "./song";
import { makeVoices } from "./voices";

export type Woven = { track: number; vel: number; degree: number; len: number; hits: number; knob: number };
export type StepNews = { step: number; bar: number; pattern: number; woven: Woven[] };
type Due = { at: number; track: number; vel: number; accent: boolean; degree: number; hold: number; glide: boolean };

const LEVEL = [0, 0.42, 0.74, 1];
/** How much of each track dips when the kick lands. */
const DIP = [0, 0.1, 0.1, 0.25, 0.4, 0.3, 0.85, 1, 0.7];

/** The whole instrument: clock, voices, effects and output. Knows nothing about the browser. */
export class Engine {
  playing = false;
  chain = false;
  /** bars to play before stopping; 0 goes on forever */
  limit = 0;
  next = 0;
  pattern = 0;
  onStep: (n: StepNews, offset: number) => void = () => {};
  levels = new Float32Array(9);
  private song: Song | null = null;
  private voices;
  private due: Due[] = [];
  private clock = 0;
  private stepAt = 0;
  private step = 0;
  private bar = 0;
  private duck = 0;
  private echo: Echo;
  private hall: Hall;
  private fl: Filter;
  private fr: Filter;
  private filter = 0.5;
  private vol = new Float32Array(9);
  private smooth: number[][] = [];
  private comp = 0;
  private gain = 1;
  private dc = [0, 0, 0, 0];

  constructor(private sr: number) {
    this.voices = makeVoices(sr);
    this.echo = new Echo(sr);
    this.hall = new Hall(sr);
    this.fl = new Filter(sr);
    this.fr = new Filter(sr);
  }

  set(song: Song) {
    this.song = song;
    if (!this.smooth.length) this.smooth = song.knobs.map((k) => [...k]);
    if (isBlank(song.patterns[this.next] ?? [])) this.next = this.pattern;
  }

  play() {
    this.playing = true;
    this.clock = this.stepAt = 0;
    this.step = this.bar = 0;
    this.pattern = this.next;
    this.due = [];
  }

  stop() {
    this.playing = false;
    this.due = [];
  }

  /** A note by hand, outside the clock. */
  touch(track: number, degree: number, vel: number) {
    this.due.push({ at: this.clock, track, vel, accent: false, degree, hold: 0.22, glide: false });
  }

  private get beat() {
    return (this.sr * 60) / this.song!.bpm / 4;
  }

  private advance(offset: number) {
    const song = this.song!;
    const beat = this.beat;
    if (this.limit && this.bar >= this.limit) {
      this.playing = false;
      return;
    }
    if (this.step === 0) {
      if (this.chain && this.bar > 0 && this.next === this.pattern)
        for (let k = 1; k <= 4; k++) {
          const i = (this.pattern + k) % 4;
          if (!isBlank(song.patterns[i])) {
            this.next = i;
            break;
          }
        }
      this.pattern = this.next;
    }
    const late = this.step & 1 ? song.swing * 0.34 * beat : 0;
    const woven: Woven[] = [];
    song.patterns[this.pattern].forEach((track, t) => {
      const s = track[this.step];
      if (!s.v || song.mute[t] || Math.random() > CHANCE[s.p]) return;
      for (let r = 0; r < s.r; r++)
        this.due.push({
          at: this.stepAt + late + (r * beat) / s.r, track: t, vel: LEVEL[s.v] * (r ? 0.72 : 1), accent: s.v === 3 && !r, degree: s.n,
          hold: ((s.r > 1 ? 1 / s.r : s.len) * beat) / this.sr, glide: s.g && !r,
        });
      woven.push({ track: t, vel: s.v, degree: s.n, len: s.len, hits: s.r, knob: song.knobs[t][0] });
    });
    this.onStep({ step: this.step, bar: this.bar, pattern: this.pattern, woven }, offset);
    this.stepAt += beat;
    if (++this.step === STEPS) {
      this.step = 0;
      this.bar++;
    }
  }

  render(L: Float32Array, R: Float32Array) {
    const { song, voices, smooth, levels } = this;
    const n = L.length;
    if (!song) return;
    for (let t = 0; t < 9; t++) {
      for (let k = 0; k < 7; k++) smooth[t][k] += (song.knobs[t][k] - smooth[t][k]) * 0.12;
      this.vol[t] += ((song.mute[t] ? 0 : Math.pow(song.knobs[t][4], 1.6) * 1.55) - this.vol[t]) * 0.15;
    }
    const m = song.master;
    this.filter += (m.filter - this.filter) * 0.08;
    const f = this.filter;
    const open = Math.abs(f - 0.5) < 0.02;
    const cut = f < 0.5 ? hz(clamp(f * 2, 0, 1), 90, 18000) : hz(clamp(f * 2 - 1, 0, 1), 20, 5000);
    this.fl.set(cut, 1.15);
    this.fr.set(cut, 1.15);
    this.echo.set(Math.min(this.sr * 1.5, this.beat * 3), mix(0.1, 0.82, m.echo));
    this.hall.size(m.hall);
    const recover = Math.exp(-6.9 / (this.beat * 3.4));
    const drive = hz(m.tape, 1, 4.2);
    const trim = 1 / Math.pow(drive, 0.62);
    const slow = Math.exp(-1 / (0.18 * this.sr));
    const fast = Math.exp(-1 / (0.006 * this.sr));

    for (let i = 0; i < n; i++) {
      if (this.playing) while (this.playing && this.clock >= this.stepAt) this.advance(i);
      for (let d = this.due.length - 1; d >= 0; d--) {
        const e = this.due[d];
        if (e.at > this.clock) continue;
        this.due.splice(d, 1);
        if (e.track === 0) this.duck = 1;
        if (e.track === 3) (voices.open as unknown as { choke(): void }).choke();
        voices.list[e.track].hit({ vel: e.vel, accent: e.accent, degree: e.degree, hold: e.hold, glide: e.glide, root: song.root, scale: song.scale }, smooth[e.track]);
      }
      this.clock++;
      this.duck *= recover;
      const dip = m.pump * Math.min(1, this.duck * 1.15);
      let l = 0;
      let r = 0;
      let toEcho = 0;
      let toHall = 0;
      for (let t = 0; t < 9; t++) {
        const v = voices.list[t];
        const k = smooth[t];
        v.next(k);
        const g = this.vol[t] * (1 - dip * DIP[t]);
        const a = v.l * g;
        const b = v.r * g;
        l += a;
        r += b;
        const x = (a + b) * 0.5;
        toEcho += x * k[5];
        toHall += x * k[6];
        const y = x < 0 ? -x : x;
        if (y > levels[t]) levels[t] = y;
      }
      this.echo.next(toEcho * 0.85);
      this.hall.next(toHall * 1.1 + (this.echo.l + this.echo.r) * 0.12);
      const wet = 1 - dip * 0.55;
      l += (this.echo.l * 0.8 + this.hall.l) * wet;
      r += (this.echo.r * 0.8 + this.hall.r) * wet;
      if (!open) {
        this.fl.next(l);
        this.fr.next(r);
        l = f < 0.5 ? this.fl.low : this.fl.high;
        r = f < 0.5 ? this.fr.low : this.fr.high;
      }
      // glue: a slow hand on the volume of everything
      const peak = Math.max(Math.abs(l), Math.abs(r));
      this.comp = peak > this.comp ? peak + (this.comp - peak) * fast : peak + (this.comp - peak) * slow;
      const over = this.comp > 0.5 ? Math.pow(this.comp / 0.5, -0.36) : 1;
      this.gain += (over - this.gain) * 0.01;
      l = Math.tanh(l * this.gain * drive * 1.12) * trim * 1.18;
      r = Math.tanh(r * this.gain * drive * 1.12) * trim * 1.18;
      // no direct current, and never above full scale
      const c = this.dc;
      c[1] = l - c[0] + 0.9995 * c[1];
      c[0] = l;
      c[3] = r - c[2] + 0.9995 * c[3];
      c[2] = r;
      L[i] = clamp(c[1] * 1.05, -0.985, 0.985);
      R[i] = clamp(c[3] * 1.05, -0.985, 0.985);
    }
  }
}
