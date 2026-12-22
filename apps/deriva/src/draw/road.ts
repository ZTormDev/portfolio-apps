// Asphalt, painted lines, verges and guard rails.
import * as THREE from "three";
import { noise } from "@/world/noise";
import { heightAt, type Road, STEP, verge, type World } from "@/world/world";
import { ballOf, Herd, type Piece } from "./herd";
import { material, type Shared } from "./ink";
import type { Light } from "./light";

export type Curve = { from: number; to: number; mid: number; side: 1 | -1; n: number };
/** The hairpins, counted from the top. */
export function curves(r: Road): Curve[] {
  const out: Curve[] = [];
  for (let i = 0; i < r.n; i++) {
    if (Math.abs(r.k[i]) < 1 / 48) continue;
    const side = Math.sign(r.k[i]) as 1 | -1, from = i;
    let turn = 0;
    while (i < r.n && r.k[i] * side > 1 / 60) turn += Math.abs(r.k[i++]) * STEP;
    if (turn > 2) out.push({ from, to: i, mid: (from + i) >> 1, side, n: out.length + 1 });
  }
  return out;
}

const ROAD = /* glsl */ `
in vec3 W; in vec3 N; in vec2 UVs; in float half_;      // UVs: metres from the centre, metres along
uniform vec2 finish;
void main(){
  float d = UVs.x, s = UVs.y, e = half_-abs(d), px = fwidth(d), py = fwidth(s);
  vec3 n = normalize(N); vec4 b = relief(W), g = texture(grain,W.xz/37.), f = texture(grain,vec2(d/9.,s/130.));
  float shade = sunAt(W,n,cut(.5,b.z));
  // The lanes are a little lighter where the tyres pass. Never enough to look like a shadow.
  float worn = exp(-pow((abs(abs(d)-half_*.5)-.8)*1.35,2.))*.6+(f.x-.5)*.5;
  vec3 day = tarSun*(1.+.075*smoothstep(-.1,.7,worn)), dusk = tarShade*(1.+.1*smoothstep(-.1,.7,worn));
  // Joints: thin lines that pass by and tell you how fast you go.
  float joint = fract(s/8.5+(g.w-.5)*.02)*8.5; float line = (1.-smoothstep(.02,.02+py,abs(joint-4.)))*min(1.,.05/max(py,.05)); day *= 1.-.16*line; dusk *= 1.-.2*line;
  // Earth that the wind leaves at the edges.
  float grit = cut(.0,(.42-e)+(g.z-.5)*1.1);
  day = mix(day,mix(earthMid,tarSun,.2),grit); dusk = mix(dusk,mix(earthShade,rockDeep,.25),grit);
  float snow = snowline<0.?cut(.0,.5+(g.x-.5)*1.6-e*.36+(f.y-.5)*1.4-worn*.4):0.;
  // Paint: yellow double line in the middle, white at the edges.
  float wear = step(.2,texture(grain,W.xz/5.).w), thin = min(1.,.06/px);
  float centre = (1.-smoothstep(.055,.055+px,abs(abs(d)-.16)))*wear*mix(thin,1.,.5), edge = (1.-smoothstep(.06,.06+px,abs(e-.75)))*wear*mix(thin,1.,.5);
  vec3 yellow = mix(lineSun,vec3(1.,.76,.2),.72);
  day = mix(day,yellow,centre); dusk = mix(dusk,mix(lineShade,yellow*.8,.3),centre);
  day = mix(day,lineSun,edge); dusk = mix(dusk,lineShade,edge);
  // Start and finish.
  for(int i=0;i<2;i++){ float t = s-(i==0?finish.x:finish.y); if(abs(t)<1.5&&e>.75){ float c = step(.5,fract((floor(t/.75)+floor(d/.75))*.5)); day = mix(lineSun,tarShade,c); dusk = mix(lineShade,tarShade,c); } }
  day = mix(day,snowSun,snow); dusk = mix(dusk,snowShade,snow);
  vec3 c = mix(dusk,day,shade)*(1.-.42*under(W));
  c += (day*1.15+vec3(.42,.38,.27)*.75)*vec3(1.,.93,.74)*lit(W,n);
  o = vec4(air(c,W),1.);
}`;
const ROADV = /* glsl */ `
in float edge; out vec3 W; out vec3 N; out vec2 UVs; out float half_;
void main(){ W = position; N = normal; UVs = uv; half_ = edge; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.); }`;

