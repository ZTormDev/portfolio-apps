// All the sound is made here: engine, tyres, wind and knocks. There are no recordings.
type Voice = { rpm: number; gas: number; turbo?: number; slide: number; speed: number; scrape: number; snow: boolean; on: boolean; level?: number };
export class Sound {
  private c: AudioContext | null = null; private out!: GainNode; private osc: OscillatorNode[] = []; private engine!: GainNode; private tone!: BiquadFilterNode; private rasp!: GainNode; private tyre!: GainNode; private squeal!: BiquadFilterNode[]; private hiss!: GainNode; private wind!: GainNode; private air!: BiquadFilterNode; private rub!: GainNode; private spool!: OscillatorNode; private whistle!: GainNode; private noise!: AudioBuffer; muted = false; private t = 0;
  /** Browsers only allow sound after a click or a key. */
  start() {
    if (this.c) { void this.c.resume(); return; }
    let c: AudioContext; try { c = new AudioContext(); } catch { return; }
    this.c = c; this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : 0.55; const lim = c.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 5; this.out.connect(lim).connect(c.destination);
    const n = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); let brown = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; brown = brown * 0.97 + w * 0.03; d[i] = w * 0.6 + brown * 2; } this.noise = n;
    const loop = () => { const s = c.createBufferSource(); s.buffer = n; s.loop = true; s.start(0, Math.random()); return s; }, gain = (v = 0) => { const g = c.createGain(); g.gain.value = v; return g; }, filter = (type: BiquadFilterType, f: number, q = 1) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
    // Four cylinders: the firing note, half of it and two harmonics, through a soft clip and the exhaust pipe.
    this.engine = gain(); this.tone = filter("lowpass", 900, 0.9); const clip = c.createWaveShaper(); clip.curve = Float32Array.from({ length: 512 }, (_, i) => Math.tanh((i / 255.5 - 1) * 2.4)); const body = filter("peaking", 190, 1.1); body.gain.value = 7;
    [["sawtooth", 0.5], ["square", 0.2], ["sawtooth", 0.28], ["triangle", 0.4]].forEach(([type, level]) => { const o = c.createOscillator(), g = gain(level as number); o.type = type as OscillatorType; o.connect(g).connect(clip); o.start(); this.osc.push(o); });
    this.rasp = gain(); loop().connect(filter("bandpass", 1500, 0.7)).connect(this.rasp).connect(clip); clip.connect(this.tone).connect(body).connect(this.engine).connect(this.out);
    this.tyre = gain(); this.squeal = [filter("bandpass", 820, 14), filter("bandpass", 1240, 18)]; const src = loop(); for (const f of this.squeal) { const g = gain(3.4); src.connect(f).connect(g).connect(this.tyre); } this.tyre.connect(this.out);
    this.hiss = gain(); loop().connect(filter("highpass", 2400)).connect(this.hiss).connect(this.out);
    this.wind = gain(); this.air = filter("lowpass", 400, 0.4); loop().connect(this.air).connect(this.wind).connect(this.out);
    // The turbo sings over the engine.
    this.whistle = gain(); this.spool = c.createOscillator(); this.spool.type = "sine"; this.spool.connect(this.whistle).connect(this.out); this.spool.start();
    this.rub = gain(); loop().connect(filter("bandpass", 3100, 3)).connect(this.rub).connect(this.out);
  }
  mute(m: boolean) { this.muted = m; if (this.c) this.out.gain.setTargetAtTime(m ? 0 : 0.55, this.c.currentTime, 0.04); }
  update(v: Voice, dt: number) {
    const c = this.c; if (!c) return; this.t += dt;
    const now = c.currentTime, set = (p: AudioParam, x: number, k = 0.03) => p.setTargetAtTime(x, now, k), fire = (v.rpm / 60) * 2, on = v.on ? (v.level ?? 1) : 0;
    [0.5, 1, 1.007, 2.01].forEach((k, i) => set(this.osc[i].frequency, fire * k, 0.018)); set(this.engine.gain, on * (0.1 + 0.17 * v.gas + 0.05 * (v.rpm / 7500))); set(this.tone.frequency, 380 + v.gas * 1500 + v.rpm * 0.24); set(this.rasp.gain, 0.05 + v.gas * 0.16 * (v.rpm / 7500));
    const s = on * Math.min(1, v.slide); set(this.tyre.gain, v.snow ? 0 : s * s * 0.34, 0.05); const w = Math.sin(this.t * 7.3) * 40 + Math.sin(this.t * 17) * 22; set(this.squeal[0].frequency, 760 + v.speed * 9 + w); set(this.squeal[1].frequency, 1180 + v.speed * 12 - w); set(this.hiss.gain, s * (v.snow ? 0.2 : 0.045), 0.05);
    const b = v.turbo ?? 0; set(this.spool.frequency, 1900 + 5200 * b, 0.08); set(this.whistle.gain, on * b * b * 0.022, 0.06);
    set(this.wind.gain, on * Math.min(0.3, (v.speed / 45) ** 2 * 0.4)); set(this.air.frequency, 240 + v.speed * 26); set(this.rub.gain, on * v.scrape * 0.4, 0.02);
  }
  private burst(f: number, level: number, time: number, type: BiquadFilterType = "lowpass") { const c = this.c; if (!c) return; const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; b.type = type; b.frequency.value = f; g.gain.setValueAtTime(level, c.currentTime); g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + time); s.connect(b).connect(g).connect(this.out); s.start(0, Math.random(), time); }
  /** The turbo lets its air out when the throttle lifts: a hiss that flutters. */
  blow(k: number) {
    const c = this.c; if (!c) return; const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime, long = 0.22 + 0.2 * k; s.buffer = this.noise; b.type = "bandpass"; b.Q.value = 0.9; b.frequency.setValueAtTime(5200, t); b.frequency.exponentialRampToValueAtTime(1900, t + long);
    const beats = 3 + Math.round(3 * k); g.gain.setValueAtTime(0.001, t); for (let i = 0; i < beats; i++) { const at = t + (long * i) / beats, level = 0.26 * k * (1 - i / beats); g.gain.linearRampToValueAtTime(level, at + 0.012); g.gain.linearRampToValueAtTime(level * 0.35, at + long / beats - 0.004); } g.gain.linearRampToValueAtTime(0.0001, t + long + 0.05); s.connect(b).connect(g).connect(this.out); s.start(0, Math.random(), long + 0.1);
  }
  /** Fuel that burns in the exhaust. */
  bang(k: number) { this.burst(420, 0.55 * k, 0.07); this.burst(1700, 0.2 * k, 0.05, "bandpass"); }
  knock(force: number) { const k = Math.min(1, force / 9); this.burst(260, 0.5 + k, 0.24); this.burst(2300, 0.22 * k + 0.05, 0.3, "bandpass"); }
  private note(f: number, at: number, time: number, level = 0.16) { const c = this.c; if (!c) return; const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at; o.type = "triangle"; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + 0.008); g.gain.exponentialRampToValueAtTime(0.001, t + time); o.connect(g).connect(this.out); o.start(t); o.stop(t + time); }
  beep(go: boolean) { this.note(go ? 880 : 440, 0, go ? 0.6 : 0.22, 0.22); }
  prize(size: number) { [523, 659, 784, 1047].slice(0, 1 + Math.min(3, size)).forEach((f, i) => this.note(f, i * 0.06, 0.32, 0.11)); }
  stop() { void this.c?.close(); this.c = null; this.osc = []; }
}
