import { VERT } from "./shaders";

export type GL = WebGL2RenderingContext;
export type Target = { fbo: WebGLFramebuffer; tex: WebGLTexture; w: number; h: number; format: number };

export class Program {
  private at = new Map<string, WebGLUniformLocation | null>();
  readonly handle: WebGLProgram;
  constructor(
    private gl: GL,
    fragment: string,
    vertex = VERT,
  ) {
    const handle = gl.createProgram()!;
    for (const [type, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, text);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
      gl.attachShader(handle, s);
    }
    gl.linkProgram(handle);
    if (!gl.getProgramParameter(handle, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(handle) ?? "link");
    this.handle = handle;
  }
  use(values: Record<string, number | number[] | Float32Array>, textures: Record<string, WebGLTexture | null> = {}) {
    const { gl } = this;
    gl.useProgram(this.handle);
    for (const [name, v] of Object.entries(values)) {
      const at = this.where(name);
      if (!at) continue;
      if (typeof v === "number") gl.uniform1f(at, v);
      else if (v.length === 2) gl.uniform2fv(at, v);
      else if (v.length === 3) gl.uniform3fv(at, v);
      else if (v.length === 9) gl.uniformMatrix3fv(at, true, v);
      else gl.uniform4fv(at, v);
    }
    Object.entries(textures).forEach(([name, tex], unit) => {
      const at = this.where(name);
      if (!at) return;
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(at, unit);
    });
  }
  private where(name: string) {
    if (!this.at.has(name)) this.at.set(name, this.gl.getUniformLocation(this.handle, name));
    return this.at.get(name)!;
  }
}

export function texture(gl: GL, filter: number, wrap: number, min = filter) {
  const tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  return tex;
}

export function target(gl: GL, format: number, filter: number): Target {
  const tex = texture(gl, filter, gl.CLAMP_TO_EDGE);
  return { fbo: gl.createFramebuffer()!, tex, w: 0, h: 0, format };
}
export function resize(gl: GL, t: Target, w: number, h: number) {
  if (t.w === w && t.h === h) return t;
  gl.bindTexture(gl.TEXTURE_2D, t.tex);
  // storage is replaced, not reallocated in place, so sizes can change freely while zooming
  const kind = { [gl.RGBA16F]: [gl.RGBA, gl.HALF_FLOAT], [gl.RGBA32F]: [gl.RGBA, gl.FLOAT], [gl.R16F]: [gl.RED, gl.HALF_FLOAT], [gl.RGBA8]: [gl.RGBA, gl.UNSIGNED_BYTE] }[t.format]!;
  gl.texImage2D(gl.TEXTURE_2D, 0, t.format, w, h, 0, kind[0], kind[1], null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
  t.w = w;
  t.h = h;
  return t;
}
export function release(gl: GL, t: Target) {
  gl.deleteFramebuffer(t.fbo);
  gl.deleteTexture(t.tex);
}