/** Plain things by the road: its colour in the sun and the same one, cooler, in the shade. */
export const THING = /* glsl */ `
in vec3 W; in vec3 N; in vec3 C;
void main(){
  vec4 b = relief(W); vec3 n = normalize(N)*(gl_FrontFacing?1.:-1.); float l = dot(n,sun), s = sunAt(W,n,cut(.5,b.z))*smoothstep(-.02,.12,l);
  vec3 cool = C*mix(rockShade,vec3(1.),mix(.42,.2,night))*(.82+.18*n.y), warm = C*mix(vec3(1.),snowSun,.5)*(.72+.34*smoothstep(0.,.75,l)), c = mix(cool,warm,s);
  c += C*vec3(1.,.93,.76)*.8*lit(W,n);
  o = vec4(air(c,W),1.);
}`;
export const THINGV = /* glsl */ `
in vec3 tint; out vec3 W; out vec3 N; out vec3 C;
void main(){ vec4 w = vec4(position,1.); 
#ifdef USE_INSTANCING
  w = instanceMatrix*w; N = mat3(instanceMatrix)*normal;
#else
  N = normal;
#endif
  w = modelMatrix*w; N = normalize(mat3(modelMatrix)*N); W = w.xyz; C = tint; gl_Position = projectionMatrix*viewMatrix*w; }`;

