// Keyboard, gamepad and touch become the same four numbers.
import type { Input } from "./car";

export type Press = "reset" | "camera" | "pause" | "mute" | "ok" | "auto";
const KEYS: Record<string, keyof typeof HELD> = { ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down", ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right", Space: "hand" };
const GEAR: Record<string, 1 | -1> = { KeyE: 1, ShiftLeft: 1, ShiftRight: 1, KeyQ: -1 };
const HELD = { up: false, down: false, left: false, right: false, hand: false };
const ONCE: Record<string, Press> = { KeyR: "reset", KeyC: "camera", KeyP: "pause", Escape: "pause", KeyM: "mute", KeyT: "auto", Enter: "ok" };

export class Hands {
  now: Input = { steer: 0, gas: 0, brake: 0, hand: 0 };
  /** Gear asked for since the last step of the car. */
  private gear = 0; takeGear() { const g = this.gear; this.gear = 0; return g; }
  /** Values from the screen: steering, handbrake and brake; the throttle is automatic. */
  touch: { steer: number; hand: boolean; brake: boolean } | null = null;
  thumbs(on: boolean) { this.touch = on ? { steer: 0, hand: false, brake: false } : null; }
  thumb(v: Partial<NonNullable<Hands["touch"]>>) { if (this.touch) Object.assign(this.touch, v); }
  held = { ...HELD }; pad = false; private buttons: boolean[] = [];
  constructor(private press: (p: Press) => boolean) {}
  attach() {
    const key = (down: boolean) => (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target instanceof HTMLElement && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName))) return;
      const k = KEYS[e.code], o = ONCE[e.code];
      if (k) { this.held[k] = down && this.driving; if (this.driving) e.preventDefault(); }
      else if (GEAR[e.code]) { if (down && !e.repeat && this.driving) this.gear = GEAR[e.code]; }
      else if (o && down && !e.repeat && this.press(o)) e.preventDefault();
    }, on = key(true), off = key(false), clear = () => { this.held = { ...HELD }; };
    addEventListener("keydown", on); addEventListener("keyup", off); addEventListener("blur", clear);
    return () => { removeEventListener("keydown", on); removeEventListener("keyup", off); removeEventListener("blur", clear); };
  }
  driving = false;
  read(dt: number) {
    const k = this.held, n = this.now, want = (k.right ? 1 : 0) - (k.left ? 1 : 0); let steer = want, gas = k.up ? 1 : 0, brake = k.down ? 1 : 0, hand = k.hand ? 1 : 0, direct = false;
    const g = typeof navigator !== "undefined" && navigator.getGamepads ? [...navigator.getGamepads()].find((q) => q?.connected && q.mapping === "standard") : null;
    this.pad = !!g;
    if (g) {
      const b = (i: number) => g.buttons[i]?.value ?? 0, x = g.axes[0] ?? 0, a = Math.max(0, Math.abs(x) - 0.12) / 0.88;
      if (a > 0) { steer = Math.sign(x) * a ** 1.35; direct = true; }
      gas = Math.max(gas, b(7)); brake = Math.max(brake, b(6)); hand = Math.max(hand, b(0), b(2));
      if (b(14)) steer = -1; if (b(15)) steer = 1;
      const now = g.buttons.map((q) => q.pressed), hit = (i: number) => now[i] && !this.buttons[i];
      if (hit(5)) this.gear = 1; if (hit(4)) this.gear = -1; if (hit(3)) this.press("camera"); if (hit(9)) this.press("pause"); if (hit(1)) this.press("reset"); if (hit(0) && !this.driving) this.press("ok");
      this.buttons = now;
    }
    if (this.touch) { steer = this.touch.steer; direct = true; brake = this.touch.brake ? 1 : 0; hand = this.touch.hand ? 1 : 0; gas = brake ? 0 : 1; }
    // Keys are all or nothing: the hands move at a human pace.
    const rate = direct ? 14 : !want || Math.sign(want) !== Math.sign(n.steer) ? 8 : 4.6;
    n.steer += Math.max(-rate * dt, Math.min(rate * dt, steer - n.steer)); n.gas = gas; n.brake = brake; n.hand = hand;
    return n;
  }
}
