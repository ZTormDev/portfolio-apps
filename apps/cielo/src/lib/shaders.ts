export const QUAD = `#version 300 es
out vec2 uv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  uv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const HEAD = `#version 300 es
precision highp float;
precision highp sampler3D;
in vec2 uv;
#define PI 3.14159265
`;

/** One slice of a tiling 3D noise volume: R Perlin–Worley, GBA Worley at rising frequencies. */
export const NOISE = `${HEAD}
uniform float uSlice;
out vec4 o;
vec3 hash(vec3 p, float n) {
  p = mod(p, n);
  uvec3 q = uvec3(ivec3(p)) * uvec3(1597334673U, 3812015801U, 2798796415U);
  uint h = q.x ^ q.y ^ q.z;
  uvec3 r = h * uvec3(1597334673U, 3812015801U, 2798796415U);
  r ^= r >> 16U;
  r *= 2654435769U;
  r ^= r >> 13U;
  return vec3(r) / 4294967295.0;
}
float worley(vec3 p, float n) {
  p *= n;
  vec3 i = floor(p), f = fract(p);
  float d = 1.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 g = vec3(x, y, z);
    vec3 r = g + hash(i + g, n) - f;
    d = min(d, dot(r, r));
  }
  return 1.0 - sqrt(d);
}
float perlin(vec3 p, float n) {
  p *= n;
  vec3 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float v[8];
  for (int k = 0; k < 8; k++) {
    vec3 g = vec3(k & 1, (k >> 1) & 1, (k >> 2) & 1);
    v[k] = dot(hash(i + g, n) * 2.0 - 1.0, f - g);
  }
  return mix(mix(mix(v[0], v[1], u.x), mix(v[2], v[3], u.x), u.y), mix(mix(v[4], v[5], u.x), mix(v[6], v[7], u.x), u.y), u.z);
}
void main() {
  vec3 p = vec3(uv, uSlice);
  float pf = 0.0, a = 1.0, n = 4.0;
  for (int i = 0; i < 5; i++) { pf += perlin(p, n) * a; a *= 0.55; n *= 2.0; }
  pf = clamp(pf * 0.62 + 0.5, 0.0, 1.0);
  float w1 = worley(p, 4.0) * 0.625 + worley(p, 8.0) * 0.25 + worley(p, 16.0) * 0.125;
  float w2 = worley(p, 8.0) * 0.625 + worley(p, 16.0) * 0.25 + worley(p, 32.0) * 0.125;
  float w3 = worley(p, 14.0) * 0.625 + worley(p, 28.0) * 0.25 + worley(p, 42.0) * 0.125;
  float pw = clamp((pf - (w1 - 1.0)) / (2.0 - w1), 0.0, 1.0);
  o = vec4(pw, w1, w2, w3);
}`;

/** Sky radiance indexed by azimuth from the light (x) and elevation (y, square-root spaced). */
export const SKY = `${HEAD}
uniform float uSunEl, uHeight, uHaze;
out vec4 o;
const float RG = 6360.0, RA = 6420.0;
const vec3 RAY = vec3(5.802, 13.558, 33.1) * 1e-3, OZO = vec3(0.65, 1.881, 0.085) * 1e-3;
const float MIE = 3.996e-3;
float exitD(float r, float mu, float R) { return -r * mu + sqrt(max(0.0, r * r * (mu * mu - 1.0) + R * R)); }
float ozone(float h) { return max(0.0, 1.0 - abs(h - 25.0) / 15.0); }
vec3 trans(float h, float mu) {
  float r = RG + max(h, 0.001);
  float disc = r * r * (mu * mu - 1.0) + RG * RG;
  // the planet's limb is softened to avoid a hard terminator across the twilight sky
  float lit = mu < 0.0 ? smoothstep(3.0e4, -3.0e4, disc) : 1.0;
  if (lit <= 0.0) return vec3(0.0);
  float len = exitD(r, mu, RA);
  vec3 od = vec3(0.0);
  for (int i = 0; i < 10; i++) {
    float a = float(i) / 10.0, b = float(i + 1) / 10.0; a *= a; b *= b;
    float t = (a + b) * 0.5 * len, ds = (b - a) * len;
    float hh = max(0.0, sqrt(r * r + t * t + 2.0 * r * t * mu) - RG);
    od += (RAY * exp(-hh / 8.0) + MIE * 1.11 * uHaze * exp(-hh / 1.2) + OZO * ozone(hh)) * ds;
  }
  return exp(-od) * lit;
}
void main() {
  float az = uv.x * PI, el = max(uv.y * uv.y * PI * 0.5, 0.0015);
  vec3 rd = vec3(sin(az) * cos(el), sin(el), cos(az) * cos(el));
  vec3 sun = vec3(0.0, sin(uSunEl), cos(uSunEl));
  float r0 = RG + max(uHeight, 0.01), mu = rd.y, c = dot(rd, sun), len = exitD(r0, mu, RA);
  float pr = 0.0596831 * (1.0 + c * c), g = 0.8;
  float pm = 0.1193662 * (1.0 - g * g) * (1.0 + c * c) / ((2.0 + g * g) * pow(1.0 + g * g - 2.0 * g * c, 1.5));
  vec3 od = vec3(0.0), L = vec3(0.0);
  for (int i = 0; i < 36; i++) {
    float a = float(i) / 36.0, b = float(i + 1) / 36.0; a *= a; b *= b;
    float t = (a + b) * 0.5 * len, ds = (b - a) * len;
    float r = sqrt(r0 * r0 + t * t + 2.0 * r0 * t * mu), h = r - RG;
    float sinEl = (r0 * sun.y + t * c) / r;
    vec3 R = RAY * exp(-h / 8.0);
    float M = MIE * uHaze * exp(-h / 1.2);
    vec3 T = trans(h, sinEl);
    // light bounced down from the still sunlit upper air keeps the earth's shadow blue instead of black
    vec3 above = vec3(0.55, 0.8, 1.2) * dot(trans(max(h, 26.0), sinEl), vec3(0.2, 0.5, 0.3));
    vec3 ext = (R + M * 1.11 + OZO * ozone(h)) * ds;
    L += exp(-(od + ext * 0.5)) * ((R * pr + M * pm) * T + (R + M) * (0.016 * T + 0.009 * above)) * ds;
    od += ext;
  }
  o = vec4(L * 20.0, 1.0);
}`;

const CAMERA = `
uniform mat3 uCam;
uniform vec2 uTan;
uniform sampler2D uSkySun, uSkyMoon;
uniform vec3 uSunDir, uMoonDir, uNight, uGlow;
uniform float uMoonI;
vec3 ray(vec2 p) { return normalize(uCam * vec3((p * 2.0 - 1.0) * uTan, 1.0)); }
vec3 lut(sampler2D s, vec3 rd, vec3 l) {
  float az = abs(atan(rd.x, rd.z) - atan(l.x, l.z));
  if (az > PI) az = 2.0 * PI - az;
  return texture(s, vec2(az / PI, sqrt(max(rd.y, 0.0) > 0.0 ? asin(min(rd.y, 1.0)) / (PI * 0.5) : 0.0))).rgb;
}
vec3 skyAt(vec3 rd) {
  float up = max(rd.y, 0.0);
  return lut(uSkySun, rd, uSunDir) + lut(uSkyMoon, rd, uMoonDir) * uMoonI + uNight * (0.55 + 0.9 * exp(-up * 5.0)) + uGlow * exp(-up * 9.0);
}
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
`;

export const CLOUDS = `${HEAD}${CAMERA}
uniform sampler3D uNoise;
uniform sampler2D uHistory;
uniform mat3 uPrevCam;
uniform vec2 uPrevTan, uRes;
uniform vec3 uLight, uLightLow, uLightHigh, uAmb;
uniform float uCover, uCirrus, uDark, uTop, uBase, uObs, uBlend, uFrame, uReach, uFlash, uThreshold, uMedian;
uniform vec3 uAir;
uniform vec2 uWind;
uniform vec3 uFlashDir;
out vec4 o;
const float RG = 6360.0;
float remap(float v, float a, float b, float c, float d) { return c + (v - a) / (b - a) * (d - c); }
float hg(float c, float g) { float g2 = g * g; return 0.0795775 * (1.0 - g2) / pow(1.0 + g2 - 2.0 * g * c, 1.5); }

