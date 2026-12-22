/** Drawing of the lens: turned black aluminium seen from the side, with engraved and painted scales. */
type Ctx = CanvasRenderingContext2D;
type Stops = [number, string][];

const across = (c: Ctx, w: number, stops: Stops) => {
  const g = c.createLinearGradient(0, 0, w, 0);
  for (const [at, color] of stops) g.addColorStop(at, color);
  return g;
};
/** Window light from the left, and its bounce on the right. */
const SATIN: Stops = [[0, "#020202"], [0.05, "#0a0a0a"], [0.15, "#1d1d1e"], [0.24, "#47484a"], [0.29, "#5d5e61"], [0.34, "#3c3d3f"], [0.46, "#1b1b1c"], [0.62, "#161617"], [0.76, "#2a2a2c"], [0.83, "#333336"], [0.9, "#151516"], [0.97, "#060606"], [1, "#010101"]];
const MATTE: Stops = [[0, "#040404"], [0.08, "#0c0c0c"], [0.22, "#252526"], [0.29, "#2f2f31"], [0.4, "#1e1e1f"], [0.6, "#121213"], [0.8, "#1f1f21"], [0.92, "#0c0c0d"], [1, "#030303"]];
const CHROME: Stops = [[0, "#1c1c1c"], [0.05, "#4c4c4c"], [0.14, "#8d8d8c"], [0.24, "#f4f4f2"], [0.31, "#ffffff"], [0.37, "#c9c9c7"], [0.44, "#777776"], [0.52, "#585857"], [0.63, "#8a8a89"], [0.78, "#d9d9d7"], [0.84, "#b0b0ae"], [0.92, "#5e5e5d"], [1, "#222"]];

const light = (x: number) => 0.62 + 0.38 * Math.exp(-(((x - 0.29) / 0.2) ** 2)) + 0.16 * Math.exp(-(((x - 0.82) / 0.12) ** 2));

export type Scale = { min: number; max: number; turn: number; tick: number; mark: number; ink?: [string, string]; base: number };

/** Height of the turning part of a control that is `h` tall. */
export const ringOf = (h: number) => Math.round(h * 0.565);
/** One control: a fixed band above, where the name goes, and the ring that turns under the index. */
export function drawDial(c: Ctx, w: number, h: number, value: number, s: Scale, font: string, active: boolean) {
  const RING = ringOf(h);
  const top = h - RING;
  const z = h / 39;
  c.clearRect(0, 0, w, h);
  c.fillStyle = across(c, w, MATTE);
  c.fillRect(0, 0, w, top);
  c.fillStyle = across(c, w, SATIN);
  c.fillRect(0, top, w, RING);

  // the gap between both parts, and the bevel that catches the light
  c.fillStyle = "rgba(0,0,0,.85)";
  c.fillRect(0, top - 1, w, 1.5);
  c.globalAlpha = 0.5;
  c.fillStyle = across(c, w, CHROME);
  c.fillRect(0, top + 0.5, w, 0.75);
  c.globalAlpha = 1;
  c.fillStyle = "rgba(0,0,0,.6)";
  c.fillRect(0, h - 1, w, 1);

  const r = w / 2;
  const deg = Math.PI / 180;
  // grip
  const pitch = 2.4;
  const turn = -value * s.turn;
  const first = Math.ceil((-88 - turn) / pitch);
  for (let i = first; i * pitch + turn < 88; i++) {
    const a = (i * pitch + turn) * deg;
    const x = r + r * Math.sin(a);
    const k = Math.cos(a);
    c.fillStyle = `rgba(0,0,0,${0.75})`;
    c.fillRect(x, h - 6 * z, Math.max(0.5, 2.6 * k), 5 * z);
    c.fillStyle = `rgba(255,255,255,${0.2 * light(x / w) * k})`;
    c.fillRect(x + 2.6 * k, h - 6 * z, 0.7, 5 * z);
  }

  // scale
  c.textAlign = "center";
  c.textBaseline = "alphabetic";
  c.font = `${12.5 * Math.max(0.86, z)}px ${font}`;
  const n0 = Math.ceil((value - 88 / s.turn) / s.tick - 1e-6);
  const from = Math.max(n0, Math.round(s.min / s.tick));
  const to = Math.min(Math.floor((value + 88 / s.turn) / s.tick + 1e-6), Math.round(s.max / s.tick));
  const per = Math.round(s.mark / s.tick);
  for (let n = from; n <= to; n++) {
    const v = n * s.tick;
    const a = (v - value) * s.turn * deg;
    const k = Math.cos(a);
    if (k < 0.12) continue;
    const x = r + r * Math.sin(a);
    const major = n % per === 0;
    const paint = !s.ink || Math.abs(v) < 1e-6 ? "#ecebe4" : s.ink[v < 0 ? 0 : 1];
    c.globalAlpha = Math.min(1, light(x / w) * (0.35 + 0.65 * k)) * (major ? 1 : 0.72);
    c.fillStyle = paint;
    if (!major || Math.abs(v) < 1e-6) c.fillRect(x - 0.5 * k, top + 2 * z, Math.max(0.5, 1.1 * k), (major ? 3 : 4) * z);
    if (major) {
      c.save();
      c.translate(x, top + 14 * z);
      c.scale(k, 1);
      const label = Math.abs(v) < 1e-6 ? "0" : String(Math.abs(Math.round(v)));
      c.fillText(label, 0, 0);
      c.restore();
    }
  }
  c.globalAlpha = 1;

  // index
  c.fillStyle = active ? "#ff6a3c" : "#e2472a";
  c.beginPath();
  c.moveTo(r - 4.5, top - 7);
  c.lineTo(r + 4.5, top - 7);
  c.lineTo(r, top - 0.5);
  c.fill();
}

