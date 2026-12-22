// What stands by the road: boards with the number of each curve, chevrons, boulders and the chairlift that crosses the pass.
import * as THREE from "three";
import { dice } from "@/world/noise";
import { heightAt, type World } from "@/world/world";
import { ballOf, Herd, type Piece } from "./herd";
import { material, type Shared } from "./ink";
import type { Light } from "./light";
import { beside, type Curve, Pile, THING, THINGV } from "./road";

const SIGN = THING.replace("in vec3 C;", "in vec2 T; uniform sampler2D board;").replace("vec4 b = relief(W);", "vec4 q = texture(board,T); vec3 C = q.rgb; if(q.a<.5) discard; vec4 b = relief(W);");
const SIGNV = THINGV.replace("in vec3 tint;", "in vec2 uv;").replace("out vec3 C;", "out vec2 T;").replace("C = tint;", "T = uv;").replace("in vec2 uv;", "");

/** Every curve has its board: 6 × 4 drawings plus a chevron. */
function boards(list: Curve[]) {
  const c = document.createElement("canvas"), g = c.getContext("2d")!, face = getComputedStyle(document.documentElement).getPropertyValue("--font-poster") || "sans-serif", S = 170;
  c.width = S * 6; c.height = S * 5;
  const cell = (i: number, draw: () => void) => { g.save(); g.translate((i % 6) * S, Math.floor(i / 6) * S); draw(); g.restore(); };
  list.forEach((k, i) => cell(i, () => {
    g.fillStyle = "#fbf6e6"; g.fillRect(8, 8, S - 16, S - 16); g.fillStyle = "#1d6a4f"; g.fillRect(15, 15, S - 30, S - 30); g.fillStyle = "#fbf6e6"; g.textAlign = "center"; g.textBaseline = "alphabetic";
    g.font = `600 27px ${face}`; g.fillText("CURVA", S / 2, 48); g.font = `800 104px ${face}`; g.fillText(String(k.n), S / 2, 139);
  }));
  for (const side of [0, 1]) cell(28 + side, () => { g.fillStyle = "#ffc52e"; g.fillRect(24, 4, S - 48, S - 8); g.fillStyle = "#23222b"; g.beginPath(); const f = (x: number) => (side ? S - x : x); g.moveTo(f(48), 22); g.lineTo(f(88), 22); g.lineTo(f(128), S / 2); g.lineTo(f(88), S - 22); g.lineTo(f(48), S - 22); g.lineTo(f(88), S / 2); g.fill(); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; t.flipY = false; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
export function makeProps(w: World, u: Shared, thing: () => THREE.ShaderMaterial, list: Curve[], light: Light) {
  const group = new THREE.Group(), r = w.road, pile = new Pile(), pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [], roll = dice(60);
  const board = (i: number, side: 0 | 1, high: number, size: number, cell: number, behind: number) => {
    // Behind the rail, or on top of the rock.
    const e = r.sides[side].lim[i] - r.w[i] + behind + (r.sides[side].rock[i] > 0.4 ? 0.7 : 0), [x, y, z] = beside(w, i, side, e, -0.05), rx = -r.tz[i], rz = r.tx[i], o = pos.length / 3, u0 = (cell % 6) / 6, v0 = Math.floor(cell / 6) / 5;
    for (const [a, b] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { pos.push(x + (rx * a * size) / 2, y + high + b * size, z + (rz * a * size) / 2); nor.push(-r.tx[i], 0, -r.tz[i]); uv.push(u0 + (a + 1) / 12, v0 + (1 - b) / 5); }
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3); pile.box(x + r.tx[i] * 0.06, y - 0.6, z + r.tz[i] * 0.06, 0.09, high + size + 0.5, 0.07, Math.atan2(rz, rx), [0.72, 0.7, 0.7]);
  };
  for (const c of list) {
    const out = c.side > 0 ? 0 : 1, start = Math.max(0, c.from - 9), free = r.sides[out].rock[start] < 0.5 ? out : r.sides[1 - out].rock[start] < 0.5 ? ((1 - out) as 0 | 1) : out;
    board(start, free, r.sides[free].rock[start] > 0.4 ? 0.7 : 1.5, 1.5, c.n - 1, 0.95);
    for (let i = c.from + 3; i < c.to - 2; i += 4) board(i, out, r.sides[out].rock[i] > 0.4 ? 0.25 : 1.05, 0.8, 28 + (c.side > 0 ? 0 : 1), 0.32);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const map = boards(list); group.add(light.cast(new THREE.Mesh(g, material(u, SIGN, { vertexShader: SIGNV, uniforms: { board: { value: map } }, side: THREE.DoubleSide }))));

  // Boulders that rolled down the slopes, gathered by stretches of road. In each one the big ones go first: from far away only those are drawn.
  const rock = new THREE.IcosahedronGeometry(1, 0), p = rock.attributes.position as THREE.BufferAttribute, seen = new Map<string, number>(), LONG = 50, FAR = [[0, 0], [150, 0.45], [420, 1.1], [1000, 9]] as const;
  for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(2)).join(), s = seen.get(k) ?? 0.72 + roll() * 0.5; seen.set(k, s); p.setXYZ(i, p.getX(i) * s, p.getY(i) * s * 0.8, p.getZ(i) * s); }
  rock.computeVertexNormals();
  const spots: { size: number; at: THREE.Matrix4 }[][] = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(); let count = 0;
  for (let t = 0; t < 16000 && count < 1500; t++) {
    const i = Math.floor(roll() * r.n), d = (roll() - 0.5) * 2, off = Math.sign(d) * (r.w[i] + 6.2 + Math.abs(d) ** 2 * 60), x = r.x[i] - r.tz[i] * off, z = r.z[i] + r.tx[i] * off, col = Math.round((x - w.near.x) / w.near.cell), row = Math.round((z - w.near.z) / w.near.cell);
    if (col < 1 || row < 1 || col >= w.near.n || row >= w.near.n || w.edge[row * w.near.n + col] < 6) continue;
    const s = 0.18 + roll() ** 5 * 2.6; if (s > 0.8 && w.edge[row * w.near.n + col] < 8) continue;
    (spots[Math.floor(i / LONG)] ??= []).push({ size: s, at: m.compose(new THREE.Vector3(x, heightAt(w.near, x, z) + s * 0.2, z), q.setFromEuler(e.set(roll() * 6, roll() * 6, roll() * 6)), new THREE.Vector3(s, s, s)).clone() }); count++;
  }
  const paint = material(u, THING.replace("vec4 b = relief(W);", "vec3 C = W.y>snowline&&N.y>.35?snowSun:mix(rockSun,earthSun,.4); vec4 b = relief(W);").replace("in vec3 C;", ""), { vertexShader: THINGV.replace("in vec3 tint;", "").replace("out vec3 C;", "").replace("C = tint;", ""), side: THREE.DoubleSide }), each = p.count, sp = new Float32Array(count * each * 3), sn = new Float32Array(count * each * 3), pieces: Piece[] = [], v3 = new THREE.Vector3(), n3 = new THREE.Matrix3(); let o3 = 0;
  for (const group of spots) {
    if (!group) continue; group.sort((a, b) => b.size - a.size); const start = o3;
    for (const { at } of group) { n3.getNormalMatrix(at); for (let i = 0; i < each; i++, o3++) { v3.fromBufferAttribute(p, i).applyMatrix4(at).toArray(sp, o3 * 3); v3.fromBufferAttribute(rock.attributes.normal, i).applyMatrix3(n3).normalize().toArray(sn, o3 * 3); } }
    pieces.push({ ball: ballOf(sp, start, o3), versions: FAR.map(([from, size]) => ({ from, start, count: group.filter((g) => g.size >= size).length * each })) });
  }
  const heap = new THREE.BufferGeometry(); heap.setAttribute("position", new THREE.BufferAttribute(sp, 3)); heap.setAttribute("normal", new THREE.BufferAttribute(sn, 3)); heap.setIndex(new THREE.BufferAttribute(Uint32Array.from({ length: o3 }, (_, i) => i), 1));
  const stones = new Herd(heap, paint, pieces); stones.renderOrder = -4; group.add(light.cast(stones)); rock.dispose();

  // Chairlift: straight over the hairpins, from the valley to the lake.
  const at = (s: number, d: number) => { const i = Math.min(r.n - 1, Math.round(s / 2)); return [r.x[i] - r.tz[i] * d, r.z[i] + r.tx[i] * d]; }, [ax, az] = at(7700, 30), [bx, bz] = at(4480, -40), far = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / far, dz = (bz - az) / far, tops: number[][] = [], tone = [0.86, 0.84, 0.8], red = [0.86, 0.3, 0.2];
  const clear = (x: number, z: number) => w.edge[Math.round((z - w.near.z) / w.near.cell) * w.near.n + Math.round((x - w.near.x) / w.near.cell)];
  for (let k = 0; k <= Math.floor(far / 105); k++) {
    let t = k * 105; for (const o of [0, 8, -8, 16, -16, 24, -24, 32]) if (clear(ax + dx * (t + o), az + dz * (t + o)) > 4) { t += o; break; }
    const x = ax + dx * t, z = az + dz * t, y = heightAt(w.near, x, z), H = 11, turn = Math.atan2(dz, dx);
    pile.box(x, y - 1, z, 0.62, H + 1.4, 0.62, turn, tone); pile.box(x, y - 1, z, 1.5, 1.5, 1.5, turn, [0.7, 0.67, 0.65]); pile.box(x, y + H, z, 0.42, 0.42, 6.2, turn, tone);
    for (const s of [-1, 1]) pile.box(x - dz * s * 2.9, y + H + 0.36, z + dx * s * 2.9, 3, 0.3, 0.24, turn, red);
    tops.push([x, y + H + 0.7, z]);
  }
  const wire: number[] = [], path: [number[], number[]] = [[], []];
  for (const s of [-1, 1]) for (let k = 0; k + 1 < tops.length; k++) for (let j = 0; j < 12; j++) {
    const f = (t: number) => [tops[k][0] + (tops[k + 1][0] - tops[k][0]) * t - dz * s * 2.9, tops[k][1] + (tops[k + 1][1] - tops[k][1]) * t - 4 * t * (1 - t) * 3.4, tops[k][2] + (tops[k + 1][2] - tops[k][2]) * t + dx * s * 2.9];
    wire.push(...f(j / 12), ...f((j + 1) / 12)); path[s < 0 ? 0 : 1].push(...f(j / 12));
  }
  const line = new THREE.BufferGeometry(); line.setAttribute("position", new THREE.Float32BufferAttribute(wire, 3)); line.setAttribute("normal", new THREE.Float32BufferAttribute(new Float32Array(wire.length), 3)); line.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((wire.length / 3) * 2), 2));
  group.add(new THREE.LineSegments(line, material(u, "in vec3 W; void main(){ o = vec4(air(rockDeep,W),1.); }")));
  // Double chairs that travel on the cable.
  const seat = new Pile(), steel = [0.5, 0.48, 0.52], bar = (x: number, y: number, z: number, w: number, h: number, d: number, tint = steel) => seat.box(x, y, z, w, h, d, 0, tint);
  bar(0, -0.1, 0.36, 0.08, 0.1, 0.8); bar(0, -2.3, 0.74, 0.08, 2.3, 0.08); bar(0, -2.55, 0, 0.5, 0.07, 1.36, red);
  for (const y of [-2.38, -2.14]) bar(-0.27, y, 0, 0.06, 0.17, 1.36, red);
  for (const z of [-0.7, 0.7]) { bar(-0.27, -2.55, z, 0.06, 0.64, 0.06); bar(0, -2.3, z, 0.54, 0.05, 0.07); bar(0.27, -3, z * 0.8, 0.045, 0.72, 0.045); }
  bar(0.27, -3, 0, 0.06, 0.06, 1.16);
  const COUNT = 64, chairs = new THREE.InstancedMesh(seat.geometry(), thing(), COUNT), half = COUNT / 2; chairs.frustumCulled = false; group.add(chairs);
  group.add(light.cast(new THREE.Mesh(pile.geometry(), thing())));
  const turnQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.atan2(dz, dx)), back = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI - Math.atan2(dz, dx)), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
  let moved = -1;
  return {
    group,
    move(time: number) {
      if (Math.abs(time - moved) < 0.02) return; moved = time;
      for (let c = 0; c < COUNT; c++) {
        const s = c < half ? 0 : 1, P = path[s], n = P.length / 3 - 1; let t = ((c % half) / half + time * 0.0016) % 1; if (s) t = 1 - t;
        const f = t * n, i = Math.min(n - 1, Math.floor(f)), k = f - i; v.set(P[i * 3] + (P[i * 3 + 3] - P[i * 3]) * k, P[i * 3 + 1] + (P[i * 3 + 4] - P[i * 3 + 1]) * k, P[i * 3 + 2] + (P[i * 3 + 5] - P[i * 3 + 2]) * k);
        chairs.setMatrixAt(c, m.compose(v, s ? back : turnQ, one));
      }
      chairs.instanceMatrix.needsUpdate = true;
    },
  };
}
