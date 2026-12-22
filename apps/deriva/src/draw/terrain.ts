// The mountains: detailed next to the road, simpler far away, all painted with the same shader.
import * as THREE from "three";
import type { bakeAll } from "@/world/bake";
import type { Grid, World } from "@/world/world";
import { ballOf, Herd, type Piece } from "./herd";
import { material, type Shared } from "./ink";
import type { Light } from "./light";

const FRAG = /* glsl */ `
in vec3 W; in vec3 G; in float away; in vec4 soil;      // soil: own slope instead of the baked one, bare rock, metres along the wall and over its face
uniform sampler2D midT, farT;
uniform vec4 midG, farG;               // corner x, corner z, width, texel
vec2 on(vec4 g){ return (W.xz-g.xy)/g.z*(1.-g.w)+g.w*.5; }
float border(vec4 g){ vec2 q = abs(W.xz-g.xy-g.z*.5); return g.z*.5-max(q.x,q.y); }
vec4 stroke(float m, float f){ return mix(texture(grain,vec2(W.x+W.z*.16,W.y*.36+W.z*.2)/m/8.,.6),texture(grain,vec2(W.z-W.x*.16,W.y*.36+W.x*.2)/m/8.,.6),f); }
#ifdef VERGE
vec2 dice(vec2 p){ return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453); }
/** Broken rock: the face that owns the point, the one next to it, and how close the edge between them is. */
void chip(vec2 p, out vec2 one, out vec2 two, out float rim){
  vec2 i = floor(p), f = p-i; float a = 9., b = 9.; one = two = i;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g = vec2(x,y), d = g+.5+(dice(i+g)-.5)*.92-f; float m = dot(d,d); if(m<a){ b = a; two = one; a = m; one = i+g; } else if(m<b){ b = m; two = i+g; } }
  rim = sqrt(b)-sqrt(a);
}
#endif
void main(){
  // Metres that one pixel covers. Nothing inside a branch may ask for it: the graphics card would then take every branch for every pixel.
  float px = max(length(dFdx(W)),length(dFdy(W)))+1e-4, dn = border(nearG), dm = border(midG);
#if LEVEL == 0
  vec4 b = relief(W); if(dn<60.) b = mix(textureLod(midT,on(midG),max(0.,log2(px/40.)+1.)),b,smoothstep(0.,60.,dn));
#elif LEVEL == 1
  if(dn>45.) discard;
  vec4 b = texture(midT,on(midG),1.); if(dm<500.) b = mix(textureLod(farT,on(farG),max(0.,log2(px/240.))),b,smoothstep(0.,500.,dm)); if(dn>0.) b = mix(b,textureLod(nearT,on(nearG),max(0.,log2(px/2.5))),smoothstep(0.,60.,dn));
#else
  if(dm>300.) discard;
  vec4 b = texture(farT,on(farG)); if(dm>0.) b = mix(b,textureLod(midT,on(midG),max(0.,log2(px/40.)+1.)),smoothstep(0.,500.,dm));
#endif
  vec2 sl = b.xy*2.-1.; vec3 n0 = normalize(vec3(sl.x,sqrt(max(.02,1.-dot(sl,sl))),sl.y));
#ifdef VERGE
  float own = soil.x, stone = cut(.5,soil.y+(texture(grain,W.xz/9.).x-.5)*.5)*step(.02,soil.y); vec2 wall = fwidth(soil.zw);
  if(own>.001) n0 = normalize(mix(n0,normalize(G),own));
#else
  const float own = 0., stone = 0.;
#endif
  // The brush runs down the slope. Its size belongs to the place, not to the camera, so that nothing crawls when you drive.
  float face = smoothstep(.35,.65,abs(n0.x)/(abs(n0.x)+abs(n0.z)+1e-3)), size = clamp(away,0.,7.);
#if LEVEL == 2
  vec4 g0 = texture(grain,W.xz/310.), g1 = stroke(1152.,face), g2 = vec4(.5); const float fine = 0., mid = 0.;
#else
  float big = floor(size), blend = smoothstep(.2,.8,size-big), m0 = 9.*exp2(big), fine = 1.-smoothstep(.3,2.,size), mid = 1.-smoothstep(4.,6.5,size);
  vec4 g0 = texture(grain,W.xz/310.), g1 = mix(stroke(m0,face),stroke(m0*2.,face),blend);
#if LEVEL == 0
  vec4 g2 = texture(grain,W.xz/17.);
#else
  vec4 g2 = vec4(.5);
#endif
#endif
  vec3 n = n0; n.xz = n0.xz*1.1+((g1.xy-.5)*.34*(.35+.65*mid)+(g2.xz-.5)*.3*fine)*(1.-stone*.7); n = normalize(vec3(n.x,sqrt(max(.02,1.-min(.98,dot(n.xz,n.xz)))),n.z));
  float hollow = (b.w*2.-1.)*mix(1.,.45,smoothstep(3.4,6.,size))*(1.-own), brush = ((g0.y-.5)*.34+(g1.z-.5)*.34*(.4+.6*mid)+(g2.y-.5)*.2*fine)*(1.-own*.55);
  // How much each face looks at the sun, compared with flat ground: flat ground is always the middle ink.
  float l = max(0.,dot(n,sun)), v = .4+(l-sun.y)*mix(.72,.95,night)+brush*.3+hollow*.4;
  float shade = cut(.5,b.z+(g1.y-.5)*.08*mid);
#if LEVEL == 0
  // On the rock the shadow is read a little away from the wall: its own bumps must not stain it. There, each face decides below if it is in the sun.
  shade = sunAt(W+n0*stone*.7,n0,shade)*mix(1.,smoothstep(-.02,.13,dot(n0,sun)),max(own,fine*.6)*(1.-stone));
#endif
  // Layers of the Andes: two families of rock.
  float seam = texture(grain,vec2(W.y/420.+g0.x*.35,(W.x-W.z)/5200.)).y+(g0.z-.5)*.3;
  float fam = max(cut(.52,seam),own*(1.-stone));
  vec3 S = mix(rockSun,earthSun,fam), M = mix(rockMid,earthMid,fam), D = mix(rockShade,earthShade,fam);
  vec3 day = mix(mix(D,M,cut(.2,v)),S,cut(.53,v));
  float w = n.y*.8+hollow*.7+brush*.3+dot(n.xz,sun.zx*vec2(1.,-1.))*.22-.2;
  vec3 dusk = mix(mix(rockDeep,rockShade,mix(.3,.45,stone)),mix(rockShade,earthShade,fam*.6),cut(.36,w));
  float ledge = 0.;
#ifdef VERGE
  // The rock is broken in flat faces. Each one looks its own way, so each one takes its own ink.
  if(stone>.01){
    vec2 p = mat2(.94,.34,-.34,.94)*(soil.zw+(g2.xy-.5)*.5)/vec2(2.,1.15), one, two; float rim; chip(p,one,two,rim); float thin = length(wall)*.6, soft_ = .5-.5*clamp(rim/max(thin,1e-3),0.,1.);
    vec3 g = normalize(G), t = normalize(cross(vec3(0.,1.,0.),g)+1e-4), up = cross(g,t), sky = normalize(vec3(-sun.z*.8,1.,sun.x*.8)); vec3 dayS = vec3(0.), duskS = vec3(0.); float open_ = 0.;
    for(int k=0;k<2;k++){
      vec2 id = k==0?one:two, r = dice(id+7.)-.5; vec3 m = normalize(g+t*r.x*1.15+up*(r.y*1.05-.04)); float a = dot(m,sun)+r.y*.12, c = dot(m,sky)+r.x*.1, part = k==0?1.-soft_:soft_;
      dayS += part*mix(mix(rockMid,rockShade,.4),mix(rockMid,rockSun,step(.62,a)),step(.34,a)); open_ += part*step(.1,a); duskS += part*mix(mix(rockDeep,rockShade,.3),mix(rockShade,mix(rockShade,rockMid,.42),step(.64,c)),step(.34,c)); ledge += part*smoothstep(.6,.63,m.y+(g1.y-.5)*.3);
    }
    // Some of the edges are open cracks.
    float crack = (1.-smoothstep(.02,.02+thin,rim))*step(.52,dice(one+two).x)*(1.-smoothstep(.05,.3,thin)); dayS = mix(dayS,rockShade,crack*.8); duskS = mix(duskS,rockDeep,crack*.8);
    day = mix(day,dayS,stone); dusk = mix(dusk,duskS,stone); shade *= mix(1.,open_,stone);
  }
#endif
#if LEVEL == 0
  // Dry grass and loose stones, only next to the road and close to the eye.
  float near_ = fine*(1.-stone)*(1.-smoothstep(.12,.3,px)); if(near_>.01){
    vec4 k2 = textureLod(grain,W.xz/7.1,max(0.,log2(px*36.)-1.)); float w2 = clamp(px*1.6,.006,.4), tuft = smoothstep(.665-w2,.665+w2,k2.y*.62+g0.w*.38)*near_, pebble = smoothstep(.7-w2*1.6,.7+w2*1.6,k2.z)*near_;
    day = mix(day,mix(M,D,.45),tuft*.8); dusk = mix(dusk,rockDeep,tuft*.4); day = mix(day,mix(S,snowSun,.25),pebble*.8); dusk = mix(dusk,mix(rockShade,earthShade,.5)*1.12,pebble*.7);
  }
#endif
  // Snow stays where the slope lets it.
  float s = (W.y-snowline)/520.+(n.y-.74)*2.1+brush*.95+hollow*.8+(dot(n.xz,sun.xz)<0.?.12:-.12);
  float white = mix(cut(.22,s),ledge*smoothstep(0.,40.,W.y-snowline+(g0.x-.5)*160.),stone);
  day = mix(day,mix(snowShade,snowSun,cut(.27,v)),white);
  dusk = mix(dusk,mix(mix(snowShade,rockShade,.35),snowShade,cut(.4,w)),white);
  vec3 c = mix(dusk,day,shade);
#if LEVEL == 0
  c *= 1.-.4*under(W); c += (day*.9+vec3(.5,.44,.3)*.8)*vec3(1.,.93,.74)*lit(W,n);
#endif
  o = vec4(air(c,W),1.);
}`;
const VERT = /* glsl */ `
in float far_; out vec3 W; out vec3 G; out float away; out vec4 soil;
#ifdef VERGE
in vec4 ground;
#endif
void main(){ W = position; away = far_; G = normal;
#ifdef VERGE
  soil = ground;
#else
  soil = vec4(0.);
#endif
  gl_Position = projectionMatrix*viewMatrix*vec4(position,1.); }`;

