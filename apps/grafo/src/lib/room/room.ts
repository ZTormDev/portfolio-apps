import {
  BufferAttribute, Color, CustomBlending, DynamicDrawUsage, GLSL3, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, LinearMipmapLinearFilter,
  MaxEquation, Mesh, OneFactor, PerspectiveCamera, PlaneGeometry, RawShaderMaterial, Scene, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget,
} from "three";
import { linear, PAINT } from "../palette";
import { Sim, type Body } from "../sim";
import type { Edge, Node } from "../types";
import { Pictures } from "./pictures";
import { PLATE_FRAG, PLATE_VERT, WALL_FRAG, WALL_VERT, WIRE_FRAG, WIRE_VERT } from "./shaders";
import { plate, SHAPES, wire } from "./shapes";

export type Piece = {
  root: string;
  nodes: Node[];
  edges: Edge[];
  color: Map<string, number>;
  /** 0 to 1 */
  weight: Map<string, number>;
  /** articles of a route, in order; the rest hang from them */
  route: string[] | null;
};
export type Inset = { left: number; right: number; top: number; bottom: number; /** height of the line everything hangs from; without it, the ceiling */ bar: number | null };
type Events = { pick: (id: string | null) => void; open: (id: string) => void; hover: (id: string | null) => void };

const MAX_PLATES = 220;
const MAX_WIRES = 1400;
const EYE = 26;
const FOV = 27;
const WALL = -4.6;
const REAL_PAINT = PAINT.map(linear);

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const near = (a: number, b: number, dt: number, speed: number) => mix(b, a, Math.exp(-dt * speed));

type Plate = Body & { node: Node; shape: number; seed: number; fade: number; real: number; label: HTMLSpanElement; shown: boolean; width: number; sx: number; sy: number; sr: number; wx: number; wy: number; wz: number; wr: number; /** how far it is pushed aside so it covers nobody */ px: number; py: number; /** 1 when it is under the texts */ out: number };
type Wire = { a: Plate; b: Plate; main: boolean; red: boolean; /** thin wire that stays in sight without being asked for */ kept: boolean; fade: number; bend: number };

/** The gallery: a white wall, two spotlights and the piece that hangs in front of it. */
export class Room {
  private gl: WebGLRenderer;
  private camera = new PerspectiveCamera(FOV, 1, 1, 80);
  private scene = new Scene();
  private shade = new Scene();
  private maps: [WebGLRenderTarget, WebGLRenderTarget];
  private pictures: Pictures;
  private shared;
  private groups: InstancedBufferGeometry[] = [];
  private wires: InstancedBufferGeometry;
  private sim = new Sim();
  private plates = new Map<string, Plate>();
  private links: Wire[] = [];
  private piece: Piece | null = null;
  private focus: { selected: string | null; hovered: string | null } = { selected: null, hovered: null };
  private neighbours = new Set<string>();
  private inset: Inset = { left: 0, right: 0, top: 0, bottom: 0, bar: null };
  private yaw = 0.35;
  private pitch = 0.06;
  private spin = 0;
  private tip = 0;
  private zoom = 1;
  private zoomTo = 1;
  private pan = new Vector2();
  private panTo = new Vector2();
  private scale = 1;
  private drop = 1;
  private swing = 0;
  private w = 1;
  private h = 1;
  private frame = 0;
  private last = 0;
  private count = 0;
  private still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  private stop = new AbortController();
  private watch: ResizeObserver;

