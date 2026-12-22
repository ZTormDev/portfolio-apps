import { BufferAttribute, InstancedBufferGeometry } from "three";

/** Outlines cut from sheet metal, as a radius for every angle. All of them leave room for a picture. */
const OUTLINES: ((a: number) => number)[] = [
  () => 1,
  // leaf
  (a) => 1.12 / Math.pow(Math.pow(Math.abs(Math.cos(a - 0.5)), 1.7) + Math.pow(Math.abs(Math.sin(a - 0.5)) * 1.25, 1.85), 0.56),
  // soft triangle
  (a) => 0.98 + 0.13 * Math.cos(3 * (a + 0.45)),
  // pebble
  (a) => 0.99 + 0.1 * Math.cos(2 * (a - 0.7)) + 0.055 * Math.sin(3 * a),
  // sail
  (a) => 0.98 + 0.12 * Math.cos(a - 1.1) + 0.1 * Math.cos(2 * (a - 1.1)) + 0.045 * Math.cos(3 * (a - 1.1)),
];
export const SHAPES = OUTLINES.length;

export function plate(shape: number) {
  const N = 56;
  const T = 0.06;
  const f = OUTLINES[shape];
  const pos: number[] = [];
  const nor: number[] = [];
  const index: number[] = [];
  const put = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => {
    pos.push(x, y, z);
    nor.push(nx, ny, nz);
    return pos.length / 3 - 1;
  };
  const rim = Array.from({ length: N }, (_, i) => {
    const a = (i / N) * Math.PI * 2;
    const p = (b: number) => [f(b) * Math.cos(b), f(b) * Math.sin(b)];
    const [x, y] = p(a);
    const [x1, y1] = p(a + 0.02);
    const [x0, y0] = p(a - 0.02);
    const l = Math.hypot(y1 - y0, x0 - x1);
    return { x, y, nx: (y1 - y0) / l, ny: (x0 - x1) / l };
  });
  // front, rounded edge, side, rounded edge, back
  const rings = [
    { k: 0.975, z: T, side: 0, up: 1 },
    { k: 0.975, z: T, side: 0.35, up: 1 },
    { k: 1, z: T * 0.55, side: 1, up: 0.35 },
    { k: 1, z: -T * 0.55, side: 1, up: -0.35 },
    { k: 0.975, z: -T, side: 0.35, up: -1 },
    { k: 0.975, z: -T, side: 0, up: -1 },
  ].map((r) =>
    rim.map((p) => {
      const l = Math.hypot(r.side, r.up);
      return put(p.x * r.k, p.y * r.k, r.z, (p.nx * r.side) / l, (p.ny * r.side) / l, r.up / l);
    }),
  );
  const front = put(0, 0, T, 0, 0, 1);
  const back = put(0, 0, -T, 0, 0, -1);
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N;
    index.push(front, rings[0][i], rings[0][j], back, rings[5][j], rings[5][i]);
    for (let r = 1; r < 4; r++) index.push(rings[r][i], rings[r + 1][i], rings[r][j], rings[r][j], rings[r + 1][i], rings[r + 1][j]);
  }
  const g = new InstancedBufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("normal", new BufferAttribute(new Float32Array(nor), 3));
  g.setIndex(index);
  return g;
}

/** Unit wire: x goes round it, y runs along it. The vertex shader bends it. */
export function wire(steps: number, sides: number) {
  const pos: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= steps; i++) for (let j = 0; j < sides; j++) pos.push((j / sides) * Math.PI * 2, i / steps, 0);
  for (let i = 0; i < steps; i++)
    for (let j = 0; j < sides; j++) {
      const a = i * sides + j;
      const b = i * sides + ((j + 1) % sides);
      index.push(a, a + sides, b, b, a + sides, b + sides);
    }
  const g = new InstancedBufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(index);
  return g;
}
