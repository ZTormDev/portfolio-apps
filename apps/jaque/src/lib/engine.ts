// A small UCI client for Stockfish running in a worker. One search at a time; a new one replaces the old.

export type Line = { pv: string[]; cp: number; mate: number | null }; // white's point of view; mate: moves, signed
export type Info = { depth: number; nps: number; lines: Line[] };
export type Search = { fen: string; moves?: string[]; depth?: number; movetime?: number; lines?: number; elo?: number; signal?: AbortSignal };
export type Result = Info & { best: string | null };

export class Engine {
  private worker: Worker;
  private listener: ((line: string) => void) | null = null;
  private last: Promise<unknown>;
  private options = new Map<string, string>();

  constructor() {
    this.worker = new Worker("/engine/stockfish-19-lite-single.js");
    this.worker.onmessage = (e: MessageEvent<string>) => this.listener?.(e.data);
    this.last = new Promise<void>((resolve) => {
      this.listener = (l) => l === "readyok" && resolve();
      this.worker.postMessage("uci");
      this.worker.postMessage("setoption name Hash value 32");
      this.worker.postMessage("isready");
    });
  }

  private option(name: string, value: string) {
    if (this.options.get(name) === value) return;
    this.options.set(name, value);
    this.worker.postMessage(`setoption name ${name} value ${value}`);
  }

  search(s: Search, onInfo?: (i: Info) => void): Promise<Result | null> {
    const run = this.last.then(
      () =>
        new Promise<Result | null>((resolve) => {
          if (s.signal?.aborted) return resolve(null);
          const flip = (s.fen.split(" ")[1] === "w") === ((s.moves?.length ?? 0) % 2 === 0) ? 1 : -1;
          const info: Info = { depth: 0, nps: 0, lines: [] };
          const stop = () => this.worker.postMessage("stop");
          s.signal?.addEventListener("abort", stop, { once: true });
          this.listener = (l) => {
            if (l.startsWith("bestmove")) {
              s.signal?.removeEventListener("abort", stop);
              const best = l.split(" ")[1];
              resolve(s.signal?.aborted ? null : { ...info, best: best === "(none)" ? null : best });
              return;
            }
            const m = l.match(/^info depth (\d+) .*?multipv (\d+) score (cp|mate) (-?\d+)( \w+bound)?.*? nps (\d+).*? pv (.+)$/);
            if (!m || m[5]) return;
            const v = Number(m[4]) * flip;
            info.lines[Number(m[2]) - 1] = { pv: m[7].trim().split(" "), cp: m[3] === "cp" ? v : Math.sign(v || flip) * 10000, mate: m[3] === "mate" ? v : null };
            info.depth = Number(m[1]);
            info.nps = Number(m[6]);
            if (!s.signal?.aborted) onInfo?.({ ...info, lines: info.lines.filter(Boolean) });
          };
          this.option("MultiPV", String(s.lines ?? 1));
          this.option("UCI_LimitStrength", String(!!s.elo));
          if (s.elo) this.option("UCI_Elo", String(s.elo));
          this.worker.postMessage(`position fen ${s.fen}${s.moves?.length ? ` moves ${s.moves.join(" ")}` : ""}`);
          this.worker.postMessage(`go${s.depth ? ` depth ${s.depth}` : ""}${s.movetime ? ` movetime ${s.movetime}` : ""}`);
        }),
    );
    this.last = run;
    return run;
  }

  dispose() {
    this.worker.terminate();
  }
}

export type Level = { elo: number; key: string; uci?: number; depth?: number; movetime?: number; lines?: number; loose?: number };

/** Below 1400 the engine's own limiter is still too strong, so weak levels see little and choose loosely. */
export const LEVELS: Level[] = [
  { key: "l1", elo: 500, depth: 1, lines: 12, loose: 260 },
  { key: "l2", elo: 900, depth: 3, lines: 8, loose: 110 },
  { key: "l3", elo: 1400, uci: 1400, movetime: 350 },
  { key: "l4", elo: 1800, uci: 1800, movetime: 500 },
  { key: "l5", elo: 2200, uci: 2200, movetime: 700 },
  { key: "l6", elo: 2700, uci: 2700, movetime: 900 },
  { key: "l7", elo: 3300, movetime: 1300 },
];

export async function opponentMove(engine: Engine, level: Level, fen: string, moves: string[], signal: AbortSignal): Promise<string | null> {
  const r = await engine.search({ fen, moves, depth: level.depth, movetime: level.movetime, lines: level.lines, elo: level.uci, signal });
  if (!r) return null;
  if (!level.loose || r.lines.length < 2) return r.best;
  const side = (fen.split(" ")[1] === "w") === (moves.length % 2 === 0) ? 1 : -1;
  const top = Math.max(...r.lines.map((l) => l.cp * side));
  const weight = r.lines.map((l) => Math.exp((l.cp * side - top) / level.loose!));
  let pick = Math.random() * weight.reduce((a, b) => a + b, 0);
  return r.lines.find((_, i) => (pick -= weight[i]) <= 0)?.pv[0] ?? r.best;
}
