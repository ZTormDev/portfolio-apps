import { useEffect, useState } from "react";
import { localSan, type Copy } from "@/lib/i18n";
import type { Lang } from "@/lib/store";

type Reply = { white: number; draws: number; black: number; moves: { san: string; white: number; draws: number; black: number }[] };
const seen = new Map<string, Reply>();

/** What masters played from here (Lichess opening explorer). */
export function Masters({ fen, t, lang, onPick }: { fen: string; t: Copy; lang: Lang; onPick: (san: string) => void }) {
  const [got, setGot] = useState<{ fen: string; reply: Reply } | null>(null);
  useEffect(() => {
    const ctrl = new AbortController();
    const load = async () => {
      try {
        let reply = seen.get(fen);
        if (!reply) {
          const r = await fetch(`https://explorer.lichess.ovh/masters?fen=${encodeURIComponent(fen)}&moves=4&topGames=0`, { signal: ctrl.signal });
          if (!r.ok) return;
          reply = (await r.json()) as Reply;
          seen.set(fen, reply);
        }
        if (!ctrl.signal.aborted) setGot({ fen, reply });
      } catch {
        // offline or rate limited: the panel stays empty
      }
    };
    const id = setTimeout(load, seen.has(fen) ? 0 : 450);
    return () => {
      clearTimeout(id);
      ctrl.abort();
    };
  }, [fen]);

  const r = got?.reply;
  const total = r ? r.white + r.draws + r.black : 0;
  if (!r || total < 5) return null;
  const n = new Intl.NumberFormat(lang === "es" ? "es-CL" : "en-US");
  return (
    <section className={got.fen === fen ? "" : "opacity-60"}>
      <h2 className="flex items-baseline justify-between gap-3 text-[13px] font-semibold">
        {t.masters}
        <span className="font-normal">
          {n.format(total)} {t.games}
        </span>
      </h2>
      <ul className="mt-1.5">
        {r.moves.map((m) => {
          const k = m.white + m.draws + m.black;
          return (
            <li key={m.san}>
              <button type="button" disabled={got.fen !== fen} onClick={() => onPick(m.san)} className="grid w-full grid-cols-[52px_44px_1fr] items-center gap-1 py-[3px] text-left text-[14px] enabled:hover:bg-ink/10">
                <b className="font-display font-bold">{localSan(m.san, lang)}</b>
                <span>{Math.round((k / total) * 100)} %</span>
                <span className="flex h-3 border border-ink" title={`${t.white} ${m.white}, ${t.draw} ${m.draws}, ${t.black} ${m.black}`}>
                  <span className="bg-[#fff8e6]" style={{ width: `${(m.white / k) * 100}%` }} />
                  <span className="bg-[#a87b3a]" style={{ width: `${(m.draws / k) * 100}%` }} />
                  <span className="flex-1 bg-ink" />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
