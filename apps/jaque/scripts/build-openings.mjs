// Turns the Lichess opening list (CC0, github.com/lichess-org/chess-openings) into a lookup by position.
//   node scripts/build-openings.mjs   ->   public/openings.json  { "<placement> <turn>": "C41|Philidor Defense" }
import { writeFileSync } from "node:fs";
import { Chess } from "chess.js";

const out = {};
for (const f of "abcde") {
  const tsv = await fetch(`https://raw.githubusercontent.com/lichess-org/chess-openings/master/${f}.tsv`).then((r) => r.text());
  for (const line of tsv.trim().split("\n").slice(1)) {
    const [eco, name, pgn] = line.split("\t");
    const game = new Chess();
    game.loadPgn(pgn);
    out[game.fen().split(" ").slice(0, 2).join(" ")] = `${eco}|${name}`;
  }
}
writeFileSync(new URL("../public/openings.json", import.meta.url), JSON.stringify(out));
console.log(Object.keys(out).length, "positions");
