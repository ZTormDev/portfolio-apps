import type { Vec3 } from "./astro";
import { CLOUDS, COMPOSITE, NOISE, QUAD, SKY, STARS_FS, STARS_VS } from "./shaders";
import type { Terrain } from "./terrain.worker";

export type Camera = { yaw: number; pitch: number; tanX: number; tanY: number };

export type Scene = {
  sun: Vec3;
  sunEl: number;
  moon: Vec3;
  moonEl: number;
  moonPhase: number;
  moonLight: number; // moonlight relative to sunlight
  moonFace: number;
  height: number; // km above sea level
  haze: number;
  exposure: number;
  night: Vec3;
  glow: Vec3;
  sunDisk: Vec3;
  key: Vec3; // direct light on the ground
  keyDir: Vec3;
  cloudLow: Vec3;
  cloudHigh: Vec3;
  ambient: Vec3;
  air: Vec3; // colour of haze and overcast at a distance
  fog: number; // density of the ground fog, 1/km
  cover: number;
  cirrus: number;
  dark: number;
  base: number;
  top: number;
  wind: [number, number];
  reach: number; // km of clear view
  rain: number;
  snow: number;
  slant: number;
  snowline: number;
  white: number;
  city: number;
  starsOn: number;
  sidereal: number;
  latitude: number; // radians
  flash: number;
  flashDir: Vec3;
  dusk: number;
  settle: number; // how much of the previous cloud frame to keep
};

type Target = { tex: WebGLTexture; fbo: WebGLFramebuffer; w: number; h: number };
type Program = { p: WebGLProgram; u: (name: string) => WebGLUniformLocation | null };

const NOISE_SIZE = 96;

export const basis = (yaw: number, pitch: number): number[] => {
  const sy = Math.sin(yaw);
  const cy = Math.cos(yaw);
  const sp = Math.sin(pitch);
  const cp = Math.cos(pitch);
  // columns: right, up, forward
  return [cy, 0, -sy, -sy * sp, cp, -cy * sp, sy * cp, sp, cy * cp];
};

export class Renderer {
  private gl: WebGL2RenderingContext;
  private vao: WebGLVertexArrayObject;
  private sky: Program;
  private clouds: Program;
  private stars: Program;
  private comp: Program;
  private noise: WebGLTexture;
  private lutSun: Target;
  private lutMoon: Target;
  private hist: [Target, Target] | null = null;
  private starTarget: Target | null = null;
  private starVao: WebGLVertexArrayObject | null = null;
  private starCount = 0;
  private pano: WebGLTexture | null = null;
  private horizon: WebGLTexture | null = null;
  private terrain: Terrain | null = null;
  private frame = 0;
  private prev: Camera | null = null;
  private lutKey = "";
  private scale = 0.5; // cloud resolution, adapted to the machine
  private times: number[] = [];
  private levels = new Float32Array(65); // quantiles of the cloud noise
  private median = 0.5;
  private grownAt = 0;

