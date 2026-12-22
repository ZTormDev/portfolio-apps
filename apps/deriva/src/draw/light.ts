// Shadows that move: the scene seen from the sun, in three sizes around the car, and from the headlights at night.
import * as THREE from "three";
import { Herd, type Sieve } from "./herd";
import type { Shared } from "./ink";

/** Layers that only exist for the light: what stands still, your car, the rival and what blocks the headlights. The camera of the game never sees them. */
const STILL = 1, MINE = 2, RIVAL = 3, BEAM = 4;
/** For each map of the sun: half its width in metres, how far ahead of the car its centre is, the relief that has to fit, and how far the car goes before it is drawn again. They only have what never moves: the cars have maps of their own. */
const SIZES = [[13, 3.5, 3.5, 2], [46, 26, 13, 5], [140, 80, 64, 14]] as const;
/** Side of the maps of the cars, and half of what they cover. */
const OWN = 512, CAR = 2.7;
const FAR = 9000, BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

/** Material that writes depth and nothing else. Distant relief leaves room for the detailed one, as when it is painted. */
const ink = (level: number, near: THREE.IUniform) => new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3, colorWrite: false, side: THREE.DoubleSide, uniforms: { near },
  vertexShader: "out vec3 W; void main(){ vec4 w = vec4(position,1.);\n#ifdef USE_INSTANCING\n w = instanceMatrix*w;\n#endif\n w = modelMatrix*w; W = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }",
  fragmentShader: `precision highp float; in vec3 W; uniform vec4 near; out vec4 o; void main(){ ${level ? "vec2 q = abs(W.xz-near.xy-near.z*.5); if(near.z*.5-max(q.x,q.y)>45.) discard;" : ""} o = vec4(1.); }`,
});
function target(w: number, h: number) {
  const t = new THREE.WebGLRenderTarget(w, h, { format: THREE.RedFormat, generateMipmaps: false }), d = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
  d.compareFunction = THREE.LessEqualCompare; d.magFilter = d.minFilter = THREE.LinearFilter; t.depthTexture = d;
  return t;
}

