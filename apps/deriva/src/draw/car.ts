// An eighties coupe made of flat panels. Windows, lights, doors and stripes are drawn by the shader.
import * as THREE from "three";
import { type Car, DIM } from "@/game/car";
import { material, rgb, type Shared } from "./ink";
import type { Light } from "./light";

export type Livery = { id: string; body: string; roof: string; a: string; b: string; c: string; rim: string; kind: number };
export const LIVERIES: Livery[] = [
  { id: "cordillera", body: "#f6f0e2", roof: "#f6f0e2", a: "#f0a02c", b: "#e0502b", c: "#23305c", rim: "#f3ead2", kind: 1 },
  { id: "taxi", body: "#23222b", roof: "#ffc52e", a: "#ffc52e", b: "#ffc52e", c: "#23222b", rim: "#d9d5cd", kind: 0 },
  { id: "cobre", body: "#d4492c", roof: "#2a2430", a: "#2a2430", b: "#f6e6c4", c: "#f6e6c4", rim: "#e7c25a", kind: 2 },
  { id: "laguna", body: "#147f86", roof: "#f3e7cb", a: "#f3e7cb", b: "#f3e7cb", c: "#0f4f5c", rim: "#f3e7cb", kind: 3 },
];

// z, underside, half width, shoulder, half width and height of the top.
const CUTS = [[2.06, 0.3, 0.74, 0.6, 0.7, 0.62], [1.98, 0.2, 0.8, 0.66, 0.74, 0.7], [0.92, 0.17, 0.82, 0.84, 0.74, 0.87], [0.22, 0.17, 0.82, 0.86, 0.58, 1.29], [-0.8, 0.17, 0.82, 0.87, 0.58, 1.28], [-1.52, 0.17, 0.82, 0.88, 0.72, 0.93], [-1.98, 0.22, 0.8, 0.86, 0.72, 0.89], [-2.05, 0.3, 0.76, 0.8, 0.7, 0.83]];
function body() {
  const p: number[] = [], n: number[] = [], part: number[] = [];
  const tri = (a: number[], b: number[], c: number[], k: number): void => {
    const u = b.map((v, i) => v - a[i]), v = c.map((q, i) => q - a[i]), m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...m) || 1;
    // Panels of the body always look outwards.
    const at = [0, 1, 2].map((i) => (a[i] + b[i] + c[i]) / 3), deep = Math.max(-1.6, Math.min(1.6, at[2]));
    if (!k && m[0] * at[0] + m[1] * (at[1] - 0.55) + m[2] * (at[2] - deep) < 0) return tri(a, c, b, k);
    for (const q of [a, b, c]) { p.push(...q); n.push(m[0] / l, m[1] / l, m[2] / l); part.push(k); }
  };
  const quad = (a: number[], b: number[], c: number[], d: number[], k: number) => { tri(a, b, c, k); tri(a, c, d, k); };
  const ring = ([z, yb, hw, ys, rw, yt]: number[]) => { const half = [[hw - 0.06, yb], [hw, yb + 0.1], [hw, 0.52], [hw - 0.02, ys], [rw, yt], [rw * 0.5, yt + 0.018]]; return [...half.map(([x, y]) => [x, y, z]), ...half.toReversed().map(([x, y]) => [-x, y, z])]; };
  const rings = CUTS.map(ring);
  for (let r = 0; r + 1 < rings.length; r++) for (let i = 0; i < 12; i++) { const j = (i + 1) % 12, a = rings[r], b = rings[r + 1]; if (i < 6) quad(a[i], a[j], b[j], b[i], 0); else { tri(a[i], a[j], b[i], 0); tri(a[j], b[j], b[i], 0); } }
  for (const [r, d] of [[rings[0], 1], [rings[rings.length - 1], -1]] as const) for (let i = 0; i < 5; i++) { const q = [r[i], r[i + 1], r[10 - i], r[11 - i]]; if (d > 0) quad(q[3], q[2], q[1], q[0], 0); else quad(q[0], q[1], q[2], q[3], 0); }
  // Boxes: mirrors, tail wing, exhaust, bumpers.
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, k: number, lean = 0) => {
    const q = (a: number, b: number, c: number) => [x + (a * w) / 2, y + (b * h) / 2, z + (c * d) / 2 - (b * lean) / 2];
    quad(q(-1, -1, 1), q(1, -1, 1), q(1, 1, 1), q(-1, 1, 1), k); quad(q(1, -1, -1), q(-1, -1, -1), q(-1, 1, -1), q(1, 1, -1), k); quad(q(1, -1, 1), q(1, -1, -1), q(1, 1, -1), q(1, 1, 1), k);
    quad(q(-1, -1, -1), q(-1, -1, 1), q(-1, 1, 1), q(-1, 1, -1), k); quad(q(-1, 1, 1), q(1, 1, 1), q(1, 1, -1), q(-1, 1, -1), k); quad(q(-1, -1, -1), q(1, -1, -1), q(1, -1, 1), q(-1, -1, 1), k);
  };
  for (const s of [-1, 1]) { box(s * 0.84, 0.94, 0.6, 0.24, 0.12, 0.1, 1); box(s * 0.66, 0.96, -1.93, 0.04, 0.12, 0.14, 1); box(s * 0.42, 0.24, 2.1, 0.17, 0.17, 0.08, 3); }
  box(0, 1.04, -1.97, 1.46, 0.045, 0.24, 1, 0.03);
  box(-0.45, 0.24, -2.06, 0.1, 0.08, 0.14, 2);
  box(0, 0.43, 2.05, 1.6, 0.14, 0.12, 2); box(0, 0.45, -2.05, 1.62, 0.15, 0.12, 2);
  // Wide arches.
  for (const s of [-1, 1]) for (const z of [DIM.front, -DIM.rear]) for (let i = 0; i < 9; i++) {
    const at = (a: number, r: number, x: number) => [s * x, DIM.radius + Math.sin(a) * r, z + Math.cos(a) * r], a0 = -0.28 + (i / 9) * (Math.PI + 0.56), a1 = -0.28 + ((i + 1) / 9) * (Math.PI + 0.56), f = (a: number[], b: number[], c: number[], d: number[]) => (s > 0 ? quad(a, b, c, d, 2) : quad(d, c, b, a, 2));
    f(at(a1, 0.375, 0.875), at(a1, 0.435, 0.865), at(a0, 0.435, 0.865), at(a0, 0.375, 0.875)); f(at(a1, 0.435, 0.865), at(a1, 0.47, 0.8), at(a0, 0.47, 0.8), at(a0, 0.435, 0.865)); f(at(a1, 0.375, 0.7), at(a1, 0.375, 0.875), at(a0, 0.375, 0.875), at(a0, 0.375, 0.7));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3)); g.setAttribute("part", new THREE.Float32BufferAttribute(part, 1));
  return g;
}