const texture = (data: Uint8Array, n: number) => {
  const t = new THREE.DataTexture(data as Uint8Array<ArrayBuffer>, n, n, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
};
/** Size of the brush for a place this far from the road, in steps of double. */
export const brushAt = (metres: number) => Math.log2(Math.max(45, metres) / 45);
/** Square patch of a grid with a border that hangs down to hide the seams. */
type Patch = { pos: Float32Array; far: Float32Array; all: number; cell: number };
function patch(g: Grid, i0: number, j0: number, cells: number, step: number, drop: number, away: (x: number, z: number) => number, under?: Uint8Array): Patch {
  const m = cells / step + 1, all = m + 2, pos = new Float32Array(all * all * 3), far = new Float32Array(all * all);
  for (let b = 0, o = 0; b < all; b++) for (let a = 0; a < all; a++, o++) {
    const i = Math.min(g.size, i0 + Math.max(0, Math.min(m - 1, a - 1)) * step), j = Math.min(g.size, j0 + Math.max(0, Math.min(m - 1, b - 1)) * step), rim = a === 0 || b === 0 || a === all - 1 || b === all - 1, k = j * g.n + i;
    pos[o * 3] = g.x + i * g.cell; pos[o * 3 + 1] = g.h[k] - (rim ? drop : 0) - (under?.[k] ? 5 : 0); pos[o * 3 + 2] = g.z + j * g.cell; far[o] = brushAt(away(pos[o * 3], pos[o * 3 + 2]));
  }
  return { pos, far, all, cell: g.cell * step };
}
/** Triangles of a patch with one of every `skip` lines. The border is always there. */
const weave = (all: number, skip: number) => {
  const line = [0]; for (let i = 1; i < all - 1; i += skip) line.push(i); line.push(all - 1);
  const v = new Uint32Array((line.length - 1) ** 2 * 6);
  for (let b = 0, k = 0; b < line.length - 1; b++) for (let a = 0; a < line.length - 1; a++) { const o = line[b] * all + line[a], r = line[b] * all + line[a + 1], d = line[b + 1] * all + line[a], e = line[b + 1] * all + line[a + 1]; v.set((a + b) % 2 ? [o, d, r, r, d, e] : [o, d, e, o, e, r], k); k += 6; }
  return v;
};
/** Metres from which a triangle with sides of one metre looks as small as it needs to be. */
const SMALL = 58;
/** All the patches of one level in a single mesh, with coarser versions for when they are far. */
function gather(patches: Patch[], paint: THREE.Material) {
  const total = patches.reduce((n, p) => n + p.far.length, 0), pos = new Float32Array(total * 3), far = new Float32Array(total), pieces: Piece[] = [], base: number[] = [], bits: Uint32Array[] = [], made = new Map<string, Uint32Array>(); let at = 0, end = 0;
  for (const p of patches) { base.push(at); pos.set(p.pos, at * 3); far.set(p.far, at); at += p.far.length; pieces.push({ ball: ballOf(p.pos, 0, p.far.length), versions: [] }); }
  // Neighbours stay together inside each version: that way they can be drawn in one go.
  for (const skip of [1, 2, 4, 8]) patches.forEach((p, i) => { if (skip > 1 && (p.all - 3) / skip < 2) return; const key = `${p.all} ${skip}`, w = made.get(key) ?? weave(p.all, skip); made.set(key, w); bits.push(w.map((v) => v + base[i])); pieces[i].versions.push({ from: skip > 1 ? SMALL * p.cell * skip : 0, start: end, count: w.length }); end += w.length; });
  const idx = new Uint32Array(end); let o = 0; for (const b of bits) { idx.set(b, o); o += b.length; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("far_", new THREE.BufferAttribute(far, 1)); geo.setIndex(new THREE.BufferAttribute(idx, 1)); return new Herd(geo, paint, pieces);
}

export function makeTerrain(w: World, u: Shared, light: ReturnType<typeof bakeAll>, sunlight: Light) {
  const group = new THREE.Group(), info = (g: Grid) => new THREE.Vector4(g.x, g.z, g.size * g.cell, 1 / g.n), r = w.road;
  const relight = (b: ReturnType<typeof bakeAll>) => { for (const [k, d, g] of [["nearT", b.near, w.near], ["midT", b.mid, w.mid], ["farT", b.far, w.far]] as const) { (u[k].value as THREE.Texture | null)?.dispose(); u[k].value = texture(d, g.n); } };
  u.nearG.value = info(w.near); u.midG.value = info(w.mid); u.farG.value = info(w.far); relight(light);
  const away = (x: number, z: number) => { let d = 1e12; for (let i = 0; i < r.n; i += 24) d = Math.min(d, (r.x[i] - x) ** 2 + (r.z[i] - z) ** 2); return Math.sqrt(d); };
  const CH = 32, levels: Patch[][] = [[], [], []];
  // Distances to the road, measured every 40 m and smoothed in between.
  const wide = w.near.size / 16 + 1, coarse = new Float32Array(wide * wide); for (let j = 0; j < wide; j++) for (let i = 0; i < wide; i++) coarse[j * wide + i] = away(w.near.x + i * 16 * w.near.cell, w.near.z + j * 16 * w.near.cell);
  const close = (x: number, z: number) => { const a = Math.min(wide - 1.001, (x - w.near.x) / (16 * w.near.cell)), b = Math.min(wide - 1.001, (z - w.near.z) / (16 * w.near.cell)), i = a | 0, j = b | 0, f = a - i, g = b - j, o = j * wide + i; return (coarse[o] * (1 - f) + coarse[o + 1] * f) * (1 - g) + (coarse[o + wide] * (1 - f) + coarse[o + wide + 1] * f) * g; };
  for (let j = 0; j < w.near.size; j += CH) for (let i = 0; i < w.near.size; i += CH) {
    let e = 999;
    for (let b = 0; b <= CH; b += 4) for (let a = 0; a <= CH; a += 4) e = Math.min(e, w.edge[Math.min(w.near.size, j + b) * w.near.n + Math.min(w.near.size, i + a)]);
    const step = e < 24 ? 1 : e < 60 ? 2 : 4;
    levels[0].push(patch(w.near, i, j, CH, step, 2 + step * 2, close, w.under));
  }
  for (const [g, level, inner] of [[w.mid, 1, w.near], [w.far, 2, w.mid]] as const) for (let j = 0; j < g.size; j += 64) for (let i = 0; i < g.size; i += 64) {
    const x0 = g.x + i * g.cell, z0 = g.z + j * g.cell, s = 64 * g.cell, W2 = inner.size * inner.cell;
    if (x0 > inner.x + 90 && z0 > inner.z + 90 && x0 + s < inner.x + W2 - 90 && z0 + s < inner.z + W2 - 90) continue;
    levels[level].push(patch(g, i, j, 64, 1, g.cell, away));
  }
  levels.forEach((l, k) => { const h = gather(l, material(u, `#define LEVEL ${k}\n${FRAG}`, { vertexShader: VERT })); h.renderOrder = k - 3; group.add(sunlight.cast(h, "still", Math.min(1, k))); });
  /** The same paint, for the verge of the road, which brings its own slope and its bare rock. */
  const verge = material(u, `#define LEVEL 0\n#define VERGE\n${FRAG}`, { vertexShader: `#define VERGE\n${VERT}`, side: THREE.DoubleSide });
  return { group, verge, relight };
}
