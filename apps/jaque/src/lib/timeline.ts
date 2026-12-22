import { Chess, type Color, type Move, type PieceSymbol, type Square } from "chess.js";

export const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

/** One physical piece. It keeps its id through the whole game, so any jump in time can be animated. */
export type Man = { id: string; type: PieceSymbol; color: Color; square: Square | null; out: number }; // out: order among the captured

export function timeline(start: string, moves: Move[]): Man[][] {
  const first: Man[] = new Chess(start).board().flatMap((row) => row.flatMap((p) => (p ? [{ id: p.square, type: p.type, color: p.color, square: p.square, out: -1 }] : [])));
  const all = [first];
  const taken = { w: 0, b: 0 };
  for (const m of moves) {
    const prey = m.isEnPassant() ? ((m.to[0] + m.from[1]) as Square) : m.to;
    const rank = m.from[1];
    const rook = m.isKingsideCastle() ? [`h${rank}`, `f${rank}`] : m.isQueensideCastle() ? [`a${rank}`, `d${rank}`] : null;
    all.push(
      all[all.length - 1].map((p) => {
        if (p.square === m.from) return { ...p, square: m.to, type: m.promotion ?? p.type };
        if (m.captured && p.square === prey) return { ...p, square: null, out: taken[p.color]++ };
        if (rook && p.square === rook[0]) return { ...p, square: rook[1] as Square };
        return p;
      }),
    );
  }
  return all;
}

export const place = (s: Square) => [s.charCodeAt(0) - 97 - 3.5, 3.5 - (Number(s[1]) - 1)] as const;
export const squareAt = (x: number, z: number): Square | null => {
  const f = Math.floor(x + 4);
  const r = Math.floor(4 - z);
  return f >= 0 && f < 8 && r >= 0 && r < 8 ? (`${"abcdefgh"[f]}${r + 1}` as Square) : null;
};
