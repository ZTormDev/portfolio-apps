export const VERT = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID == 1 ? 3 : -1, gl_VertexID == 2 ? 3 : -1), 0, 1); }`;

const HEAD = `#version 300 es
precision highp float;
precision highp sampler2D;
`;

const COLOR = `
const vec3 LUMA = vec3(.2126, .7152, .0722);
float luma(vec3 c) { return dot(c, LUMA); }
vec3 encode(vec3 c) { c = max(c, 0.); return mix(12.92 * c, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
vec3 decode(vec3 c) { return mix(c / 12.92, pow((max(c, 0.) + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
vec3 toLab(vec3 c) {
  vec3 l = pow(max(mat3(.4122214708, .2119034982, .0883024619, .5363325363, .6806995451, .2817188376, .0514459929, .1073969566, .6299787005) * c, 0.), vec3(1. / 3.));
  return mat3(.2104542553, 1.9779984951, .0259040371, .7936177850, -2.4285922050, .7827717662, -.0040720468, .4505937099, -.8086757660) * l;
}
vec3 fromLab(vec3 c) {
  vec3 l = mat3(1., 1., 1., .3963377774, -.1055613458, -.0894841775, .2158037573, -.0638541728, -1.2914855480) * c;
  l = l * l * l;
  return mat3(4.0767416621, -1.2684380046, -.0041960863, -3.3077115913, 2.6097574011, -.7034186147, .2309699292, -.3413193965, 1.7076147010) * l;
}
// pull colours that left the gamut towards their own grey, so hues hold
vec3 fit(vec3 c) {
  float y = clamp(luma(c), 0., 1.);
  float lo = min(c.r, min(c.g, c.b)), hi = max(c.r, max(c.g, c.b));
  if (lo < 0.) c = y + (c - y) * y / max(y - lo, 1e-5);
  if (hi > 1.) c = y + (c - y) * (1. - y) / max(hi - y, 1e-5);
  return clamp(c, 0., 1.);
}
`;

/** Shared by the source guide and the develop pass, so both speak in the same stops. */
const STOPS = `
const float FLOOR = .0015;
float stops(float y) { return log2(max(y, 0.) + FLOOR) + 2.47; }
const float KNEE = .6;
const float TOP = .996;
vec3 openUp(vec3 c) { vec3 t = min(c * TOP, TOP); return mix(t, KNEE - (1. - KNEE) * log(max(1. - (t - KNEE) / (1. - KNEE), 1e-4)), step(KNEE, t)); }
vec3 rollOff(vec3 x) { return mix(x, 1. - (1. - KNEE) * exp(-(x - KNEE) / (1. - KNEE)), step(KNEE, x)) / TOP; }
`;

/** Luminance in stops and the dark channel, at low resolution. */
export const STATS = `${HEAD}${COLOR}${STOPS}
uniform sampler2D uSrc; uniform vec2 uSize; uniform float uRaw; uniform vec3 uAir;
out vec4 o;
vec3 scene(vec2 uv) { vec3 c = texture(uSrc, uv).rgb; return uRaw > .5 ? c * uRaw : openUp(c); }
void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  float l = stops(luma(scene(uv)));
  float dark = 9.;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    vec3 c = scene(uv + vec2(x, y) * 1.6 / uSize) / uAir;
    dark = min(dark, min(c.r, min(c.g, c.b)));
  }
  dark = min(dark, 1.);
  o = vec4(l, l * l, dark, dark * l);
}`;

export const BLUR = `${HEAD}
uniform sampler2D uTex; uniform vec2 uDir; uniform float uSigma;
out vec4 o;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy), top = textureSize(uTex, 0) - 1, dir = ivec2(uDir);
  int r = int(ceil(uSigma * 2.4));
  vec4 sum = vec4(0); float w = 0.;
  for (int i = -r; i <= r; i++) {
    float g = exp(-.5 * float(i * i) / (uSigma * uSigma));
    sum += texelFetch(uTex, clamp(at + dir * i, ivec2(0), top), 0) * g; w += g;
  }
  o = sum / w;
}`;

/** Guided filter: local straight lines that rebuild a smooth base, and the haze, from full resolution luminance. */
export const COEFFICIENTS = `${HEAD}
uniform sampler2D uTex; uniform float uEps;
out vec4 o;
void main() {
  vec4 m = texelFetch(uTex, ivec2(gl_FragCoord.xy), 0);
  float var = max(m.y - m.x * m.x, 0.);
  float a = var / (var + uEps), b = m.x - a * m.x;
  float c = clamp((m.w - m.x * m.z) / (var + .02), -.2, .2);
  o = vec4(a, b, c, m.z - c * m.x);
}`;

export const DEVELOP = `${HEAD}${COLOR}${STOPS}
uniform sampler2D uSrc, uWide, uNear, uTone, uFilms, uMask;
uniform mat3 uMap; uniform vec2 uOrigin;
uniform float uRaw, uExposure, uHighlights, uShadows, uClarity, uDehaze, uVibrance, uSaturation;
uniform mat3 uBalance; uniform vec3 uAir;
uniform vec4 uMix[8];
uniform float uFilmRow, uFilmAmount, uFilmSaturation; uniform mat3 uLayers;
out vec4 o;

vec3 tone(vec3 v) {
  vec3 t = v * (511. / 512.) + .5 / 512.;
  vec3 c = vec3(texture(uTone, vec2(t.r, .5)).r, texture(uTone, vec2(t.g, .5)).r, texture(uTone, vec2(t.b, .5)).r);
  // half per channel, half by ratio: contrast adds some colour, not all of it
  float y = max(dot(v, LUMA), 1e-4);
  float k = texture(uTone, vec2(y * (511. / 512.) + .5 / 512., .5)).r / y;
  return mix(c, clamp(v * k, 0., 1.), .5);
}
vec3 film(vec3 v) {
  vec3 t = v * (511. / 512.) + .5 / 512.;
  return vec3(texture(uFilms, vec2(t.r, uFilmRow)).r, texture(uFilms, vec2(t.g, uFilmRow)).g, texture(uFilms, vec2(t.b, uFilmRow)).b);
}

void main() {
  vec2 uv = (uMap * vec3(gl_FragCoord.xy + uOrigin, 1.)).xy;
  if (any(lessThan(uv, vec2(-.004))) || any(greaterThan(uv, vec2(1.004)))) { o = vec4(0); return; }
  uv = clamp(uv, 0., 1.);
  vec3 c = texture(uSrc, uv, -.4).rgb;
  c = uRaw > .5 ? c * uRaw : openUp(c);

  float ls = stops(luma(c));
  vec4 wide = texture(uWide, uv), near = texture(uNear, uv);
  float base = wide.x * ls + wide.y, mid = near.x * ls + near.y;

  if (uDehaze != 0.) {
    float dark = clamp(near.z * ls + near.w, 0., 1.);
    if (uDehaze > 0.) {
      float t = max(1. - uDehaze * .92 * dark, .12);
      c = max((c - uAir) / t + uAir, c * .12);
      c *= 1. + uDehaze * .12;
    } else c = mix(c, uAir * .92, -uDehaze * (.25 + .6 * dark));
  }

  float light = uExposure + texture(uMask, uv).r;
  c = max(uBalance * c, 0.) * exp2(light);

  // shadows and highlights move the smooth base; what sits on top of it keeps its contrast
  float s = base + light;
  float move = uHighlights * 1.7 * smoothstep(-.9, 2.2, s) + uShadows * 2.1 * smoothstep(.3, -3.6, s) * smoothstep(-9.5, -4.5, s);
  float wideDetail = clamp(mid - base, -1.6, 1.6), fine = clamp(ls - mid, -1.2, 1.2);
  move += uClarity * (.95 * wideDetail + .5 * fine) * smoothstep(-6.5, -3., s);
  c *= exp2(move);

  vec3 v = tone(clamp(encode(rollOff(c)), 0., 1.));

  vec3 lab = toLab(decode(v));
  float chroma = length(lab.yz), hue = mod(degrees(atan(lab.z, lab.y)) + 360., 360.);
  vec3 adj = vec3(0);
  for (int i = 0; i < 8; i++) {
    int n = (i + 1) & 7;
    float from = uMix[i].w, span = mod(uMix[n].w - from + 360., 360.), d = mod(hue - from + 360., 360.);
    if (d < span) adj = mix(uMix[i].xyz, uMix[n].xyz, smoothstep(.15, .85, d / span));
  }
  float vivid = smoothstep(.012, .075, chroma);
  hue += adj.x * 32. * vivid;
  chroma *= 1. + adj.y * (adj.y > 0. ? 1.1 : 1.) * vivid;
  lab.x += adj.z * .2 * vivid * smoothstep(0., .25, lab.x);
  float skin = 1. - .55 * smoothstep(38., 8., abs(hue - 58.)) * step(0., uVibrance);
  chroma *= 1. + uVibrance * skin * (uVibrance > 0. ? 1.25 * (1. - smoothstep(.04, .24, chroma)) : .75);
  chroma *= 1. + uSaturation;
  float h = radians(hue);
  c = fit(fromLab(vec3(lab.x, chroma * cos(h), chroma * sin(h))));

  if (uFilmAmount > 0.) {
    vec3 p = film(encode(clamp(uLayers * c, 0., 1.)));
    vec3 q = toLab(decode(p));
    q.yz *= uFilmSaturation;
    c = decode(mix(encode(c), encode(fit(fromLab(q))), uFilmAmount));
  }
  o = vec4(encode(c), 1);
}`;

/** What burns through the emulsion and bounces back: only the brightest light. */
export const GLOW = `${HEAD}${COLOR}
uniform sampler2D uTex; uniform vec2 uSize;
out vec4 o;
void main() { vec3 c = decode(texture(uTex, gl_FragCoord.xy / uSize).rgb); float y = max(luma(c), max(c.r, c.b) * .55); o = vec4(vec3(1) * smoothstep(.45, 1., y) * y, 1); }`;
export const GLOW_SUM = `${HEAD}
uniform sampler2D uTex, uWide; uniform vec2 uSize;
out vec4 o;
void main() { vec2 uv = gl_FragCoord.xy / uSize; o = texture(uTex, uv) * .62 + texture(uWide, uv) * .55; }`;

export const FINISH = `${HEAD}${COLOR}${STOPS}
uniform sampler2D uDev, uGlow, uSrc, uNoise, uMask;
uniform vec2 uSize, uOrigin; uniform float uUp;
uniform mat3 uMap, uFrame; // device pixels to photo, and to the crop frame (−½…½, y down)
uniform vec2 uAspect, uFeather;
uniform float uSharpen, uTexture, uRadius, uDetail, uHalo, uVignette, uGrain, uMono, uMillimetres;
uniform float uSplit, uZone, uWarn, uReveal, uRaw, uShowMask, uCrop;
out vec4 o;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float cloudy(vec2 p) {
  float sum = 0., k = .5;
  for (int i = 0; i < 4; i++) {
    vec2 c = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.);
    sum += k * mix(mix(hash(c), hash(c + vec2(1, 0)), f.x), mix(hash(c + vec2(0, 1)), hash(c + 1.), f.x), f.y);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p; k *= .5;
  }
  return sum;
}
vec3 at(vec2 p) { return texture(uDev, p / uSize).rgb; }
float value(vec2 p) { return dot(at(p), LUMA); }

void main() {
  vec2 p = vec2(gl_FragCoord.x, uUp > .5 ? uSize.y - gl_FragCoord.y : gl_FragCoord.y);
  vec2 f = (uFrame * vec3(p + uOrigin, 1.)).xy;
  vec2 uv = (uMap * vec3(p + uOrigin, 1.)).xy;
  vec4 dev = texture(uDev, p / uSize);
  vec2 edge = (.5 - abs(f)) / uFeather;
  float alpha = uCrop > .5 ? dev.a : clamp(min(edge.x, edge.y) + .5, 0., 1.);
  if (alpha <= 0.) { o = vec4(0); return; }
  vec3 c = dev.rgb / max(dev.a, .5);

  if (uTexture != 0. || uSharpen > 0.) {
    float l = dot(c, LUMA), near = 0., far = 0., w = 0.;
    for (int i = 0; i < 12; i++) {
      float a = float(i) * 2.39996, r = sqrt((float(i) + .5) / 12.);
      vec2 d = vec2(cos(a), sin(a)) * r;
      near += value(p + d * uRadius * 1.5); far += value(p + d * uDetail * 2.);
    }
    near /= 12.; far /= 12.;
    float fine = l - near, mid = l - far;
    float quiet = smoothstep(.004, .03, abs(fine));
    c += fine * uSharpen * 1.9 * quiet;
    c += clamp(mid, -.16, .16) * uTexture * (uTexture > 0. ? 1.25 : .8);
    c = clamp(c, 0., 1.);
  }

  if (uHalo > 0. || uVignette != 0.) {
    vec3 lin = decode(c);
    float g = texture(uGlow, f + .5).r;
    vec3 tint = mix(vec3(1., .36, .12), vec3(1.), uMono);
    lin = 1. - (1. - lin) * (1. - clamp(g * uHalo * tint * 1.15, 0., 1.));
    float r = length(f * uAspect) / length(uAspect * .5);
    lin *= exp2(uVignette * 2.1 * smoothstep(.15, 1.08, r));
    c = encode(min(lin, 1.));
  }

  if (uGrain > 0.) {
    vec2 mm = f * uAspect * uMillimetres;
    float cell = mix(.017, .036, uGrain) * 512.;
    vec4 n = texture(uNoise, mm / cell) - .5, m = texture(uNoise, mat2(.8, .6, -.6, .8) * mm / (cell * .57) + .37) - .5;
    vec3 grey = vec3(n.r + m.r), dye = n.rgb + m.gba;
    float l = dot(c, LUMA);
    float where = .22 + 3.1 * l * (1. - l) * (1.15 - .5 * l);
    c = clamp(c + mix(mix(grey, dye, .42), grey, uMono) * where * uGrain * .62, 0., 1.);
  }

  if (uZone > -.5) {
    float z = floor(dot(c, LUMA) * 10. + .5), l = dot(c, LUMA);
    if (abs(z - uZone) > .5) c = mix(vec3(.46), vec3(l), .22);
  }
  if (uWarn > .5) {
    float hatch = step(.5, fract((p.x + p.y) / 9.));
    if (max(c.r, max(c.g, c.b)) > .995) c = mix(c, vec3(.9, .1, .05), hatch);
    if (max(c.r, max(c.g, c.b)) < .006) c = mix(c, vec3(.1, .35, 1.), hatch);
  }
  if (uShowMask > .5) {
    float m = texture(uMask, clamp(uv, 0., 1.)).r;
    float hatch = .35 + .65 * step(.5, fract((p.x - p.y) / 7.));
    c = mix(c, m > 0. ? vec3(1., .93, .35) : vec3(.12, .02, .3), clamp(abs(m) * .55, 0., .6) * hatch);
  }

  if (p.x + uOrigin.x < uSplit) c = uRaw > .5 ? encode(rollOff(texture(uSrc, uv).rgb * uRaw)) : encode(texture(uSrc, uv, -.4).rgb);

  if (uReveal < 1.) {
    // a sheet of paper in the developer tray: the shadows come up first, unevenly
    float cloud = cloudy(f * uAspect * 3.2 + 7.) - .47;
    float density = 1. - dot(c, LUMA);
    float k = smoothstep(0., 1., uReveal * 2.3 - (1. - density) * .95 - .12 + cloud * 1.9);
    k = max(k, smoothstep(.75, 1., uReveal));
    vec3 paper = vec3(.955, .945, .925);
    vec3 grey = mix(vec3(dot(c, LUMA)) * vec3(1.02, .985, .99), c, smoothstep(.35, .95, uReveal));
    c = mix(paper, grey, k);
  }
  c += (texture(uNoise, gl_FragCoord.xy / 512.).b - .5) / 255.;
  o = vec4(c * alpha, alpha);
}`;

/** One touch of the dodge or burn tool, held back where the photo is brighter or darker than under the brush. */
export const STAMP_VERT = `#version 300 es
uniform vec2 uCenter, uReach;
out vec2 vAt; out vec2 vUv;
void main() {
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
  vAt = c; vUv = uCenter + c * uReach;
  gl_Position = vec4(vUv * 2. - 1., 0, 1);
}`;
export const STAMP = `${HEAD}
uniform sampler2D uGuide; uniform vec2 uCenter; uniform float uFlow, uEdges;
in vec2 vAt; in vec2 vUv;
out vec4 o;
void main() {
  float r = length(vAt);
  float k = uFlow * smoothstep(1., .15, r);
  if (uEdges > .5) { float d = texture(uGuide, vUv).r - texture(uGuide, uCenter).r; k *= exp(-d * d / 1.1); }
  o = vec4(k);
}`;

export const COPY = `${HEAD}
uniform sampler2D uTex; uniform vec2 uSize;
out vec4 o;
void main() { o = texture(uTex, gl_FragCoord.xy / uSize); }`;
