// Value noise without tables, the same every time.
const hash = (x: number, y: number) => {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export function noise(x: number, y: number) {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  const p = hash(i, j), q = hash(i + 1, j), r = hash(i, j + 1), s = hash(i + 1, j + 1);
  return p + (q - p) * a + (r - p) * b + (p - q - r + s) * a * b;
}
/** Sharp crests, like broken rock. */
export function ridges(x: number, y: number, octaves = 4) {
  let sum = 0, amp = 0.5;
  for (let o = 0; o < octaves; o++) {
    const n = 1 - Math.abs(noise(x, y) * 2 - 1);
    sum += n * n * amp;
    const t = x * 1.62 - y * 1.21;
    y = x * 1.21 + y * 1.62 + 7.3; x = t + 3.1; amp *= 0.5;
  }
  return sum;
}
export function dice(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
