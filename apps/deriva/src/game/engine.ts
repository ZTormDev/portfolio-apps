// Joins it all: the world, the cars, the cameras and the clock.
import * as THREE from "three";
import { CarView, type Livery, LIVERIES, type Pose } from "@/draw/car";
import { Air, Rubber, Smoke } from "@/draw/fx";
import { Sieve } from "@/draw/herd";
import { makeInks, rgb, setInks } from "@/draw/ink";
import { Light } from "@/draw/light";
import { type Hour, LOOKS, sunOf } from "@/draw/palette";
import { makeProps } from "@/draw/props";
import { type Curve, curves, makeRoadView } from "@/draw/road";
import { makeSky } from "@/draw/sky";
import { makeTerrain } from "@/draw/terrain";
import { bakeAll } from "@/world/bake";
import { type Grid, heightAt, locate, STEP, type World } from "@/world/world";
import { Sound } from "./audio";
import { Rig, type Ride, VIEWS } from "./camera";
import { Car, RATE } from "./car";
import { drive, excess, lost, pedals, plan, type Plan } from "./driver";
import { Hands, type Press } from "./input";
import { COLS, type Note, playAt, Race, type Result, type Tape, timeAt } from "./race";
import type { Stage } from "./stages";

export type Phase = "title" | "count" | "run" | "done";
export type Rival = "pilot" | "ghost" | "none";
export type Setup = { stage: Stage; hour: Hour; livery: string; rival: Rival; ghost: Tape | null; watch?: boolean };
/** What the dashboard shows, refreshed on every frame. */
export type Dash = { time: number; speed: number; gear: number; rpm: number; s: number; rivalS: number | null; points: number; combo: Race["combo"]; slip: number; gap: number | null; curve: Curve | null; far: number; /** Too fast for the curve that comes. */ hot: boolean; count: number; reverse: boolean; wrong: boolean };
type Hooks = { phase(p: Phase): void; note(n: Note): void; done(r: Result, tape: Tape, assisted: boolean): void; press(p: Press): boolean };
const DT = 1 / RATE;
/** What the screen shows of a car: between two steps of the simulation, so that it moves evenly on any monitor. */
class Seen {
  private p: Car["p"] = [0, 0, 0]; private q: Car["q"] = [0, 0, 0, 1];
  constructor(readonly car: Car) { this.keep(); }
  /** Remembers where the car was, right before a step. */
  keep() { this.p = [...this.car.p]; this.q = this.car.q; }
  at(k: number): Pose & Ride {
    const { car: c, p, q } = this, far = Math.hypot(c.p[0] - p[0], c.p[2] - p[2]) > 3, m = far ? 1 : k, w = [0, 1, 2, 3].map((i) => q[i] + (c.q[i] - q[i]) * m), l = Math.hypot(...w) || 1;
    return { p: [0, 1, 2].map((i) => p[i] + (c.p[i] - p[i]) * m) as Car["p"], q: w.map((v) => v / l) as Car["q"], v: c.v, i: c.at.i, speed: c.speed, ax: c.ax, ay: c.ay, slip: c.slip, rough: Math.min(1.6, (c.wheels.some((o) => o.off) && c.speed > 3 ? 1 : 0) + c.scrape + Math.max(c.wheels[2].slide, c.wheels[3].slide) * 0.45), steer: c.steer, brake: c.brake, reverse: c.reverse, fwd: c.fwd, wheels: c.wheels };
  }
}

export class Engine {
  phase: Phase = "title"; paused = false; /** The house driver has the wheel. */ auto = false; assisted = false; hidden = false; list: Curve[]; dash: Dash = { time: 0, speed: 0, gear: 1, rpm: 1000, s: 0, rivalS: null, points: 0, combo: { points: 0, seconds: 0, angle: 0, calm: 0, times: 1, close: false, side: 0, turns: 0 }, slip: 0, gap: null, curve: null, far: 0, hot: false, count: 0, reverse: false, wrong: false };
  hands: Hands; sound = new Sound(); rig: Rig; fps = 60;
  private r: THREE.WebGLRenderer; private scene = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(50, 1, 0.3, 90000); private u = makeInks(); private terrain; private sky; private road; private props; private mine: CarView; private other: CarView; private smoke: Smoke; private air: Air; private rubber: Rubber; private banner: THREE.Mesh;
  private light: ReturnType<typeof bakeAll>; private sunlight: Light; private sieve: Sieve; private look = LOOKS.tarde; private setup!: Setup; private race!: Race; private rival: Car | null = null; private plans = new Map<number, Plan>(); private demo: Car; private me!: Seen; private him: Seen | null = null; private star!: Seen; private focus = new THREE.Vector3(); private ahead = new THREE.Vector3(); private demoAt = 0; private listeners = new Set<(d: Dash) => void>();
  private last = 0; private left = 0; private clock = 0; private wait = 0; private beeps = 0; private film = 0; private around = 0; private scale = 1; private told = 0; private rest = 0; private frame = 0; private dead = false; private detach: () => void; private stuck = 0; private mouse = [0, 0];