float density(vec3 p, float h, bool fine) {
  vec3 q = p; q.xz += uWind;
  float field = texture(uNoise, vec3(q.xz * 0.011, 0.31)).r * 0.65 + texture(uNoise, vec3(q.zx * 0.027, 0.77)).r * 0.35;
  // the threshold comes from the noise's own distribution, so the forecast cover is what you see;
  // the slow field groups clouds into fronts and clearings
  float full = smoothstep(0.7, 0.97, uCover);
  float thr = uThreshold - (field - uMedian) * 0.75 * (1.0 - uCover * uCover) - 0.5 * full;
  if (thr > 0.985) return 0.0;
  vec4 n = texture(uNoise, q * vec3(0.105, 0.13, 0.105));
  float fbm = n.g * 0.625 + n.b * 0.25 + n.a * 0.125;
  float base = clamp(remap(n.r, fbm - 1.0, 1.0, 0.0, 1.0), 0.0, 1.0);
  // cumulus: flat bottoms, rounded tops that rise with coverage
  float tall = mix(0.5, 1.0, uCover);
  float shape = smoothstep(0.0, 0.08, h) * smoothstep(tall, tall * 0.3, h);
  float d = clamp((base * mix(mix(0.55, 0.96, full), 1.0, shape) * step(0.001, shape) - thr) / 0.24, 0.0, 1.0) * mix(0.55, 1.0, uCover) * mix(1.0, 0.35 + 0.65 * base, full);
  if (fine && d > 0.0) {
    vec3 e = texture(uNoise, q * 0.62 + vec3(0.0, uWind.x * 0.05, 0.0)).gba;
    float w = e.x * 0.625 + e.y * 0.25 + e.z * 0.125;
    w = mix(1.0 - w, w, clamp(h * 5.0, 0.0, 1.0));
    d = clamp(remap(d, w * 0.42, 1.0, 0.0, 1.0), 0.0, 1.0);
  }
  return d;
}
float shell(float r, float mu, float R) { return -r * mu + sqrt(max(0.0, r * r * (mu * mu - 1.0) + R * R)); }