/** Collects boxes and panels into one mesh. */
export class Pile {
  p: number[] = []; n: number[] = []; c: number[] = []; i: number[] = [];
  quad(a: number[], b: number[], c: number[], d: number[], tint: number[]) {
    const o = this.p.length / 3, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(n[0], n[1], n[2]) || 1;
    for (const q of [a, b, c, d]) { this.p.push(q[0], q[1], q[2]); this.n.push(n[0] / l, n[1] / l, n[2] / l); this.c.push(tint[0], tint[1], tint[2]); }
    this.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, a: number, tint: number[]) {
    const c = Math.cos(a), s = Math.sin(a), q = (u: number, v: number, t: number) => [x + (u * w * c - t * d * s) / 2, y + v * h, z + (u * w * s + t * d * c) / 2];
    this.quad(q(-1, 0, 1), q(1, 0, 1), q(1, 1, 1), q(-1, 1, 1), tint); this.quad(q(1, 0, -1), q(-1, 0, -1), q(-1, 1, -1), q(1, 1, -1), tint);
    this.quad(q(1, 0, 1), q(1, 0, -1), q(1, 1, -1), q(1, 1, 1), tint); this.quad(q(-1, 0, -1), q(-1, 0, 1), q(-1, 1, 1), q(-1, 1, -1), tint); this.quad(q(-1, 1, 1), q(1, 1, 1), q(1, 1, -1), q(-1, 1, -1), tint);
  }
  /** Puts another pile after this one. */
  add(o: Pile) { const n = this.p.length / 3; for (const k of ["p", "n", "c"] as const) for (const v of o[k]) this[k].push(v); for (const v of o.i) this.i.push(v + n); }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute("tint", new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i);
    return g;
  }
}
/** Point `e` metres outside the asphalt on one side of the road, over the ground of the verge. */
export function beside(w: World, i: number, side: 0 | 1, e: number, up = 0): [number, number, number] {
  const r = w.road, k = side ? 1 : -1, d = k * (r.w[i] + e), wide = r.w[i] + 1, x = r.x[i] - r.tz[i] * d, z = r.z[i] + r.tx[i] * d;
  return [x, (e < 5.4 ? r.y[i] + r.bank[i] * Math.max(-wide, Math.min(wide, d)) + (e < 0 ? 0 : verge(r, i, side, e)) : heightAt(w.near, x, z)) + up, z];
}
const PART = 60;
/** How the rock is broken: height of each ledge, from the foot to the crest, and how far back it is. */
const LEDGES = [[0, 0], [0.17, 0.12], [0.38, 0.24], [0.6, 0.42], [0.82, 0.56], [1, 0.8]] as const;
/** Lines of the side of the road that are left when it is far: how many rows it skips, which columns stay and from how many metres. */
const SIDES = [{ skip: 1, cols: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], from: 0 }, { skip: 3, cols: [0, 2, 3, 4, 6, 8, 10, 12], from: 240 }, { skip: 6, cols: [0, 3, 8, 12], from: 650 }] as const;
/** One side of the road: gravel, the rock or the edge of the drop, and the first metres of hill. One row per metre. */
function sideOf(w: World, side: 0 | 1) {
  const r = w.road, q = r.sides[side], COLS = 13, rows = r.n * 2 - 1, pos = new Float32Array(rows * COLS * 3), soil = new Float32Array(rows * COLS * 4);
  const mix = (v: ArrayLike<number>, i: number, f: number) => (f ? (v[i] + v[i + 1]) / 2 : v[i]), sign = side ? 1 : -1;
  for (let row = 0; row < rows; row++) {
    const i = row >> 1, f = row & 1, wide = mix(r.w, i, f), L = mix(q.lim, i, f) - wide, k = mix(q.rock, i, f), high = mix(q.high, i, f), end = Math.max(L + 1.6, mix(q.reach, i, f)), tx = mix(r.tx, i, f), tz = mix(r.tz, i, f), cx = mix(r.x, i, f), cz = mix(r.z, i, f), cy = mix(r.y, i, f), bank = mix(r.bank, i, f);
    const road = (e: number) => cy + bank * sign * Math.min(wide + 1, wide + e), drop = (e: number) => (verge(r, i, side, e) * (f ? 0.5 : 1) + (f ? verge(r, i + 1, side, e) * 0.5 : 0));
    for (let c = 0; c < COLS; c++) {
      let e: number, y: number, along = 0;
      if (c < 3) { e = [-0.12, 0.35, L - 0.22][c]; y = road(e) - 0.1 * Math.min(1, Math.max(0, e) / 0.35); }
      else if (c < 9) {
        // On this stretch the profile goes from the edge of a drop to a broken wall, depending on what there is.
        const [t, back] = LEDGES[c - 3], n = noise(row / 2.6 + c * 9.1, c * 1.7 + side * 50), m = noise(row / 1.15 + c * 5.3, c * 3.1 + side * 50), rough = c > 3 ? (n - 0.4) * 0.75 + (m - 0.5) * 0.3 : 0, flat = L + (c - 3) * 0.42;
        e = flat + (L + Math.max(0.03 * (c > 3 ? 1 : 0), back * (0.6 + high * 0.16) + rough * (0.35 + t * 0.65)) - flat) * k; y = road(e) + drop(flat) * (1 - k) + k * high * (t + (c > 3 ? (m - 0.5) * 0.16 : 0)) - (c === 3 ? 0.12 * k : 0); along = c > 3 ? (n - 0.5) * 0.7 * k : 0;
      } else { const start = L + 2.1; e = start + Math.max(0.3, end - start) * [0.2, 0.5, 0.8, 1][c - 9]; y = NaN; }
      const o = row * COLS + c, d = sign * (wide + e), x = cx - tz * d + tx * along, z = cz + tx * d + tz * along; if (Number.isNaN(y)) y = Math.max(e < 5.4 ? road(e) + drop(e) : -1e9, heightAt(w.near, x, z)) + (c === 12 ? -0.5 : 0.06);
      pos[o * 3] = x; pos[o * 3 + 1] = y; pos[o * 3 + 2] = z; soil[o * 4] = [1, 1, 1, 1, 1, 1, 1, 1, 1, 0.75, 0.35, 0, 0][c]; soil[o * 4 + 1] = c > 2 && c < 10 ? Math.min(1, k * 1.3) : 0;
    }
  }
  // Metres measured on the wall itself, along its foot and up its face, so that the drawing of the rock is never stretched.
  let along = 0; const gap = (a: number, b: number) => Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]);
  for (let row = 0; row < rows; row++) { const o = row * COLS; if (row) along += gap(o + 5, o + 5 - COLS); for (let c = 0, up = 0; c < COLS; c++) { if (c > 3) up += gap(o + c, o + c - 1); soil[(o + c) * 4 + 2] = along; soil[(o + c) * 4 + 3] = up; } }
  const weave = (from: number, to: number, skip: number, cols: readonly number[]) => {
    const out: number[] = [], lines: number[] = []; for (let i = from; i < to; i += skip) lines.push(i); lines.push(to);
    for (let l = 0; l + 1 < lines.length; l++) for (let c = 0; c + 1 < cols.length; c++) { const o = lines[l] * COLS + cols[c], n = lines[l] * COLS + cols[c + 1], up = lines[l + 1] * COLS + cols[c], far = lines[l + 1] * COLS + cols[c + 1], turn = (l + c) % 2; out.push(...(side ? (turn ? [o, n, up, n, far, up] : [o, n, far, o, far, up]) : turn ? [o, up, n, n, up, far] : [o, far, n, o, up, far])); }
    return out;
  };
  const all = new THREE.BufferGeometry(); all.setAttribute("position", new THREE.BufferAttribute(pos, 3)); all.setIndex(weave(0, rows - 1, 1, SIDES[0].cols)); all.computeVertexNormals();
  return { pos, soil, normal: all.attributes.normal.array as Float32Array, rows, COLS, weave };
}
function sidesOf(w: World, paint: THREE.Material) {
  const two = [sideOf(w, 0), sideOf(w, 1)], half = two[0].pos.length / 3, long = PART * 2, idx: number[] = [], pieces: Piece[] = [], join = (k: "pos" | "normal" | "soil") => { const v = new Float32Array(two[0][k].length * 2); v.set(two[0][k]); v.set(two[1][k], two[0][k].length); return v; }, g = new THREE.BufferGeometry();
  two.forEach(({ pos, rows, COLS }) => { for (let a = 0; a < rows - 1; a += long) pieces.push({ ball: ballOf(pos, a * COLS, (Math.min(rows - 1, a + long) + 1) * COLS), versions: [] }); });
  for (const { skip, cols, from } of SIDES) two.forEach(({ rows, weave }, s) => { for (let a = 0, i = s * (pieces.length / 2); a < rows - 1; a += long, i++) { const v = weave(a, Math.min(rows - 1, a + long), skip, cols); pieces[i].versions.push({ from, start: idx.length, count: v.length }); for (const n of v) idx.push(n + s * half); } });
  g.setAttribute("position", new THREE.BufferAttribute(join("pos"), 3)); g.setAttribute("normal", new THREE.BufferAttribute(join("normal"), 3)); g.setAttribute("ground", new THREE.BufferAttribute(join("soil"), 4)); g.setAttribute("far_", new THREE.BufferAttribute(new Float32Array(half * 2), 1)); g.setIndex(idx); return new Herd(g, paint, pieces);
}
/** Section of a guard rail: height and how much it comes out towards the road. */
const BEAM = [[0.4, 0], [0.46, 0.055], [0.53, 0.055], [0.59, 0.01], [0.65, 0.055], [0.72, 0.055], [0.78, 0]] as const;