const VERT = /* glsl */ `
in float part; out vec3 W; out vec3 N; out vec3 L; out vec3 M; flat out float P;
void main(){ L = position; M = normal; P = part; vec4 w = modelMatrix*vec4(position,1.); W = w.xyz; N = normalize(mat3(modelMatrix)*normal); gl_Position = projectionMatrix*viewMatrix*w; }`;
const TONE = /* glsl */ `
uniform float ghost;
in vec3 W; in vec3 N; in vec3 L; in vec3 M;
float S;      // sun on this point
/** Every panel has one tone, which changes little by little as it turns: no panel jumps from one ink to another. */
vec3 tone(vec3 c, vec3 n){
  float l = dot(n,sun);
  vec3 cool = c*mix(rockShade,vec3(1.),mix(.5,.3,night))*(.84+.16*n.y)*mix(1.,.8,night), warm = c*mix(vec3(1.),snowSun,mix(.45,.9,night))*mix(1.,.66,night)*(.6+.46*smoothstep(-.05,.72,l));
  return mix(cool,warm,S*smoothstep(-.04,.16,l));
}
/** The ghost is printed as a screen of dots. */
void screen(){ if(ghost>.5){ vec2 q = mat2(.7071,.7071,-.7071,.7071)*gl_FragCoord.xy/7.; if(length(fract(q)-.5)>.34) discard; } }
`;
const BODY = /* glsl */ `
flat in float P;
uniform vec3 body, roofC, cA, cB, cC; uniform float kind, stop, back; uniform sampler2D decal;
float box(vec2 p, vec2 c, vec2 h){ vec2 q = abs(p-c)-h; return 1.-cut(0.,max(q.x,q.y)); }
void main(){
  screen();
  float x = abs(L.x), y = L.y, z = L.z; vec3 l = normalize(N); S = sunAt(W,l,cut(.5,relief(W).z));
  if(P<.5&&x>.5&&y<.72&&min(length(vec2(z-${DIM.front},y-${DIM.radius})),length(vec2(z+${DIM.rear},y-${DIM.radius})))<.4) discard;
  vec3 black = vec3(.14,.125,.17), c = body; float glow = 0.;
  if(!gl_FrontFacing){ o = vec4(air(rockDeep*.45,W),1.); return; }
  bool side = abs(M.x)>.6, cab = y>.885&&z<.93&&z>-1.53;
  if(P>1.5&&P<2.5) c = black;
  else if(P>2.5){ c = mix(black,vec3(1.,.95,.72),1.-cut(.075,length(vec2(x-.42,y-.24)))); glow = night*step(.5,c.r); }
  else if(P>.5) c = kind>1.5&&kind<2.5?cA:kind<.5?roofC:body;
  else {
    // Roof and pillars.
    if(cab) c = roofC;
    // Stripes.
    if(kind>.5&&kind<1.5){
      float d = side?z*.62+y*1.05:z*.62+.93+(z>0.?-.0:.0), q = d+.18;
      if(side||M.y>.6){ if(!cab||side&&y<.9){ float t = side?(q-.32)/.1:(z-.98+x*.18)/.1; vec3 s = t<1.?cA:t<2.?cB:cC; c = mix(c,s,cut(0.,t)*(1.-cut(3.,t))); } }
      if(side&&y<.34) c = cC;
    } else if(kind>1.5&&kind<2.5){
      if(M.y>.5&&!cab&&z>0.) c = mix(c,cA,1.-cut(.5,x));
      if(side&&y<.5) c = mix(c,cB,box(vec2(z,y),vec2(0.,.42),vec2(3.,.022)));
      if(side) c = mix(c,black,box(vec2(z,y),vec2(0.,.27),vec2(3.,.09)));
    } else if(kind>2.5){
      if(side) c = mix(c,cA,box(vec2(z,y),vec2(0.,.6),vec2(3.,.035))); if(side&&y<.4) c = cC;
      if(M.y>.5&&!cab) c = mix(c,cA,box(vec2(x,z),vec2(.2,0.),vec2(.07,3.)));
    } else if(side) c = mix(c,cA,box(vec2(z,y),vec2(0.,.52),vec2(3.,.014)));
    if(side){
      // Doors, handle and the black strip under the windows.
      float gap = min(abs(z-.62-(y-.5)*.12),abs(z+.5)); c = mix(c,black,(1.-cut(.008,gap))*step(.28,y)*step(y,.9)*step(-.6,z));
      c = mix(c,black,box(vec2(z,y),vec2(-.36,.74),vec2(.07,.014)));
      vec2 u = vec2(L.x>0.?-(z-.05):z-.05,y-.6)/.42+.5;
      if(kind>.5&&kind<1.5&&all(greaterThan(u,vec2(.05)))&&all(lessThan(u,vec2(.95)))){ vec4 t = texture(decal,vec2(u.x*.5,u.y)); c = mix(c,t.rgb,t.a); }
    }
    // Glass.
    float win = 0., frame = 0.;
    if(abs(M.x)>.45&&y>.88){
      float f = .92-(y-.87)/.42*.7-.1, r = -.8-(1.28-y)/.35*.72+.2, m = min(min(f-z,z-r),min(y-.915,1.235-y));
      frame = cut(-.02,m); win = cut(0.,m)*cut(.028,abs(z+.4));
    } else if(M.z>.3&&z>.21&&z<.93&&y>.86){ float t = (.92-z)/.7, m = min(min(t-.07,.95-t)*.7,mix(.74,.58,t)-.05-x); frame = cut(-.02,m); win = cut(0.,m); }
    else if(M.z<-.2&&z<-.79&&z>-1.53&&y>.9){ float t = (-.8-z)/.72, m = min(min(t-.06,.9-t)*.7,mix(.58,.72,t)-.07-x); frame = cut(-.02,m); win = cut(0.,m); }
    c = mix(c,black,frame);
    if(win>.01){
      vec3 g = mix(rockDeep*.75,skyHigh*.55+rockDeep*.3,.55); float s = (L.x*.9+y*1.7-z*.55)+dot(N.xz,vec2(.8,.6))*1.3;
      g = mix(g,mix(skyMid,skyLow,.4),(1.-cut(.16,abs(fract(s*.8)-.5)))*(.3+.32*S)); o = vec4(air(mix(tone(c,l),g,win),W),1.); if(win>.99) return;
    }
    // Front and back.
    if(M.z>.5&&z>1.9){
      c = mix(c,black,box(vec2(x,y),vec2(0.,.585),vec2(.72,.075))); float lamps = box(vec2(x,y),vec2(.55,.585),vec2(.135,.055)); c = mix(c,vec3(1.,.96,.8),lamps); glow = max(glow,lamps*night);
      c = mix(c,vec3(1.,.55,.15),box(vec2(x,y),vec2(.725,.585),vec2(.025,.055)));
      c = mix(c,cB,box(vec2(L.x,y),vec2(0.,.585),vec2(.05,.03)));
    }
    if(M.z<-.5&&z<-1.9){
      c = mix(c,black,box(vec2(x,y),vec2(0.,.68),vec2(.7,.09))); float red = box(vec2(x,y),vec2(.5,.69),vec2(.17,.06)); c = mix(c,mix(vec3(.78,.1,.12),vec3(1.,.3,.16),stop),red); glow = max(glow,red*max(stop,night*.6));
      c = mix(c,vec3(1.,.62,.2),box(vec2(x,y),vec2(.63,.69),vec2(.035,.06))); float w = box(vec2(x,y),vec2(.35,.69),vec2(.025,.06)); c = mix(c,vec3(1.),w*.9); glow = max(glow,w*back);
      vec2 u = vec2(.5-L.x/.46,(y-.62)/.13); if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.) c = texture(decal,vec2(.5+u.x*.5,u.y)).rgb;
    }
    if(M.y>.7&&z>1.&&z<1.8) c = mix(c,black,(1.-cut(.006,abs(x-.62-(1.8-z)*.03)))*.8);
  }
  vec3 k = mix(tone(c,l),c*1.05,glow);
  o = vec4(air(k,W),1.);
}`;
const WHEEL = /* glsl */ `
uniform vec3 rim; uniform float blur;
void main(){
  screen();
  float r = length(L.yz), a = atan(L.z,L.y); vec3 l = normalize(N); S = sunAt(W,l,cut(.5,relief(W).z)); vec3 black = vec3(.13,.115,.16), c = black;
  if(abs(M.x)>.5&&r<.222){
    float s = cut(.36,abs(fract(a/6.28318*8.)-.5)*2.*smoothstep(0.,.11,r)+.1), lip = cut(.19,r), hub = 1.-cut(.05,r);
    c = mix(rim,black,mix(s,.42,blur)*(1.-lip)*(1.-hub)); c = mix(c,black,(1.-cut(.02,abs(r-.05)-.0))*.0);
  }
  o = vec4(air(tone(c,l),W),1.);
}`;
const WVERT = VERT.replace("in float part; ", "").replace("flat out float P;", "").replace("P = part; vec4 w = modelMatrix*vec4(position,1.);", "mat4 m = modelMatrix*instanceMatrix; vec4 w = m*vec4(position,1.);").replace("mat3(modelMatrix)", "mat3(m)");
let shape: THREE.BufferGeometry | null = null, round: THREE.BufferGeometry | null = null;
/** Door number and number plate, side by side. */
function decals() {
  const c = document.createElement("canvas"), g = c.getContext("2d")!, face = getComputedStyle(document.documentElement).getPropertyValue("--font-poster") || "sans-serif";
  c.width = 512; c.height = 256;
  g.fillStyle = "#f6f0e2"; g.beginPath(); g.arc(128, 128, 104, 0, 7); g.fill(); g.lineWidth = 9; g.strokeStyle = "#23305c"; g.stroke();
  g.fillStyle = "#23305c"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `800 132px ${face}`; g.fillText("60", 128, 137);
  g.fillStyle = "#fbf8ee"; g.fillRect(256, 0, 256, 256); g.fillStyle = "#23222b"; g.save(); g.translate(384, 138); g.scale(0.43, 1.5); g.font = `700 108px ${face}`; g.fillText("DR·VA·60", 0, 0); g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
export class CarView {
  group = new THREE.Group(); private wheels: THREE.InstancedMesh; private own; private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(0, 0, 0, "YXZ"); private at = new THREE.Vector3(); private one = new THREE.Vector3(1, 1, 1);
  constructor(u: Shared, light: Light, who: "mine" | "rival" = "mine") {
    shape ??= body();
    if (!round) { round = new THREE.CylinderGeometry(DIM.radius, DIM.radius, 0.2, 26).rotateZ(Math.PI / 2); }
    const v = (c = "#ffffff") => ({ value: rgb(c) });
    this.own = { ghost: { value: 0 }, body: v(), roofC: v(), cA: v(), cB: v(), cC: v(), rim: v(), kind: { value: 0 }, stop: { value: 0 }, back: { value: 0 }, blur: { value: 0 }, decal: { value: decals() } };
    const paint = material(u, TONE + BODY, { vertexShader: VERT, uniforms: this.own, side: THREE.DoubleSide }), tyre = material(u, TONE + WHEEL, { vertexShader: WVERT, uniforms: this.own });
    const hull = new THREE.Mesh(shape, paint); hull.position.y = -DIM.high; this.wheels = new THREE.InstancedMesh(round, tyre, 4); this.wheels.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // The cars go first: they are always in front.
    hull.renderOrder = this.wheels.renderOrder = -7; hull.frustumCulled = this.wheels.frustumCulled = false; this.group.add(light.cast(hull, who), light.cast(this.wheels, who));
  }
  /** A ghost is only printed: no body, no shadow. */
  haunt(on: boolean) { this.own.ghost.value = on ? 1 : 0; }
  paint(l: Livery) { const o = this.own; o.body.value = rgb(l.body); o.roofC.value = rgb(l.roof); o.cA.value = rgb(l.a); o.cB.value = rgb(l.b); o.cC.value = rgb(l.c); o.rim.value = rgb(l.rim); o.kind.value = l.kind; }
  update(c: Pose, dt: number) {
    const { group: g, wheels, own } = this; g.position.set(...c.p); g.quaternion.set(...c.q);
    for (let i = 0; i < 4; i++) {
      const w = c.wheels[i], front = i < 2, left = i % 2 === 0 ? 1 : -1;
      wheels.setMatrixAt(i, this.m.compose(this.at.set(left * 0.765, -DIM.high + DIM.radius + w.squash - 0.062, front ? DIM.front : -DIM.rear), this.q.setFromEuler(this.e.set(w.turn, front ? -c.steer : 0, 0)), this.one));
    }
    wheels.instanceMatrix.needsUpdate = true; own.stop.value += ((c.brake > 0.1 ? 1 : 0) - own.stop.value) * Math.min(1, dt * 20); own.back.value = c.reverse ? 1 : 0; own.blur.value = Math.min(1, Math.max(0, (Math.abs(c.fwd) - 7) / 9));
  }
}
export type Pose = Pick<Car, "p" | "q" | "steer" | "brake" | "reverse" | "fwd"> & { wheels: { squash: number; turn: number }[] };