void main() {
  vec3 rd = ray(uv);
  vec4 acc = vec4(0.0, 0.0, 0.0, 1.0);
  if (rd.y > -0.004) {
    float mu = max(rd.y, 0.004), r0 = RG + uObs;
    float c = dot(rd, uLight);
    float noise = fract(ign(gl_FragCoord.xy) + uFrame * 0.61803399);
    vec3 horizon = mix(skyAt(normalize(vec3(rd.x, max(rd.y, 0.02), rd.z))), uAir, 0.95 * uCover * uCover);

    if (uCover > 0.02) {
      float t0 = shell(r0, mu, RG + uBase), t1 = min(shell(r0, mu, RG + uTop), t0 + 14.0);
      const int N = 34;
      float ds = (t1 - t0) / float(N), dist = 0.0, wsum = 0.0;
      vec3 sum = vec3(0.0);
      float T = 1.0;
      // three scattering octaves stand in for the light that bounces inside the cloud
      vec3 phase = vec3(mix(hg(c, 0.8), hg(c, -0.2), 0.35), mix(hg(c, 0.4), hg(c, -0.1), 0.4), 0.0795775);
      for (int i = 0; i < N && T > 0.02; i++) {
        float t = t0 + (float(i) + noise) * ds;
        vec3 p = vec3(0.0, uObs, 0.0) + rd * t;
        p.y += t * t / (2.0 * RG);
        float h = (p.y - uBase) / (uTop - uBase);
        float d = density(p, h, true);
        if (d <= 0.002) continue;
        float od = 0.0, step = 0.09;
        vec3 lp = p;
        for (int k = 0; k < 5; k++) {
          lp += uLight * step;
          od += density(lp, (lp.y - uBase) / (uTop - uBase), k < 2) * step;
          step *= 1.75;
        }
        float sigma = 15.0 + 22.0 * uDark;
        od *= sigma;
        vec3 ms = vec3(exp(-od), 0.55 * exp(-od * 0.35), 0.3 * exp(-od * 0.1));
        vec3 light = mix(uLightLow, uLightHigh, 0.25 * h) * dot(ms, phase) * (1.0 - 0.55 * uDark);
        vec3 amb = uAmb * (0.35 + 0.65 * h) * (1.0 - 0.62 * uDark) + uGlow * 1.4 * (1.0 - h);
        // the underside of a closed deck is uneven: thick folds darken, thin ones glow
        float fold = texture(uNoise, vec3((p.xz + uWind) * vec2(0.034, 0.05), 0.62)).r * 0.6 + texture(uNoise, vec3((p.zx + uWind.yx) * 0.13, 0.2)).r * 0.4;
        amb *= mix(1.0, 0.5 + 1.1 * smoothstep(uMedian - 0.17, uMedian + 0.17, fold), uCover * uCover);
        amb += vec3(0.7, 0.8, 1.0) * uFlash * pow(max(dot(rd, uFlashDir), 0.0), 24.0);
        float a = 1.0 - exp(-d * sigma * ds);
        sum += T * a * (light * 1.5 + amb);
        dist += T * a * t; wsum += T * a;
        T *= 1.0 - a;
      }
      if (wsum > 0.0) {
        float f = 1.0 - exp(-pow(dist / wsum / uReach, 1.25));
        acc = vec4(mix(sum, horizon * (1.0 - T), f), T);
      }
    }
    if (uCirrus > 0.02) {
      float t = shell(r0, mu, RG + 9.0);
      vec3 p = rd * t; p.xz += uWind * 1.6;
      vec2 s = mat2(0.86, 0.5, -0.5, 0.86) * p.xz;
      float warp = texture(uNoise, vec3(s * 0.012, 0.5)).r;
      float a = texture(uNoise, vec3(s.x * 0.011 + warp * 0.25, s.y * 0.045, 0.2)).r * 0.6 + texture(uNoise, vec3(s.x * 0.04, s.y * 0.14 + warp * 0.4, 0.7)).r * 0.4;
      a = smoothstep(1.0 - uCirrus * 0.72, 1.12 - uCirrus * 0.35, a + 0.12) * 0.62 * uCirrus;
      a *= exp(-pow(t / (uReach * 3.2), 2.0));
      vec3 col = uLightHigh * (min(hg(c, 0.7), 0.6) * 0.5 + 0.045) + uAmb * 0.7;
      acc.rgb += acc.a * a * col;
      acc.a *= 1.0 - a;
    }
  }
  // temporal accumulation, following the camera as it turns
  vec3 q = transpose(uPrevCam) * rd;
  vec2 prev = q.xy / max(q.z, 1e-4) / uPrevTan * 0.5 + 0.5;
  if (q.z > 0.0 && all(greaterThan(prev, vec2(0.002))) && all(lessThan(prev, vec2(0.998)))) acc = mix(acc, texture(uHistory, prev), uBlend);
  o = acc;
}`;

export const STARS_VS = `#version 300 es
layout(location = 0) in vec4 aStar; // equatorial direction, magnitude
layout(location = 1) in float aBv;
uniform mat3 uSphere, uCam;
uniform vec2 uTan;
uniform float uSize, uTime;
out vec3 vCol;
void main() {
  vec3 w = uSphere * aStar.xyz;
  vec3 v = transpose(uCam) * w;
  float flux = pow(10.0, -0.4 * aStar.w);
  vec3 tint = aBv < 0.4 ? mix(vec3(0.72, 0.82, 1.0), vec3(1.0), clamp(aBv / 0.4, 0.0, 1.0)) : mix(vec3(1.0), vec3(1.0, 0.72, 0.45), clamp((aBv - 0.4) / 1.2, 0.0, 1.0));
  float tw = 1.0 + 0.35 * sin(uTime * (3.0 + fract(aStar.x * 91.7) * 5.0) + aStar.y * 400.0) * (1.0 - clamp(w.y * 1.4, 0.0, 1.0));
  vCol = tint * tw * pow(flux, 0.62) * smoothstep(-0.01, 0.16, w.y);
  gl_Position = v.z > 0.0 && w.y > -0.02 ? vec4(v.xy / uTan, 0.0, v.z) : vec4(2.0, 2.0, 2.0, 1.0);
  gl_PointSize = uSize * (1.6 + 3.2 * pow(flux, 0.33));
}`;

export const STARS_FS = `#version 300 es
precision highp float;
in vec3 vCol;
out vec4 o;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  o = vec4(vCol * (exp(-d * d * 9.0) * 1.5 + exp(-d * 4.0) * 0.18) * step(d, 1.0), 1.0);
}`;

export const COMPOSITE = `${HEAD}${CAMERA}
uniform sampler2D uClouds, uStars, uPano, uHorizon;
uniform sampler3D uNoise;
uniform vec2 uRes, uRows;
uniform vec3 uSunDisk, uKey, uKeyDir, uAmb, uAir;
uniform float uExposure, uTime, uReach, uRain, uSnow, uSlant, uSnowline, uCover, uObs, uCity, uHasTerrain, uCols, uPhase, uStarsOn, uFlash, uWhite, uMoonFace, uGrow, uDusk, uFog;
out vec4 o;

