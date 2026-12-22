const COMMON = `
precision highp float;
precision highp int;
uniform mat4 viewMatrix, projectionMatrix;
uniform vec3 uEye, uWall;
uniform vec2 uThrow;
uniform float uShadow, uWallZ, uReach, uDeep, uPixel;
`;
/** In the shadow pass everything is thrown along the light onto the plane of the wall. */
const PLACE = `
out float vFar;
vec4 place(vec3 p) {
  vFar = (p.z - uWallZ) / uDeep;
  if (uShadow > .5) return vec4((p.xy + uThrow * (p.z - uWallZ)) / uReach, vFar * 2. - 1., 1.);
  return projectionMatrix * viewMatrix * vec4(p, 1.);
}`;
const LIGHT = `
const vec3 KEY = normalize(vec3(-.52, .74, .72));
const vec3 FILL = normalize(vec3(.8, .35, .75));
vec3 encode(vec3 c) { return mix(12.92 * c, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
vec3 lit(vec3 paint, vec3 n, vec3 v, float gloss) {
  float key = max(dot(n, KEY), 0.), fill = max(dot(n, FILL), 0.);
  float up = n.y * .5 + .5;
  vec3 c = paint * (vec3(1., .97, .92) * key * .92 + vec3(.9, .95, 1.) * fill * .26 + mix(.17, .34, up));
  vec3 h = normalize(KEY + v);
  c += gloss * vec3(1., .98, .95) * (pow(max(dot(n, h), 0.), 38.) * .3 + pow(1. - max(dot(n, v), 0.), 4.) * .12);
  return c;
}`;

export const PLATE_VERT = `${COMMON}
in vec3 position, normal;
in vec4 aPlace, aTurn, aPaint;
in vec2 aPic;
out vec3 vNormal, vWorld; out vec2 vUv; out vec4 vPaint; out vec2 vPic; out float vFade, vFront;
${PLACE}
void main() {
  vec3 s = sin(aTurn.xyz), c = cos(aTurn.xyz);
  mat3 roll = mat3(c.z, s.z, 0., -s.z, c.z, 0., 0., 0., 1.);
  mat3 pitch = mat3(1., 0., 0., 0., c.y, s.y, 0., -s.y, c.y);
  mat3 yaw = mat3(c.x, 0., -s.x, 0., 1., 0., s.x, 0., c.x);
  mat3 m = yaw * pitch * roll;
  vec3 w = aPlace.xyz + m * (position * vec3(aPlace.ww, .55 + .45 * aPlace.w));
  vNormal = m * normal; vWorld = w;
  // pictures stay upright whatever the turn of the plate
  vUv = (roll * position).xy * .5 + .5;
  vPaint = aPaint; vPic = aPic; vFade = aTurn.w; vFront = step(.9, normal.z);
  gl_Position = place(w);
}`;
export const PLATE_FRAG = `${COMMON}
precision highp sampler2DArray;
uniform sampler2DArray uPics;
in vec3 vNormal, vWorld; in vec2 vUv; in vec4 vPaint; in vec2 vPic; in float vFade, vFront, vFar;
out vec4 o;
${LIGHT}
void main() {
  if (uShadow > .5) { o = vec4(1., vFar, 0., 1.) * mix(1., .25, min(vFade / .7, 1.)) * smoothstep(1., .75, vFade); return; }
  // under the texts it dissolves
  if (vFade > .72) {
    vec2 g = mod(floor(gl_FragCoord.xy), 4.);
    float grid = mod(dot(floor(g / 2.), vec2(2., 3.)), 4.) / 16. + mod(dot(mod(g, 2.), vec2(2., 3.)), 4.) / 4.;
    if (grid < (vFade - .72) / .25) discard;
  }
  vec3 n = normalize(vNormal), v = normalize(uEye - vWorld);
  vec3 paint = vPaint.rgb;
  if (vPic.x > -.5 && vFront > .5) {
    vec4 pic = texture(uPics, vec3(vUv.x, 1. - vUv.y, vPic.x));
    vec3 real = pow(pic.rgb, vec3(2.2));
    float l = smoothstep(.02, 1., pic.a);
    // screen print: one black ink over the painted metal, and the bare paint left for the lights
    float lum = dot(paint, vec3(.3, .6, .1));
    float dark = 1. - smoothstep(.01, .05, lum);
    vec3 ink = mix(vec3(.006), paint * .08, .5);
    vec3 top = mix(mix(paint * 1.9 + .035, paint * 1.1 + .012, smoothstep(.06, .3, lum)), vec3(.5, .5, .49), dark);
    vec3 print = mix(ink, mix(paint, top, l * l), smoothstep(0., mix(.72, .5, dark), l));
    print = mix(print, top, smoothstep(.6, 1., l) * .75);
    paint = mix(print, real, vPic.y);
    paint = mix(vPaint.rgb, paint, vPaint.a);
  }
  vec3 c = lit(paint, n, v, .8);
  c = mix(c, uWall, vFade);
  o = vec4(encode(c), 1.);
}`;

