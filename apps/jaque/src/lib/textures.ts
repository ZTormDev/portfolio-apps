import { CanvasTexture, SRGBColorSpace } from "three";

const canvas = (w: number, h = w) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!] as const;
};
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

export const CREAM = "#ecdcb6";
export const BRICK = "#ad3a22";
const FRAME = "#221511";

/** Painted board: squares with brushed grain, a thin inlay and the coordinates readable from both sides. 9 x 9 units. */
export function boardTexture(font: string) {
  const S = 2304;
  const u = S / 9;
  const [c, g] = canvas(S);
  g.fillStyle = FRAME;
  g.fillRect(0, 0, S, S);
  const grain = (x: number, y: number, w: number, h: number, n: number, dark: string, light: string) => {
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    for (let i = 0; i < n; i++) {
      g.strokeStyle = rnd() < 0.55 ? dark : light;
      g.lineWidth = 0.6 + rnd() * 2.6;
      const at = y + rnd() * h;
      g.beginPath();
      g.moveTo(x, at);
      g.bezierCurveTo(x + w * 0.3, at + (rnd() - 0.5) * 10, x + w * 0.7, at + (rnd() - 0.5) * 10, x + w, at + (rnd() - 0.5) * 8);
      g.stroke();
    }
    g.restore();
  };
  grain(0, 0, S, S, 900, "rgba(0,0,0,0.25)", "rgba(150,90,60,0.10)");
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const x = u * (f + 0.5);
      const y = u * (r + 0.5);
      const light = (r + f) % 2 === 0;
      g.fillStyle = light ? CREAM : BRICK;
      g.fillRect(x, y, u, u);
      const k = rnd() * 0.1;
      g.fillStyle = light ? `rgba(150,100,40,${k})` : `rgba(60,10,0,${k * 1.6})`;
      g.fillRect(x, y, u, u);
      grain(x, y, u, u, 46, light ? "rgba(140,92,40,0.13)" : "rgba(60,8,0,0.20)", light ? "rgba(255,250,235,0.20)" : "rgba(230,110,70,0.12)");
    }
  }
  g.strokeStyle = "rgba(20,8,4,0.55)";
  g.lineWidth = 2;
  for (let i = 0; i <= 8; i++) {
    const p = u * (i + 0.5);
    g.strokeRect(u * 0.5, p, u * 8, 0.01);
    g.strokeRect(p, u * 0.5, 0.01, u * 8);
  }
  g.strokeStyle = CREAM;
  g.lineWidth = 5;
  g.strokeRect(u * 0.44, u * 0.44, u * 8.12, u * 8.12);
  g.fillStyle = CREAM;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = `600 ${u * 0.2}px ${font}`;
  for (let side = 0; side < 2; side++) {
    g.save();
    g.translate(S / 2, S / 2);
    g.rotate(side * Math.PI);
    for (let i = 0; i < 8; i++) {
      g.fillText("abcdefgh"[side ? 7 - i : i], (i - 3.5) * u, 4.25 * u);
      g.fillText(String(side ? i + 1 : 8 - i), -4.25 * u, (i - 3.5) * u);
    }
    g.restore();
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 16;
  return t;
}

/** Sun through a paned window with some leaves in front, used as the slide of the main light. */
export function windowTexture() {
  const [c, g] = canvas(1024);
  g.fillStyle = "#1b1410";
  g.fillRect(0, 0, 1024, 1024);
  g.filter = "blur(9px)";
  const [x0, y0, w, h] = [120, 90, 784, 844];
  const cols = 3;
  const rows = 3;
  const bar = 30;
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      g.fillStyle = "#fff";
      g.fillRect(x0 + (i * (w + bar)) / cols, y0 + (j * (h + bar)) / rows, (w - bar * (cols - 1)) / cols, (h - bar * (rows - 1)) / rows);
    }
  }
  // a branch leaning into the light
  const leaf = (x: number, y: number, a: number, l: number) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(l * 0.5, -l * 0.3, l, 0);
    g.quadraticCurveTo(l * 0.5, l * 0.3, 0, 0);
    g.fill();
    g.restore();
  };
  g.filter = "blur(12px)";
  g.fillStyle = "rgba(27,20,16,0.8)";
  g.strokeStyle = "rgba(27,20,16,0.75)";
  g.lineWidth = 7;
  for (const [sx, sy, dx, dy, n] of [
    [1010, 60, -430, 250, 11],
    [1000, 330, -300, 90, 8],
    [40, 960, 260, -170, 8],
  ]) {
    g.beginPath();
    g.moveTo(sx, sy);
    g.quadraticCurveTo(sx + dx * 0.5, sy + dy * 0.2, sx + dx, sy + dy);
    g.stroke();
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const x = sx + dx * t;
      const y = sy + dy * (0.4 * t * (1 - t) + t * t);
      leaf(x, y, Math.atan2(dy, dx) + (i % 2 ? 0.9 : -0.9) + (rnd() - 0.5) * 0.4, 74 + rnd() * 40);
    }
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** Soft dark disc laid under each piece. */
export function contactTexture() {
  const [c, g] = canvas(128);
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, "rgba(20,8,2,0.85)");
  r.addColorStop(0.5, "rgba(20,8,2,0.62)");
  r.addColorStop(0.72, "rgba(20,8,2,0.22)");
  r.addColorStop(1, "rgba(20,8,2,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  return new CanvasTexture(c);
}

/** Painted table top: broad tone changes and brush marks. */
export function tableTexture(base: string) {
  const [c, g] = canvas(1024);
  g.fillStyle = base;
  g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 5200; i++) {
    const x = rnd() * 1024;
    const y = rnd() * 1024;
    const l = 40 + rnd() * 220;
    g.strokeStyle = rnd() < 0.5 ? `rgba(120,64,0,${0.02 + rnd() * 0.035})` : `rgba(255,214,120,${0.02 + rnd() * 0.04})`;
    g.lineWidth = 0.6 + rnd() * 2.2;
    for (const ox of [0, -1024]) {
      g.beginPath();
      g.moveTo(x + ox, y);
      g.lineTo(x + ox + l, y + (rnd() - 0.5) * 3);
      g.stroke();
    }
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 16;
  return t;
}
