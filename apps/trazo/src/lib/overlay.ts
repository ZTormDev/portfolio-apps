// Frames, handles, guides and points drawn over the sheet.
import { at, subsGeo, turn } from "./geo";
import { painted } from "./paint";
import { scene } from "./scene";
import { useSign } from "./store";
import { frame, handleAt, handles, nodeItem, spinAt, widthAt } from "./tools";

const INK = "#17130c", YOLK = "#ffc20a", PINK = "#ff2e93";

export function drawOverlay(c: CanvasRenderingContext2D, dpr: number) {
  const s = useSign.getState(), { view: v, size } = s;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, size.w, size.h);
  if (s.replay) return;
  const X = (x: number) => (x - v.x) * v.z, Y = (y: number) => (y - v.y) * v.z;
  /** Runs `path` twice: a dark casing first, then the colour. */
  const both = (path: () => void, colour: string, w = 1.5) => {
    c.beginPath(); path();
    c.lineJoin = "round";
    c.strokeStyle = INK; c.lineWidth = w + 2; c.globalAlpha = 0.55; c.stroke(); c.globalAlpha = 1;
    c.strokeStyle = colour; c.lineWidth = w; c.stroke();
  };
  const square = (x: number, y: number, r: number, fill: string) => { c.beginPath(); c.rect(x - r, y - r, r * 2, r * 2); c.fillStyle = fill; c.strokeStyle = INK; c.lineWidth = 1.5; c.fill(); c.stroke(); };
  const round = (x: number, y: number, r: number, fill: string) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = fill; c.strokeStyle = INK; c.lineWidth = 1.5; c.fill(); c.stroke(); };

  const { echo } = s;
  if (echo.mode !== "none") {
    const rays = echo.mode === "mirror" ? 2 : echo.n * 2, far = 4000 / v.z;
    c.setLineDash([7, 6]);
    both(() => { for (let i = 0; i < rays; i++) { const a = echo.a + (i / rays) * Math.PI * 2; c.moveTo(X(echo.x), Y(echo.y)); c.lineTo(X(echo.x + Math.cos(a) * far), Y(echo.y + Math.sin(a) * far)); } }, "#fff", 1);
    c.setLineDash([]);
    c.save(); c.translate(X(echo.x), Y(echo.y)); c.rotate(Math.PI / 4); square(0, 0, 6, YOLK); c.restore();
  }

  const hover = scene.hover && !scene.busy && !s.picked.includes(scene.hover) ? s.doc.items.find((i) => i.id === scene.hover) : null;
  if (hover) {
    c.save(); c.translate(-v.x * v.z, -v.y * v.z); c.scale(v.z, v.z);
    const p = "subs" in hover ? subsGeo(hover.subs).path : painted(hover, s.doc.light).over.find((k) => k.h >= 0.8)?.g.path;
    if (p) { c.lineJoin = "round"; c.strokeStyle = INK; c.lineWidth = 4 / v.z; c.globalAlpha = 0.5; c.stroke(p); c.globalAlpha = 1; c.strokeStyle = YOLK; c.lineWidth = 2 / v.z; c.stroke(p); }
    c.restore();
  }

  const node = nodeItem();
  if (node) {
    c.save(); c.translate(-v.x * v.z, -v.y * v.z); c.scale(v.z, v.z);
    const p = subsGeo(node.subs).path;
    c.strokeStyle = INK; c.lineWidth = 3.5 / v.z; c.globalAlpha = 0.6; c.stroke(p); c.globalAlpha = 1; c.strokeStyle = "#fff"; c.lineWidth = 1.5 / v.z; c.stroke(p);
    c.restore();
    const n = scene.node, k = n && node.subs[n.sub]?.k[n.i];
    if (k) {
      both(() => { c.moveTo(X(k.x + k.ix), Y(k.y + k.iy)); c.lineTo(X(k.x), Y(k.y)); c.lineTo(X(k.x + k.ox), Y(k.y + k.oy)); }, "#fff", 1);
      if (k.ix || k.iy) round(X(k.x + k.ix), Y(k.y + k.iy), 4.5, "#fff");
      if (k.ox || k.oy) round(X(k.x + k.ox), Y(k.y + k.oy), 4.5, "#fff");
      if (node.kind === "path" && !node.subs[n.sub].closed) { const w = widthAt(node, k); both(() => { c.moveTo(X(k.x), Y(k.y)); c.lineTo(X(w.x), Y(w.y)); }, YOLK, 1); round(X(w.x), Y(w.y), 6, YOLK); }
    }
    node.subs.forEach((sub, a) => sub.k.forEach((q, b) => {
      const on = n?.sub === a && n.i === b;
      if (q.ix || q.iy || q.ox || q.oy) round(X(q.x), Y(q.y), on ? 6 : 4.5, on ? "#d3122a" : "#fff"); else square(X(q.x), Y(q.y), on ? 5.5 : 4, on ? "#d3122a" : "#fff");
    }));
  } else if (s.tool === "pick" && s.picked.length && !s.editing) {
    const f = frame();
    if (f && Number.isFinite(f.box.x0)) {
      const { box: b } = f, m = turn(f.rot), q = ([[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]] as const).map(([x, y]) => at(m, x, y));
      if (s.picked.length > 1) for (const i of s.doc.items) if (s.picked.includes(i.id)) { const o = painted(i, s.doc.light).own; c.strokeStyle = "rgba(255,255,255,.5)"; c.lineWidth = 1; c.strokeRect(X(o.x0), Y(o.y0), (o.x1 - o.x0) * v.z, (o.y1 - o.y0) * v.z); }
      const top = handleAt(f, 0, -1), spin = spinAt(f, v.z);
      both(() => { q.forEach((p, i) => (i ? c.lineTo(X(p.x), Y(p.y)) : c.moveTo(X(p.x), Y(p.y)))); c.closePath(); if (!scene.busy) { c.moveTo(X(top.x), Y(top.y)); c.lineTo(X(spin.x), Y(spin.y)); } }, "#fff");
      if (!scene.busy) {
        const small = Math.min(b.x1 - b.x0, b.y1 - b.y0) * v.z < 40;
        for (const [hx, hy] of handles) { if (small && (!hx || !hy)) continue; const h = handleAt(f, hx, hy); c.save(); c.translate(X(h.x), Y(h.y)); c.rotate(f.rot); square(0, 0, hx && hy ? 5 : 4, YOLK); c.restore(); }
        round(X(spin.x), Y(spin.y), 6, YOLK);
      }
    }
  }

  if (scene.pen) {
    const { k } = scene.pen;
    k.forEach((q, i) => {
      if (i === k.length - 1 && (q.ox || q.oy)) { both(() => { c.moveTo(X(q.x + q.ix), Y(q.y + q.iy)); c.lineTo(X(q.x + q.ox), Y(q.y + q.oy)); }, "#fff", 1); round(X(q.x + q.ix), Y(q.y + q.iy), 4, "#fff"); round(X(q.x + q.ox), Y(q.y + q.oy), 4, "#fff"); }
      square(X(q.x), Y(q.y), i ? 4 : 5.5, i ? "#fff" : YOLK);
    });
  }
  if (scene.marquee) { const m = scene.marquee; both(() => c.rect(X(m.x0), Y(m.y0), (m.x1 - m.x0) * v.z, (m.y1 - m.y0) * v.z), "#fff", 1); c.fillStyle = "rgba(255,194,10,.14)"; c.fill(); }
  for (const g of scene.guides) {
    if (g.axis === "gap") {
      both(() => { c.moveTo(X(g.x0), Y(g.y0)); c.lineTo(X(g.x1), Y(g.y1)); }, PINK, 1.5);
      const t = String(Math.round(g.d)), x = X((g.x0 + g.x1) / 2), y = Y((g.y0 + g.y1) / 2);
      c.font = "600 11px var(--font-archivo), sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
      c.fillStyle = PINK; c.fillRect(x - 5 - t.length * 3.4, y - 8, 10 + t.length * 6.8, 16); c.fillStyle = "#fff"; c.fillText(t, x, y + 0.5);
    } else both(() => { if (g.axis === "x") { c.moveTo(X(g.at), Y(g.from) - 12); c.lineTo(X(g.at), Y(g.to) + 12); } else { c.moveTo(X(g.from) - 12, Y(g.at)); c.lineTo(X(g.to) + 12, Y(g.at)); } }, PINK, 1.5);
  }
}
