// The world in a few big meshes. Each one holds many pieces, and every camera draws, with a single order, only those that it sees.
import * as THREE from "three";

/** A piece: the ball that wraps it and its triangles, from the finest version to the coarsest. Each version is good enough from some metres away. */
export type Piece = { ball: THREE.Sphere; versions: { from: number; start: number; count: number }[] };
/** What the last camera that looked is going to draw. A herd and its shadow share it. */
type List = { starts: Int32Array; counts: Int32Array; n: number };
/** Pieces are drawn by distance, in these bands, so that what is close hides the rest before it is painted. */
const BANDS = [0, 120, 420, Infinity];

export class Herd extends THREE.Mesh {
  /** With this mark three.js draws many stretches of the index in one order. */
  readonly isBatchedMesh = true; readonly _matricesTexture = null; readonly _indirectTexture = null; readonly _colorsTexture = null;
  private balls: Float32Array; private from: Float32Array; private first: Int32Array; private size: Int32Array; private most: number; private seen: Int32Array; private far: Float32Array; private bytes: number;
  constructor(geometry: THREE.BufferGeometry, paint: THREE.Material, private pieces: Piece[], private list: List = { starts: new Int32Array(pieces.length), counts: new Int32Array(pieces.length), n: 0 }) {
    super(geometry, paint); const n = pieces.length, most = (this.most = Math.max(1, ...pieces.map((p) => p.versions.length))); this.bytes = geometry.index!.array.BYTES_PER_ELEMENT; this.frustumCulled = false; this.matrixAutoUpdate = false;
    this.balls = new Float32Array(pieces.flatMap(({ ball: b }) => [b.center.x, b.center.y, b.center.z, b.radius])); this.from = new Float32Array(n * most).fill(Infinity); this.first = new Int32Array(n * most); this.size = new Int32Array(n * most); this.seen = new Int32Array(n); this.far = new Float32Array(n);
    pieces.forEach((p, i) => p.versions.forEach((v, k) => { this.from[i * most + k] = v.from; this.first[i * most + k] = v.start; this.size[i * most + k] = v.count; }));
  }
  get _multiDrawStarts() { return this.list.starts; }
  get _multiDrawCounts() { return this.list.counts; }
  get _multiDrawCount() { return this.list.n; }
  /** The same pieces with another paint: always those that this one has chosen. */
  twin(paint: THREE.Material) { return new Herd(this.geometry, paint, this.pieces, this.list); }
  /** Chooses what a camera sees, given its six planes. The size of the triangles depends on how far the eye of the game is, for the shadows too. */
  choose(planes: Float32Array, eye: THREE.Vector3) {
    const { balls: b, from, first, size, most, seen, far, bytes, list } = this, { starts, counts } = list, total = this.pieces.length; let n = 0, k = 0;
    for (let i = 0, o = 0; i < total; i++, o += 4) {
      let out = false; for (let p = 0; p < 24 && !out; p += 4) out = planes[p] * b[o] + planes[p + 1] * b[o + 1] + planes[p + 2] * b[o + 2] + planes[p + 3] < -b[o + 3];
      if (!out) { seen[n] = i; far[n++] = Math.max(0, Math.sqrt((b[o] - eye.x) ** 2 + (b[o + 1] - eye.y) ** 2 + (b[o + 2] - eye.z) ** 2) - b[o + 3]); }
    }
    for (let band = 0; band < 3; band++) for (let j = 0; j < n; j++) {
      const d = far[j]; if (d < BANDS[band] || d >= BANDS[band + 1]) continue;
      let v = seen[j] * most; for (const end = v + most - 1; v < end && d >= from[v + 1]; ) v++;
      const s = first[v] * bytes, c = size[v]; if (!c) continue;
      if (k && starts[k - 1] + counts[k - 1] * bytes === s) counts[k - 1] += c; else { starts[k] = s; counts[k++] = c; }
    }
    list.n = k; this.visible = k > 0;
  }
}

/** Ball around some points of a mesh. */
export function ballOf(pos: Float32Array, from: number, to: number) {
  const box = new THREE.Box3(), v = new THREE.Vector3(), b = new THREE.Sphere(); for (let i = from; i < to; i++) box.expandByPoint(v.fromArray(pos, i * 3));
  box.getCenter(b.center); let r = 0; for (let i = from; i < to; i++) r = Math.max(r, v.fromArray(pos, i * 3).distanceToSquared(b.center)); b.radius = Math.sqrt(r); return b;
}

/** Before each camera draws, tells the herds what it can see. */
export class Sieve {
  private herds: Herd[] = []; private view = new THREE.Frustum(); private m = new THREE.Matrix4(); private planes = new Float32Array(24);
  constructor(groups: THREE.Object3D[]) { for (const g of groups) for (const o of g.children) if (o instanceof Herd) this.herds.push(o); }
  apply(cam: THREE.Camera, eye: THREE.Vector3) {
    this.view.setFromProjectionMatrix(this.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)).planes.forEach(({ normal: n, constant: c }, i) => { const p = this.planes, o = i * 4; p[o] = n.x; p[o + 1] = n.y; p[o + 2] = n.z; p[o + 3] = c; });
    for (const h of this.herds) h.choose(this.planes, eye);
  }
}
