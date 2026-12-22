// The camera behind the car, and the film crew of the replays.
import * as THREE from "three";
import { dice } from "@/world/noise";
import { heightAt, locate, STEP, surface, type World } from "@/world/world";
import { Smoothed, Spring } from "./ease";

export type Target = { p: [number, number, number]; q: [number, number, number, number]; v: [number, number, number]; i: number; speed: number };
/** What the camera behind the car also feels: push forwards and to the right (m/s²), angle of the slide, and how rough the ride is, from 0 to 1. */
export type Ride = Target & { ax: number; ay: number; slip: number; rough: number };
export type View = "near" | "far" | "hood";
export const VIEWS: View[] = ["near", "far", "hood"];
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)), up = new THREE.Vector3(0, 1, 0), F = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), Q = new THREE.Quaternion();

export class Rig {
  view: View = "near"; private yaw = 0; private look = new THREE.Vector3(); private high = new Smoothed(0, 7); private shake = 0; private roll = dice(3); private side = 0; private clock = 0; private loose = false;
  /** The weight of the camera: how it is thrown back and forth, and to the sides, and the opening of the lens. Whoever asks for less motion gets a quarter of it. */
  private pull = new Spring(0, 5.5, 0.62); private sway = new Spring(0, 6.5, 0.5); private zoom = new Spring(54, 8, 0.48); private calm = matchMedia("(prefers-reduced-motion: reduce)"); private rise = new Smoothed(0, 14);
  private shot: { kind: number; at: THREE.Vector3; left: number; off: number } | null = null; private lens = new Smoothed(40, 2.6);
  constructor(private w: World, public cam: THREE.PerspectiveCamera) {}
  private floor(x: number, z: number) { return heightAt(this.w.near, x, z); }
  private open(fov: number) { const c = this.cam, a = c.aspect; c.fov = a >= 1.25 ? fov : Math.min(88, (2 * Math.atan((Math.tan((fov * Math.PI) / 360) * 1.25) / Math.max(0.55, a)) * 180) / Math.PI); c.updateProjectionMatrix(); }
  bump(force: number) { const k = this.calm.matches ? 0.25 : 1; this.shake = Math.min(1, this.shake + force * 0.1 * k); this.zoom.speed -= Math.min(9, force) * 9 * k; this.pull.speed -= Math.min(9, force) * 5 * k; }
  snap(t: Ride) { this.yaw = NaN; this.shot = null; this.rise.value = t.p[1]; this.pull.set(0); this.sway.set(0); this.zoom.set(50 + t.speed * 0.6); this.loose = true; this.chase(t, 0); }