  constructor(private canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "high-performance" });
    if (!gl || !(gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float"))) throw new Error("WebGL2 with float targets is required");
    gl.getExtension("OES_texture_float_linear");
    this.gl = gl;
    this.vao = gl.createVertexArray()!;
    const noise = this.program(QUAD, NOISE);
    this.sky = this.program(QUAD, SKY);
    this.clouds = this.program(QUAD, CLOUDS);
    this.stars = this.program(STARS_VS, STARS_FS);
    this.comp = this.program(QUAD, COMPOSITE);
    this.lutSun = this.target(192, 128);
    this.lutMoon = this.target(192, 128);
    this.noise = this.bakeNoise(noise);
  }

  private program(vs: string, fs: string): Program {
    const gl = this.gl;
    const p = gl.createProgram()!;
    for (const [type, src] of [
      [gl.VERTEX_SHADER, vs],
      [gl.FRAGMENT_SHADER, fs],
    ] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(p, s);
      if (process.env.NODE_ENV !== "production" && !gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "link");
    const cache = new Map<string, WebGLUniformLocation | null>();
    return {
      p,
      u: (name) => {
        if (!cache.has(name)) cache.set(name, gl.getUniformLocation(p, name));
        return cache.get(name)!;
      },
    };
  }

  private target(w: number, h: number): Target {
    const gl = this.gl;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, w, h);
    this.filter(gl.TEXTURE_2D, gl.LINEAR, gl.CLAMP_TO_EDGE);
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return { tex, fbo, w, h };
  }

  private drop(t: Target | null) {
    if (!t) return;
    this.gl.deleteTexture(t.tex);
    this.gl.deleteFramebuffer(t.fbo);
  }

  private filter(kind: number, filter: number, wrap: number) {
    const gl = this.gl;
    gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(kind, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(kind, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(kind, gl.TEXTURE_WRAP_T, wrap);
    if (kind === gl.TEXTURE_3D) gl.texParameteri(kind, gl.TEXTURE_WRAP_R, wrap);
  }

  private bakeNoise(prog: Program) {
    const gl = this.gl;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_3D, tex);
    gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RGBA8, NOISE_SIZE, NOISE_SIZE, NOISE_SIZE);
    this.filter(gl.TEXTURE_3D, gl.LINEAR, gl.REPEAT);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(0, 0, NOISE_SIZE, NOISE_SIZE);
    gl.useProgram(prog.p);
    gl.bindVertexArray(this.vao);
    const shape: number[] = [];
    const field: number[] = [];
    for (let z = 0; z < NOISE_SIZE; z++) {
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tex, 0, z);
      gl.uniform1f(prog.u("uSlice"), (z + 0.5) / NOISE_SIZE);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (z % 16 === 7) this.measure(shape, field);
    }
    const rank = (list: number[], q: number) => list[Math.min(list.length - 1, Math.floor(q * list.length))];
    shape.sort((a, b) => a - b);
    field.sort((a, b) => a - b);
    this.levels = this.levels.map((_, i) => rank(shape, i / 64));
    this.median = rank(field, 0.5);
    gl.deleteFramebuffer(fbo);
    return tex;
  }

  /** Samples the slice being drawn with the same formula the cloud shader uses. */
  private measure(shape: number[], field: number[]) {
    const gl = this.gl;
    const px = new Uint8Array(NOISE_SIZE * NOISE_SIZE * 4);
    gl.readPixels(0, 0, NOISE_SIZE, NOISE_SIZE, gl.RGBA, gl.UNSIGNED_BYTE, px);
    for (let i = 0; i < px.length; i += 12) {
      const [r, g, b, a] = [px[i] / 255, px[i + 1] / 255, px[i + 2] / 255, px[i + 3] / 255];
      const low = g * 0.625 + b * 0.25 + a * 0.125 - 1;
      shape.push((r - low) / (1 - low));
      field.push(r);
    }
  }

  private threshold(cover: number) {
    // slanted rays cross several clouds, so less of the volume has to be filled than the sky appears to be
    const q = (1 - 0.92 * cover ** 1.35) * 64;
    const i = Math.min(63, Math.floor(q));
    return this.levels[i] + (this.levels[i + 1] - this.levels[i]) * (q - i);
  }

  /** `data`: right ascension, declination (degrees), magnitude, colour index, repeated. */
  setStars(data: number[]) {
    const gl = this.gl;
    const out = new Float32Array((data.length / 4) * 5);
    for (let i = 0, o = 0; i < data.length; i += 4, o += 5) {
      const ra = (data[i] * Math.PI) / 180;
      const dec = (data[i + 1] * Math.PI) / 180;
      out.set([Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec), data[i + 2], data[i + 3]], o);
    }
    this.starVao = gl.createVertexArray();
    gl.bindVertexArray(this.starVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, out, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 20, 16);
    this.starCount = data.length / 4;
  }

  setTerrain(t: Terrain | null) {
    const gl = this.gl;
    gl.deleteTexture(this.pano);
    gl.deleteTexture(this.horizon);
    this.pano = this.horizon = null;
    this.terrain = t;
    this.grownAt = 0;
    if (!t) return;
    this.pano = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.pano);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, t.cols, t.rows, 0, gl.RGBA, gl.HALF_FLOAT, t.panorama);
    this.filter(gl.TEXTURE_2D, gl.LINEAR, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    this.horizon = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.horizon);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, t.cols, 1, 0, gl.RED, gl.FLOAT, t.horizon);
    this.filter(gl.TEXTURE_2D, gl.NEAREST, gl.CLAMP_TO_EDGE);
  }

  get maxColumns() {
    return Math.min(8192, this.gl.getParameter(this.gl.MAX_TEXTURE_SIZE) as number);
  }

  private bind(prog: Program, name: string, unit: number, tex: WebGLTexture | null, kind: number = this.gl.TEXTURE_2D) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(kind, tex);
    gl.uniform1i(prog.u(name), unit);
  }

  private camera(prog: Program, cam: Camera, s: Scene) {
    const gl = this.gl;
    gl.uniformMatrix3fv(prog.u("uCam"), false, basis(cam.yaw, cam.pitch));
    gl.uniform2f(prog.u("uTan"), cam.tanX, cam.tanY);
    gl.uniform3fv(prog.u("uSunDir"), s.sun);
    gl.uniform3fv(prog.u("uMoonDir"), s.moon);
    gl.uniform3fv(prog.u("uNight"), s.night);
    gl.uniform3fv(prog.u("uGlow"), s.glow);
    gl.uniform1f(prog.u("uMoonI"), s.moonLight);
    this.bind(prog, "uSkySun", 0, this.lutSun.tex);
    this.bind(prog, "uSkyMoon", 1, this.lutMoon.tex);
  }

  private adapt(dt: number) {
    // keep the picture fluid: trade cloud resolution for frame time
    this.times.push(dt);
    if (this.times.length < 40) return;
    const sorted = this.times.sort((a, b) => a - b);
    const typical = sorted[20];
    this.times = [];
    const next = typical > 24 ? this.scale * 0.8 : typical < 12 ? this.scale * 1.12 : this.scale;
    const clamped = Math.min(0.62, Math.max(0.2, next));
    if (Math.abs(clamped - this.scale) > 0.03) {
      this.scale = clamped;
      this.resetBuffers();
    }
  }

  private resetBuffers() {
    this.hist?.forEach((t) => this.drop(t));
    this.hist = null;
  }

  render(cam: Camera, s: Scene, time: number, dt: number) {
    const gl = this.gl;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = Math.max(2, Math.round(this.canvas.clientWidth * dpr));
    const h = Math.max(2, Math.round(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      this.resetBuffers();
      this.drop(this.starTarget);
      this.starTarget = null;
    }
    this.adapt(dt);
    this.frame++;
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.vao);

    // 1. sky tables, only when the light changes
    const key = [s.sunEl, s.moonEl, s.haze, s.height].map((v) => v.toFixed(4)).join();
    if (key !== this.lutKey) {
      this.lutKey = key;
      gl.useProgram(this.sky.p);
      gl.uniform1f(this.sky.u("uHeight"), s.height);
      gl.uniform1f(this.sky.u("uHaze"), s.haze);
      for (const [t, el] of [
        [this.lutSun, s.sunEl],
        [this.lutMoon, s.moonEl],
      ] as const) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
        gl.viewport(0, 0, t.w, t.h);
        gl.uniform1f(this.sky.u("uSunEl"), el);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    }

    // 2. clouds at reduced resolution, accumulated over time
    const cw = Math.max(2, Math.round(w * this.scale));
    const ch = Math.max(2, Math.round(h * this.scale));
    const fresh = !this.hist;
    this.hist ??= [this.target(cw, ch), this.target(cw, ch)];
    const [read, write] = this.frame % 2 ? this.hist : [this.hist[1], this.hist[0]];
    const prev = this.prev ?? cam;
    const c = this.clouds;
    gl.bindFramebuffer(gl.FRAMEBUFFER, write.fbo);
    gl.viewport(0, 0, cw, ch);
    gl.useProgram(c.p);
    this.camera(c, cam, s);
    this.bind(c, "uHistory", 2, read.tex);
    this.bind(c, "uNoise", 3, this.noise, gl.TEXTURE_3D);
    gl.uniformMatrix3fv(c.u("uPrevCam"), false, basis(prev.yaw, prev.pitch));
    gl.uniform2f(c.u("uPrevTan"), prev.tanX, prev.tanY);
    gl.uniform3fv(c.u("uLight"), s.keyDir);
    gl.uniform3fv(c.u("uLightLow"), s.cloudLow);
    gl.uniform3fv(c.u("uLightHigh"), s.cloudHigh);
    gl.uniform3fv(c.u("uAmb"), s.ambient);
    gl.uniform3fv(c.u("uAir"), s.air);
    gl.uniform2fv(c.u("uWind"), s.wind);
    gl.uniform3fv(c.u("uFlashDir"), s.flashDir);
    for (const [n, v] of [
      ["uCover", s.cover],
      ["uCirrus", s.cirrus],
      ["uDark", s.dark],
      ["uTop", s.top],
      ["uBase", s.base],
      ["uObs", s.height],
      ["uBlend", fresh ? 0 : s.settle],
      ["uFrame", this.frame % 1024],
      ["uReach", s.reach * 1.3],
      ["uFlash", s.flash],
      ["uThreshold", this.threshold(s.cover)],
      ["uMedian", this.median],
    ] as const)
      gl.uniform1f(c.u(n), v);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.prev = { ...cam };

    // 3. stars
    const starry = s.starsOn > 0.0002 && this.starVao !== null;
    if (starry) {
      this.starTarget ??= this.target(w, h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.starTarget.fbo);
      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.useProgram(this.stars.p);
      gl.bindVertexArray(this.starVao);
      const sl = Math.sin(s.sidereal);
      const cl = Math.cos(s.sidereal);
      const sp = Math.sin(s.latitude);
      const cp = Math.cos(s.latitude);
      gl.uniformMatrix3fv(this.stars.u("uSphere"), false, [-sl, cp * cl, -sp * cl, cl, cp * sl, -sp * sl, 0, sp, cp]);
      gl.uniformMatrix3fv(this.stars.u("uCam"), false, basis(cam.yaw, cam.pitch));
      gl.uniform2f(this.stars.u("uTan"), cam.tanX, cam.tanY);
      gl.uniform1f(this.stars.u("uSize"), 2.6 * dpr);
      gl.uniform1f(this.stars.u("uTime"), time);
      gl.drawArrays(gl.POINTS, 0, this.starCount);
      gl.disable(gl.BLEND);
      gl.bindVertexArray(this.vao);
    }

    // 4. everything together
    this.grownAt ||= time;
    const age = Math.min(1, (time - this.grownAt) / 2.4 + (time === 0 ? 1 : 0));
    const grow = 1 - (1 - age) ** 4;
    const p = this.comp;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.useProgram(p.p);
    this.camera(p, cam, s);
    this.bind(p, "uClouds", 2, write.tex);
    this.bind(p, "uNoise", 3, this.noise, gl.TEXTURE_3D);
    this.bind(p, "uStars", 4, this.starTarget?.tex ?? this.lutMoon.tex);
    this.bind(p, "uPano", 5, this.pano ?? this.lutMoon.tex);
    this.bind(p, "uHorizon", 6, this.horizon ?? this.lutMoon.tex);
    gl.uniform2f(p.u("uRes"), w, h);
    gl.uniform2f(p.u("uRows"), this.terrain?.lo ?? 0, this.terrain?.hi ?? 1);
    gl.uniform3fv(p.u("uSunDisk"), s.sunDisk);
    gl.uniform3fv(p.u("uKey"), s.key);
    gl.uniform3fv(p.u("uKeyDir"), s.keyDir);
    gl.uniform3fv(p.u("uAmb"), s.ambient);
    gl.uniform3fv(p.u("uAir"), s.air);
    for (const [n, v] of [
      ["uExposure", s.exposure],
      ["uTime", time % 3600],
      ["uReach", s.reach],
      ["uRain", s.rain],
      ["uSnow", s.snow],
      ["uSlant", s.slant],
      ["uSnowline", s.snowline],
      ["uWhite", s.white],
      ["uFog", s.fog],
      ["uCover", s.cover],
      ["uObs", s.height],
      ["uCity", s.city],
      ["uHasTerrain", this.terrain ? 1 : 0],
      ["uCols", this.terrain?.cols ?? 1],
      ["uPhase", s.moonPhase],
      ["uMoonFace", s.moonFace],
      ["uStarsOn", starry ? s.starsOn : 0],
      ["uFlash", s.flash],
      ["uGrow", grow],
      ["uDusk", s.dusk],
    ] as const)
      gl.uniform1f(p.u(n), v);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  dispose() {
    // the context belongs to the canvas and may be reused, so only this renderer's memory is released
    this.resetBuffers();
    this.setTerrain(null);
    [this.lutSun, this.lutMoon, this.starTarget].forEach((t) => this.drop(t));
    this.gl.deleteTexture(this.noise);
  }
}