  constructor(private canvas: HTMLCanvasElement, public world: World, private on: Hooks) {
    const w = world;
    this.light = bakeAll(w, sunOf(this.look)); setInks(this.u, this.look, w.base);
    this.r = new THREE.WebGLRenderer({ canvas, context: canvas.getContext("webgl2", { alpha: false, antialias: true, powerPreference: "high-performance" })! }); this.r.outputColorSpace = THREE.LinearSRGBColorSpace; this.r.info.autoReset = false;
    const sun = (this.sunlight = new Light(this.u, matchMedia("(pointer: coarse)").matches ? 1024 : 2048)); this.terrain = makeTerrain(w, this.u, this.light, sun); this.sky = makeSky(this.u);
    this.road = makeRoadView(w, this.u, this.terrain.verge, sun); this.list = curves(w.road); this.props = makeProps(w, this.u, this.road.thing, this.list, sun);
    this.smoke = new Smoke(this.u); this.air = new Air(this.u); this.rubber = new Rubber(this.u); this.mine = new CarView(this.u, sun); this.other = new CarView(this.u, sun, "rival"); this.mine.paint(LIVERIES[0]); this.other.paint(LIVERIES[2]);
    this.banner = this.letters();
    this.scene.add(this.sky.mesh, this.terrain.group, this.road.group, this.props.group, this.rubber.mesh, this.smoke.mesh, this.air.mesh, this.mine.group, this.other.group, this.banner);
    this.scene.matrixWorldAutoUpdate = false; this.sieve = sun.sieve = new Sieve([this.terrain.group, this.road.group, this.props.group]); this.rig = new Rig(w, this.cam); this.demo = this.newCar(1); this.star = new Seen(this.demo); this.hands = new Hands((p) => this.on.press(p)); this.detach = this.hands.attach();
    addEventListener("resize", this.resize); addEventListener("pointermove", this.point); this.resize(); this.warm(); this.title(); this.frame = requestAnimationFrame(this.tick);
  }
  private newCar(grip: number) { return new Car(this.world.road, grip); }
  private planFor(grip: number) { let p = this.plans.get(grip); if (!p) this.plans.set(grip, (p = plan(this.world.road, grip))); return p; }
  private point = (e: PointerEvent) => { this.mouse = [e.clientX / innerWidth - 0.5, e.clientY / innerHeight - 0.5]; };
  resize = () => { const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight; this.r.setPixelRatio(Math.min(devicePixelRatio, 1.75) * this.scale); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); };
  listen(f: (d: Dash) => void) { this.listeners.add(f); return () => { this.listeners.delete(f); }; }

  /** The name of the game, standing behind the mountains. */
  private letters() {
    const c = document.createElement("canvas"), g = c.getContext("2d")!, face = getComputedStyle(document.documentElement).getPropertyValue("--font-poster") || "sans-serif"; c.width = 2048; c.height = 512; g.font = `800 500px ${face}`; g.textBaseline = "alphabetic"; g.fillStyle = "#fff";
    const word = [..."DERIVA"], wide = word.map((l) => g.measureText(l).width - 14), total = wide.reduce((a, b) => a + b); g.setTransform(2000 / total, 0, 0, 1.32, 24, 496); let x = 0; word.forEach((l, i) => { g.fillText(l, x, 0); x += wide[i]; });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(4, 1), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, uniforms: { t: { value: t }, ink: this.u.title }, vertexShader: "out vec2 q; void main(){ q = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }", fragmentShader: "precision highp float; in vec2 q; out vec4 o; uniform sampler2D t; uniform vec3 ink; void main(){ float a = texture(t,q).a, w = fwidth(a)*.7+1e-3; o = vec4(ink,smoothstep(.5-w,.5+w,a)); }" }));
    m.renderOrder = -5; m.visible = false; return m;
  }

  setHour(h: Hour) {
    if (LOOKS[h] === this.look) return; this.look = LOOKS[h]; setInks(this.u, this.look, this.world.base); this.sky.discOn.value = this.look.disc; this.air.weather(this.look.grip < 0.8); this.light = bakeAll(this.world, sunOf(this.look)); this.terrain.relight(this.light);
    if (this.phase === "title") { this.demo.grip = this.look.grip; }
  }
  setLivery(id: string) { const l = LIVERIES.find((v) => v.id === id) ?? LIVERIES[0]; this.mine.paint(l); this.other.paint(this.rivalPaint(l)); }
  private rivalPaint = (l: Livery) => LIVERIES[(LIVERIES.indexOf(l) + 2) % LIVERIES.length];
  private set(p: Phase) { this.phase = p; this.hands.driving = p === "run" || p === "count"; this.on.phase(p); }

  title() {
    this.paused = false; this.road.finish.value.set(-99, -99); this.smoke.clear(); this.rubber.clear(); this.demo.grip = this.look.grip; this.enter(); this.banner.visible = true; this.rig.snap(this.star.at(1)); this.set("title");
  }
  start(s: Setup) {
    if (this.scale < 1) { this.scale = Math.min(1, this.scale / 0.88); this.least = 0.5; this.resize(); } // Another try with more pixels.
    this.setup = s; this.auto = this.assisted = !!s.watch; this.setHour(s.hour); this.setLivery(s.livery); this.paused = false;
    this.race = new Race(this.world.road, s.stage, this.list, this.look.grip); this.rival = s.rival === "pilot" ? this.newCar(this.look.grip) : null; this.rival?.place(s.stage.from, 2.3); this.other.haunt(s.rival === "ghost"); this.behind = null; this.race.car.place(s.stage.from, this.rival ? -2.1 : 0); this.me = new Seen(this.race.car); this.him = this.rival && new Seen(this.rival);
    this.road.finish.value.set(s.stage.from + 4, s.stage.to); this.smoke.clear(); this.rubber.clear(); this.banner.visible = false; this.wait = 3.6; this.beeps = 0; this.around = 2.4; this.stuck = 0; this.rig.snap(this.me.at(1)); this.sound.start(); this.set("count");
  }
  pause(p: boolean) { this.paused = p; this.hands.driving = !p && (this.phase === "run" || this.phase === "count"); }
  rescue() { if (this.phase === "run") { this.race.rescue(); this.me.keep(); this.rubberUp(); this.rig.snap(this.me.at(1)); } }
  toggleAuto() { this.auto = !this.auto; this.assisted = true; return this.auto; }
  nextView() { this.rig.view = VIEWS[(VIEWS.indexOf(this.rig.view) + 1) % VIEWS.length]; return this.rig.view; }
  private rubberUp() { for (let i = 0; i < 8; i++) this.rubber.mark(i, 0, 0, 0, 0, 0, 0); }
  private shadeAt(p: readonly [number, number, number]) { const h = heightAt(this.light.line as Grid, p[0], p[2]); return Math.max(0, Math.min(1, (h - p[1] + 0.2) / 0.8)); }

  private tick = (now: number) => {
    if (this.dead) return; this.frame = requestAnimationFrame(this.tick);
    const real = Math.min(0.25, (now - this.last) / 1000 || 0.016); this.last = now; this.fps += (1 / Math.max(real, 0.001) - this.fps) * 0.05;
    if (this.hidden) return; this.told += real;
    this.quality(real); this.update(Math.min(real, 1 / 20));
    // While the game is paused nothing moves: a few pictures per second are enough.
    if (this.paused && (this.rest += real) < 0.12) return; this.rest = 0; this.draw();
  };
  private times: number[] = []; private span = 0; private beat = 1 / 60; private late = 0; private tried = 0; private before = 1; private least = 0.5;
  /** Fewer pixels when the graphics card cannot keep up with the monitor: a little less each time, and only if it helps. */
  private quality(dt: number) {
    const { times } = this; if (document.hidden || this.paused || dt > 0.2) { times.length = this.span = 0; return; }
    times.push(dt); this.span += dt; if (this.span < 1 || times.length < 24) return;
    const mean = this.span / times.length; this.beat = Math.min(this.beat, times.sort((a, b) => a - b)[times.length >> 3]); times.length = this.span = 0;
    if (this.tried) { if (mean > this.tried * 0.96) { this.scale = this.least = this.before; this.resize(); } this.tried = 0; return; }
    this.late = mean > this.beat * 1.12 ? this.late + 1 : 0; const floor = Math.max(this.least, mean > 1 / 57 ? 0.5 : 0.75);
    if (this.late > 1 && this.scale > floor + 0.01) { this.before = this.scale; this.tried = mean; this.late = 0; this.scale = Math.max(floor, this.scale * 0.88); this.resize(); }
  }
  /** Draws once whatever may appear later. The browser prepares each shader the first time that it is used, and that would stop the game for a moment. */
  private warm() {
    const { mine, other, smoke } = this, pose = this.star.at(1); mine.update(pose, 0); other.update(pose, 0); other.group.visible = this.banner.visible = true; this.lamp(pose); for (const kind of [0, 1, 2]) smoke.puff(kind, pose.p[0], pose.p[1], pose.p[2], 0, 1, 0);
    smoke.update(0.01); this.rig.snap(pose); this.paint(); smoke.clear(); smoke.update(0); other.group.visible = false;
  }

  private update(dt: number) {
    const input = this.hands.read(dt); if (this.paused) { this.sound.update({ rpm: 1000, gas: 0, slide: 0, speed: 0, scrape: 0, snow: false, on: false }, dt); return; }
    this.clock += dt; this.u.time.value = this.clock; this.props.move(this.clock); this.left += dt; const steps = Math.floor(this.left / DT); this.left -= steps * DT;
    if (this.phase === "title") this.stepTitle(steps, dt); else if (this.phase === "done") this.stepFilm(dt); else this.stepRun(steps, dt, input);
    this.smoke.update(dt); this.air.update(this.cam, dt);
  }

  /** The car of the cover comes in already sliding: the run up to the curve happens out of sight. */
  private enter() { const c = this.demo, p = this.planFor(c.grip); c.place(TITLE.from, 1.5, 17); for (let i = 0; i < 900 && c.at.s < TITLE.seen; i++) c.step(DT, drive(c, p)); this.star.keep(); this.stuck = 0; }
  private stepTitle(steps: number, dt: number) {
    const c = this.demo, p = this.planFor(this.look.grip); this.demoAt += dt; for (let i = 0; i < steps; i++) { this.star.keep(); c.step(DT, drive(c, p)); } c.hit = 0; this.stuck = lost(c, this.stuck, dt);
    if (c.at.s > TITLE.to || this.stuck > 1.5) { this.enter(); this.rubberUp(); }
    const seen = this.star.at(this.left / DT); this.trail(c, dt); this.mine.update(seen, dt); this.other.group.visible = false; this.lamp(seen);
    const { eye, at, fov } = this.pose(); this.rig.still(eye, at, fov);
  }
  /** Where the camera of the cover stands: chosen by hand, one for wide screens and one for tall ones. */
  private pose() {
    const r = this.world.road, tall = this.cam.aspect < 0.9, T = tall ? TITLE.tall : TITLE.wide, i = Math.round(T.s / STEP), x = r.x[i] - r.tz[i] * T.d, z = r.z[i] + r.tx[i] * T.d, a = (T.aim * Math.PI) / 180, m = this.mouse;
    const eye = new THREE.Vector3(x + m[0] * 0.7, r.y[i] + T.up - m[1] * 0.35, z + m[0] * 0.5), at = new THREE.Vector3(x + Math.sin(a) * 100, r.y[i] + T.up + T.tilt, z - Math.cos(a) * 100), b = this.banner, far = T.far, dir = at.clone().sub(eye).setY(0).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), (T.side * Math.PI) / 180);
    b.position.copy(eye).addScaledVector(dir, far); b.position.y = eye.y + Math.tan((T.rise * Math.PI) / 180) * far; const size = (2 * far * Math.tan(((T.span * Math.min(1.12, Math.max(1, this.cam.aspect / 1.6))) * Math.PI) / 360)) / 4; b.scale.set(size, size * T.high, 1); b.lookAt(eye.x, b.position.y, eye.z);
    return { eye, at, fov: T.fov };
  }

  private stepRun(steps: number, dt: number, input: Parameters<Race["step"]>[1]) {
    const race = this.race, c = race.car, go = this.phase === "run", rest = { steer: input.steer, gas: 0, brake: 0, hand: 1 };
    if (!go) {
      this.wait -= dt; const n = Math.ceil(this.wait - 0.6); if (this.wait < 3.6 && n !== this.beeps && n >= 0 && n <= 3) { this.beeps = n; this.sound.beep(n === 0); }
      if (this.wait <= 0.6) { this.set("run"); }
    }
    const p = this.planFor(this.look.grip); input.shift = steps && go ? this.hands.takeGear() : 0;
    for (let i = 0; i < steps; i++) {
      this.me.keep(); this.him?.keep();
      if (this.phase === "run") { race.step(DT, this.auto ? drive(c, p) : this.hands.touch ? pedals(c, p, input) : input); input.shift = 0; if (this.rival) { this.rival.step(DT, drive(this.rival, p, c, this.setup.stage.to - this.rival.at.s)); Car.meet(c, this.rival); if (this.behind === null && this.rival.at.s >= this.setup.stage.to) this.behind = race.time; } }
      else { c.step(DT, rest); this.rival?.step(DT, rest); }
      if (race.over) break;
    }
    if (this.rival && go) { this.adrift = lost(this.rival, this.adrift, dt); if (this.adrift > 1.4) { this.rival.place(this.rival.at.s, 0, 9); this.him!.keep(); this.adrift = 0; } }
    if (c.hit > 0.8) { this.sound.knock(c.hit); this.rig.bump(c.hit); for (let i = 0; i < Math.min(26, c.hit * 4); i++) this.smoke.puff(2, ...c.hitAt, c.v[0] * 0.6, 1.5, c.v[2] * 0.6); }
    c.hit = 0; if (this.rival) this.rival.hit = 0;
    this.exhaust(c, go);
    if (c.scrape > 0.15 && Math.random() < dt * 60) this.smoke.puff(2, ...c.hitAt, c.v[0] * 0.8, 0.8, c.v[2] * 0.8);
    if (!go) c.rpm = 1000 + input.gas * 4600 * (0.8 + 0.2 * Math.sin(this.clock * 30));
    for (const n of race.notes) { this.on.note(n); if (n.kind === "bank") this.sound.prize(Math.floor(n.points / 500)); } race.notes = [];
    this.trail(c, dt); if (this.rival) this.trail(this.rival, dt, 0.22);
    const seen = this.me.at(this.left / DT); this.mine.update(seen, dt); this.lamp(seen); this.showRival(dt);
    this.around = Math.max(0, this.around - dt * (0.4 + this.around * 0.95)); this.rig.chase(seen, dt, go ? 0 : this.around);
    this.sound.update({ rpm: c.rpm, gas: go ? (c.cut > 0 || c.shift > 0 ? 0 : c.gas) : input.gas, turbo: c.boost, slide: Math.max(c.wheels[2].slide, c.wheels[3].slide, c.wheels[0].slide * 0.8), speed: c.speed, scrape: c.scrape, snow: this.look.grip < 0.8, on: true }, dt);
    this.fill(c, dt);
    if (race.over) this.finish();
  }
  /** When the throttle lifts the turbo lets go of its air, and with the engine singing there are flames: on a lift, on a change up and against the red line. */
  private exhaust(c: Car, go: boolean) {
    const lift = go && c.gas < this.foot - 0.1, up = c.shift > 0 && c.gear > this.cog, song = Math.max(0, (this.song - 5200) / 2400); if (lift && !this.lifted && this.puffed > 0.3) this.sound.blow(this.puffed);
    if (go && song > 0.15 && ((lift && !this.lifted) || up || (c.cut > 0 && Math.random() < 0.12))) { this.sound.bang(Math.min(1, 0.4 + song)); for (let i = 0; i < 5; i++) this.smoke.puff(2, ...([0, 1, 2].map((k) => c.p[k] - 2.12 * c.F[k] - 0.28 * c.U[k] + 0.45 * c.R[k]) as Car["p"]), c.v[0] * 0.85 - c.F[0] * 3, 0.3, c.v[2] * 0.85 - c.F[2] * 3); }
    this.lifted = lift; this.foot = c.gas; this.cog = c.gear; this.song = c.rpm; this.puffed = Math.max(c.boost, this.puffed * 0.9);
  }
  /** Seconds that the rival has been unable to go on. */ private adrift = 0; private foot = 0; private lifted = false; private cog = 1; private song = 0; private puffed = 0;
  private showRival(dt: number) {
    const o = this.other, s = this.setup, d = this.dash; let pose: Pose | null = null; d.rivalS = null; d.gap = null;
    if (this.rival && this.him) { pose = this.him.at(this.left / DT); d.rivalS = this.rival.at.s; const ds = this.race.car.at.s - this.rival.at.s; d.gap = -ds / Math.max(8, (this.race.car.speed + this.rival.speed) / 2); }
    else if (s.rival === "ghost" && s.ghost && s.ghost.length > COLS * 2) { const f = playAt(s.ghost, this.race.time); if (this.race.time < f.end + 1) { pose = this.fromTape(f); d.rivalS = f.s; d.gap = this.race.time - timeAt(s.ghost, this.race.car.at.s); } }
    o.group.visible = !!pose && this.phase !== "done"; if (pose) o.update(pose, dt);
  }
  private spin = 0; /** When the rival crossed the finish line. */ private behind: number | null = null;
  private fromTape(f: ReturnType<typeof playAt>): Pose & { steer: number } { this.spin += (f.fwd / 0.31) * 0.016; return { ...f, wheels: [0, 1, 2, 3].map(() => ({ squash: 0.062, turn: this.spin })) }; }

  private fill(c: Car, dt: number) {
    const d = this.dash, race = this.race, list = this.list, i = c.at.i; d.time = race.time; d.speed = c.speed * 3.6; d.gear = c.gear; d.rpm = c.rpm; d.s = c.at.s; d.points = race.points; d.combo = race.combo; d.slip = c.slip; d.count = this.phase === "count" ? Math.min(3, Math.max(1, Math.ceil(this.wait - 0.6))) : 0; d.reverse = c.reverse;
    d.curve = list.find((b) => b.to > i && b.from * STEP < this.setup.stage.to) ?? null; d.far = d.curve ? Math.max(0, (d.curve.from - i) * STEP) : 0; const over = excess(c, this.planFor(this.look.grip)); d.hot = this.phase === "run" && !this.auto && !this.hands.touch && !!d.curve && d.far < 110 && Math.abs(c.slip) < 0.3 && over > (d.hot ? 0.2 : 1.3);
    const r = this.world.road, along = c.F[0] * r.tx[i] + c.F[2] * r.tz[i]; this.stuck = this.phase === "run" && (c.speed < 1.2 || along < -0.3) ? this.stuck + dt : 0; d.wrong = this.stuck > 2.2;
  }
  private trail(c: Car, dt: number, share = 1) {
    const snow = this.look.grip < 0.8, fast = c.speed > 2, ax = fast ? -c.v[2] / c.speed : c.R[0], az = fast ? c.v[0] / c.speed : c.R[2];
    c.wheels.forEach((w, i) => {
      const k = w.slide * (w.load > 300 ? 1 : 0); this.rubber.mark(share < 1 ? i + 4 : i, w.x, w.y, w.z, ax, az, snow ? 0 : i > 1 ? k : k * 0.6);
      if (i > 1 && k > 0.16 && Math.random() < dt * (32 + 66 * k) * share) this.smoke.puff(snow ? 1 : 0, w.x - c.F[0] * 0.45, w.y, w.z - c.F[2] * 0.45, c.v[0] * 0.24, 0.2, c.v[2] * 0.24, (0.35 + k * 0.75) * (share < 1 ? 0.6 : 1));
      if (w.off && c.speed > 5 && Math.random() < dt * 26 * share) this.smoke.puff(1, w.x, w.y, w.z, c.v[0] * 0.3, 0.7, c.v[2] * 0.3, 0.5);
    });
  }
  /** Tells the shaders where the car is: its headlights, and the dark patch under it. */
  private lamp(c: { p: readonly number[]; q: readonly number[] }) {
    const { u, focus, ahead } = this, q = new THREE.Quaternion(c.q[0], c.q[1], c.q[2], c.q[3]), up = new THREE.Vector3(0, 1, 0).applyQuaternion(q), f = new THREE.Vector3(0, 0, 1).applyQuaternion(q); focus.set(c.p[0], c.p[1], c.p[2]);
    u.carP.value.copy(focus).addScaledVector(up, -0.48); u.carF.value.copy(f); u.carR.value.crossVectors(f, up); this.aim(u.lamp.value, u.beam.value, focus, q); ahead.set(f.x, 0, f.z).normalize();
  }

  /** Puts a pair of headlights on the nose of a car, a little downwards. */
  private aim(lamp: THREE.Vector3, beam: THREE.Vector3, p: THREE.Vector3, q: THREE.Quaternion) { const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q), f = beam.set(0, 0, 1).applyQuaternion(q); lamp.copy(p).addScaledVector(f, 2.12).addScaledVector(up, 0.12); f.addScaledVector(up, -0.055).normalize(); }

  /** Seconds between the rival and you on the finish line. What it still has left is worked out from its pace. */
  private duel(o: Car) { return this.behind === null ? Math.max(0.1, (this.setup.stage.to - o.at.s) / Math.max(12, o.speed)) : this.behind - this.race.time; }
  private finish() { this.film = 0; this.rubberUp(); this.sound.beep(true); this.on.done({ ...this.race.result(), ...(this.rival && { duel: this.duel(this.rival) }) }, this.race.tape, this.assisted); this.other.group.visible = false; this.smoke.clear(); this.rig.snap(this.me.at(1)); this.set("done"); }
  /** The descent again, filmed from the side of the road. */
  private stepFilm(dt: number) {
    const tape = this.race.tape; this.film += dt; let f = playAt(tape, this.film); if (this.film > f.end - 0.1) { this.film = 0; f = playAt(tape, 0); this.rig.snap({ ...this.me.at(1), p: f.p, q: f.q, i: Math.round(f.s / STEP) }); }
    const pose = this.fromTape(f), ahead = playAt(tape, this.film + 0.05), v: [number, number, number] = [0, 1, 2].map((k) => (ahead.p[k] - f.p[k]) / 0.05) as [number, number, number], speed = Math.min(60, Math.hypot(...v)); this.mine.update(pose, dt); this.lamp(f);
    this.puffs(f, v, dt); this.rig.film({ p: f.p, q: f.q, v, i: locate(this.world.road, f.p[0], f.p[2], Math.round(f.s / STEP)).i, speed }, dt);
    this.sound.update({ rpm: f.rpm, gas: 0.35, slide: f.slide * 0.6, speed: speed * 0.4, scrape: 0, snow: this.look.grip < 0.8, on: true, level: 0.4 }, dt);
  }
  private puffs(f: ReturnType<typeof playAt>, v: number[], dt: number) {
    const q = new THREE.Quaternion(...f.q), snow = this.look.grip < 0.8; if (f.slide < 0.14) return;
    for (const s of [-1, 1]) if (Math.random() < dt * (16 + 42 * f.slide)) { const p = new THREE.Vector3(s * 0.74, -0.45, -1.65).applyQuaternion(q); this.smoke.puff(snow ? 1 : 0, f.p[0] + p.x, f.p[1] + p.y, f.p[2] + p.z, v[0] * 0.24, 0.2, v[2] * 0.24, 0.35 + f.slide * 0.75); }
  }

  /** The maps of the light first, then what the camera sees. */
  private paint() {
    const o = this.other.group, solid = o.visible && !!this.rival && this.phase !== "done"; this.u.eye.value.copy(this.cam.position); this.aim(this.u.lamp2.value, this.u.beam2.value, o.position, o.quaternion); if (!solid) this.u.lamp2.value.y = -1e6; this.sky.mesh.position.copy(this.cam.position); this.scene.updateMatrixWorld(); this.sunlight.draw(this.r, this.scene, this.focus, this.ahead, solid ? o.position : null);
    this.cam.updateMatrixWorld(); this.sieve.apply(this.cam, this.cam.position); this.r.render(this.scene, this.cam);
  }
  /** The picture on every frame; the numbers of the dashboard, sixty times a second: nobody reads faster, and changing the page has a cost. */
  private draw() { this.r.info.reset(); this.paint(); this.rubber.sent(); if (this.told > 0.0145) { this.told = 0; for (const f of this.listeners) f(this.dash); } }
  /** For checking speed from outside. */
  get info() { return { ...this.r.info.render, dpr: this.r.getPixelRatio(), fps: Math.round(this.fps) }; }

  /** Prints the best slide of the last descent as a picture of the given size. */
  shot(width: number, height: number) {
    const { cam, world: w } = this, tape = this.race?.tape, film = this.film, keep = { p: cam.position.clone(), q: cam.quaternion.clone(), a: cam.aspect, f: cam.fov }, high = height > width, half = (high ? 47 : 34) / 2, rad = Math.PI / 180, tan = (a: number) => Math.tan(a * rad), far = 5200, sun = this.u.sun.value as THREE.Vector3, V = THREE.Vector3;
    // The name of the game: as wide as the picture and right under its top edge.
    const wide = (Math.atan(tan(half) * (width / height)) * 2) / rad, size = 2 * far * tan(wide * 0.45), tall = size * (high ? 0.42 : 0.2), rise = (eye: THREE.Vector3, at: THREE.Vector3) => tan(Math.atan2(at.y - eye.y, Math.hypot(at.x - eye.x, at.z - eye.z)) / rad + half * 0.92) * far - tall / 2;
    const free = (e: THREE.Vector3, x: number, z: number, slope: number, to: number) => { for (let t = 20; t < to; t *= 1.35) { const px = e.x + x * t, pz = e.z + z * t; if (px < w.mid.x || pz < w.mid.z || px > w.mid.x + 10000 || pz > w.mid.z + 10000) return true; if (heightAt(w.mid, px, pz) > e.y + slope * t) return false; } return true; };
    // The best moments, some time apart.
    const n = tape ? tape.length / COLS : 0, slide = Array.from({ length: n }, (_, i) => { const o = i * COLS; return tape[o + 12] * Math.min(1, Math.abs(tape[o + 8]) * 1.6) * (1 - this.shadeAt([tape[o + 1], tape[o + 2], tape[o + 3]]) * 0.45); }), order = slide.map((_, i) => i).filter((i) => i > 4 && i < n - 4).sort((x, y) => slide[y] - slide[x]), picks: number[] = [];
    for (const i of order) { if (picks.length > 6) break; if (picks.every((v) => Math.abs(v - i) > 30)) picks.push(i); }
    // Of many places around the car, the one that sees it whole, with sun on the paint, the mountains behind and room for the name.
    let win = -1e9, when = 0, read = 0; const eye = new V(), at = new V();
    for (const i of picks) {
      const f = playAt(tape, tape[i * COLS]), q = new THREE.Quaternion(...f.q), fw = new V(0, 0, 1).applyQuaternion(q), side = new V(1, 0, 0).applyQuaternion(q), car = new V(...f.p), j = Math.round(f.s / STEP);
      for (let k = 0; k < 24; k++) for (const up of [0.35, 1.1, 2.4]) {
        const a = (k / 24) * Math.PI * 2, e = car.clone().add(new V(Math.sin(a) * 9, up, Math.cos(a) * 9)), spot = locate(w.road, e.x, e.z, j), wall = w.road.sides[spot.d > 0 ? 1 : 0]; if (Math.abs(spot.d) > wall.lim[spot.i] - 0.5 && (wall.rock[spot.i] > 0.1 || up < 1)) continue;
        let clear = true; for (let t = 0; t < 1 && clear; t += 0.1) { const x = e.x + (car.x - e.x) * t, z = e.z + (car.z - e.z) * t; clear = heightAt(w.near, x, z) < e.y + (car.y - 0.25 - e.y) * t - (t ? 0 : 0.45); } if (!clear) continue;
        const aim = car.clone().add(new V(0, high ? 1.9 : 0.9, 0)), d = aim.clone().sub(e).setY(0).normalize(), y = rise(e, aim); let seen = 0; for (let l = 0; l < 6; l++) { const c = Math.cos(((l - 2.5) / 6) * wide * 0.9 * rad), s = Math.sin(((l - 2.5) / 6) * wide * 0.9 * rad); for (const m of [-0.32, 0.1]) if (free(e, d.x * c + d.z * s, d.z * c - d.x * s, ((y + m * tall) / far) * c, far)) seen++; }
        const lit = -(d.x * sun.x + d.z * sun.z), nose = -d.dot(fw), flank = Math.abs(d.dot(side)), score = slide[i] * 2 + (seen / 12) * 2.6 + lit * 0.9 + (nose > 0 ? 0.8 : 0.35) * flank + flank * 0.6; if (score > win) { win = score; when = tape[i * COLS]; read = seen / 12; eye.copy(e); at.copy(aim); }
      }
    }
    this.smoke.clear(); let f = playAt(tape, when);
    for (let t = Math.max(0, when - 1.5); t < when; t += 1 / 60) { f = playAt(tape, t); const a = playAt(tape, t + 0.05); this.puffs(f, [0, 1, 2].map((k) => (a.p[k] - f.p[k]) / 0.05), 1 / 60); this.smoke.update(1 / 60); }
    this.mine.update(this.fromTape(f), 1); this.lamp(f); cam.aspect = width / height; cam.fov = half * 2; cam.updateProjectionMatrix(); cam.position.copy(eye); cam.lookAt(at);
    // Behind the mountains if they let it be read, and printed over them if not.
    const b = this.banner, ink = b.material as THREE.ShaderMaterial, over = read < 0.6; b.position.copy(eye).addScaledVector(at.clone().sub(eye).setY(0).normalize(), far); b.position.y = eye.y + rise(eye, at); b.scale.set(size / 4, tall, 1); b.lookAt(eye.x, b.position.y, eye.z); b.visible = true; ink.depthTest = !over; b.renderOrder = over ? 9 : -5;
    const old = this.r.getSize(new THREE.Vector2()), dpr = this.r.getPixelRatio(); this.r.setPixelRatio(1); this.r.setSize(width, height, false); this.paint();
    const c = document.createElement("canvas"); c.width = width; c.height = height; c.getContext("2d")!.drawImage(this.canvas, 0, 0);
    this.r.setPixelRatio(dpr); this.r.setSize(old.x, old.y, false); this.cam.position.copy(keep.p); this.cam.quaternion.copy(keep.q); this.cam.aspect = keep.a; this.cam.fov = keep.f; this.cam.updateProjectionMatrix(); this.smoke.clear(); this.film = film; b.visible = false; ink.depthTest = true; b.renderOrder = -5; return c;
  }
  dispose() { this.dead = true; cancelAnimationFrame(this.frame); removeEventListener("resize", this.resize); removeEventListener("pointermove", this.point); this.detach(); this.sound.stop(); this.sunlight.dispose(); this.scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose?.(); }); this.r.dispose(); }
}
export { rgb };
type Spot = { s: number; d: number; up: number; aim: number; tilt: number; fov: number; far: number; rise: number; side: number; span: number; high: number };
export const TITLE: { from: number; seen: number; to: number; wide: Spot; tall: Spot } = {
  from: 4540, seen: 4612, to: 4690,
  wide: { s: 4600, d: -14, up: 5, aim: 234, tilt: -10, fov: 60, far: 5200, rise: 18.4, side: 5, span: 56, high: 0.62 },
  tall: { s: 4600, d: -14, up: 5, aim: 236, tilt: -15, fov: 60, far: 5200, rise: 20.5, side: 0, span: 40, high: 1.5 },
};
