import { blank, isBlank, rest, STEPS, TONAL, TRACKS, type Master, type Song } from "@/engine/song";

/** A whole song in a few hundred characters: only as many bits as each value needs. */
class Bits {
  private b: number[] = [];
  private i = 0;
  constructor(text = "") {
    const raw = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
    for (let k = 0; k < raw.length; k++) for (let j = 7; j >= 0; j--) this.b.push((raw.charCodeAt(k) >> j) & 1);
  }
  put(v: number, n: number) {
    for (let j = n - 1; j >= 0; j--) this.b.push((v >> j) & 1);
  }
  get(n: number) {
    if (this.i + n > this.b.length) throw new Error("short");
    let v = 0;
    while (n--) v = v * 2 + this.b[this.i++];
    return v;
  }
  toString() {
    let s = "";
    for (let k = 0; k < this.b.length; k += 8) s += String.fromCharCode(Array.from({ length: 8 }, (_, j) => (this.b[k + j] ?? 0) << (7 - j)).reduce((a, x) => a | x, 0));
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
}
const MASTER: (keyof Master)[] = ["pump", "tape", "filter", "echo", "hall"];
const to = (v: number, n: number) => Math.round(v * (2 ** n - 1));

export function pack(s: Song) {
  const b = new Bits();
  b.put(1, 4);
  b.put(Math.round(s.bpm) - 50, 8);
  b.put(to(s.swing, 6), 6);
  b.put(s.root, 4);
  b.put(s.scale, 3);
  b.put(s.dye, 3);
  for (const k of MASTER) b.put(to(s.master[k], 6), 6);
  s.knobs.forEach((t) => t.forEach((v) => b.put(to(v, 6), 6)));
  s.mute.forEach((m) => b.put(m ? 1 : 0, 1));
  for (const p of s.patterns) {
    b.put(isBlank(p) ? 0 : 1, 1);
    if (isBlank(p)) continue;
    p.forEach((t, i) => {
      const any = t.some((x) => x.v);
      b.put(any ? 1 : 0, 1);
      if (!any) return;
      for (const x of t) {
        b.put(x.v, 2);
        if (!x.v) continue;
        b.put(x.p, 2);
        b.put(x.r - 1, 2);
        if (i < TONAL) continue;
        b.put(x.n, 4);
        b.put(x.len - 1, 4);
        b.put(x.g ? 1 : 0, 1);
      }
    });
  }
  return b.toString();
}

export function unpack(text: string, name: string): Song | null {
  try {
    const b = new Bits(text);
    if (b.get(4) !== 1) return null;
    const song: Song = {
      name, bpm: b.get(8) + 50, swing: b.get(6) / 63, root: Math.min(11, b.get(4)), scale: Math.min(4, b.get(3)), dye: Math.min(5, b.get(3)),
      master: Object.fromEntries(MASTER.map((k) => [k, b.get(6) / 63])) as Master, knobs: [], mute: [], patterns: [],
    };
    song.bpm = Math.min(200, song.bpm);
    song.knobs = TRACKS.map(() => Array.from({ length: 7 }, () => b.get(6) / 63));
    song.mute = TRACKS.map(() => b.get(1) === 1);
    for (let k = 0; k < 4; k++) {
      const p = blank();
      song.patterns.push(p);
      if (!b.get(1)) continue;
      for (let i = 0; i < TRACKS.length; i++) {
        if (!b.get(1)) continue;
        for (let j = 0; j < STEPS; j++) {
          const x = rest();
          x.v = b.get(2);
          if (x.v) {
            x.p = b.get(2);
            x.r = b.get(2) + 1;
            if (i >= TONAL) {
              x.n = Math.min(11, b.get(4));
              x.len = b.get(4) + 1;
              x.g = b.get(1) === 1;
            }
          }
          p[i][j] = x;
        }
      }
    }
    return song;
  } catch {
    return null;
  }
}
