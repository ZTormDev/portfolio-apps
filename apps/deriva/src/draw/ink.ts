// Shared inks and noise: every surface is painted with the same few flat colours.
import * as THREE from "three";
import { noise } from "@/world/noise";
import { type Inks, type Look, sunOf } from "./palette";

const NAMES = ["rockSun", "rockMid", "rockShade", "rockDeep", "earthSun", "earthMid", "earthShade", "snowSun", "snowShade", "hazeNear", "hazeFar", "skyLow", "skyMid", "skyHigh", "disc", "core", "title", "cloud", "cloudShade", "tarSun", "tarShade", "lineSun", "lineShade", "smokeSun", "smokeShade"] as const satisfies readonly (keyof Inks)[];
export const rgb = (hex: string) => { const n = parseInt(hex.slice(1), 16); return new THREE.Vector3((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };

/** Tile of noise in four sizes. */
function grain() {
  const n = 256, data = new Uint8Array(n * n * 4), wrap = (x: number, y: number, s: number, o: number) => {
    const u = x / n, v = y / n, a = noise(u * s + o, v * s), b = noise((u - 1) * s + o, v * s), c = noise(u * s + o, (v - 1) * s), d = noise((u - 1) * s + o, (v - 1) * s);
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const o = (y * n + x) * 4;
    [8, 16, 32, 64].forEach((s, i) => { const v = wrap(x, y, s, i * 37) * 0.62 + wrap(x, y, s * 2, i * 91 + 5) * 0.26 + wrap(x, y, Math.min(128, s * 4), i * 17 + 9) * 0.12; data[o + i] = Math.max(0, Math.min(255, (v - 0.5) * 1.55 * 255 + 128)); });
  }
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
const LIGHT = ["nearT", "midT", "farT", "nearG", "midG", "farG", "map0", "map1", "map2", "mapL", "mapR", "mapM", "to0", "to1", "to2", "toL", "toR", "toM", "tap", "rival", "texel", "carP", "carF", "carR"] as const;
export type Shared = Record<"grain" | "sun" | "eye" | "haze" | "snowline" | "time" | "night" | "lamp" | "beam" | "lamp2" | "beam2" | "lampOn" | (typeof LIGHT)[number] | (typeof NAMES)[number], THREE.IUniform>;
export function makeInks(): Shared {
  const u = { grain: { value: grain() }, sun: { value: new THREE.Vector3(0, 1, 0) }, eye: { value: new THREE.Vector3() }, haze: { value: 7000 }, snowline: { value: 1000 }, time: { value: 0 }, night: { value: 0 }, lamp: { value: new THREE.Vector3() }, beam: { value: new THREE.Vector3(0, 0, 1) }, lamp2: { value: new THREE.Vector3(0, -1e6, 0) }, beam2: { value: new THREE.Vector3(0, 0, 1) }, lampOn: { value: 0 } } as Shared;
  for (const n of LIGHT) u[n] = { value: n.startsWith("to") ? new THREE.Matrix4() : n === "texel" || n === "tap" || n === "rival" || n.startsWith("car") ? new THREE.Vector3() : null };
  for (const n of NAMES) u[n] = { value: new THREE.Vector3() };
  return u;
}
export function setInks(u: Shared, l: Look, base: number) {
  for (const n of NAMES) u[n].value = rgb(l.inks[n]);
  u.sun.value.set(...sunOf(l)); u.haze.value = l.haze; u.snowline.value = l.snow - base; u.night.value = l.night ? 1 : 0; u.lampOn.value = l.night ? 1 : 0;
}

/** Common part of the shaders: the inks, the air and one single answer to "does the sun reach this point?". Nothing here compares a pixel with its neighbours, so it also works for vertices and inside branches. */
export const BASE = /* glsl */ `
precision highp float;
precision highp sampler2D;
precision highp sampler2DShadow;
uniform sampler2D grain, nearT;
uniform sampler2DShadow map0, map1, map2, mapL, mapR, mapM;
uniform mat4 to0, to1, to2, toL, toR, toM;
uniform vec4 nearG;                   // corner x, corner z, width, texel
uniform vec3 sun, eye, lamp, beam, lamp2, beam2, texel, tap, carP, carF, carR, rival;      // tap: how far apart the samples of a shadow are on each kind of map
uniform float haze, snowline, time, night, lampOn;
uniform vec3 ${NAMES.join(", ")};
/** Air between the eye and the thing. */
vec3 air(vec3 c, vec3 p){
  vec3 d = p-eye; float l = length(d), f = 1.-exp(-l/haze*(1.-clamp(d.y/l,0.,.6)*.7));
  return mix(c, mix(hazeNear,hazeFar,f), f*.94);
}
/** Light baked for the whole relief: slope, distance to the shadow and hollows. */
vec4 relief(vec3 p){ return texture(nearT,(p.xz-nearG.xy)/nearG.z*(1.-nearG.w)+nearG.w*.5); }
// With a gradient of zero, and only then, Direct3D reads a shadow without looking at the neighbours: the branches below are real and vertices can ask too.
float tapAt(sampler2DShadow m, vec3 q, vec2 o){ return textureGrad(m,q+vec3(o,0.),vec2(0.),vec2(0.)); }
float soft(sampler2DShadow m, vec3 q, vec2 t){
  float s = tapAt(m,q,vec2(0.))*2.+tapAt(m,q,vec2(1.,0.)*t)+tapAt(m,q,vec2(.31,.95)*t)+tapAt(m,q,vec2(-.81,.59)*t)+tapAt(m,q,vec2(-.81,-.59)*t)+tapAt(m,q,vec2(.31,-.95)*t);
  return smoothstep(.22,.78,s/7.);
}
float inside(vec3 q){ return max(abs(q.x-.5),abs(q.y-.5))*2.; }
/** 1 in the sun and 0 in the shade. Real shadows around the car, the baked ones beyond them. */
float sunAt(vec3 p, vec3 n, float baked){
  vec3 q = (to2*vec4(p+n*texel.z*2.4+sun*.03,1.)).xyz; float far = max(smoothstep(.8,.98,inside(q)),smoothstep(130.,190.,distance(p,eye)));
  if(far>=1.) return baked;
  float s; vec3 r = (to0*vec4(p+n*texel.x*2.4+sun*.006,1.)).xyz;
  if(inside(r)<.97) s = soft(map0,r,tap.xx);
  else { r = (to1*vec4(p+n*texel.y*2.4+sun*.015,1.)).xyz; if(inside(r)<.97) s = soft(map1,r,tap.xx); else s = soft(map2,q,tap.xx); }
  // The two cars have small maps of their own, wherever they are.
  vec3 d = p-carP; if(dot(d,d)<150.){ r = (toM*vec4(p+n*.026+sun*.006,1.)).xyz; if(inside(r)<.98) s = min(s,soft(mapM,r,tap.yy)); }
  d = p-rival; if(dot(d,d)<150.){ r = (toR*vec4(p+n*.03+sun*.012,1.)).xyz; if(inside(r)<.98) s = min(s,soft(mapR,r,tap.yy)); }
  return mix(s,baked,far);
}
/** Dark patch right under the car, also where there is no sun. */
float under(vec3 p){
  vec3 d = p-carP; if(dot(d,d)>16.) return 0.;
  vec2 q = abs(vec2(dot(d,carR),dot(d,carF)))-vec2(.62,1.75); float e = length(max(q,0.))+min(max(q.x,q.y),0.);
  return 1.-smoothstep(-.05,.42,e);
}
/** The low, wide pool that a pair of headlights throws, before anything gets in the way. */
float pool(vec3 d, float l, vec3 to){
  float c = dot(d,to); if(c<.2||l>95.) return 0.;
  vec3 side = normalize(vec3(-to.z,0.,to.x)); float a = abs(atan(dot(d,side),c)), h = d.y-to.y;
  return smoothstep(.66,.3,a)*smoothstep(.13,-.02,h-.05*smoothstep(12.,60.,l))*smoothstep(95.,18.,l)*smoothstep(.0,1.6,l);
}
/** Three flat steps, as if the light had been printed too. */
float printed(float v){ return .22*smoothstep(.09,.13,v)+.33*smoothstep(.33,.38,v)+.45*smoothstep(.66,.72,v); }
/** Whether your car, taken as a box, stands between two points. */
float behind(vec3 a, vec3 b){
  mat3 m = mat3(carR,cross(carR,carF),carF); vec3 o = (a-carP)*m-vec3(0.,.62,0.), d = (b-a)*m; d += vec3(lessThan(abs(d),vec3(1e-4)))*1e-3;
  vec3 h = vec3(.7,.42,1.8), s = (-h-o)/d, t = (h-o)/d, lo = min(s,t), hi = max(s,t);
  return smoothstep(0.,.012,min(min(hi.x,min(hi.y,hi.z)),1.)-max(max(lo.x,max(lo.y,lo.z)),0.));
}
/** Headlights: yours, with the shadows of whatever is in front, and those of the other car. */
float lit(vec3 p, vec3 n){
  if(lampOn<.5) return 0.;
  vec3 d = p-lamp; float l = length(d), best = 0.; d /= max(l,.01); float v = pool(d,l,beam);
  if(v>.004){
    vec4 q = toL*vec4(p+n*.05-d*(.05+l*.006),1.); q.xyz /= q.w;
    best = printed(v)*(inside(q.xyz)<.995?soft(mapL,q.xyz,tap.zy):1.)*(.35+.65*smoothstep(-.02,.3,-dot(n,d)));
  }
  d = p-lamp2; l = length(d); d /= max(l,.01); v = pool(d,l,beam2);
  if(v>.004) best = max(best,printed(v)*(1.-behind(lamp2,p))*(.35+.65*smoothstep(-.02,.3,-dot(n,d))));
  return best;
}
`;
/** The same, plus clean edges one pixel wide. */
export const INK = `${BASE}
float cut(float edge, float v){ float w = fwidth(v)*.75+1e-4; return smoothstep(edge-w, edge+w, v); }`;
export const VERT = /* glsl */ `
out vec3 W; out vec3 N; out vec2 UVs;
void main(){ vec4 w = modelMatrix*vec4(position,1.); W = w.xyz; N = normalize(mat3(modelMatrix)*normal); UVs = uv; gl_Position = projectionMatrix*viewMatrix*w; }`;
export const material = (u: Shared, frag: string, extra: Partial<THREE.ShaderMaterialParameters> = {}) =>
  new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...u, ...extra.uniforms }, vertexShader: extra.vertexShader ?? VERT, fragmentShader: `${INK}\nout vec4 o;\n${frag}`, ...Object.fromEntries(Object.entries(extra).filter(([k]) => k !== "uniforms" && k !== "vertexShader")) });