float h1(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }

float rainLayer(vec2 p, float scale, float speed, float seed) {
  p.x += p.y * uSlant;
  p *= vec2(scale, scale * 0.12);
  float col = floor(p.x);
  float r = h1(vec2(col, seed));
  p.y += uTime * speed * (0.8 + r * 0.5) + r * 17.0;
  float cell = floor(p.y);
  float k = h1(vec2(col + seed, cell));
  vec2 f = fract(p);
  float x = abs(f.x - 0.2 - 0.6 * k);
  return step(1.0 - uRain * 0.75, h1(vec2(cell, col * 1.7 + seed))) * smoothstep(0.055, 0.0, x) * smoothstep(0.0, 0.6, f.y) * smoothstep(1.0, 0.7, f.y);
}
float snowLayer(vec2 p, float scale, float speed, float seed) {
  p.x += p.y * uSlant * 1.5 + sin(uTime * 0.6 + p.y * 3.0 + seed) * 0.03;
  p.y += uTime * speed;
  p *= scale;
  vec2 c = floor(p), f = fract(p) - 0.5;
  float k = h1(c + seed);
  vec2 off = (vec2(k, h1(c.yx + seed * 2.0)) - 0.5) * 0.7;
  return step(1.0 - uSnow * 0.8, h1(c * 1.3 + seed)) * smoothstep(0.1 + 0.05 * k, 0.0, length(f - off));
}

