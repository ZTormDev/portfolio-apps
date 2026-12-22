import { Chess, type Color, type Move, type PieceSymbol, type Square } from "chess.js";
import { create } from "zustand";
import { CLASSICS, type Classic } from "./classics";
import type { Eval } from "./review";
import { START } from "./timeline";

export type Lang = "es" | "en";
export type Reason = "mate" | "stalemate" | "repetition" | "material" | "fifty" | "resign";
export type Outcome = { score: "1-0" | "0-1" | "1/2-1/2"; reason: Reason | null };
export type Hint = { from: Square; to: Square };

type State = {
  lang: Lang;
  mode: "show" | "play" | "review"; // a classic playing by itself, a game against the engine, or free study
  start: string;
  moves: Move[];
  ply: number; // position on the board; moves.length is the latest
  evals: (Eval | undefined)[]; // after each ply, 0 = starting position
  classic: Classic | null;
  human: Color | null;
  level: number;
  outcome: Outcome | null;
  flipped: boolean;
  thinking: boolean;
  hint: Hint | null;
  arrows: boolean;
  gauge: boolean;
  sound: boolean;
};

type Actions = {
  set: (s: Partial<State>) => void;
  show: (c: Classic) => void;
  study: (c: Classic) => void;
  load: (pgnOrMoves: string) => boolean;
  begin: (human: Color, level: number) => void;
  play: (from: Square, to: Square, promotion?: PieceSymbol) => boolean;
  go: (ply: number) => void;
  undo: () => void;
  resign: () => void;
  record: (ply: number, moves: Move[], e: Eval) => void;
};

export function parse(moves: string) {
  const g = new Chess();
  for (const m of moves.split(" ")) g.move(m);
  return g.history({ verbose: true });
}

export function replay(start: string, moves: Move[]) {
  const g = new Chess(start);
  for (const m of moves) g.move({ from: m.from, to: m.to, promotion: m.promotion });
  return g;
}

function judge(g: Chess): Outcome | null {
  if (g.isCheckmate()) return { score: g.turn() === "w" ? "0-1" : "1-0", reason: "mate" };
  if (g.isStalemate()) return { score: "1/2-1/2", reason: "stalemate" };
  if (g.isThreefoldRepetition()) return { score: "1/2-1/2", reason: "repetition" };
  if (g.isInsufficientMaterial()) return { score: "1/2-1/2", reason: "material" };
  if (g.isDrawByFiftyMoves()) return { score: "1/2-1/2", reason: "fifty" };
  return null;
}

const blank = { start: START, ply: 0, evals: [], hint: null, thinking: false, outcome: null, human: null, classic: null };

export const useGame = create<State & Actions>((set, get) => ({
  ...blank,
  lang: "es",
  mode: "show",
  moves: parse(CLASSICS[0].moves),
  classic: CLASSICS[0],
  level: 2,
  flipped: false,
  arrows: true,
  gauge: true,
  sound: true,

  set,
  show: (c) => set({ ...blank, mode: "show", classic: c, moves: parse(c.moves), flipped: false }),
  study: (c) => {
    const s = get();
    const same = s.classic === c;
    set({ ...blank, mode: "review", classic: c, moves: same ? s.moves : parse(c.moves), ply: same ? s.ply : 0, evals: same ? s.evals : [], flipped: false });
  },
  load: (text) => {
    try {
      const g = new Chess();
      if (/^\s*[a-h1-8KQRBNO]\S*(_|$)/.test(text) && !text.includes(" ")) for (const m of text.split("_")) g.move(m);
      else g.loadPgn(text);
      const moves = g.history({ verbose: true });
      if (!moves.length) return false;
      set({ ...blank, mode: "review", start: moves[0].before, moves, outcome: judge(g) });
      return true;
    } catch {
      return false;
    }
  },
  begin: (human, level) => set({ ...blank, mode: "play", moves: [], human, level, flipped: human === "b" }),
  play: (from, to, promotion) => {
    const s = get();
    const g = replay(s.start, s.moves.slice(0, s.ply));
    try {
      g.move({ from, to, promotion });
    } catch {
      return false;
    }
    const moves = g.history({ verbose: true });
    if (s.mode !== "play") {
      // trying an idea while studying opens a variation from here
      const same = s.moves[s.ply]?.lan === moves[s.ply].lan;
      set(same ? { ply: s.ply + 1 } : { mode: "review", moves, ply: moves.length, evals: s.evals.slice(0, s.ply + 1), classic: null, outcome: judge(g), hint: null });
      return true;
    }
    set({ moves, ply: moves.length, hint: null, thinking: false, outcome: judge(g) });
    return true;
  },
  go: (ply) => set((s) => ({ ply: Math.max(0, Math.min(s.moves.length, ply)), hint: null })),
  undo: () =>
    set((s) => {
      // take back up to the human's previous turn
      const first = s.start.split(" ")[1] === s.human ? 0 : 1;
      let n = s.moves.length - 1;
      while (n > first && n % 2 !== first) n--;
      n = Math.max(first === 0 ? 0 : 1, n);
      return n >= s.moves.length ? {} : { moves: s.moves.slice(0, n), ply: n, evals: s.evals.slice(0, n + 1), hint: null, thinking: false, outcome: null };
    }),
  resign: () => set((s) => ({ outcome: { score: s.human === "w" ? "0-1" : "1-0", reason: "resign" }, thinking: false, hint: null })),
  record: (ply, moves, e) =>
    set((s) => {
      // the game may have moved on while the engine was thinking
      if (s.moves !== moves && s.moves[ply - 1]?.after !== moves[ply - 1]?.after) return {};
      if ((s.evals[ply]?.depth ?? 0) > e.depth) return {};
      const evals = s.evals.slice();
      evals[ply] = e;
      return { evals };
    }),
}));

export const fenAt = (s: Pick<State, "start" | "moves">, ply: number) => (ply === 0 ? s.start : s.moves[ply - 1].after);