export const WIRE_VERT = `${COMMON}
in vec3 position;
in vec3 aFrom, aTo, aBend; in vec4 aLook;
out vec3 vNormal, vWorld; out vec4 vLook;
${PLACE}
void main() {
  float t = position.y, u = 1. - t;
  vec3 mid = (aFrom + aTo) * .5 + aBend;
  vec3 p = u * u * aFrom + 2. * u * t * mid + t * t * aTo;
  vec3 dir = normalize(2. * u * (mid - aFrom) + 2. * t * (aTo - mid) + 1e-5);
  vec3 side = normalize(cross(dir, abs(dir.y) < .95 ? vec3(0., 1., 0.) : vec3(1., 0., 0.)));
  vec3 up = cross(side, dir);
  vec3 n = side * cos(position.x) + up * sin(position.x);
  // never thinner than about a pixel, or it would break into dots
  float least = uShadow > .5 ? uReach / 1400. : distance(uEye, p) * uPixel * mix(.36, .62, step(.012, aLook.x));
  float w = max(aLook.x, least);
  p += n * w * step(.0001, aLook.x);
  vNormal = n; vWorld = p; vLook = aLook;
  gl_Position = place(p);
}`;
export const WIRE_FRAG = `${COMMON}
in vec3 vNormal, vWorld; in vec4 vLook; in float vFar;
out vec4 o;
${LIGHT}
void main() {
  if (uShadow > .5) { o = vec4(1., vFar, 0., 1.) * mix(.85, .1, vLook.z); return; }
  vec3 c = lit(mix(vec3(.012), vec3(.74, .03, .012), vLook.y), normalize(vNormal), normalize(uEye - vWorld), mix(.22, .6, vLook.y));
  o = vec4(encode(c), 1. - vLook.z);
}`;

export const WALL_VERT = `${COMMON}
in vec3 position;
out vec2 vAt;
void main() { vec3 p = vec3(position.xy, uWallZ); vAt = p.xy; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;
export const WALL_FRAG = `${COMMON}
uniform sampler2D uShadeA, uShadeB;
uniform float uSize, uGlow;
in vec2 vAt;
out vec4 o;
${LIGHT}
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
float shade(sampler2D map, vec2 at) {
  vec2 uv = at / uReach * .5 + .5;
  vec2 far = vec2(0);
  for (int i = 0; i < 6; i++) { float a = float(i) * 1.0472; far += textureLod(map, uv + vec2(cos(a), sin(a)) * .009, 3.).rg; }
  far += textureLod(map, uv, 2.).rg * 2.;
  if (far.r < .002) return 0.;
  // the further from the wall, the softer
  float soft = clamp(far.g / far.r, 0., 1.);
  float r = mix(.0011, .0085, soft);
  float lod = max(0., log2(r * uSize * .5));
  float sum = 0.;
  for (int i = 0; i < 12; i++) {
    float a = float(i) * 2.39996, d = sqrt((float(i) + .5) / 12.) * r;
    sum += textureLod(map, uv + vec2(cos(a), sin(a)) * d, lod).r;
  }
  return sum / 12. * mix(1., .78, soft);
}
void main() {
  vec2 p = vAt / uGlow;
  // two spots on a white wall, brighter where they meet
  float pool = exp(-dot(p - vec2(-.1, .25), p - vec2(-.1, .25)) * .34);
  vec3 wall = uWall * mix(vec3(.66, .675, .69), vec3(1.12, 1.105, 1.07), pool);
  float grain = noise(vAt * 7.) * .6 + noise(vAt * 19.) * .4 - .5;
  wall *= 1. + grain * .016;
  float a = shade(uShadeA, vAt), b = shade(uShadeB, vAt);
  wall *= 1. - a * vec3(.5, .47, .43);
  wall *= 1. - b * vec3(.2, .205, .22);
  o = vec4(encode(wall) + (hash(gl_FragCoord.xy) - .5) / 255., 1.);
}`;