/** Rubber grip between groups of rings. */
export function drawGrip(c: Ctx, w: number, h: number, shift = 0) {
  c.clearRect(0, 0, w, h);
  c.fillStyle = across(c, w, MATTE);
  c.fillRect(0, 0, w, h);
  const r = w / 2;
  for (let i = -30; i <= 30; i++) {
    const a = ((i * 6 + shift) * Math.PI) / 180;
    if (Math.abs(a) > 1.53) continue;
    const x = r + r * Math.sin(a);
    const k = Math.cos(a);
    const half = (r * 0.034 + 0.4) * k;
    const l = light(x / w);
    c.fillStyle = `rgba(${Math.round(70 * l)},${Math.round(70 * l)},${Math.round(72 * l)},.95)`;
    c.fillRect(x - half, 2, half * 2, h - 4);
    c.fillStyle = `rgba(255,255,255,${0.28 * l * k})`;
    c.fillRect(x - half, 2, Math.max(0.5, 0.8 * k), h - 4);
    c.fillStyle = "rgba(0,0,0,.7)";
    c.fillRect(x + half - 0.8 * k, 2, Math.max(0.5, 1.2 * k), h - 4);
  }
  c.fillStyle = "rgba(255,255,255,.12)";
  c.fillRect(0, 0, w, 1);
  c.fillStyle = "rgba(0,0,0,.7)";
  c.fillRect(0, h - 1.5, w, 1.5);
}

/** Front of the lens: filter thread and the ring with its name. */
export function drawFront(c: Ctx, w: number, h: number, font: string, text: string) {
  c.clearRect(0, 0, w, h);
  c.fillStyle = across(c, w, SATIN);
  c.fillRect(0, 0, w, h);
  for (let y = 1; y < 13; y += 2.5) {
    c.fillStyle = "rgba(0,0,0,.65)";
    c.fillRect(0, y, w, 1.3);
    c.globalAlpha = 0.28;
    c.fillStyle = across(c, w, CHROME);
    c.fillRect(0, y + 1.3, w, 0.6);
    c.globalAlpha = 1;
  }
  c.fillStyle = "rgba(0,0,0,.8)";
  c.fillRect(0, 14, w, 1);
  engrave(c, w, (15 + h - 5) / 2 + 5, 14, font, text);
  c.fillStyle = across(c, w, CHROME);
  c.fillRect(0, h - 5, w, 3.5);
  c.fillStyle = "rgba(0,0,0,.8)";
  c.fillRect(0, h - 1.5, w, 1.5);
}
function engrave(c: Ctx, w: number, y: number, size: number, font: string, text: string) {
  const r = w / 2;
  c.font = `${size}px ${font}`;
  c.textAlign = "center";
  c.fillStyle = "#ecebe4";
  const widths = [...text].map((ch) => c.measureText(ch).width + 0.8);
  const total = widths.reduce((a, b) => a + b, 0);
  let at = -total / 2;
  [...text].forEach((ch, i) => {
    const a = (at + widths[i] / 2) / r;
    at += widths[i];
    if (Math.abs(a) > 1.45) return;
    const x = r + r * Math.sin(a);
    c.globalAlpha = Math.min(1, light(x / w) * (0.4 + 0.6 * Math.cos(a)));
    c.save();
    c.translate(x, y);
    c.scale(Math.cos(a), 1);
    c.fillText(ch, 0, 0);
    c.restore();
  });
  c.globalAlpha = 1;
}

/** Back of the lens: chrome mount with its bayonet. */
export function drawMount(c: Ctx, w: number, h: number) {
  c.clearRect(0, 0, w, h);
  c.fillStyle = across(c, w, SATIN);
  c.fillRect(0, 0, w, 10);
  c.fillStyle = "rgba(0,0,0,.7)";
  c.fillRect(0, 9, w, 1.5);
  const inset = w * 0.045;
  c.save();
  c.translate(inset, 0);
  c.fillStyle = across(c, w - inset * 2, CHROME);
  c.fillRect(0, 10.5, w - inset * 2, h - 18);
  for (let y = 12; y < h - 9; y += 1.5) {
    c.fillStyle = `rgba(0,0,0,${0.05 + 0.05 * ((y * 7) % 3)})`;
    c.fillRect(0, y, w - inset * 2, 0.6);
  }
  c.restore();
  // alignment dot
  c.fillStyle = "#e2472a";
  c.beginPath();
  c.arc(w / 2, 5, 2.6, 0, 7);
  c.fill();
  const deep = w * 0.1;
  c.save();
  c.translate(deep, 0);
  c.fillStyle = across(c, w - deep * 2, CHROME);
  c.globalAlpha = 0.75;
  c.fillRect(0, h - 7.5, (w - deep * 2) * 0.34, 7);
  c.fillRect((w - deep * 2) * 0.46, h - 7.5, (w - deep * 2) * 0.5, 7);
  c.restore();
}