  chase(t: Ride, dt: number, around = 0) {
    const c = this.cam, r = this.w.road, live = this.calm.matches ? 0.25 : 1; F.set(0, 0, 1).applyQuaternion(Q.set(...t.q)); this.clock += dt;
    const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), face = Math.atan2(F.x, F.z), go = t.speed > 2 ? Math.atan2(t.v[0], t.v[2]) : face, back = Math.abs(wrap(go - face)) > 1.9, moving = Math.min(1, Math.max(0, (t.speed - 2) / 7));
    // It looks where the car is going, a little to where it points, more from up close, and leans into the curve that comes next.
    const j = Math.min(r.n - 1, t.i + Math.round((9 + t.speed * 0.7) / STEP)), next = wrap(Math.atan2(r.x[j] - t.p[0], r.z[j] - t.p[2]) - go), peek = back || Math.abs(next) > 1.4 ? 0 : clamp(next, -0.6, 0.6) * moving, nose = this.view === "far" ? 0.14 : 0.32, aim = back ? face : go + wrap(face - go) * (1 - (1 - nose) * moving) + peek * 0.42;
    if (Number.isNaN(this.yaw)) { this.yaw = aim; this.high.value = t.p[1]; this.look.set(...t.p); this.side = 0; }
    this.yaw += wrap(aim - this.yaw) * (1 - Math.exp(-dt * 5.4)); this.side += (peek - this.side) * (1 - Math.exp(-dt * 3.2));
    // It has weight. The car runs away from it when it pulls and comes closer when it brakes; the lens opens with speed, closes on the brakes and jumps when the rear lets go.
    const run = Math.min(1.1, t.speed / 36) ** 1.12, wide = Math.min(1, Math.abs(t.slip)), pull = this.pull.to(clamp(t.ax, -11, 9) * live, dt), sway = this.sway.to(clamp(t.ay, -15, 15) * live, dt);
    if (wide > 0.3 && !this.loose) { this.loose = true; this.zoom.speed += 46 * live; } else if (wide < 0.14) this.loose = false;
    const lens = (base: number, more: number) => this.open(clamp(this.zoom.to(base + more * run + pull * 0.85 + wide * 5 * live, dt), 34, 92));
    // Rough ground, wheels that spin, wind and knocks shake it: quick and small, more of an angle than of a place.
    this.shake = Math.max(0, this.shake - dt * 2.4); const rough = (run * run * 0.4 + t.rough + this.shake * 5) * live, hum = (k: number) => Math.sin(this.clock * (41 + k * 6.1) + k * 1.7) * 0.6 + Math.sin(this.clock * (67 + k * 9.7) + k * 4.1) * 0.4;
    const tremble = () => { c.rotateX(hum(1) * rough * 0.0021); c.rotateY(hum(2) * rough * 0.0015); c.rotateZ(hum(3) * rough * 0.0024); }, y = this.high.to(t.p[1], dt);
    if (this.view === "hood") {
      c.position.set(t.p[0], t.p[1], t.p[2]).addScaledVector(up.clone().applyQuaternion(Q), 0.56 + hum(4) * rough * 0.004).addScaledVector(F, 0.86 - pull * 0.012); c.up.copy(up).applyQuaternion(Q); A.copy(c.position).addScaledVector(F, 10); const g = this.yaw - face; A.x += Math.sin(face + g * 0.5) * 6; A.z += Math.cos(face + g * 0.5) * 6; A.y += pull * 0.03;
      c.lookAt(A); c.up.copy(up); tremble(); lens(56, 11); return;
    }
    const far = this.view === "far", dist = (far ? 9.4 - 0.5 * run : 6.35 - 1.05 * run) + pull * (far ? 0.13 : 0.1), h = (far ? 3.3 - 0.75 * run : 1.95 - 0.5 * run) + hum(4) * rough * 0.006, a = this.yaw + around, off = sway * 0.036;
    c.position.set(t.p[0] - Math.sin(a) * dist + Math.cos(a) * off, y + h, t.p[2] - Math.cos(a) * dist - Math.sin(a) * off);
    // Never behind a rail or inside the rock.
    const spot = locate(r, c.position.x, c.position.z, t.i), q = spot.d > 0 ? 1 : 0, over = Math.abs(spot.d) - (r.sides[q].lim[spot.i] - 0.45); if (over > 0) { const k = spot.d > 0 ? -1 : 1; c.position.x -= r.tz[spot.i] * over * k; c.position.z += r.tx[spot.i] * over * k; }
    c.position.y = Math.max(c.position.y, this.rise.to(surface(r, spot), dt) + 1.05);
    // In a bend it leans like a motorbike.
    const lean = clamp(-sway * 0.0062, -0.1, 0.1); A.set(t.p[0] + Math.sin(a + this.side * 0.5) * 6, y + (far ? 0.7 : 0.85) + pull * 0.022, t.p[2] + Math.cos(a + this.side * 0.5) * 6); c.up.set(Math.sin(lean) * Math.cos(a), 1, -Math.sin(lean) * Math.sin(a)).normalize(); c.lookAt(A); c.up.copy(up); tremble();
    lens(far ? 46 : 50, far ? 23 : 25);
  }

  private clear(a: THREE.Vector3, p: [number, number, number]) { for (let k = 1; k < 14; k++) { const t = k / 14; if (this.floor(a.x + (p[0] - a.x) * t, a.z + (p[2] - a.z) * t) > a.y + (p[1] + 0.6 - a.y) * t) return false; } return true; }
  private cut(t: Target) {
    const r = this.w.road;
    for (let tries = 0; tries < 14; tries++) {
      const pick = this.roll(), kind = pick < 0.46 ? 0 : pick < 0.68 ? 1 : pick < 0.86 ? 2 : 3, ahead = Math.min(r.n - 1, t.i + 14 + Math.floor(this.roll() * 16 + t.speed * 0.4)), side = this.roll() < 0.5 ? -1 : 1, q = r.sides[side > 0 ? 1 : 0], rock = q.rock[ahead] > 0.2, d = side * (kind === 1 ? r.w[ahead] + 9 : q.lim[ahead] + (rock ? -0.35 : 0.7)), at = new THREE.Vector3(r.x[ahead] - r.tz[ahead] * d, 0, r.z[ahead] + r.tx[ahead] * d);
      // By the road: in front of the rock, or behind the rail and high enough to look over it.
      at.y = Math.max(kind === 1 ? this.floor(at.x, at.z) : -1e9, r.y[ahead]) + (kind === 1 ? 7 + this.roll() * 7 : (rock ? 0.5 : 1.05) + this.roll() * 1.3);
      if (kind > 1 || this.clear(at, t.p)) { this.shot = { kind, at, left: kind > 1 ? 3.4 : 7, off: side }; break; }
    }
    this.shot ??= { kind: 2, at: new THREE.Vector3(), left: 2.5, off: 1 };
    this.look.set(...t.p); this.lens.value = NaN;
  }
  /** Fixed cameras by the road that follow the car, a crane, and two mounted on the car. */
  film(t: Target, dt: number) {
    const c = this.cam; if (!this.shot) this.cut(t);
    let s = this.shot!; s.left -= dt; const dist = s.at.distanceTo(B.set(...t.p));
    if (s.left <= 0 || (s.kind < 2 && (dist > 130 || (s.left < 5.6 && !this.clear(s.at, t.p))))) { this.cut(t); s = this.shot!; }
    F.set(0, 0, 1).applyQuaternion(Q.set(...t.q)); A.set(1, 0, 0).applyQuaternion(Q); this.shake = Math.max(0, this.shake - dt * 3);
    let fov = 40;
    if (s.kind === 2) { c.position.set(...t.p).addScaledVector(F, 5.4).addScaledVector(A, s.off * 2.1); c.position.y += 0.15; c.position.y = Math.max(c.position.y, this.floor(c.position.x, c.position.z) + 0.5); B.set(...t.p); fov = 46; this.look.copy(B); }
    else if (s.kind === 3) { c.position.set(...t.p).addScaledVector(A, s.off * 1.75).addScaledVector(F, -2.9); c.position.y += 0.1; B.set(...t.p).addScaledVector(F, 2.4).addScaledVector(A, s.off * 0.4); fov = 58; this.look.copy(B); }
    else { c.position.copy(s.at); this.look.lerp(B, 1 - Math.exp(-dt * 9)); fov = Math.max(9, Math.min(52, (2 * Math.atan((s.kind ? 7.5 : 4.4) / Math.max(4, s.at.distanceTo(B))) * 180) / Math.PI)); }
    c.position.y += (this.roll() - 0.5) * this.shake * 0.1; c.up.copy(up); c.lookAt(this.look); if (Number.isNaN(this.lens.value)) this.lens.value = fov; this.open(this.lens.to(fov, dt));
  }
  still(p: THREE.Vector3, at: THREE.Vector3, fov: number) { this.cam.position.copy(p); this.cam.up.copy(up); this.cam.lookAt(at); this.open(fov); }
}
