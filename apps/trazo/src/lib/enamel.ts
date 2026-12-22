// The surface: galvanised sheet under the paint, and glossy enamel on top of it.
const VERT = `#version 300 es
in vec2 p; out vec2 uv; void main(){ uv = p*.5+.5; gl_Position = vec4(p,0.,1.); }`;
const FRAG = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
uniform sampler2D art, thick;
uniform vec2 size, light, eye;
uniform vec3 view, shot;   // x, y, zoom: now, and when the art was drawn
uniform float gloss, dpr;

vec2 hash2(vec2 p){ vec3 q = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q += dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash2(i).x,hash2(i+vec2(1,0)).x,f.x),mix(hash2(i+vec2(0,1)).x,hash2(i+vec2(1,1)).x,f.x),f.y); }

// Zinc crystals: large flakes with fine needles, and each one reflects the light on its own.
float zinc(vec2 w){
  w += (vec2(noise(w*1.7),noise(w*1.7+9.))-.5)*.35;
  vec2 i=floor(w), f=fract(w); float d1=9.; vec2 id=vec2(0.), off=vec2(0.);
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y), h=hash2(i+g), r=g+h-f; float d=dot(r,r)*(1.+.9*h.x); if(d<d1){ d1=d; id=i+g; off=r; } }
  vec2 h=hash2(id+7.3); float a=h.x*6.2832; vec2 dir=vec2(cos(a),sin(a)), side=vec2(-dir.y,dir.x);
  float shine=.5+.5*dot(dir,light);
  float needles=noise(vec2(dot(off,dir)*2.5,dot(off,side)*22.)+id*3.1);
  return .665+.12*(shine*shine-.35)+(h.y-.5)*.05+(needles-.5)*(.03+.07*shine);
}
float lift(vec2 t){ return texture(thick,t).r; }
void main(){
  vec2 px = vec2(uv.x,1.-uv.y)*size;                // CSS pixels from the top left
  vec2 world = px/view.z+view.xy;
  vec2 at = (world-shot.xy)*shot.z/size; at.y = 1.-at.y;
  float lv = log2(view.z*46.)-5.2, k = floor(lv), t = smoothstep(0.,1.,fract(lv));
  float s0 = 46.*exp2(-k);
  float z = mix(zinc(world/s0), zinc(world/s0*2.+31.), t);
  z += (noise(px*vec2(.012,.8))-.5)*.012;
  vec3 col = vec3(z)*vec3(.93,.965,1.);
  float glare = smoothstep(.75,.0,length((px-size*.5)/size-light*.42));
  col *= .86+.22*glare;
  if(at.x>0.&&at.x<1.&&at.y>0.&&at.y<1.){
    vec4 c = texture(art,at);
    vec2 e = 1./(size*dpr);
    float a = lift(at-vec2(e.x,0.)), b = lift(at+vec2(e.x,0.)), d = lift(at-vec2(0.,e.y)), u = lift(at+vec2(0.,e.y));
    float a2 = lift(at-vec2(e.x*2.4,0.)), b2 = lift(at+vec2(e.x*2.4,0.)), d2 = lift(at-vec2(0.,e.y*2.4)), u2 = lift(at+vec2(0.,e.y*2.4));
    vec2 g = vec2(b-a+(b2-a2)*.5, d-u+(d2-u2)*.5);     // screen axes, y down
    vec3 n = normalize(vec3(-g*3.6,1.));
    float body = smoothstep(.0,.08,lift(at));
    vec3 paint = c.rgb;
    float edge = dot(n.xy,light);
    paint *= 1.+edge*.42*gloss*body;
    // A window reflected in the enamel, broken by the relief of the brush.
    vec2 r = (px-size*.5)/size.y + n.xy*.55 + eye*.06;
    float q = dot(r,normalize(vec2(light.x,light.y*1.25)));
    float w = smoothstep(.16,.2,q)*smoothstep(.62,.5,q) + .45*smoothstep(.66,.69,q)*smoothstep(.8,.76,q);
    w *= .75+.25*noise(px*vec2(.004,.02));
    float glint = smoothstep(.1,.5,edge);
    paint += (w*.07+glint*.2)*gloss*body*vec3(1.,.98,.94);
    col = col*(1.-c.a)+paint;
  }
  o = vec4(col,1.);
}`;

export function makeEnamel(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, preserveDrawingBuffer: false });
  if (!gl) return null;
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
    return s;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog); gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(prog, 0, "p"); gl.vertexAttribPointer(gl.getAttribLocation(prog, "p"), 2, gl.FLOAT, false, 0, 0);
  const tex = [0, 1].map((i) => {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  });
  const u = (n: string) => gl.getUniformLocation(prog, n);
  const at = { art: u("art"), thick: u("thick"), size: u("size"), light: u("light"), eye: u("eye"), view: u("view"), shot: u("shot"), gloss: u("gloss"), dpr: u("dpr") };
  gl.uniform1i(at.art, 0); gl.uniform1i(at.thick, 1);
  return {
    load(art: HTMLCanvasElement, thick: HTMLCanvasElement) {
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex[0]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, art);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tex[1]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, thick);
    },
    draw(w: number, h: number, dpr: number, light: readonly [number, number], eye: [number, number], view: [number, number, number], shot: [number, number, number], gloss: number) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(at.size, w, h); gl.uniform2f(at.light, light[0], light[1]); gl.uniform2f(at.eye, eye[0], eye[1]);
      gl.uniform3f(at.view, ...view); gl.uniform3f(at.shot, ...shot); gl.uniform1f(at.gloss, gloss); gl.uniform1f(at.dpr, dpr);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
export type Enamel = NonNullable<ReturnType<typeof makeEnamel>>;
