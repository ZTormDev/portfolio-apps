import { Chess, type Color, type Move } from "chess.js";
import type { Line } from "./engine";

export type Eval = Line & { depth: number };
export type Mark = "brilliant" | "best" | "good" | "book" | "inaccuracy" | "mistake" | "blunder";

/** Chance of winning for white, 0..100 (the curve Lichess fitted to human games). */
export const winning = (cp: number) => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * Math.max(-1500, Math.min(1500, cp)))) - 1);

const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
function material(fen: string, side: Color) {
  let v = 0;
  for (const c of fen.split(" ")[0]) {
    const k = c.toLowerCase() as keyof typeof VALUE;
    if (VALUE[k]) v += (c === k) === (side === "b") ? VALUE[k] : -VALUE[k];
  }
  return v;
}

/** Material the mover is down after the best reply: a real offer, not a trade. */
function sacrificed(move: Move, after: Eval) {
  // it has to be the moved piece that is offered, and freely
  if (after.pv[0]?.slice(2, 4) !== move.to || new Chess(move.before).inCheck()) return 0;
  const g = new Chess(move.after);
  const before = material(move.before, move.color);
  try {
    for (const m of after.pv.slice(0, 3)) g.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
  } catch {
    return 0;
  }
  return before - material(g.fen(), move.color);
}

export type Judged = { mark: Mark; loss: number; accuracy: number };

export function judge(move: Move, before: Eval, after: Eval, inBook: boolean): Judged {
  const s = move.color === "w" ? 1 : -1;
  const a = s === 1 ? winning(before.cp) : 100 - winning(before.cp);
  const b = move.san.endsWith("#") ? 100 : s === 1 ? winning(after.cp) : 100 - winning(after.cp);
  const loss = Math.max(0, a - b);
  const accuracy = Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669));
  const best = before.pv[0] === move.lan;
  let mark: Mark = loss > 20 ? "blunder" : loss > 10 ? "mistake" : loss > 5 ? "inaccuracy" : best || loss < 0.4 ? "best" : "good";
  // throwing away part of a win that is still a win is no blunder
  if (b > 65 && (mark === "blunder" || mark === "mistake")) mark = "inaccuracy";
  if (inBook && loss < 10) mark = "book";
  else if (loss < 2.5 && a < 98 && b > 48 && after.pv.length && sacrificed(move, after) >= 2) mark = "brilliant";
  return { mark, loss, accuracy };
}

export const SYMBOL: Record<Mark, string> = { brilliant: "!!", best: "", good: "", book: "", inaccuracy: "?!", mistake: "?", blunder: "??" };

export function scoreText(e: Pick<Line, "cp" | "mate">, lang: "es" | "en") {
  if (e.mate !== null) return e.mate === 0 ? (e.cp > 0 ? "1-0" : "0-1") : `${e.mate < 0 ? "−" : "+"}M${Math.abs(e.mate)}`;
  const v = (Math.abs(e.cp) / 100).toFixed(1);
  return `${e.cp > 4 ? "+" : e.cp < -4 ? "−" : ""}${lang === "es" ? v.replace(".", ",") : v}`;
}