void main() {
  vec3 rd = ray(uv);
  float el = asin(clamp(rd.y, -1.0, 1.0)), az = atan(rd.x, rd.z);
  float px = 2.0 * uTan.y / uRes.y;
  vec3 flat_ = normalize(vec3(rd.x, 0.012, rd.z));
  vec3 col = skyAt(rd);

  float sunAng = acos(clamp(dot(rd, uSunDir), -1.0, 1.0));
  col += uSunDisk * (smoothstep(0.0092, 0.0074, sunAng) * 26.0 + 0.011 / (sunAng * sunAng * 90.0 + 0.012));

  if (uStarsOn > 0.0) col += texture(uStars, uv).rgb * uStarsOn;

  // the moon: a real sphere lit from the sun's side
  float moonCos = dot(rd, uMoonDir);
  if (moonCos > 0.999) {
    const float R = 0.0125;
    vec3 mx = normalize(cross(vec3(0.0, 1.0, 0.0), uMoonDir)), my = cross(uMoonDir, mx);
    vec2 m = vec2(dot(rd, mx), dot(rd, my)) / R;
    float rr = dot(m, m);
    float edge = smoothstep(1.0, 1.0 - 2.5 * px / R, sqrt(rr));
    if (edge > 0.0) {
      vec3 n = vec3(m, sqrt(max(0.0, 1.0 - rr)));
      vec3 toSun = normalize(uSunDir - uMoonDir * dot(uSunDir, uMoonDir));
      vec2 side = vec2(dot(toSun, mx), dot(toSun, my));
      float a = uPhase * 2.0 * PI;
      vec3 l = normalize(vec3(side * abs(sin(a)), -cos(a)));
      float lit = smoothstep(-0.03, 0.12, dot(n, l));
      float maria = texture(uNoise, vec3(m * 0.13 + 0.4, 0.35)).r * 0.65 + texture(uNoise, vec3(m * 0.4, 0.8)).g * 0.35;
      vec3 face = vec3(1.0, 0.96, 0.88) * mix(0.42, 1.0, smoothstep(0.38, 0.72, maria)) * (0.75 + 0.25 * n.z);
      col = mix(col, col * 0.7 + face * (lit + 0.01) * uMoonFace, edge);
    }
  }

  vec4 cl = texture(uClouds, uv);
  col = col * cl.a + cl.rgb;

  float ux = fract(az / (2.0 * PI));
  float skyline = 0.0;
  if (uHasTerrain > 0.5) {
    float x = ux * uCols - 0.5;
    float a = texelFetch(uHorizon, ivec2(int(mod(floor(x), uCols)), 0), 0).r;
    float b = texelFetch(uHorizon, ivec2(int(mod(floor(x) + 1.0, uCols)), 0), 0).r;
    skyline = mix(a, b, fract(x));
    if (skyline > 0.0) skyline *= uGrow;
  }
  float far = 1e4;
  float mask = smoothstep(skyline + px * 0.7, skyline - px * 0.7, el);
  if (mask > 0.0) {
    vec4 t = vec4(0.0);
    float elt = el > 0.0 ? el / max(uGrow, 0.01) : el;
    if (uHasTerrain > 0.5) t = textureLod(uPano, vec2(ux, clamp((elt - uRows.x) / (uRows.y - uRows.x), 0.001, 0.999)), 0.0);
    else t = vec4(min(0.07 / max(-el, 0.0008), 80.0), 0.1, 0.0, 0.0);
    float d = max(t.x, 0.05), alt = t.y * 1000.0;
    vec3 n = vec3(t.z, sqrt(max(0.02, 1.0 - t.z * t.z - t.w * t.w)), t.w);
    vec2 w = vec2(sin(az), cos(az)) * d;
    vec3 land;
    if (t.y < -0.004) {
      // open water mirrors the sky; the light spreads into a glitter path
      float rough = texture(uNoise, vec3(w * vec2(0.9, 0.9) + uTime * 0.006, uTime * 0.01)).g - 0.5;
      vec3 wn = normalize(vec3(rough * 0.10, 1.0, (texture(uNoise, vec3(w.yx * 1.1 - uTime * 0.005, 0.4)).b - 0.5) * 0.10));
      vec3 r = reflect(rd, wn); r.y = abs(r.y) + 0.01; r = normalize(r);
      float fres = 0.03 + 0.97 * pow(1.0 - clamp(dot(-rd, wn), 0.0, 1.0), 5.0);
      vec3 mirror = mix(skyAt(r), uAmb, 0.75 * uCover);
      land = mix(uAmb * vec3(0.04, 0.09, 0.11), mirror, clamp(fres, 0.0, 0.92));
      land += uKey * pow(max(dot(r, uKeyDir), 0.0), 260.0) * 5.0 * (1.0 - uCover * uCover);
    } else {
      float detail = texture(uNoise, vec3(w * 0.8, 0.15)).r * 0.6 + texture(uNoise, vec3(w * 3.1, 0.6)).g * 0.4;
      float fade = exp(-d * 0.05);
      n = normalize(n + vec3(detail - 0.5, 0.0, texture(uNoise, vec3(w.yx * 0.9, 0.45)).r - 0.5) * 0.55 * fade);
      float slope = 1.0 - n.y;
      float close = exp(-d * 0.28);
      float grain = texture(uNoise, vec3(w * 7.0, 0.25)).g * 0.55 + texture(uNoise, vec3(w * 23.0, 0.65)).b * 0.45;
      vec3 veg = mix(vec3(0.075, 0.095, 0.045), vec3(0.15, 0.135, 0.075), smoothstep(0.35, 0.7, detail));
      vec3 rock = mix(vec3(0.17, 0.14, 0.115), vec3(0.25, 0.215, 0.185), detail);
      vec3 alb = mix(veg, rock, clamp(smoothstep(uSnowline - 2600.0, uSnowline - 900.0, alt) + smoothstep(0.12, 0.4, slope), 0.0, 1.0));
      float snow = smoothstep(uSnowline - 260.0, uSnowline + 260.0, alt + (detail - 0.5) * 900.0) * smoothstep(0.62, 0.3, slope);
      alb = mix(alb, vec3(0.86, 0.89, 0.94), clamp(snow + uWhite * smoothstep(0.5, 0.2, slope), 0.0, 1.0));
      alb *= mix(1.0, 0.45 + 1.15 * smoothstep(0.35, 0.75, grain), close);
      float direct = max(dot(n, uKeyDir), 0.0);
      float shade = mix(1.0, 0.12, smoothstep(0.35, 1.0, uCover));
      // moving cloud shadows on broken-cloud days
      shade *= mix(1.0, 0.45 + 0.55 * smoothstep(0.42, 0.6, texture(uNoise, vec3(w * 0.03 + uTime * 0.0006, 0.5)).r), smoothstep(0.1, 0.45, uCover) * (1.0 - smoothstep(0.7, 1.0, uCover)));
      // built-up ground: roofs and streets as fine speckle on the flat land around the viewer
      vec2 g = vec2(ux, (el - uRows.x) / (2.0 * PI)) * 8192.0;
      float rise = abs(alt - uObs * 1000.0 + 70.0) - d * 30.0;
      float urban = smoothstep(0.09, 0.03, slope) * smoothstep(110.0, 40.0, rise) * smoothstep(17.0, 7.0, d);
      vec2 block = mix(vec2(9.0, 2.6), vec2(3.2, 1.0), smoothstep(0.3, 4.0, d));
      float roof = h1(floor(g / block)) * 0.65 + h1(floor(g / block / vec2(2.7, 2.1)) + 5.0) * 0.35;
      roof = mix(0.45, roof, smoothstep(0.35, 1.6, d));
      float trees = texture(uNoise, vec3(w * 0.55, 0.9)).r;
      alb = mix(alb, mix(vec3(0.12, 0.118, 0.1), vec3(0.27, 0.245, 0.22), roof * roof), urban * mix(0.75, 0.25, smoothstep(0.55, 0.8, trees)));
      land = alb * (uKey * direct * shade * 0.27 + uAmb * (0.55 + 0.45 * n.y) * 1.1);
      if (uCity > 0.0) {
        // street lights on flat ground near the viewer
        vec2 s = g / mix(4.6, 2.5, smoothstep(0.4, 6.0, d));
        vec2 cell = floor(s);
        float k = h1(cell);
        float on = step(0.78, k) * urban;
        vec2 off = (vec2(h1(cell + 11.0), h1(cell + 23.0)) - 0.5) * 0.5;
        float r = length(fract(s) - 0.5 - off);
        vec3 lamp = mix(vec3(1.0, 0.48, 0.14), vec3(1.0, 0.86, 0.66), step(0.7, h1(cell + 7.0)));
        land += lamp * on * (smoothstep(0.32, 0.0, r) * 2.2 + 0.12) * uCity * (0.35 + 1.3 * h1(cell + 31.0)) * (0.92 + 0.08 * sin(uTime * 3.0 + k * 400.0));
        land += vec3(1.0, 0.55, 0.22) * urban * uCity * 0.018;
      }
    }
    vec3 clear = skyAt(flat_);
    vec3 air = mix(clear, uAir, 0.9 * max(uCover * uCover, smoothstep(12.0, 3.0, uReach)));
    vec3 fog = 1.0 - exp(-d / uReach * vec3(0.72, 0.95, 1.35));
    land = mix(land, air, fog);
    far = mix(1e4, d, mask);
    col = mix(col, land, mask);
  }
  // ground fog: a shallow layer that swallows the valley and lets the summits out
  if (uFog > 0.0) {
    float path = min(far, 0.13 / max(rd.y, 0.001));
    float swirl = 0.8 + 0.4 * texture(uNoise, vec3(sin(az) * 0.6, cos(az) * 0.6 + uTime * 0.004, el * 1.6)).r;
    col = mix(col, uAir * 1.12, 1.0 - exp(-path * uFog * swirl));
  }
  col += vec3(0.6, 0.7, 1.0) * uFlash * 0.05;

  vec2 sp = vec2((uv.x - 0.5) * uRes.x / uRes.y, uv.y);
  if (uRain > 0.0) {
    float r = rainLayer(sp, 34.0, 2.2, 1.0) * 0.5 + rainLayer(sp, 62.0, 2.9, 5.0) * 0.35 + rainLayer(sp, 110.0, 3.6, 9.0) * 0.22;
    col += vec3(0.93, 0.97, 1.0) * dot(uAmb, vec3(0.3, 0.5, 0.2)) * r * (0.22 + 0.4 * uRain);
  }
  if (uSnow > 0.0) {
    float s = snowLayer(sp, 9.0, 0.13, 3.0) * 0.35 + snowLayer(sp, 17.0, 0.10, 7.0) * 0.7 + snowLayer(sp, 29.0, 0.07, 11.0) * 0.75 + snowLayer(sp, 47.0, 0.05, 15.0) * 0.6 + snowLayer(sp, 80.0, 0.035, 19.0) * 0.5;
    col = mix(col, vec3(0.96, 0.98, 1.0) * dot(uAmb, vec3(0.3, 0.5, 0.2)) * 2.4, clamp(s, 0.0, 1.0) * 0.8);
  }

  // low sun: film shifts the greenish band towards rose
  col *= mix(vec3(1.0), vec3(1.06, 0.86, 1.12), uDusk);
  col = 1.0 - exp(-col * uExposure);
  col = pow(col, vec3(1.0 / 2.2));
  col = max(mix(vec3(dot(col, vec3(0.3, 0.59, 0.11))), col, 1.3), 0.0);
  o = vec4(col + (ign(gl_FragCoord.xy) - 0.5) / 200.0, 1.0);
}`;