  constructor(private canvas: HTMLCanvasElement, private labels: HTMLElement, private on: Events) {
    const gl = (this.gl = new WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" }));
    gl.autoClear = false;
    const small = Math.min(innerWidth, innerHeight) < 600;
    const size = small ? 1024 : 2048;
    this.pictures = new Pictures(small ? 128 : 256, 160, Math.min(4, gl.capabilities.getMaxAnisotropy()));
    const map = () => new WebGLRenderTarget(size, size, { generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, depthBuffer: false });
    this.maps = [map(), map()];
    this.shared = {
      uEye: { value: new Vector3(0, 0, EYE) },
      uWall: { value: new Color().setRGB(0.83, 0.82, 0.795) },
      uThrow: { value: new Vector2() },
      uWallZ: { value: WALL },
      uReach: { value: 16 },
      uDeep: { value: 13 },
      uPixel: { value: 0.001 },
      uPics: { value: this.pictures.texture },
      uShadeA: { value: this.maps[0].texture },
      uShadeB: { value: this.maps[1].texture },
      uSize: { value: size },
      uGlow: { value: 9 },
    };
    const paint = (vertexShader: string, fragmentShader: string, shadow = false) =>
      new RawShaderMaterial({
        vertexShader, fragmentShader, glslVersion: GLSL3,
        uniforms: { ...this.shared, uShadow: { value: shadow ? 1 : 0 } },
        ...(shadow ? { depthTest: false, depthWrite: false, transparent: true, blending: CustomBlending, blendEquation: MaxEquation, blendSrc: OneFactor, blendDst: OneFactor } : {}),
      });
    const add = (g: InstancedBufferGeometry | PlaneGeometry, v: string, f: string, shadow = true) => {
      const m = new Mesh(g, paint(v, f));
      if (g === this.wires) {
        // drawn last and see-through, so a faint wire never scratches a picture
        (m.material as RawShaderMaterial).transparent = true;
        m.renderOrder = 1;
      }
      m.frustumCulled = false;
      this.scene.add(m);
      if (!shadow) return;
      const s = new Mesh(g, paint(v, f, true));
      s.frustumCulled = false;
      this.shade.add(s);
    };
    add(new PlaneGeometry(90, 60), WALL_VERT, WALL_FRAG, false);
    const slots = (g: InstancedBufferGeometry, spec: Record<string, number>, n: number) => {
      for (const [name, k] of Object.entries(spec)) g.setAttribute(name, new InstancedBufferAttribute(new Float32Array(n * k), k).setUsage(DynamicDrawUsage));
      g.instanceCount = 0;
      return g;
    };
    for (let i = 0; i < SHAPES; i++) {
      const g = slots(plate(i), { aPlace: 4, aTurn: 4, aPaint: 4, aPic: 2 }, MAX_PLATES);
      this.groups.push(g);
      add(g, PLATE_VERT, PLATE_FRAG);
    }
    this.wires = slots(wire(18, 6), { aFrom: 3, aTo: 3, aBend: 3, aLook: 4 }, MAX_WIRES);
    add(this.wires, WIRE_VERT, WIRE_FRAG);

    this.watch = new ResizeObserver(() => this.resize());
    this.watch.observe(canvas.parentElement!);
    this.resize();
    this.listen();
    this.frame = requestAnimationFrame(this.tick);
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    this.stop.abort();
    this.watch.disconnect();
    this.labels.replaceChildren();
    this.pictures.dispose();
    for (const s of [this.scene, this.shade])
      s.traverse((o) => {
        if (o instanceof Mesh) {
          o.geometry.dispose();
          (o.material as RawShaderMaterial).dispose();
        }
      });
    this.maps.forEach((m) => m.dispose());
    this.gl.dispose();
  }

  setInset(i: Inset) {
    this.inset = i;
    this.view();
  }

  setPiece(p: Piece) {
    const fresh = !this.piece || this.piece.root !== p.root || !!this.piece.route !== !!p.route || (p.route && p.route.join() !== this.piece.route?.join());
    this.piece = p;
    const known = new Set(p.nodes.map((n) => n.title));
    for (const [id, b] of this.plates)
      if (!known.has(id) || fresh) {
        b.label.remove();
        this.plates.delete(id);
      }
    const bodies: Plate[] = [];
    let born = 0;
    p.nodes.slice(0, MAX_PLATES).forEach((node, i) => {
      const weight = p.weight.get(node.title) ?? 0;
      const step = p.route?.indexOf(node.title) ?? -1;
      const goal = p.route ? (step >= 0 ? 1.08 : 0.44) : node.title === p.root ? 1.05 : 0.33 + 0.4 * Math.sqrt(weight);
      let b = this.plates.get(node.title);
      if (!b) {
        const seed = hash(node.title);
        const from = node.parent ? this.plates.get(node.parent) : undefined;
        // new ones open like a fan, outwards from the middle
        const out = from ? Math.atan2(from.y, from.x) : 0;
        const a = from && !fresh ? out + (((born % 12) / 11) * 2 - 1) * 1.5 : i * 2.39996;
        const d = from && !fresh ? 0.7 : 0.7 * Math.sqrt(i);
        const label = document.createElement("span");
        label.textContent = node.title;
        this.labels.append(label);
        b = {
          id: node.title, x: (from?.x ?? 0) + Math.cos(a) * d, y: (from?.y ?? 0) + Math.sin(a) * d, z: (from?.z ?? 0) + (seed - 0.5) * 1.6,
          vx: 0, vy: 0, vz: 0, r: goal, born: fresh ? 1 : 0, goal, wait: fresh ? 0 : born * 0.045,
          node, seed, shape: node.title === p.root ? 0 : Math.floor(seed * 997) % SHAPES, fade: 0, real: 0, label, shown: false, width: 0, sx: 0, sy: 0, sr: 0, wx: 0, wy: 0, wz: 0, wr: 0, px: 0, py: 0, out: 0,
        };
        this.plates.set(node.title, b);
        born++;
      }
      b.node = node;
      b.goal = goal;
      b.pin = undefined;
      bodies.push(b);
    });
    if (p.route) {
      const n = p.route.length;
      const gap = 11 / Math.max(1, n - 1);
      p.route.forEach((t, i) => {
        const b = this.plates.get(t);
        if (b) b.pin = [(i - (n - 1) / 2) * gap, 0.7 - Math.sin((i / Math.max(1, n - 1)) * Math.PI) * 1.2, i % 2 ? 0.9 : -0.5];
      });
    }
    const old = new Map(this.links.map((l) => [`${l.a.id}|${l.b.id}`, l]));
    this.links = [];
    this.sim.bodies = bodies;
    this.sim.springs = [];
    const path = new Set(p.route?.slice(1).map((t, i) => `${p.route![i]}|${t}`));
    for (const e of p.edges) {
      const a = this.plates.get(e.from);
      const b = this.plates.get(e.to);
      if (!a || !b) continue;
      const main = b.node.parent === a.id || a.node.parent === b.id;
      const red = path.has(`${a.id}|${b.id}`) || path.has(`${b.id}|${a.id}`);
      const s = hash(a.id + b.id);
      this.links.push({ a, b, main, red, kept: false, fade: old.get(`${a.id}|${b.id}`)?.fade ?? (main || red ? 0 : 1), bend: (s < 0.5 ? -1 : 1) * (0.07 + (s % 0.1) * 0.9) });
      const same = p.color.get(a.id) === p.color.get(b.id);
      this.sim.springs.push({ a, b, length: (a.goal + b.goal) * (main ? 1.4 : 1.7) + (main ? 0.75 : 1.2), strength: main ? 0.05 : same ? 0.007 : 0.0016 });
    }
    this.links.sort((x, y) => Number(y.red) - Number(x.red) || Number(y.main) - Number(x.main) || y.a.goal * y.b.goal - x.a.goal * x.b.goal);
    // all the thin wires at once would be a ball of wool: two for each plate, the rest when asked for
    const used = new Map<string, number>();
    for (const l of this.links) {
      const [i, j] = [used.get(l.a.id) ?? 0, used.get(l.b.id) ?? 0];
      if (l.main || l.red || i > 1 || j > 1) continue;
      l.kept = true;
      used.set(l.a.id, i + 1).set(l.b.id, j + 1);
    }
    this.pictures.want(p.nodes.map((n) => n.image).filter((u) => u !== null));
    if (fresh) {
      this.sim.settle(420);
      this.zoom = this.zoomTo = 1;
      this.pan.set(0, 0);
      this.panTo.set(0, 0);
      this.yaw = p.route ? 0 : 0.35;
      this.pitch = 0.06;
      this.spin = this.tip = 0;
      this.drop = this.still ? 0 : 1;
      this.swing = this.still ? 0 : 1;
      this.scale = this.fit();
    } else if (born) this.sim.heat = 1;
    else this.sim.heat = Math.max(this.sim.heat, 0.12);
    document.fonts.ready.then(() => bodies.forEach((b) => (b.width = b.label.offsetWidth)));
    this.setFocus(this.focus.selected, this.focus.hovered);
  }

  setFocus(selected: string | null, hovered: string | null) {
    this.focus = { selected, hovered };
    this.neighbours.clear();
    if (hovered) for (const l of this.links) if (l.a.id === hovered) this.neighbours.add(l.b.id); else if (l.b.id === hovered) this.neighbours.add(l.a.id);
    for (const b of this.plates.values()) {
      b.label.dataset.on = String(b.id === selected || b.id === hovered);
      if (b.id === selected || b.id === hovered) b.width = b.label.offsetWidth;
    }
  }

  /** Brings an article to the middle when it is out of sight. */
  show(id: string) {
    const b = this.plates.get(id);
    if (!b) return;
    const { left, right, top, bottom } = this.inset;
    if (b.sx > left + 30 && b.sx < this.w - right - 30 && b.sy > top + 30 && b.sy < this.h - bottom - 30) return;
    this.panTo.set(this.pan.x - b.wx, this.pan.y - b.wy);
  }

  private resize() {
    const box = this.canvas.parentElement!.getBoundingClientRect();
    this.w = Math.max(1, box.width);
    this.h = Math.max(1, box.height);
    this.gl.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.gl.setSize(this.w, this.h, false);
    this.view();
  }

  private get shift() {
    const { left, right, top, bottom } = this.inset;
    return { x: (left - right) / 2, y: (top - bottom) / 2 };
  }

  private view() {
    const { x, y } = this.shift;
    this.camera.aspect = this.w / this.h;
    this.camera.position.set(0, 0, EYE);
    this.camera.setViewOffset(this.w, this.h, -x, -y, this.w, this.h);
    this.camera.updateMatrixWorld();
    const wall = this.unit(WALL);
    this.shared.uReach.value = Math.max(this.w / 2 + Math.abs(x), this.h / 2 + Math.abs(y)) / wall + 0.5;
    this.shared.uGlow.value = Math.max(5.5, Math.min(9.5, (Math.max(this.w - this.inset.left, this.h) / wall) * 0.42));
    this.shared.uPixel.value = 1 / (this.unit(EYE - 1) * Math.min(devicePixelRatio, 2));
  }

  /** Pixels per unit at a depth. */
  private unit(z: number) {
    return this.h / 2 / Math.tan((FOV * Math.PI) / 360) / (EYE - z);
  }

  private fit() {
    let x = 2;
    let y = 2;
    for (const b of this.plates.values()) {
      x = Math.max(x, Math.hypot(b.x, b.z * 0.4) + b.goal);
      y = Math.max(y, Math.abs(b.y) + b.goal + 0.25);
    }
    const u = this.unit(0.6);
    const { left, right, top, bottom } = this.inset;
    return Math.min(1.25, ((this.w - left - right) / 2 / u / x) * (this.piece?.route ? 0.97 : 1.1), (this.h - top - bottom) / 2 / u / y) * 0.96;
  }

  private at(e: PointerEvent | MouseEvent | WheelEvent) {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private hit(x: number, y: number) {
    let best: Plate | null = null;
    for (const b of this.plates.values()) if (Math.hypot(b.sx - x, b.sy - y) < Math.max(b.sr, 9) * 1.06 && (!best || b.wz > best.wz)) best = b;
    return best;
  }

  private listen() {
    const { canvas } = this;
    const o = { signal: this.stop.signal };
    const held = new Map<number, { x: number; y: number }>();
    let moved = 0;
    let start: string | null = null;
    let lastTap = { id: "", at: 0 };
    let time = 0;
    canvas.addEventListener("pointerdown", (e) => {
      canvas.setPointerCapture(e.pointerId);
      held.set(e.pointerId, this.at(e));
      if (held.size === 1) {
        moved = 0;
        start = this.hit(this.at(e).x, this.at(e).y)?.id ?? null;
        this.spin = this.tip = 0;
        time = e.timeStamp;
      } else moved = 99;
    }, o);
    canvas.addEventListener("pointermove", (e) => {
      const p = this.at(e);
      const was = held.get(e.pointerId);
      if (!was) {
        if (e.pointerType !== "mouse") return;
        const id = this.hit(p.x, p.y)?.id ?? null;
        if (id !== this.focus.hovered) this.on.hover(id);
        canvas.style.cursor = id ? "pointer" : "grab";
        return;
      }
      const dx = p.x - was.x;
      const dy = p.y - was.y;
      if (held.size === 2) {
        const other = [...held].find(([k]) => k !== e.pointerId)![1];
        const a = Math.hypot(was.x - other.x, was.y - other.y);
        const b = Math.hypot(p.x - other.x, p.y - other.y);
        this.zoomAt((p.x + other.x) / 2, (p.y + other.y) / 2, b / Math.max(1, a), true);
        this.move(dx / 2, dy / 2);
      } else {
        moved += Math.hypot(dx, dy);
        if (moved > 5) {
          if (e.buttons & 6 || e.shiftKey) this.move(dx, dy);
          else {
            const k = 3.4 / Math.min(this.w, this.h * 1.4);
            const s = Math.max(0.004, (e.timeStamp - time) / 1000);
            this.yaw += dx * k;
            this.pitch = Math.max(-0.7, Math.min(0.7, this.pitch + dy * k * 0.7));
            this.spin = mix(this.spin, (dx * k) / s, 0.4);
            this.tip = 0;
          }
          canvas.style.cursor = "grabbing";
        }
      }
      time = e.timeStamp;
      held.set(e.pointerId, p);
    }, o);
    const up = (e: PointerEvent) => {
      if (!held.delete(e.pointerId)) return;
      canvas.style.cursor = "grab";
      if (e.timeStamp - time > 90) this.spin = 0;
      if (moved > 5 || e.type === "pointercancel" || held.size) return;
      if (start && start === lastTap.id && e.timeStamp - lastTap.at < 380) this.on.open(start);
      else this.on.pick(start);
      lastTap = { id: start ?? "", at: e.timeStamp };
    };
    canvas.addEventListener("pointerup", up, o);
    canvas.addEventListener("pointercancel", up, o);
    canvas.addEventListener("pointerleave", () => this.focus.hovered && this.on.hover(null), o);
    canvas.addEventListener("contextmenu", (e) => e.preventDefault(), o);
    canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      const p = this.at(e);
      if (this.focus.hovered) this.on.hover(null);
      this.zoomAt(p.x, p.y, Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0014)), false);
    }, { ...o, passive: false });
  }

  private move(dx: number, dy: number) {
    const u = this.unit(0);
    this.panTo.x += dx / u;
    this.panTo.y -= dy / u;
    this.pan.copy(this.panTo);
  }

  private zoomAt(x: number, y: number, k: number, now: boolean) {
    const to = Math.max(0.6, Math.min(5, this.zoomTo * k));
    const u = this.unit(0);
    const s = this.shift;
    const px = (x - this.w / 2 - s.x) / u;
    const py = -(y - this.h / 2 - s.y) / u;
    const f = to / this.zoomTo;
    this.panTo.set(px - (px - this.panTo.x) * f, py - (py - this.panTo.y) * f);
    if (to <= 1) this.panTo.multiplyScalar(0.8);
    this.zoomTo = to;
    if (now) {
      this.zoom = to;
      this.pan.copy(this.panTo);
    }
  }

  /** For tests and covers. */
  pose(yaw: number, pitch: number, zoom = 1) {
    this.yaw = yaw;
    this.pitch = pitch;
    this.zoom = this.zoomTo = zoom;
    this.drop = this.swing = 0;
    this.still = true;
  }

  private tick = (now: number) => {
    this.frame = requestAnimationFrame(this.tick);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (!this.piece) return this.draw();
    this.sim.tick(dt);
    this.scale = near(this.scale, this.fit(), dt, 2.2);
    this.zoom = near(this.zoom, this.zoomTo, dt, 12);
    this.pan.lerp(this.panTo, 1 - Math.exp(-dt * 10));
    const idle = this.still || this.focus.hovered ? 0 : 0.028;
    this.spin = near(this.spin, 0, dt, 1.6);
    this.yaw += (this.spin + (this.piece.route ? 0 : idle)) * dt;
    this.drop = near(this.drop, 0, dt, 2.6);
    this.swing = near(this.swing, 0, dt, 0.7);
    this.place(now / 1000, dt);
    this.hang(dt);
    this.draw();
    if (this.count++ % 5 === 0) this.name();
    this.follow();
  };

  /** From the layout to the room: turns the piece, keeps it off the wall and lets every plate sway. */
  private place(t: number, dt: number) {
    const { focus, piece, neighbours } = this;
    const sway = this.still ? 0 : 1;
    const yaw = this.yaw + (this.piece!.route ? Math.sin(t * 0.25) * 0.12 * sway : 0) + Math.sin(t * 1.1) * this.swing * 0.35;
    const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(this.pitch), Math.sin(this.pitch)];
    const k = this.scale * this.zoom;
    const fall = this.drop * 13;
    const s = this.shift;
    const fill = this.groups.map(() => 0);
    const dim = !!focus.hovered;
    for (const b of this.plates.values()) {
      const x = b.x * cy + b.z * sy;
      const z0 = -b.x * sy + b.z * cy;
      const y = b.y * cp - z0 * sp;
      const z = (b.y * sp + z0 * cp) * k * 0.8;
      const chosen = b.id === focus.selected || b.id === focus.hovered;
      b.wx = x * k;
      b.wy = y * k;
      b.wz = 3.6 * Math.tanh((z + (chosen ? 0.6 : 0)) / 3.6);
      b.wr = b.r * b.born * k * (chosen ? 1.08 : 1);
    }
    this.part(dt);
    for (const b of this.plates.values()) {
      const chosen = b.id === focus.selected || b.id === focus.hovered;
      b.wx += this.pan.x;
      b.wy += this.pan.y + fall + Math.sin(t * 0.7 + b.seed * 40) * 0.035 * sway;
      const fade = dim && b.id !== focus.hovered && !neighbours.has(b.id) ? 0.7 : 0;
      b.fade = near(b.fade, fade, dt, 9);
      b.real = near(b.real, chosen || (piece!.route?.includes(b.id) ?? false) ? 1 : 0, dt, 8);
      const u = this.unit(b.wz);
      b.sx = this.w / 2 + s.x + b.wx * u;
      b.sy = this.h / 2 + s.y - b.wy * u;
      b.sr = b.wr * u;
      // whatever slides under the texts fades into the wall
      const { left, top, bottom, bar } = this.inset;
      const under = Math.max(bar === null ? left + 6 - (b.sx - b.sr * 0.7) : 0, b.sy + b.sr * 0.7 - (this.h - bottom + 26), bar === null ? 0 : top - 8 - (b.sy - b.sr * 0.7));
      b.out = Math.min(1, Math.max(0, under / 50));

      const g = this.groups[b.shape];
      const i = fill[b.shape]++;
      const turn = 1 - 0.75 * b.real;
      const [p, r, c, q] = [g.attributes.aPlace, g.attributes.aTurn, g.attributes.aPaint, g.attributes.aPic] as BufferAttribute[];
      p.setXYZW(i, b.wx, b.wy, b.wz, Math.max(0.001, b.wr));
      r.setXYZW(
        i,
        (Math.sin(yaw * 1 + b.seed * 6.283) * 0.42 + Math.sin(t * 0.43 + b.seed * 30) * 0.13 * sway + this.spin * 0.12) * turn,
        (Math.cos(b.seed * 50) * 0.12 + Math.sin(t * 0.51 + b.seed * 17) * 0.05 * sway) * turn,
        (hash(b.id + "r") - 0.5) * 2.4 + Math.sin(t * 0.37 + b.seed * 23) * 0.06 * sway,
        Math.max(b.fade, b.out),
      );
      const paint = REAL_PAINT[(piece!.color.get(b.id) ?? 0) % REAL_PAINT.length];
      const pic = this.pictures.get(b.node.image);
      c.setXYZW(i, paint[0], paint[1], paint[2], pic ? Math.min(1, (performance.now() - pic.since) / 600) : 0);
      q.setXY(i, pic ? pic.layer : -1, b.real);
    }
    this.groups.forEach((g, i) => {
      g.instanceCount = fill[i];
      for (const n of ["aPlace", "aTurn", "aPaint", "aPic"]) g.attributes[n].needsUpdate = true;
    });
  }

  /** While the piece turns, plates swing aside instead of covering each other. Measured as the eye sees them. */
  private part(dt: number) {
    const all = [...this.plates.values()];
    const k = 1 - Math.exp(-dt * 7);
    const back = Math.exp(-dt * 1.4);
    for (const b of all) {
      const near = EYE / (EYE - b.wz);
      b.px *= back;
      b.py *= back;
      b.sx = (b.wx + b.px) * near;
      b.sy = (b.wy + b.py) * near;
      b.sr = b.wr * near;
    }
    for (let round = 0; round < 3; round++) for (let i = 0; i < all.length; i++) {
      const a = all[i];
      for (let j = i + 1; j < all.length; j++) {
        const b = all[j];
        const reach = (a.sr + b.sr) * 1.1 + 0.05;
        const dx = b.sx - a.sx;
        const dy = b.sy - a.sy;
        if (Math.abs(dx) > reach || Math.abs(dy) > reach) continue;
        const d = Math.hypot(dx, dy) || 1e-3;
        if (d > reach) continue;
        const f = ((reach - d) / d) * k;
        const share = (b.sr * b.sr) / (a.sr * a.sr + b.sr * b.sr + 1e-6);
        a.sx -= dx * f * share;
        a.sy -= dy * f * share;
        b.sx += dx * f * (1 - share);
        b.sy += dy * f * (1 - share);
      }
    }
    for (const b of all) {
      const near = EYE / (EYE - b.wz);
      b.px = b.sx / near - b.wx;
      b.py = b.sy / near - b.wy;
      b.wx += b.px;
      b.wy += b.py;
    }
  }

  private hang(dt: number) {
    const { aFrom, aTo, aBend, aLook } = this.wires.attributes as Record<string, BufferAttribute>;
    const { hovered, selected } = this.focus;
    const k = this.scale * this.zoom;
    let i = 0;
    for (const l of this.links) {
      if (i >= MAX_WIRES - 1) break;
      const { a, b } = l;
      const mine = hovered ? a.id === hovered || b.id === hovered : false;
      const rest = l.red || l.main ? 0 : a.id === selected || b.id === selected ? 0.3 : l.kept ? 0.5 : 1;
      l.fade = near(l.fade, hovered ? (mine ? 0 : l.main || l.red ? 0.82 : 1) : rest, dt, 9);
      if (l.fade > 0.985) continue;
      const grown = Math.min(a.born, b.born);
      if (grown < 0.02) continue;
      const dx = b.wx - a.wx;
      const dy = b.wy - a.wy;
      const d = Math.hypot(dx, dy) || 1;
      const thick = l.main || l.red;
      const ea = Math.min(a.wr * 0.6, d * 0.4) / d;
      const eb = Math.min(b.wr * 0.6, d * 0.4) / d;
      const behind = thick ? 0.07 : 0.12;
      aFrom.setXYZ(i, a.wx + dx * ea, a.wy + dy * ea, a.wz - behind);
      aTo.setXYZ(i, b.wx - dx * eb, b.wy - dy * eb, b.wz - behind);
      const bend = l.bend * (thick ? 1 : 1.5);
      // wires leave each plate from behind, so they never cross its picture
      aBend.setXYZ(i, -dy * bend, dx * bend + d * 0.04, -Math.abs(b.wz - a.wz) / 2 - (thick ? 0.1 : 0.5) * d);
      aLook.setXYZW(i, (l.red ? 0.05 : l.main ? 0.021 : mine ? 0.014 : 0.006) * Math.min(1.6, k + 0.25), l.red ? 1 : 0, Math.max(l.fade, a.out, b.out), 0);
      i++;
    }
    // the line that holds everything
    const tops = this.piece!.route ? [this.piece!.route[0], this.piece!.route[this.piece!.route.length - 1]] : [this.piece!.root];
    for (const id of tops) {
      const top = this.plates.get(id);
      if (!top) continue;
      aFrom.setXYZ(i, top.wx, top.wy + top.wr * 0.8, top.wz - 0.07);
      const { bar } = this.inset;
      const z = bar === null ? top.wz * 0.3 : top.wz - 0.07;
      const roof = bar === null ? 16 : (this.h / 2 + this.shift.y - bar) / this.unit(z);
      if (roof < top.wy) continue;
      aTo.setXYZ(i, bar === null ? this.pan.x * 0.6 + top.wx * 0.4 : top.wx * 0.85, roof, z);
      aBend.setXYZ(i, 0, 0, 0);
      aLook.setXYZW(i, 0.02, 0, hovered && hovered !== id ? 0.8 : 0, 0);
      i++;
    }
    this.wires.instanceCount = i;
    for (const a of [aFrom, aTo, aBend, aLook]) a.needsUpdate = true;
  }

  private draw() {
    const { gl } = this;
    const throws: [number, number][] = [[0.17, -0.27], [-0.34, -0.15]];
    gl.setClearColor(0, 0);
    this.maps.forEach((m, i) => {
      this.shared.uThrow.value.set(...throws[i]);
      gl.setRenderTarget(m);
      gl.clear();
      gl.render(this.shade, this.camera);
    });
    gl.setRenderTarget(null);
    gl.clear();
    gl.render(this.scene, this.camera);
  }

  /** Names that fit: the chosen ones first, then the heavier ones, never on top of each other. */
  private name() {
    const { focus, neighbours, piece } = this;
    const all = [...this.plates.values()];
    const score = (b: Plate) => (b.id === focus.hovered ? 90 : 0) + (b.id === focus.selected ? 80 : 0) + (neighbours.has(b.id) ? 20 : 0) + (piece!.route?.includes(b.id) ? 40 : 0) + (b.shown ? 0.12 : 0) + b.goal + b.wz * 0.03;
    const boxes: [number, number, number, number][] = [];
    const ready = this.drop < 0.02;
    for (const b of all.sort((x, y) => score(y) - score(x))) {
      const big = b.id === focus.hovered || b.id === focus.selected;
      const y = b.sy + b.sr * 1.02 + 3;
      const box: [number, number, number, number] = [b.sx - b.width / 2 - 5, y - 1, b.sx + b.width / 2 + 5, y + 17];
      const out = box[0] < 0 || box[2] > this.w || box[3] > this.h || (box[0] < this.inset.left - 8 && !big);
      const free =
        big ||
        (b.born > 0.85 && b.fade < 0.4 && b.out < 0.3 && b.sr > 13 && !out &&
          !boxes.some((q) => q[0] < box[2] && q[2] > box[0] && q[1] < box[3] && q[3] > box[1]) &&
          !all.some((o) => o !== b && Math.abs(o.sx - b.sx) < o.sr * 0.7 + b.width / 2 && Math.abs(o.sy - y - 8) < o.sr * 0.8 + 6));
      b.shown = free && ready;
      if (b.shown) boxes.push(box);
      b.label.style.opacity = b.shown ? "1" : "0";
    }
  }

  private follow() {
    for (const b of this.plates.values()) if (b.shown) b.label.style.transform = `translate(${(b.sx - b.width / 2).toFixed(1)}px, ${(b.sy + b.sr * 1.02 + 3).toFixed(1)}px)`;
  }
}