export type Caster = "still" | "mine" | "rival";
export class Light {
  /** One material for each way of drawing: herds, single meshes and many copies. Sharing one would make three.js change its program every time. */
  private paint; private maps; private beam = target(1024, 512); private other = target(OWN, OWN); private own = target(OWN, OWN); private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, FAR + 400); private spot = new THREE.PerspectiveCamera(38, 2.2, 0.25, 96);
  private x = new THREE.Vector3(); private y = new THREE.Vector3(); private at = new THREE.Vector3(); private one = [new THREE.Vector3(1, 1, 1), new THREE.Quaternion(), new THREE.Vector3()] as const;
  private lit = false; private last = SIZES.map(() => new THREE.Vector3(1e9, 0, 0)); private sun = new THREE.Vector3();
  /** Pieces of the world that can be skipped by each map. */
  sieve: Sieve | null = null;
  constructor(private u: Shared, size = 2048) {
    this.paint = { herd: [ink(0, u.nearG), ink(1, u.nearG)], mesh: ink(0, u.nearG), many: ink(0, u.nearG) }; this.maps = SIZES.map(() => target(size, size));
    this.spot.layers.set(BEAM); this.cam.matrixAutoUpdate = this.spot.matrixAutoUpdate = false;
    this.maps.forEach((m, i) => { u[`map${i as 0 | 1 | 2}`].value = m.depthTexture; }); u.mapL.value = this.beam.depthTexture; u.mapR.value = this.other.depthTexture; u.mapM.value = this.own.depthTexture;
    u.texel.value.set(...SIZES.map(([half]) => (half * 2) / size)); u.tap.value.set(1.7 / size, 1.7 / OWN, 1.7 / 1024);
  }
  /** Makes a mesh cast shadows. Your car does not block its own headlights. */
  cast<T extends THREE.Mesh>(mesh: T, who: Caster = "still", level = 0) {
    const { herd, mesh: single, many } = this.paint; let twin: THREE.Mesh;
    if (mesh instanceof Herd) twin = mesh.twin(herd[level]);
    else if (mesh instanceof THREE.InstancedMesh) { const all = new THREE.InstancedMesh(mesh.geometry, many, mesh.count); all.instanceMatrix = mesh.instanceMatrix; twin = all; }
    else twin = new THREE.Mesh(mesh.geometry, single);
    twin.frustumCulled = mesh.frustumCulled; twin.matrixAutoUpdate = false; twin.layers.set({ still: STILL, mine: MINE, rival: RIVAL }[who]); if (who !== "mine") twin.layers.enable(BEAM); mesh.add(twin); return mesh;
  }
  /** One map seen from the sun, `half` metres wide to each side. */
  private map(r: THREE.WebGLRenderer, scene: THREE.Scene, map: THREE.WebGLRenderTarget, to: THREE.Matrix4, half: number, tall: number, world: boolean) {
    const { u, cam, x, y, at } = this, sun = u.sun.value as THREE.Vector3, snap = (v: number, step: number) => Math.round(v / step) * step;
    // The map moves in whole texels, so that the edges of the shadows stay still.
    const a = snap(at.dot(x), (half * 2) / map.width), b = snap(at.dot(y), (tall * 2) / map.height), c = at.dot(sun) + FAR; at.set(0, 0, 0).addScaledVector(x, a).addScaledVector(y, b).addScaledVector(sun, c);
    cam.left = -half; cam.right = half; cam.bottom = -tall; cam.top = tall; cam.updateProjectionMatrix(); cam.matrix.makeBasis(x, y, sun).setPosition(at); cam.matrixWorld.copy(cam.matrix); cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    to.multiplyMatrices(BIAS, cam.projectionMatrix).multiply(cam.matrixWorldInverse); if (world) this.sieve?.apply(cam, u.eye.value as THREE.Vector3); r.setRenderTarget(map); r.render(scene, cam);
  }
  /** Draws the maps around a point, a little towards where the car is going. Those of the world wait until the car has gone some metres, and there is never more than one of them in a frame. */
  draw(r: THREE.WebGLRenderer, scene: THREE.Scene, p: THREE.Vector3, ahead: THREE.Vector3, rival: THREE.Vector3 | null = null) {
    const { u, cam, x, y, at } = this, sun = u.sun.value as THREE.Vector3, old = r.getRenderTarget(), dawn = !this.sun.equals(sun); let busy = false; x.set(sun.z, 0, -sun.x).normalize(); y.crossVectors(sun, x);
    if (dawn) { this.sun.copy(sun); for (const l of this.last) l.set(1e9, 0, 0); }
    SIZES.forEach(([half, lead, rise, wait], i) => {
      at.copy(p).addScaledVector(ahead, lead); const gone = at.distanceTo(this.last[i]); if (gone < wait || (busy && gone < wait * 3)) return;
      // Seen from a low sun the ground is narrow, so the map is too: that keeps the long shadows sharp.
      this.last[i].copy(at); busy = true; cam.layers.set(STILL); this.map(r, scene, this.maps[i], u[`to${i as 0 | 1 | 2}`].value as THREE.Matrix4, half, Math.min(half, half * sun.y + rise), true);
    });
    cam.layers.set(MINE); at.copy(p); this.map(r, scene, this.own, u.toM.value as THREE.Matrix4, CAR, CAR, false);
    u.rival.value.set(0, -1e6, 0); if (rival || !this.lit) { if (rival) u.rival.value.copy(rival); at.copy(rival ?? p); cam.layers.set(RIVAL); this.map(r, scene, this.other, u.toR.value as THREE.Matrix4, CAR, CAR, false); }
    if (u.lampOn.value || !this.lit) {
      this.lit = true; // By day it is still drawn once: the shaders need a finished map.
      const s = this.spot, from = u.lamp.value as THREE.Vector3, to = u.beam.value as THREE.Vector3; s.matrix.lookAt(from, at.copy(from).add(to), this.one[2].set(0, 1, 0)).setPosition(from); s.matrixWorld.copy(s.matrix); s.matrixWorldInverse.copy(s.matrixWorld).invert();
      (u.toL.value as THREE.Matrix4).multiplyMatrices(BIAS, s.projectionMatrix).multiply(s.matrixWorldInverse); this.sieve?.apply(s, u.eye.value as THREE.Vector3); r.setRenderTarget(this.beam); r.render(scene, s);
    }
    r.setRenderTarget(old);
  }
  dispose() { for (const t of [...this.maps, this.beam, this.other, this.own]) { t.depthTexture?.dispose(); t.dispose(); } for (const m of [...this.paint.herd, this.paint.mesh, this.paint.many]) m.dispose(); }
}
