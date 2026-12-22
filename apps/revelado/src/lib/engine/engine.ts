import { filmLut, LUT, toneLut, whiteBalance } from "../curves";
import { FILM, FILMS } from "../films";
import { cropped, printToPhoto, times, type M3, type Size } from "../geometry";
import { HUES } from "../params";
import type { Edit, RingId, Stroke } from "../types";
import { Program, release, resize, target, texture, type GL, type Target } from "./gl";
import * as S from "./shaders";

/** scale: css pixels per photo pixel; x, y: centre of the view, in photo pixels from the centre of the print */
export type View = { scale: number; x: number; y: number };
export type Source = { image: ImageBitmap } | { half: Uint16Array; w: number; h: number; gain: number };
export type Strip = { ring: RingId; values: number[] };
export type Frame = {
  edit: Edit;
  view: View;
  stage: Size;
  dpr: number;
  cropping?: boolean;
  /** device-independent x of the before/after line, or −1 */
  split?: number;
  zone?: number;
  warn?: boolean;
  mask?: boolean;
  reveal?: number;
  strip?: Strip | null;
};
type Pass = { map: M3; frame: M3; aspect: number[]; feather: number[]; long: number };

const NOISE = 512;
const THUMB = { w: 168, h: 112 };

export class Engine {
  readonly gl: GL;
  size: Size = { w: 1, h: 1 };
  private p: Record<"stats" | "blur" | "coef" | "develop" | "glow" | "sum" | "copy" | "finish" | "stamp", Program>;
  private src: WebGLTexture | null = null;
  private raw = 0;
  private air = [1, 1, 1];
  private tone: WebGLTexture;
  private toneOf: unknown = null;
  private films: WebGLTexture;
  private noise: WebGLTexture;
  private t: Record<"stats" | "a" | "b" | "c" | "wide" | "near" | "view" | "low" | "glowA" | "glowB" | "glowC" | "glowD" | "glow" | "small" | "mask" | "atlas" | "atlasOut", Target>;
  private strokes: Stroke[] = [];
  private drawn: unknown[] = [];
  private reads: { sync: WebGLSync; buffer: WebGLBuffer; bytes: number; done: (d: Uint8ClampedArray) => void }[] = [];

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: "high-performance" });
    if (!gl || !gl.getExtension("EXT_color_buffer_float")) throw new Error("webgl2");
    gl.getExtension("OES_texture_float_linear");
    this.gl = gl;
    gl.bindVertexArray(gl.createVertexArray());
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    this.p = {
      stats: new Program(gl, S.STATS),
      blur: new Program(gl, S.BLUR),
      coef: new Program(gl, S.COEFFICIENTS),
      develop: new Program(gl, S.DEVELOP),
      glow: new Program(gl, S.GLOW),
      sum: new Program(gl, S.GLOW_SUM),
      copy: new Program(gl, S.COPY),
      finish: new Program(gl, S.FINISH),
      stamp: new Program(gl, S.STAMP, S.STAMP_VERT),
    };
    const float = () => target(gl, gl.RGBA32F, gl.NEAREST);
    const half = () => target(gl, gl.RGBA16F, gl.LINEAR);
    const byte = () => target(gl, gl.RGBA8, gl.LINEAR);
    this.t = {
      stats: float(), a: float(), b: float(), c: float(), wide: half(), near: half(), view: half(), low: half(),
      glowA: half(), glowB: half(), glowC: half(), glowD: half(), glow: half(), small: byte(), mask: target(gl, gl.R16F, gl.LINEAR), atlas: half(), atlasOut: byte(),
    };
    this.tone = texture(gl, gl.LINEAR, gl.CLAMP_TO_EDGE);
    this.films = texture(gl, gl.LINEAR, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, LUT, FILMS.length, 0, gl.RGBA, gl.FLOAT, filmLut());
    this.noise = texture(gl, gl.LINEAR, gl.REPEAT, gl.LINEAR_MIPMAP_LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, NOISE, NOISE, 0, gl.RGBA, gl.UNSIGNED_BYTE, gaussian());
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  get maxSize() {
    return this.gl.getParameter(this.gl.MAX_TEXTURE_SIZE) as number;
  }

  /** Uploads a photo and prepares its guides: the smooth base used by shadows and clarity, and the haze. */
  load(source: Source, air: number[]) {
    const { gl } = this;
    if (this.src) gl.deleteTexture(this.src);
    this.src = texture(gl, gl.LINEAR, gl.CLAMP_TO_EDGE, gl.LINEAR_MIPMAP_LINEAR);
    if ("image" in source) {
      this.size = { w: source.image.width, h: source.image.height };
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, source.image);
      this.raw = 0;
    } else {
      this.size = { w: source.w, h: source.h };
      gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(source.w, source.h))) + 1, gl.RGBA16F, source.w, source.h);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, source.w, source.h, gl.RGBA, gl.HALF_FLOAT, source.half);
      this.raw = source.gain;
    }
    gl.generateMipmap(gl.TEXTURE_2D);
    this.air = air;
    this.drawn = [];
    this.strokes = [];

    const long = 512;
    const { w, h } = scaled(this.size, long);
    for (const k of ["stats", "a", "b", "c", "wide", "near"] as const) resize(gl, this.t[k], w, h);
    this.draw(this.t.stats, this.p.stats, { uSize: [w, h], uRaw: this.raw, uAir: air }, { uSrc: this.src });
    this.guide(this.t.wide, 22, 0.55);
    this.guide(this.t.near, 4.2, 0.18);

    const m = scaled(this.size, 1024);
    resize(gl, this.t.mask, m.w, m.h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.t.mask.fbo);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  private guide(out: Target, sigma: number, eps: number) {
    const { a, b, c, stats } = this.t;
    this.blur(stats, a, b, sigma);
    this.draw(c, this.p.coef, { uEps: eps }, { uTex: b.tex });
    this.blur(c, a, b, sigma * 0.8);
    this.draw(out, this.p.copy, { uSize: [out.w, out.h] }, { uTex: b.tex });
  }
  private blur(from: Target, via: Target, to: Target, sigma: number) {
    this.draw(via, this.p.blur, { uDir: [1, 0], uSigma: sigma }, { uTex: from.tex });
    this.draw(to, this.p.blur, { uDir: [0, 1], uSigma: sigma }, { uTex: via.tex });
  }
  private draw(to: Target | null, program: Program, values: Parameters<Program["use"]>[0], textures: Parameters<Program["use"]>[1]) {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, to?.fbo ?? null);
    gl.viewport(0, 0, to?.w ?? this.canvas.width, to?.h ?? this.canvas.height);
    program.use(values, textures);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** Repaints the dodge and burn mask; continues the last stroke when only that one grew. */
  private paint(next: Stroke[]) {
    if (next === this.strokes) return;
    const { gl } = this;
    const old = this.strokes;
    const { mask, stats } = this.t;
    let from = 0;
    let skip = 0;
    const last = old.length - 1;
    const grows = next.length >= old.length && old.every((s, i) => s === next[i] || (i === last && next[i].stops === s.stops && next[i].points.length >= s.points.length && next[i].points[0] === s.points[0] && next[i].points[1] === s.points[1] && next[i].radius === s.radius));
    gl.bindFramebuffer(gl.FRAMEBUFFER, mask.fbo);
    gl.viewport(0, 0, mask.w, mask.h);
    if (grows && last >= 0) {
      from = last;
      skip = old[last].points.length / 2;
    } else {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    const long = Math.max(this.size.w, this.size.h);
    for (let i = from; i < next.length; i++) {
      const s = next[i];
      const reach = [(s.radius * long) / this.size.w, (s.radius * long) / this.size.h];
      this.p.stamp.use({ uReach: reach, uFlow: s.stops / 6, uEdges: s.edges ? 1 : 0, uCenter: [0, 0] }, { uGuide: stats.tex });
      const at = gl.getUniformLocation(this.p.stamp.handle, "uCenter");
      for (let k = i === from ? skip : 0; k < s.points.length / 2; k++) {
        gl.uniform2f(at, s.points[k * 2], s.points[k * 2 + 1]);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    }
    gl.disable(gl.BLEND);
    this.strokes = next;
  }

  private pass(edit: Edit, view: View, stage: Size, dpr: number): Pass {
    const c = cropped(this.size, edit.crop);
    const k = 1 / (view.scale * dpr);
    const toPrint: M3 = [k, 0, view.x - stage.w / 2 / view.scale, 0, k, view.y - stage.h / 2 / view.scale, 0, 0, 1];
    const long = Math.max(c.w, c.h);
    return {
      map: times(printToPhoto(this.size, edit.crop), toPrint),
      frame: times([1 / c.w, 0, 0, 0, 1 / c.h, 0, 0, 0, 1], toPrint),
      aspect: [c.w / long, c.h / long],
      feather: [k / c.w, k / c.h],
      long: long / k,
    };
  }

  private developPass(to: Target, edit: Edit, pass: Pass, origin = [0, 0], stock = edit.stock) {
    const { gl } = this;
    const r = edit.rings;
    const key = `${r.contrast},${r.whites},${r.blacks},${edit.zones}`;
    if (this.toneOf !== key) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.tone);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, LUT, 1, 0, gl.RED, gl.FLOAT, toneLut(edit));
      this.toneOf = key;
    }
    const film = FILM[stock] ?? FILMS[0];
    const mix = edit.mix.flatMap((m, i) => [m[0] / 100, m[1] / 100, m[2] / 100, HUES[i].hue]);
    this.draw(
      to,
      this.p.develop,
      {
        uMap: pass.map,
        uOrigin: origin,
        uRaw: this.raw,
        uExposure: r.exposure,
        uHighlights: r.highlights / 100,
        uShadows: r.shadows / 100,
        uClarity: r.clarity / 100,
        uDehaze: r.dehaze / 100,
        uVibrance: r.vibrance / 100,
        uSaturation: r.saturation / 100,
        uBalance: whiteBalance(r.temp, r.tint),
        uAir: this.air,
        "uMix[0]": mix,
        uFilmRow: (FILMS.indexOf(film) + 0.5) / FILMS.length,
        uFilmAmount: film.id === "none" ? 0 : r.film / 100,
        uFilmSaturation: film.saturation,
        uLayers: film.layers,
      },
      { uSrc: this.src, uWide: this.t.wide.tex, uNear: this.t.near.tex, uTone: this.tone, uFilms: this.films, uMask: this.t.mask.tex },
    );
  }

  private finishPass(to: Target | null, from: Target, edit: Edit, pass: Pass, more: Record<string, number | number[]> = {}, stock = edit.stock) {
    const r = edit.rings;
    const film = FILM[stock] ?? FILMS[0];
    const k = film.id === "none" ? 0 : r.film / 100;
    this.draw(
      to,
      this.p.finish,
      {
        uSize: [from.w, from.h],
        uOrigin: [0, 0],
        uUp: to ? 0 : 1,
        uMap: pass.map,
        uFrame: pass.frame,
        uAspect: pass.aspect,
        uFeather: pass.feather,
        uSharpen: r.sharpen / 100,
        uTexture: r.texture / 100,
        uRadius: Math.max(0.75, pass.long / 3600),
        uDetail: Math.max(1, pass.long * 0.0022),
        uHalo: Math.min(1, r.halo / 100 + (film.halo / 100) * k),
        uVignette: r.vignette / 100,
        uGrain: Math.min(1, r.grain / 100 + (film.grain / 100) * k),
        uMono: film.mono ? k : 0,
        uMillimetres: 36,
        uSplit: -1,
        uZone: -1,
        uWarn: 0,
        uReveal: 1,
        uRaw: this.raw,
        uShowMask: 0,
        uCrop: 0,
        ...more,
      },
      { uDev: from.tex, uGlow: this.t.glow.tex, uSrc: this.src, uNoise: this.noise, uMask: this.t.mask.tex },
    );
  }

  /** Paints the stage. */
  render(f: Frame) {
    if (!this.src) return;
    const { gl, canvas } = this;
    const w = Math.round(f.stage.w * f.dpr);
    const h = Math.round(f.stage.h * f.dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    this.paint(f.edit.strokes);
    const view = resize(gl, this.t.view, w, h);
    const pass = this.pass(f.edit, f.view, f.stage, f.dpr);
    const key = [f.edit, f.view, w, h, f.strip];
    const fresh = key.some((v, i) => v !== this.drawn[i]);
    this.drawn = key;
    const more = {
      uSplit: f.split === undefined || f.split < 0 ? -1 : f.split * f.dpr,
      uZone: f.zone ?? -1,
      uWarn: f.warn ? 1 : 0,
      uReveal: f.reveal ?? 1,
      uShowMask: f.mask ? 1 : 0,
      uCrop: f.cropping ? 1 : 0,
    };
    if (!f.strip) {
      if (fresh) this.developPass(view, f.edit, pass);
      this.finishPass(null, view, f.edit, pass, more);
      return;
    }
    // test strip: the same print, one exposure per column
    const [left, right] = this.printSpan(f);
    const n = f.strip.values.length;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.SCISSOR_TEST);
    f.strip.values.forEach((v, i) => {
      const x0 = i ? Math.round((left + ((right - left) * i) / n) * f.dpr) : 0;
      const x1 = i < n - 1 ? Math.round((left + ((right - left) * (i + 1)) / n) * f.dpr) : w;
      const edit = { ...f.edit, rings: { ...f.edit.rings, [f.strip!.ring]: v } };
      gl.scissor(x0, 0, Math.max(0, x1 - x0), h);
      this.developPass(view, edit, pass);
      this.finishPass(null, view, edit, pass, more);
    });
    gl.disable(gl.SCISSOR_TEST);
  }

  /** Left and right edge of the print on the stage, limited to what is visible. */
  printSpan(f: Pick<Frame, "edit" | "view" | "stage">): [number, number] {
    const half = (cropped(this.size, f.edit.crop).w / 2) * f.view.scale;
    const mid = f.stage.w / 2 - f.view.x * f.view.scale;
    return [Math.max(0, mid - half), Math.min(f.stage.w, mid + half)];
  }

  /** Small version of the print: feeds the halation, the histogram and the contact sheet. */
  measure(edit: Edit, done: (d: Uint8ClampedArray, w: number, h: number) => void) {
    if (!this.src) return;
    const { gl, t } = this;
    this.paint(edit.strokes);
    const c = cropped(this.size, edit.crop);
    const { w, h } = scaled(c, 448);
    resize(gl, t.low, w, h);
    resize(gl, t.small, w, h);
    const pass = this.pass(edit, { scale: w / c.w, x: 0, y: 0 }, { w, h }, 1);
    this.developPass(t.low, edit, pass);
    this.glow();
    this.finishPass(t.small, t.low, edit, pass, { uGrain: 0 });
    this.read(t.small, (d) => done(d, w, h));
  }
  private glow() {
    const { gl, t } = this;
    const w = t.low.w >> 1;
    const h = t.low.h >> 1;
    for (const k of ["glowA", "glowB", "glow"] as const) resize(gl, t[k], w, h);
    for (const k of ["glowC", "glowD"] as const) resize(gl, t[k], Math.max(1, w >> 1), Math.max(1, h >> 1));
    this.draw(t.glowA, this.p.glow, { uSize: [w, h] }, { uTex: t.low.tex });
    this.draw(t.glowB, this.p.blur, { uDir: [1, 0], uSigma: 2.2 }, { uTex: t.glowA.tex });
    this.draw(t.glowA, this.p.blur, { uDir: [0, 1], uSigma: 2.2 }, { uTex: t.glowB.tex });
    this.draw(t.glowC, this.p.copy, { uSize: [t.glowC.w, t.glowC.h] }, { uTex: t.glowA.tex });
    this.draw(t.glowD, this.p.blur, { uDir: [1, 0], uSigma: 5 }, { uTex: t.glowC.tex });
    this.draw(t.glowC, this.p.blur, { uDir: [0, 1], uSigma: 5 }, { uTex: t.glowD.tex });
    this.draw(t.glow, this.p.sum, { uSize: [w, h] }, { uTex: t.glowA.tex, uWide: t.glowC.tex });
  }

  /** The current photo on every film, as one tall image. */
  tryFilms(edit: Edit, done: (d: Uint8ClampedArray, w: number, h: number) => void) {
    if (!this.src) return;
    const { gl, t } = this;
    const c = cropped(this.size, edit.crop);
    const scale = Math.max(THUMB.w / c.w, THUMB.h / c.h);
    const pass = this.pass(edit, { scale, x: 0, y: 0 }, THUMB, 1);
    const h = THUMB.h * FILMS.length;
    resize(gl, t.atlas, THUMB.w, h);
    resize(gl, t.atlasOut, THUMB.w, h);
    const full = { ...edit, rings: { ...edit.rings, film: 100 } };
    gl.enable(gl.SCISSOR_TEST);
    FILMS.forEach((film, i) => {
      const origin = [0, -i * THUMB.h];
      gl.scissor(0, i * THUMB.h, THUMB.w, THUMB.h);
      this.developPass(t.atlas, full, pass, origin, film.id);
      this.finishPass(t.atlasOut, t.atlas, full, pass, { uOrigin: origin }, film.id);
    });
    gl.disable(gl.SCISSOR_TEST);
    this.read(t.atlasOut, (d) => done(d, THUMB.w, THUMB.h));
  }

  /** Reads pixels back without stalling: the GPU copies them to a buffer and we collect it later. */
  private read(from: Target, done: (d: Uint8ClampedArray) => void) {
    const { gl } = this;
    const bytes = from.w * from.h * 4;
    const buffer = gl.createBuffer()!;
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, bytes, gl.STREAM_READ);
    gl.bindFramebuffer(gl.FRAMEBUFFER, from.fbo);
    gl.readPixels(0, 0, from.w, from.h, gl.RGBA, gl.UNSIGNED_BYTE, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    this.reads.push({ sync: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)!, buffer, bytes, done });
    gl.flush();
  }
  /** Call once per frame; true while something is still on its way. */
  collect() {
    const { gl } = this;
    this.reads = this.reads.filter((r) => {
      const s = gl.clientWaitSync(r.sync, 0, 0);
      if (s === gl.TIMEOUT_EXPIRED) return true;
      gl.deleteSync(r.sync);
      if (s !== gl.WAIT_FAILED) {
        const d = new Uint8ClampedArray(r.bytes);
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, r.buffer);
        gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, d);
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
        r.done(d);
      }
      gl.deleteBuffer(r.buffer);
      return false;
    });
    return this.reads.length > 0;
  }

  /** Full resolution print, developed in tiles so it fits in any GPU. */
  async print(edit: Edit, long: number, progress?: (k: number) => void): Promise<HTMLCanvasElement> {
    const { gl } = this;
    this.paint(edit.strokes);
    const c = cropped(this.size, edit.crop);
    const k = Math.min(1, long / Math.max(c.w, c.h));
    const w = Math.max(1, Math.round(c.w * k));
    const h = Math.max(1, Math.round(c.h * k));
    const out = document.createElement("canvas");
    out.width = w;
    out.height = h;
    const ctx = out.getContext("2d")!;
    const pass = this.pass(edit, { scale: w / c.w, x: 0, y: 0 }, { w, h }, 1);
    const TILE = 1536;
    const edge = Math.ceil(pass.long * 0.005) + 2;
    const dev = target(gl, gl.RGBA16F, gl.LINEAR);
    const fin = target(gl, gl.RGBA8, gl.LINEAR);
    const count = Math.ceil(w / TILE) * Math.ceil(h / TILE);
    let n = 0;
    for (let y = 0; y < h; y += TILE)
      for (let x = 0; x < w; x += TILE) {
        const tw = Math.min(TILE, w - x);
        const th = Math.min(TILE, h - y);
        resize(gl, dev, tw + edge * 2, th + edge * 2);
        resize(gl, fin, tw + edge * 2, th + edge * 2);
        const origin = [x - edge, y - edge];
        this.developPass(dev, edit, pass, origin);
        this.finishPass(fin, dev, edit, pass, { uOrigin: origin });
        const data = new ImageData(tw, th);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fin.fbo);
        gl.readPixels(edge, edge, tw, th, gl.RGBA, gl.UNSIGNED_BYTE, data.data);
        ctx.putImageData(data, x, y);
        progress?.(++n / count);
        await new Promise((r) => setTimeout(r));
      }
    release(gl, dev);
    release(gl, fin);
    return out;
  }

  dispose() {
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}

export function scaled(s: Size, long: number): Size {
  const k = Math.min(1, long / Math.max(s.w, s.h));
  return { w: Math.max(2, Math.round(s.w * k)), h: Math.max(2, Math.round(s.h * k)) };
}

function gaussian() {
  const d = new Uint8Array(NOISE * NOISE * 4);
  let seed = 7;
  const next = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    let t = seed ^ (seed >>> 15);
    t = Math.imul(t, 0x2c1b3c6d);
    t ^= t >>> 12;
    return (t >>> 0) / 4294967296;
  };
  for (let i = 0; i < d.length; i += 2) {
    const r = Math.sqrt(-2 * Math.log(next() + 1e-9)) * 0.16;
    const a = next() * Math.PI * 2;
    d[i] = Math.max(0, Math.min(255, 127.5 + 255 * r * Math.cos(a)));
    d[i + 1] = Math.max(0, Math.min(255, 127.5 + 255 * r * Math.sin(a)));
  }
  return d;
}
