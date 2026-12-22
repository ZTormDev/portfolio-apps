// Smoke, dust, sparks and the rubber left on the road.
import * as THREE from "three";
import { dice } from "@/world/noise";
import { BASE, material, type Shared } from "./ink";

const PUFF = /* glsl */ `
in vec3 W; in vec2 Q; in vec2 K; flat in vec4 D; flat in vec3 S;     // D: size, age, seed, kind. K: sun and headlights on it
void main(){
  if(D.w>1.5&&D.w<2.5){ if(abs(Q.x)>.5) discard; o = vec4(mix(vec3(1.,.55,.1),vec3(1.,.95,.7),1.-D.y),1.); return; }
  float r = length(Q); vec4 g = texture(grain,Q*.11+vec2(D.z*7.3,D.z*3.1)), h = texture(grain,Q*.05+vec2(D.z*3.7,D.z*9.1)+D.y*.05);
  float edge = r+(g.x-.5)*.62+(h.z-.5)*.4+(g.z-.5)*.34+smoothstep(.8,1.,r)*.9;
  if(edge>.86||g.y*.6+h.x*.4<D.y*D.y*1.02-.12) discard;
  float sh = cut(.5,K.x+(g.x-.5)*.3);
  vec3 a = D.w>.5?mix(earthSun,snowSun,step(snowline,0.)):smokeSun, b = D.w>.5?mix(earthMid,snowShade,step(snowline,0.)):smokeShade;
  float l = cut(-.02,dot(Q,normalize(S.xy+vec2(0.,.9)))+(g.x-.5)*.8+(h.y-.5)*.7+(g.z-.5)*.4);
  vec3 c = mix(b,a,l);
  c = mix(mix(b,rockShade,.42+.25*(1.-l)),c,sh);
  c = mix(c,mix(a,vec3(1.,.92,.7),.5),K.y*.8);
  o = vec4(air(c,W),1.);
}`;
// The light is asked for at the four corners and not at every pixel: there are hundreds of puffs, one over another.
const PUFFV = /* glsl */ `${BASE}
in vec3 at; in vec4 data; in vec3 dir; out vec3 W; out vec2 Q; out vec2 K; flat out vec4 D; flat out vec3 S;
void main(){
  vec3 r = vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), u = vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
  Q = position.xy; D = data; float near = data.w>1.5?1.:mix(.25,1.,smoothstep(2.5,10.5,distance(at,cameraPosition))); S = vec3(dot(sun,r),dot(sun,u),sun.y); vec3 w = at;
  if(data.w>1.5&&data.w<2.5){ vec3 k = normalize(dir+1e-4), s = normalize(cross(k,normalize(cameraPosition-at))); w += k*position.y*data.x*6.+s*position.x*data.x*.5; }
  else { float a = data.z*6.28, c = cos(a), s = sin(a); w += (r*position.x+u*position.y)*data.x*near; Q = position.xy; }
  W = w; K = vec2(0.); if(data.w<1.5){ vec3 p = mix(at,w,.7); K = vec2(sunAt(p,vec3(0.,1.,0.),smoothstep(.45,.55,relief(p).z)),lit(p,-normalize(p-lamp))); }
  gl_Position = projectionMatrix*viewMatrix*vec4(w,1.); }`;
