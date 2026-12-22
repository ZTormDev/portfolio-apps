import * as THREE from "three";
import { material, type Shared } from "./ink";

const FRAG = /* glsl */ `
in vec3 W;
uniform float discOn;
void main(){
  vec3 d = normalize(W-eye);
  float az = atan(d.x,-d.z)/6.2831853, el = d.y;      // turns, so that every pattern closes on itself
  // Bands of colour with a brushed edge.
  float wob = (textureLod(grain,vec2(az*6.,el*.6),0.).x-.5)*.05+(textureLod(grain,vec2(az*31.,el*3.),0.).y-.5)*.012;
  float t = clamp((el+wob+.03)/.78,0.,1.); t = pow(t,.72);
  float q = t*7., k = floor(q); t = (k+cut(.5,fract(q)))/7.;
  vec3 c = t<.42?mix(skyLow,skyMid,t/.42):mix(skyMid,skyHigh,(t-.42)/.58);
  // The sun with its rings.
  float a = acos(clamp(dot(d,sun),-1.,1.));
  float big = mix(.075,.036,night);
  if(discOn>.5){
    float ring = a/big+wob*3.;
    c = mix(c,mix(skyLow,disc,.35),(1.-cut(4.4,ring))*.24*(1.-night*.5));
    c = mix(c,mix(skyLow,disc,.6),(1.-cut(2.5,ring))*.36*(1.-night*.5));
    c = mix(c,core,1.-cut(1.,a/big));
  }
  // Long flat clouds.
  float y = el*7.5;
  vec4 g = textureLod(grain,vec2(az*3.+time*.0004,y*.21),0.), h = textureLod(grain,vec2(az*9.+time*.0008,y*.8),0.);
  float m = g.x*.72+h.y*.34-.1*abs(y-1.7)-.08;
  float body = cut(.565,m)*smoothstep(.02,.07,el);
  float top = cut(.5,textureLod(grain,vec2(az*3.+time*.0004,y*.21+.018),0.).x*.72+h.y*.34-.1*abs(y-1.7)-.08+ .0*el);
  float lower = cut(.61,m+(h.z-.5)*.05);
  c = mix(c,mix(cloudShade,cloud,mix(lower,1.,.0)*top),body*.94);
  // Stars.
  vec2 cell = vec2(az*565.*cos(el),el*90.), id = floor(cell); vec2 r = fract(sin(vec2(dot(id,vec2(12.98,78.2)),dot(id,vec2(39.3,11.1))))*43758.5);
  float star = 1.-cut(.07+.09*r.x,length(fract(cell)-.2-.6*r));
  c = mix(c,disc,star*step(.86,r.y)*night*(1.-body)*smoothstep(.08,.3,el));
  o = vec4(c,1.);
}`;
const VERT = /* glsl */ `out vec3 W; void main(){ vec4 w = modelMatrix*vec4(position,1.); W = w.xyz; gl_Position = (projectionMatrix*viewMatrix*w).xyww; }`;
export function makeSky(u: Shared) {
  const discOn = { value: 1 }, m = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), material(u, FRAG, { vertexShader: VERT, side: THREE.BackSide, depthWrite: false, uniforms: { discOn } }));
  // It is painted after the mountains and behind them, so that nothing is painted twice.
  m.frustumCulled = false; m.renderOrder = 5; m.scale.setScalar(1000);
  return { mesh: m, discOn };
}
