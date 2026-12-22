import { STEPS, type Pattern, type Step } from "@/engine/song";
import { DYES, rgb } from "../dyes";
import { ground, HEIGHTS, lineAt, motif, PER_STEP, PICKS, title, TOPS, WARPS } from "../motif";
import { FRAG, VERT } from "./shader";

const BARS = 48;
const ROWS = PICKS * BARS;
export type Frame = { x0: number; warp: number; pick: number; base: number; edge: number };

/** Keeps the drawing of the last bars and shows them as woven wool. */
export class Cloth {
  /** bar being woven */
  bar = 0;
  /** columns already woven in that bar */
  head = 0;
  /** pick that sits at the base line; it moves when the cloth is taken up */
  top = 0;
  bump = 0;
  fresh = 0;
  private gl: WebGL2RenderingContext;
  private at: Record<string, WebGLUniformLocation | null> = {};
  private data = new Uint8Array(WARPS * ROWS);
  private dirty: [number, number] | null = [0, ROWS];
  private scale = 1;
  private program: WebGLProgram;
  private line = new Map<number, number>();

  constructor(private canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("webgl2");
    this.gl = gl;
    const make = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
      return s;
    };
    const p = (this.program = gl.createProgram());
    gl.attachShader(p, make(gl.VERTEX_SHADER, VERT));
    gl.attachShader(p, make(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "link");
    gl.useProgram(p);
    for (const n of ["uRes", "uScale", "uX0", "uWarp", "uPick", "uBase", "uTop", "uHead", "uTime", "uBump", "uEdge", "uFresh", "uBar", "uPicks", "uRows", "uThread", "uWarpC", "uWeftC", "uDraft"]) this.at[n] = gl.getUniformLocation(p, n);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R8UI, WARPS, ROWS);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    gl.uniform1i(this.at.uPicks, PICKS);
    gl.uniform1i(this.at.uRows, ROWS);
  }

  dispose() {
    this.gl.deleteProgram(this.program);
  }

  dye(i: number) {
    const { gl, at } = this;
    const d = DYES[i];
    gl.uniform3fv(at.uThread, [...[d.weft, ...d.threads, d.accent].flatMap(rgb), ...rgb(d.weft).map((v, k) => v * 0.45 + rgb(d.warp)[k] * 0.3)]);
    gl.uniform3fv(at.uWarpC, rgb(d.warp));
    gl.uniform3fv(at.uWeftC, rgb(d.weft));
  }

  private row(bar: number, y: number) {
    const b = ((bar % BARS) + BARS) % BARS;
    // every other bar is turned over, so figures meet their reflection
    return b * PICKS + (bar & 1 ? PICKS - 1 - y : y);
  }
  private touch(bar: number) {
    const from = (((bar % BARS) + BARS) % BARS) * PICKS;
    this.dirty = this.dirty ? [Math.min(this.dirty[0], from), Math.max(this.dirty[1], from + PICKS)] : [from, from + PICKS];
  }

  clear(bar: number) {
    const b = (((bar % BARS) + BARS) % BARS) * PICKS * WARPS;
    this.data.fill(0, b, b + PICKS * WARPS);
    ground((x, y, c) => (this.data[this.row(bar, y) * WARPS + x] = c));
    this.touch(bar);
  }

  /** Bass and melody leave a line behind: it keeps the last note until another one moves it. */
  trail(bar: number, step: number, track: number, to: number | null) {
    const was = this.line.get(track);
    if (to !== null) this.line.set(track, to);
    if (was === undefined && to === null) return;
    const y = lineAt(track, to ?? was!);
    const from = was === undefined ? y : lineAt(track, was);
    const put = (x: number, k: number) => (this.data[this.row(bar, TOPS[track] + k) * WARPS + step * PER_STEP + x] = track + 1);
    for (let k = Math.min(y, from); k <= Math.max(y, from); k++) put(0, k);
    for (let x = 0; x < PER_STEP; x++) put(x, y);
    this.touch(bar);
  }

  figure(bar: number, step: number, track: number, s: Pick<Step, "v" | "n" | "len" | "r">) {
    const x0 = step * PER_STEP;
    const y0 = TOPS[track];
    motif(track, s, (x, y, c) => {
      if (x0 + x < WARPS && y >= 0 && y < HEIGHTS[track]) this.data[this.row(bar, y0 + y) * WARPS + x0 + x] = c;
    });
    this.touch(bar);
  }

  /** A bar woven in one go. */
  whole(bar: number, p: Pattern, mute: boolean[]) {
    this.clear(bar);
    p.forEach((t, i) => {
      if (mute[i]) return;
      if (i === 6 || i === 8) {
        const last = t.findLast((s) => s.v);
        if (last) this.line.set(i, last.n);
        else this.line.delete(i);
        for (let k = 0; k < STEPS; k++) this.trail(bar, k, i, t[k].v ? t[k].n : null);
      }
      t.forEach((s, k) => this.figure(bar, k, i, s));
    });
  }

  name(bar: number) {
    this.clear(bar);
    const from = (((bar % BARS) + BARS) % BARS) * PICKS * WARPS;
    this.data.fill(0, from, from + PICKS * WARPS);
    // letters are never turned over
    title((x, y, c) => (this.data[((((bar % BARS) + BARS) % BARS) * PICKS + y) * WARPS + x] = c));
  }

  size(w: number, h: number, scale: number) {
    this.scale = scale;
    this.canvas.width = Math.round(w * scale);
    this.canvas.height = Math.round(h * scale);
  }

  draw(f: Frame, time: number) {
    const { gl, at } = this;
    if (this.dirty) {
      const [a, b] = this.dirty;
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, a, WARPS, b - a, gl.RED_INTEGER, gl.UNSIGNED_BYTE, this.data.subarray(a * WARPS, b * WARPS));
      this.dirty = null;
    }
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.uniform2f(at.uRes, this.canvas.width, this.canvas.height);
    gl.uniform1f(at.uScale, this.scale);
    gl.uniform1f(at.uX0, f.x0);
    gl.uniform1f(at.uWarp, f.warp);
    gl.uniform1f(at.uPick, f.pick);
    gl.uniform1f(at.uBase, f.base);
    gl.uniform1f(at.uEdge, f.edge);
    gl.uniform1f(at.uTop, this.top);
    gl.uniform1f(at.uHead, this.head);
    gl.uniform1i(at.uBar, this.bar);
    gl.uniform1f(at.uTime, time);
    gl.uniform1f(at.uBump, this.bump);
    gl.uniform1f(at.uFresh, this.fresh);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** The last bars as a picture, with nothing on top. */
  async picture(bars: number, time: number): Promise<Blob | null> {
    const { width, height } = this.canvas;
    const scale = this.scale;
    const keep = { head: this.head, top: this.top, bump: this.bump, fresh: this.fresh };
    const warp = 5;
    const pick = 3.1;
    const w = 2 * WARPS * warp;
    const h = bars * PICKS * pick;
    this.size(w, h, 1.6);
    this.bump = this.fresh = 0;
    this.top = this.bar * PICKS;
    this.head = 0;
    this.draw({ x0: 0, warp, pick, base: h, edge: h }, time);
    const blob = await new Promise<Blob | null>((r) => this.canvas.toBlob(r, "image/jpeg", 0.93));
    Object.assign(this, keep);
    this.scale = scale;
    this.canvas.width = width;
    this.canvas.height = height;
    return blob;
  }
}