export function makeRoadView(w: World, u: Shared, vergePaint: THREE.Material, light: Light) {
  const r = w.road, group = new THREE.Group(), finish = { value: new THREE.Vector2(-99, -99) }, thing = () => material(u, THING, { vertexShader: THINGV, side: THREE.DoubleSide });
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], edge: number[] = [], idx: number[] = [], road: Piece[] = [], steel = [0.95, 0.94, 0.92];
  // The rails, and a plain band for when they are far.
  const rails = new Pile(), bands = new Pile(), parts: { a: number; b: number; from: number; to: number }[] = [];
  for (let i = 0; i < r.n; i++) { const rx = -r.tz[i], rz = r.tx[i], l = Math.hypot(1, r.bank[i]); for (const t of [-1, 0, 1]) { const d = t * r.w[i]; pos.push(r.x[i] + rx * d, r.y[i] + r.bank[i] * d, r.z[i] + rz * d); nor.push((-rx * r.bank[i]) / l, 1 / l, (-rz * r.bank[i]) / l); uv.push(d, i * STEP); edge.push(r.w[i]); } }
  const place = new Float32Array(pos);
  for (let a = 0; a < r.n - 1; a += PART) {
    const end = Math.min(a + PART, r.n - 1), start = idx.length, from = rails.i.length, thin = bands.i.length;
    for (let i = a; i < end; i++) {
      for (const c of [0, 1]) { const o = i * 3 + c; idx.push(o, o + 1, o + 3, o + 1, o + 4, o + 3); }
      const j = i + 1;
      for (const s of [0, 1] as const) {
        const { lim, rock } = r.sides[s], here = (n: number) => rock[Math.max(0, Math.min(r.n - 1, n))] < 0.75; if (!here(i) || !here(j)) continue;
        // The ends of each stretch go down to the ground.
        const low = (n: number) => (here(n - 1) && here(n + 1) ? 1 : 0.35), sign = s ? 1 : -1, at = (n: number, y: number, out: number) => { const d = sign * (lim[n] - out); return [r.x[n] - r.tz[n] * d, r.y[n] + r.bank[n] * d + y * low(n), r.z[n] + r.tx[n] * d]; };
        const band = (pile: Pile, y0: number, o0: number, y1: number, o1: number) => { if (s) pile.quad(at(i, y0, o0), at(j, y0, o0), at(j, y1, o1), at(i, y1, o1), steel); else pile.quad(at(j, y0, o0), at(i, y0, o0), at(i, y1, o1), at(j, y1, o1), steel); };
        for (let q = 0; q + 1 < BEAM.length; q++) band(rails, BEAM[q][0], BEAM[q][1], BEAM[q + 1][0], BEAM[q + 1][1]); band(bands, 0.38, 0.03, 0.8, 0.03);
        if (i % 2 === 0) { const [x, , z] = at(i, 0, -0.1), y = beside(w, i, s, lim[i] - r.w[i] + 0.1)[1] - 0.6; rails.box(x, y, z, 0.1, r.y[i] + r.bank[i] * sign * lim[i] + 0.74 * low(i) - y, 0.14, Math.atan2(r.tz[i], r.tx[i]), [0.68, 0.64, 0.64]); }
        if (i % 6 === 0) { const [x, y, z] = at(i, 0.78, 0); rails.box(x, y, z, 0.05, 0.11, 0.12, Math.atan2(r.tz[i], r.tx[i]), [1, 0.42, 0.16]); }
      }
    }
    const ball = ballOf(place, a * 3, (end + 1) * 3); road.push({ ball, versions: [{ from: 0, start, count: idx.length - start }] }); parts.push({ a: from, b: rails.i.length, from: thin, to: bands.i.length });
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(place, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("edge", new THREE.Float32BufferAttribute(edge, 1)); g.setIndex(idx);
  const many = rails.i.length, sides = sidesOf(w, vergePaint), asphalt = new Herd(g, material(u, ROAD, { vertexShader: ROADV, uniforms: { finish } }), road); rails.add(bands);
  const steelwork = new Herd(rails.geometry(), thing(), road.map(({ ball }, k) => ({ ball: new THREE.Sphere(ball.center, ball.radius + 3), versions: [{ from: 0, start: parts[k].a, count: parts[k].b - parts[k].a }, { from: 230, start: many + parts[k].from, count: parts[k].to - parts[k].from }] })));
  // First what hides the most.
  asphalt.renderOrder = steelwork.renderOrder = -5; sides.renderOrder = -4; group.add(light.cast(asphalt), light.cast(steelwork), light.cast(sides));
  return { group, finish, thing };
}
