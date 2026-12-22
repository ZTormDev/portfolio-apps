import type { AltAz } from "@/lib/astro";
import { num, type Lang } from "@/lib/i18n";
import type { Camera } from "@/lib/renderer";
import type { Terrain } from "@/lib/terrain.worker";
import type { Peak, Place } from "@/lib/weather";

export type Mark = { name: string; ele: number; az: number; el: number };

const TAU = Math.PI * 2;
const wrap = (a: number) => ((((a + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
const skyline = (t: Terrain, az: number) => t.horizon[Math.floor((((az / TAU) % 1) + 1) * t.cols) % t.cols];

/** Keeps the mountains that really break the skyline from here, most prominent first and spaced so names never collide. */
export function placePeaks(peaks: Peak[], from: Place, t: Terrain): Mark[] {
  const rad = Math.PI / 180;
  const seen: Mark[] = [];
  for (const p of peaks) {
    const dy = (p.lat - from.lat) * 111.2;
    const dx = (p.lon - from.lon) * 111.2 * Math.cos(from.lat * rad);
    const d = Math.hypot(dx, dy);
    if (d < 1.5) continue;
    const az = Math.atan2(dx, dy);
    const el = Math.atan2(p.ele - t.observer - ((d * d) / (2 * 6371 * 1.15)) * 1000, d * 1000);
    // snap to the highest ridge point nearby: catalogue coordinates are rarely exact
    let best = -1;
    let at = az;
    for (let k = -6; k <= 6; k++) {
      const a = az + k * 0.0012;
      const h = skyline(t, a);
      if (h > best) [best, at] = [h, a];
    }
    if (el < best - 0.006 || el < 0.006) continue;
    seen.push({ name: p.name, ele: p.ele, az: at, el: best });
  }
  // what looks tall counts most, with a nod to the truly high
  seen.sort((a, b) => b.el + b.ele / 60000 - a.el - a.ele / 60000);
  const out: Mark[] = [];
  for (const m of seen) if (out.length < 26 && !out.some((o) => Math.abs(wrap(o.az - m.az)) < 0.115)) out.push(m);
  return out;
}

/** Compass, sun and moon bearings and mountain names, drawn over the sky in the same projection. */
export function drawHud(cv: HTMLCanvasElement, cam: Camera, peaks: Mark[], bodies: { sun: AltAz; moon: AltAz }, cardinals: string[], lang: Lang, fog = 0) {
  const w = cv.clientWidth;
  const h = cv.clientHeight;
  const small = w < 640;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
  }
  const c = cv.getContext("2d")!;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, w, h);
  const font = getComputedStyle(cv).fontFamily;

  const sp = Math.sin(cam.pitch);
  const cp = Math.cos(cam.pitch);
  const project = (az: number, el: number) => {
    const a = wrap(az - cam.yaw);
    const x = Math.sin(a) * Math.cos(el);
    const f = Math.cos(a) * Math.cos(el);
    const y = Math.sin(el);
    const z = f * cp + y * sp;
    if (z < 0.05) return null;
    return { x: (0.5 + (0.5 * x) / z / cam.tanX) * w, y: (0.5 - (0.5 * (y * cp - f * sp)) / z / cam.tanY) * h };
  };

  c.textAlign = "center";
  c.shadowColor = "rgba(8,18,34,0.75)";
  c.shadowBlur = 6;
  c.fillStyle = "#fff";
  c.strokeStyle = "rgba(255,255,255,0.75)";
  c.lineWidth = 1;

  const floor = h - (small ? 146 : 174);
  c.font = `600 13px ${font}`;
  for (let i = 0; i < 72; i++) {
    const p = project((i / 72) * TAU, 0);
    if (!p || p.x < -20 || p.x > w + 20) continue;
    const major = i % 9 === 0;
    c.globalAlpha = major ? 0.95 : 0.4;
    c.fillRect(Math.round(p.x), floor, 1, major ? 9 : 5);
    if (major) c.fillText(cardinals[i / 9], p.x, floor - 6);
  }
  c.globalAlpha = 1;
  for (const [b, color] of [
    [bodies.sun, "#ffd27a"],
    [bodies.moon, "#dfe6f2"],
  ] as const) {
    const p = b.el > -0.01 ? project(b.az, 0) : null;
    if (!p) continue;
    c.beginPath();
    c.arc(p.x, floor + 3, 4.5, 0, TAU);
    c.fillStyle = color;
    c.fill();
  }
  c.fillStyle = "#fff";

  c.globalAlpha = Math.max(0, 1 - fog * 0.7); // no naming what cannot be seen
  let lastRight = -1e9;
  const shown = peaks
    .map((k) => ({ k, p: project(k.az, k.el) }))
    .filter((x): x is { k: Mark; p: { x: number; y: number } } => x.p !== null && x.p.x > 30 && x.p.x < w - 30)
    .sort((a, b) => a.p.x - b.p.x);
  for (const { k, p } of shown) {
    c.font = `600 ${small ? 11.5 : 13}px ${font}`;
    const half = c.measureText(k.name).width / 2;
    const crowded = p.x - half < lastRight + 12;
    if (!crowded) lastRight = p.x + half;
    const y = p.y - (crowded ? 74 : 34);
    // leave the readings in the corners alone
    if (small ? y < 270 : y < 330 && (p.x - half < 310 || p.x + half > w - 246)) continue;
    c.beginPath();
    c.moveTo(p.x, p.y - 4);
    c.lineTo(p.x, y + 4);
    c.stroke();
    c.fillText(k.name, p.x, y - 13);
    c.font = `400 ${small ? 11 : 12}px ${font}`;
    c.fillText(`${num(lang, k.ele)} m`, p.x, y);
  }
  c.globalAlpha = 1;
  c.shadowBlur = 0;
}