type Bit = { x: number; y: number; z: number; vx: number; vy: number; vz: number; size: number; grow: number; age: number; life: number; seed: number; kind: number };
export class Smoke {
  mesh: THREE.Mesh; private bits: Bit[] = []; private geo = new THREE.InstancedBufferGeometry(); private at; private data; private dir; private roll = dice(7);
  constructor(u: Shared, private max = 640) {
    this.geo.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); this.geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.at = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3); this.data = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.dir = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    for (const a of [this.at, this.data, this.dir]) a.setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute("at", this.at); this.geo.setAttribute("data", this.data); this.geo.setAttribute("dir", this.dir); this.geo.instanceCount = 0;
    this.mesh = new THREE.Mesh(this.geo, material(u, PUFF, { vertexShader: PUFFV, side: THREE.DoubleSide })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6;
  }
  /** Kind 0 is tyre smoke, 1 dust and 2 sparks. */
  puff(kind: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, power = 1) {
    const r = this.roll, j = (k: number) => (r() - 0.5) * k; if (this.bits.length >= this.max) this.bits.shift();
    if (kind === 2) this.bits.push({ x, y, z, vx: vx + j(5), vy: vy + r() * 3, vz: vz + j(5), size: 0.02 + r() * 0.025, grow: 0, age: 0, life: 0.25 + r() * 0.4, seed: r(), kind });
    else this.bits.push({ x: x + j(0.3), y: y + 0.15, z: z + j(0.3), vx: vx + j(1.6), vy: vy + 0.5 + r() * 0.7, vz: vz + j(1.6), size: 0.28 + r() * 0.2, grow: (0.75 + r() * 0.95) * (0.5 + power * 0.65), age: 0, life: (0.6 + r() * 0.95) * (0.6 + 0.6 * power), seed: r(), kind });
  }
  clear() { this.bits = []; }
  update(dt: number) {
    let n = 0; const a = this.at.array as Float32Array, d = this.data.array as Float32Array, k = this.dir.array as Float32Array;
    this.bits = this.bits.filter((b) => (b.age += dt) < b.life);
    for (const b of this.bits) {
      const f = b.kind === 2 ? 0.6 : 2.6, e = Math.exp(-dt * f); b.vx *= e; b.vz *= e; b.vy = b.kind === 2 ? b.vy - 9.8 * dt : b.vy * e + 0.25 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      const t = b.age / b.life; a[n * 3] = b.x; a[n * 3 + 1] = b.y; a[n * 3 + 2] = b.z; d[n * 4] = b.size + b.grow * Math.sqrt(t); d[n * 4 + 1] = t; d[n * 4 + 2] = b.seed; d[n * 4 + 3] = b.kind; k[n * 3] = b.vx; k[n * 3 + 1] = b.vy; k[n * 3 + 2] = b.vz; n++;
    }
    this.geo.instanceCount = n; this.mesh.visible = n > 0; for (const t of [this.at, this.data, this.dir]) { t.clearUpdateRanges(); t.addUpdateRange(0, n * t.itemSize); t.needsUpdate = n > 0; }
  }
}

