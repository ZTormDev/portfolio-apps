import { Chess } from "chess.js";
import { useEffect, useRef, useState } from "react";
import { Engine, LEVELS, opponentMove, type Info } from "@/lib/engine";
import { fenAt, useGame } from "@/lib/store";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** One engine studies the position on the board, then the rest of the game, then goes deeper. */
export function useAnalyst() {
  const engine = useRef<Engine | null>(null);
  const [live, setLive] = useState<{ fen: string; info: Info } | null>(null);
  const { start, moves, ply, mode, outcome } = useGame();
  const whole = mode !== "play" || outcome !== null;

  useEffect(() => {
    engine.current = new Engine();
    return () => engine.current?.dispose();
  }, []);

  useEffect(() => {
    const ctrl = new AbortController();
    const { signal } = ctrl;
    const { record } = useGame.getState();
    const s = { start, moves };
    const settled = (at: number) => {
      const g = new Chess(fenAt(s, at));
      if (!g.isGameOver()) return false;
      const mate = g.isCheckmate();
      record(at, moves, { pv: [], cp: mate ? (g.turn() === "w" ? -10000 : 10000) : 0, mate: mate ? 0 : null, depth: 99 });
      return true;
    };
    const look = async (at: number, depth: number, lines: number) => {
      const fen = fenAt(s, at);
      const here = at === ply;
      const r = await engine.current!.search({ fen, depth, lines, signal }, (info) => {
        if (!here || info.depth < 5) return;
        setLive({ fen, info });
        if (info.depth > 7) record(at, moves, { ...info.lines[0], depth: info.depth });
      });
      if (r?.lines[0]) record(at, moves, { ...r.lines[0], depth: r.depth });
    };
    (async () => {
      await wait(60);
      const over = settled(ply);
      if (!over) await look(ply, 13, 3);
      if (whole) {
        const order = moves.map((_, i) => i + 1).concat(0);
        order.sort((a, b) => Math.abs(a - ply - 0.2) - Math.abs(b - ply - 0.2));
        for (const at of order) {
          if (signal.aborted) return;
          if (at !== ply && (useGame.getState().evals[at]?.depth ?? 0) < 12 && !settled(at)) await look(at, 12, 1);
        }
      }
      if (!over && !signal.aborted) await look(ply, whole ? 22 : 18, 3);
    })();
    return () => ctrl.abort();
  }, [start, moves, ply, whole]);

  return live;
}

/** The other engine is the rival. */
export function useOpponent() {
  const engine = useRef<Engine | null>(null);
  const { mode, start, moves, human, level, outcome } = useGame();
  useEffect(
    () => () => {
      engine.current?.dispose();
      engine.current = null;
    },
    [],
  );
  useEffect(() => {
    if (mode !== "play" || outcome || !human) return;
    const fen = moves.length ? moves[moves.length - 1].after : start;
    if (fen.split(" ")[1] === human) return;
    const ctrl = new AbortController();
    const { set, play, go } = useGame.getState();
    set({ thinking: true });
    engine.current ??= new Engine();
    const history = moves.map((m) => m.lan);
    Promise.all([opponentMove(engine.current, LEVELS[level], start, history, ctrl.signal), wait(650)]).then(([m]) => {
      if (ctrl.signal.aborted || !m) return;
      go(moves.length); // the player may be browsing earlier moves
      play(m.slice(0, 2) as never, m.slice(2, 4) as never, m[4] as never);
    });
    return () => ctrl.abort();
  }, [mode, start, moves, human, level, outcome]);
}
