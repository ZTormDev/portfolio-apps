export const VERT = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.), 0., 1.); }`;

/** Every pixel finds the two threads that cross under it, which one passes over, and how the light falls on it. */
export const FRAG = `#version 300 es
precision highp float;
precision highp int;
precision highp usampler2D;
uniform usampler2D uDraft;
uniform vec2 uRes;
uniform float uScale, uX0, uWarp, uPick, uBase, uTop, uHead, uTime, uBump, uEdge, uFresh;
uniform int uBar, uPicks, uRows;
uniform vec3 uThread[12], uWarpC, uWeftC;
out vec4 o;

float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float hash2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + 1.), f.x), f.y); }
vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }

int mod2(int a, int n) { int m = a % n; return m < 0 ? m + n : m; }
uint draft(int i, int j) { return texelFetch(uDraft, ivec2(mod2(i, 192), mod2(j, uRows)), 0).r; }
// does the weft pass over the warp here? plain weave in the ground; in a figure, long floats tied down only well inside it
bool over(int i, int j, uint c) {
  if (c == 0u) return ((i + j) & 1) == 0;
  return mod2(i + 2 * j, 6) != 0 || draft(i - 1, j) != c || draft(i + 1, j) != c;
}

float folds(vec2 p) {
  float t = uTime;
  float a = sin(p.x * .0042 + sin(p.y * .0021 + t * .11) * 1.3 + t * .16) * .5;
  a += sin(p.x * .0097 - p.y * .0032 - t * .13 + 1.7) * .27;
  a += (noise(p * vec2(.006, .0025) + vec2(0., t * .03)) - .5) * .7;
  // the kick runs up the cloth like a shaken sheet
  a += uBump * sin((uEdge - p.y) * .021 - t * 0.) * exp((p.y - uEdge) * .0035) * .55;
  return a;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uScale;
  float e = 5.;
  float f0 = folds(p);
  vec2 slope = vec2(folds(p + vec2(e, 0.)) - f0, folds(p + vec2(0., e)) - f0) / e;
  vec2 q = p + slope * vec2(150., 60.);
  float u = (q.x - uX0) / uWarp, v = uTop + (q.y - uBase) / uPick;
  // threads are never quite straight
  u += (noise(vec2(floor(u) * 7.1, v * .06)) - .5) * .22;
  v += (noise(vec2(u * .05, floor(v) * 3.7)) - .5) * .3;
  int i = int(floor(u)), j = int(floor(v));
  float fu = fract(u) - .5, fv = fract(v) - .5;
  int col = mod2(i, 192);
  int now = uBar * uPicks;
  float edge = uHead + (hash(float(j) * 1.7) - .5) * 2.2;
  bool woven = j < now || (j < now + uPicks && float(col) + .5 < edge);
  vec3 c;
  float yarnW = hash(float(i) + 3.), yarnF = hash(float(j) + 91.);
  vec3 light = normalize(vec3(-.45, -.62, .72));
  if (woven) {
    uint d = draft(i, j);
    bool w = over(i, j, d);
    float cross, along, da = 0., db = 0.;
    vec3 n, paint;
    if (w) {
      cross = fv * 2.; along = fu;
      if (!over(i - 1, j, draft(i - 1, j))) da = smoothstep(.05, -.5, along);
      if (!over(i + 1, j, draft(i + 1, j))) db = smoothstep(-.05, .5, along);
      n = normalize(vec3((db - da) * .95, cross * 1.05, .85));
      paint = d == 0u ? uWeftC : uThread[int(d)];
      paint *= .9 + yarnF * .2;
      cross *= 1.02;
    } else {
      cross = fu * 2.; along = fv;
      if (over(i, j - 1, draft(i, j - 1))) da = smoothstep(.1, -.5, along);
      if (over(i, j + 1, draft(i, j + 1))) db = smoothstep(-.1, .5, along);
      n = normalize(vec3(cross * 1.05, (db - da) * .95, .85));
      paint = uWarpC * (.88 + yarnW * .24);
    }
    // two plies twisted together
    float twist = sin((along * 2.2 + cross * .85 + (w ? yarnF : yarnW) * 7. + float(w ? i : j) * 2.2) * 6.2832 * .5);
    float fuzz = noise(q * 1.9) - .5;
    float shade = max(dot(n, light), 0.) * .86 + .3;
    shade *= 1. - .62 * pow(abs(cross), 3.2) - .16 * (da + db);
    shade *= 1. + twist * .075 + fuzz * .16;
    c = lin(paint) * shade * 1.24;
    float gloss = pow(max(dot(n, normalize(light + vec3(0., 0., 1.))), 0.), 14.);
    c += gloss * (d == 0u ? .02 : .05) * (lin(paint) + .15);
    // just woven, still tight and bright
    if (j >= now) c *= 1. + uFresh * .55 * exp(-(uHead - float(col)) * .085);
    float a = smoothstep(.0, 1., (float(now) + float(uPicks) - v) * .12);
    if (j >= now + uPicks - 2) c *= .8 + .2 * a;
  } else {
    // bare warp: two layers of threads over the dark of the loom
    bool back = (i & 1) == 0;
    float x = fu * 2. / (back ? .5 : .62);
    vec3 dark = lin(uWarpC) * .045 + .0035;
    float sh = smoothstep(1.8, .4, abs(fu * 2. + .55) / .6);
    c = dark * (1. - .45 * sh);
    if (abs(x) < 1.) {
      vec3 n = normalize(vec3(x, 0., .75));
      float twist = sin((v * 1.1 + x * .9 + yarnW * 9.) * 3.1416);
      c = lin(uWarpC) * (.9 + yarnW * .3) * (max(dot(n, light), 0.) * .85 + .16) * (1. - .5 * pow(abs(x), 3.)) * (1. + twist * .1) * (back ? .42 : 1.02);
    }
    // shadow of the cloth on the threads under its edge
    float from = j < now + uPicks ? float(now) : float(now + uPicks);
    c *= .55 + .45 * smoothstep(0., 14., v - from);
  }
  float relief = dot(slope, vec2(-46., -34.));
  c *= clamp(1. + relief, .42, 1.6);
  // the lamp hangs at the left; the far end goes up into the dark
  vec2 s = p / vec2(uRes.x / uScale, uEdge);
  c *= mix(.78, 1.12, smoothstep(1.15, .1, distance(s, vec2(.34, .62))));
  c *= smoothstep(-.12, .22, s.y) * .5 + .5;
  c = c / (1. + max(c - .75, 0.) * .5);
  c = pow(max(c, 0.), vec3(1. / 2.2));
  o = vec4(c + (hash2(gl_FragCoord.xy) - .5) / 255., 1.);
}`;
