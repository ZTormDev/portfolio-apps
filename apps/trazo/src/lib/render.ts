// The sheet: draws the paint once per change and lets the enamel do the rest.
import { type Box, type M } from "./geo";
import { type Enamel, makeEnamel } from "./enamel";
import type { Item } from "./model";
import { drawItems, drawMarks, marksOf, toward } from "./paint";
import { timeline } from "./replay";
import { scene } from "./scene";
import { useSign, type View } from "./store";
import { fontsVersion } from "./word";

type Pair = { art: HTMLCanvasElement; thick: HTMLCanvasElement; a: CanvasRenderingContext2D; t: CanvasRenderingContext2D };
const pair = (): Pair => {
  const art = document.createElement("canvas"), thick = document.createElement("canvas");
  return { art, thick, a: art.getContext("2d")!, t: thick.getContext("2d", { alpha: false })! };
};
const same = (a: View, b: View) => a.x === b.x && a.y === b.y && a.z === b.z;

export function makeSheet(canvas: HTMLCanvasElement) {
  const main = pair(), base = pair();
  let enamel: Enamel | null = null, plain: CanvasRenderingContext2D | null = null;
  try { enamel = makeEnamel(canvas); } catch (e) { console.error(e); }
  if (!enamel) plain = canvas.getContext("2d");
  let kept: { items: Item[]; key: string } | null = null, last: Item[] = [], drawn = { items: [] as Item[], key: "", draft: null as Item | null, play: false }, shot: View = { x: 0, y: 0, z: 1 }, cost = 0, at = 0, before: View = shot, shown = "";
  const eye: [number, number] = [0, 0];

  const clear = (p: Pair) => {
    p.a.setTransform(1, 0, 0, 1, 0, 0); p.t.setTransform(1, 0, 0, 1, 0, 0);
    p.a.globalCompositeOperation = "source-over"; p.t.globalCompositeOperation = "source-over";
    p.a.clearRect(0, 0, p.art.width, p.art.height); p.t.fillStyle = "#000"; p.t.fillRect(0, 0, p.art.width, p.art.height);
  };
  const aim = (p: Pair, v: View, dpr: number) => {
    const m: M = [dpr * v.z, 0, 0, dpr * v.z, -v.x * v.z * dpr, -v.y * v.z * dpr];
    p.a.setTransform(...m); p.t.setTransform(...m);
    p.t.globalCompositeOperation = "lighter";
  };

  return {
    resize(w: number, h: number, dpr: number) {
      for (const c of [canvas, main.art, main.thick, base.art, base.thick]) { c.width = Math.max(1, Math.round(w * dpr)); c.height = Math.max(1, Math.round(h * dpr)); }
      kept = null; drawn.key = ""; shown = "";
    },
    /** Draws what changed. Returns true while there is something moving. */
    frame(time: number): boolean {
      const { doc, view, size, gloss, replay } = useSign.getState(), dpr = canvas.width / (size.w || 1);
      if (!size.w) return false;
      const play = replay ? timeline(doc.items) : null, clock = replay ? time - replay : 0;
      if (play && clock > play.total) useSign.setState({ replay: 0 });
      const key = [view.x, view.y, view.z, doc.light, fontsVersion(), canvas.width, canvas.height].join(), draft = scene.draft;
      const changed = drawn.items !== doc.items || drawn.draft !== draft || !!play || drawn.play || drawn.key.split(",").slice(3).join() !== key.split(",").slice(3).join();
      const moving = !same(view, before);
      before = view;
      // While moving fast over a heavy sign, the last drawing is stretched instead of painting again.
      if (changed || (drawn.key !== key && (cost < 9 || !moving || time - at > cost * 5))) {
        const t0 = performance.now(), see: Box = { x0: view.x, y0: view.y, x1: view.x + size.w / view.z, y1: view.y + size.h / view.z };
        const list = play ? play.turns.filter((t) => t.t1 <= clock).map((t) => t.item) : doc.items;
        let stay = 0;
        if (play) while (stay < play.turns.length && play.turns[stay].t1 <= clock) stay++;
        else if (draft) stay = list.length;
        else { while (stay < list.length && list[stay] === last[stay]) stay++; }
        const still = play ? play.turns.slice(0, stay).map((t) => t.item) : list.slice(0, stay);
        const useful = play || draft || scene.busy;
        if (kept && (kept.key !== key || kept.items.length > still.length || kept.items.some((i, n) => i !== still[n]))) kept = null;
        if (useful && still.length && (!kept || kept.items.length < still.length)) {
          if (!kept) clear(base);
          aim(base, view, dpr);
          drawItems(base.a, still.slice(kept?.items.length ?? 0), doc.light, see, base.t);
          kept = { items: still, key };
        }
        clear(main);
        if (kept) { main.a.drawImage(base.art, 0, 0); main.t.drawImage(base.thick, 0, 0); }
        aim(main, view, dpr);
        const n = kept?.items.length ?? 0;
        if (play) for (const t of play.turns.slice(n)) {
          const q = Math.min(1, (clock - t.t0) / (t.t1 - t.t0));
          if (q <= 0) continue;
          if (q >= 1) { drawItems(main.a, [t.item], doc.light, see, main.t); continue; }
          const p = marksOf(t.item, doc.light, q * q * (3 - 2 * q));
          drawMarks(main.a, p.under, main.t); drawMarks(main.a, p.over, main.t);
        } else drawItems(main.a, doc.items.slice(n), doc.light, see, main.t);
        if (draft) drawItems(main.a, [draft], doc.light, null, main.t);
        enamel?.load(main.art, main.thick);
        last = doc.items; drawn = { items: doc.items, key, draft, play: !!play }; shot = view; at = time; shown = "";
        cost = cost * 0.6 + (performance.now() - t0) * 0.4;
      }
      eye[0] += (scene.eye[0] - eye[0]) * 0.12; eye[1] += (scene.eye[1] - eye[1]) * 0.12;
      const look = [key, gloss, eye[0].toFixed(3), eye[1].toFixed(3)].join();
      if (look !== shown) {
        shown = look;
        const L = toward(doc.light);
        if (enamel) enamel.draw(size.w, size.h, dpr, L, eye, [view.x, view.y, view.z], [shot.x, shot.y, shot.z], gloss ? 1 : 0);
        else if (plain) {
          plain.setTransform(1, 0, 0, 1, 0, 0); plain.fillStyle = "#a7acaf"; plain.fillRect(0, 0, canvas.width, canvas.height);
          const k = view.z / shot.z;
          plain.setTransform(k, 0, 0, k, (shot.x - view.x) * view.z * dpr, (shot.y - view.y) * view.z * dpr); plain.drawImage(main.art, 0, 0);
        }
      }
      return true;
    },
    get cost() { return cost; },
  };
}