const RUBBER = /* glsl */ `in vec3 W; in vec2 UVs; void main(){ float g = texture(grain,W.xz/2.3).x, k = UVs.y; if(g*.55>k*2.4) discard; o = vec4(mix(vec3(1.),mix(tarShade/tarSun,vec3(1.),.08),min(1.,k*1.6)),1.); }`;
const RUBBERV = /* glsl */ `in float strong; out vec3 W; out vec2 UVs; void main(){ W = position; UVs = vec2(0.,strong); gl_Position = projectionMatrix*viewMatrix*vec4(position,1.); }`;
export class Rubber {
  mesh: THREE.Mesh; private pos; private strong; private next = 0; private last: ({ l: number[]; r: number[]; k: number } | null)[] = Array(8).fill(null);
  constructor(u: Shared, private max = 8000) {
    const g = new THREE.BufferGeometry(), idx = new Uint32Array(max * 6);
    this.pos = new THREE.BufferAttribute(new Float32Array(max * 12), 3).setUsage(THREE.DynamicDrawUsage); this.strong = new THREE.BufferAttribute(new Float32Array(max * 4), 1).setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < max; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2], i * 6);
    g.setAttribute("position", this.pos); g.setAttribute("strong", this.strong); g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.mesh = new THREE.Mesh(g, material(u, RUBBER, { vertexShader: RUBBERV, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1;
  }
  /** Adds a stretch under a wheel, the first four of your car and the next four of the rival; (sx, sz) is the direction across the mark. */
  mark(w: number, x: number, y: number, z: number, sx: number, sz: number, k: number) {
    const l = [x - sx * 0.12, y + 0.012, z - sz * 0.12], r = [x + sx * 0.12, y + 0.012, z + sz * 0.12], p = this.last[w];
    if (k < 0.08) { this.last[w] = null; return; }
    if (!p) { this.last[w] = { l, r, k: 0 }; return; }
    if ((p.l[0] - l[0]) ** 2 + (p.l[2] - l[2]) ** 2 < 0.05) return;
    const i = this.next; this.next = (i + 1) % this.max;
    (this.pos.array as Float32Array).set([...p.l, ...p.r, ...l, ...r], i * 12); (this.strong.array as Float32Array).set([p.k, p.k, k, k], i * 4);
    this.pos.addUpdateRange(i * 12, 12); this.strong.addUpdateRange(i * 4, 4); this.pos.needsUpdate = this.strong.needsUpdate = true;
    this.last[w] = { l, r, k };
  }
  sent() { this.pos.clearUpdateRanges(); this.strong.clearUpdateRanges(); }
  clear() { (this.pos.array as Float32Array).fill(0); this.sent(); this.pos.needsUpdate = true; this.last.fill(null); }
}

/** What floats in the air: dust by day, the specks that the headlights find at night and the flakes when it snows. It stands still and it is the camera that goes by, so at speed each speck becomes a line. */
const AIRV = /* glsl */ `${BASE}
in vec3 at; in vec3 trait; uniform vec3 going, ahead; uniform float snows; out vec4 C;      // trait: size, how much of a line it becomes, seed
void main(){
  vec3 box = vec3(30.,mix(9.,13.,snows),30.), c = eye+ahead*10.+vec3(0.,mix(1.2,2.,snows),0.), turn = time*vec3(.5,.7,.43)+trait.z*vec3(6.3,17.,11.);
  vec3 p = at*box+vec3(sin(turn.x),0.,cos(turn.z))*mix(.35,.5,snows)-vec3(0.,time*mix(.06,1.5,snows)*(.7+.6*trait.z),0.); p = c+mod(p-c+box*.5,box)-box*.5;
  float v = length(going), l = distance(p,eye), size = trait.x*mix(.009,.024,snows)*(1.+l*.06), half_ = max(size,v*trait.y*.0105);
  vec3 k = v>.5?going/v:vec3(0.,1.,0.), s = normalize(cross(k,eye-p)+1e-5); if(half_<size*1.4){ k = normalize(cross(s,eye-p)); }
  vec3 w = p+k*position.y*half_+s*position.x*size;
  float show = smoothstep(15.,9.,l)*smoothstep(.7,2.4,l), beam_ = lit(p,-normalize(p-lamp));
  vec3 day = mix(smokeSun,snowSun,snows); C = vec4(mix(day,vec3(1.,.95,.78),night*.6),show*mix(mix(.38+.4*smoothstep(10.,28.,v),.85,snows),.2+.25*smoothstep(10.,28.,v)+.5*beam_,night));
  gl_Position = C.a<.02?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(w,1.); }`;
export class Air {
  mesh: THREE.Mesh; private geo = new THREE.InstancedBufferGeometry(); private own = { going: { value: new THREE.Vector3() }, ahead: { value: new THREE.Vector3(0, 0, 1) }, snows: { value: 0 } }; private was = new THREE.Vector3(NaN, 0, 0); private now = new THREE.Vector3();
  constructor(u: Shared, private many = { dust: 190, snow: 900 }) {
    const n = many.snow, r = dice(21), at = new Float32Array(n * 3), trait = new Float32Array(n * 3); for (let i = 0; i < n; i++) { at.set([r(), r(), r()], i * 3); trait.set([0.6 + r() * 0.9, i % 6 ? 0.5 + r() * 0.9 : 2.4 + r() * 1.6, r()], i * 3); }
    // A thin diamond: with its points on the line of travel it is a stroke, and standing still, a speck.
    this.geo.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, 0, 0, -1, 0, 1, 0, 0, 0, 1, 0], 3)); this.geo.setIndex([0, 1, 2, 0, 2, 3]); this.geo.setAttribute("at", new THREE.InstancedBufferAttribute(at, 3)); this.geo.setAttribute("trait", new THREE.InstancedBufferAttribute(trait, 3));
    this.mesh = new THREE.Mesh(this.geo, material(u, "in vec4 C; void main(){ o = C; }", { vertexShader: AIRV, uniforms: this.own, side: THREE.DoubleSide, transparent: true, depthWrite: false })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 8; this.weather(false);
  }
  weather(snows: boolean) { this.own.snows.value = snows ? 1 : 0; this.geo.instanceCount = snows ? this.many.snow : this.many.dust; }
  /** Takes the speed from the camera itself. A cut from one camera to another is not a movement. */
  update(cam: THREE.Camera, dt: number) {
    const { was, now, own } = this; if (dt <= 0) return; now.copy(cam.position).sub(was).divideScalar(dt); const jump = !(now.lengthSq() < 90 ** 2); was.copy(cam.position); if (jump) now.set(0, 0, 0);
    own.going.value.lerp(now, jump ? 1 : 1 - Math.exp(-dt * 16)); cam.getWorldDirection(own.ahead.value);
  }
}
