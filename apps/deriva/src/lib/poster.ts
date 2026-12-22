import { LOOKS } from "@/draw/palette";
import type { Engine } from "@/game/engine";
import { clock, count, type Lang, words } from "./i18n";
import type { Outcome } from "./store";

/** The best slide of the descent, printed as a travel poster. */
export function draw(engine: Engine, o: Outcome, lang: Lang) {
  const t = words[lang], look = LOOKS[o.hour], i = look.inks, W = 1800, H = 2520, m = 84, foot = 400, face = getComputedStyle(document.documentElement).getPropertyValue("--font-poster"), c = document.createElement("canvas"), g = c.getContext("2d")!;
  const paper = look.night ? "#eef2dc" : i.disc, ink = look.night ? "#0b1230" : i.rockDeep; c.width = W; c.height = H;
  g.fillStyle = paper; g.fillRect(0, 0, W, H); g.drawImage(engine.shot(W - m * 2, H - m * 2 - foot), m, m); g.fillStyle = ink; g.fillRect(m, H - m - foot, W - m * 2, foot);
  const x = m + 64, r = W - m - 64, y = H - m - foot; g.fillStyle = paper; g.textBaseline = "alphabetic"; g.font = `800 148px ${face}`; g.letterSpacing = "-3px";
  const name = lang === "es" ? "Cuesta Caracoles" : "Cuesta Caracoles"; let size = 148; while (g.measureText(name).width > W - m * 2 - 128) g.font = `800 ${(size -= 4)}px ${face}`; g.fillText(name, x, y + 170); g.letterSpacing = "0px";
  g.font = `500 47px ${face}`; g.fillText(`${t.stages[o.stage as keyof typeof t.stages]}, Ruta 60, ${lang === "es" ? "Andes de Chile" : "Andes of Chile"}`, x, y + 246);
  g.font = `700 74px ${face}`; g.fillText(clock(o.time), x, y + 346); const a = g.measureText(clock(o.time)).width; g.fillStyle = look.night ? "#f2b340" : "#f4592f"; g.fillText(`${count(o.points, lang)} ${t.points.toLowerCase()}`, x + a + 56, y + 346);
  g.fillStyle = paper; g.globalAlpha = 0.75; g.font = `500 32px ${face}`; g.textAlign = "right"; g.fillText("Sebastián Soto", r, y + 346); g.globalAlpha = 1; g.textAlign = "left";
  return c;
}
export async function poster(engine: Engine, o: Outcome, lang: Lang) {
  const blob = await new Promise<Blob | null>((ok) => draw(engine, o, lang).toBlob(ok, "image/png")); if (!blob) return;
  const a = document.createElement("a"), url = URL.createObjectURL(blob); a.href = url; a.download = `deriva-${o.stage}-${o.hour}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 4000);
}
