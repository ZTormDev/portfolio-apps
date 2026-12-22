import type { Hour } from "@/draw/palette";

/** Times and points for gold, silver and bronze. */
export type Goals = { time: [number, number, number]; score: [number, number, number] };
/** Stretches of the real road, in metres from the start of the data. A clean descent with one good slide per hairpin is worth gold. */
export type Stage = { id: string; from: number; to: number; dry: Goals; snow: Goals };
export const STAGES: Stage[] = [
  { id: "primeras", from: 4440, to: 6090, dry: { time: [73, 78, 89], score: [6000, 4000, 2000] }, snow: { time: [88, 95, 106], score: [20000, 12500, 6500] } },
  { id: "caracoles", from: 4440, to: 8050, dry: { time: [168, 178, 205], score: [18000, 11000, 5500] }, snow: { time: [205, 219, 244], score: [52000, 32000, 17000] } },
  { id: "portillo", from: 300, to: 2720, dry: { time: [99, 106, 120], score: [7500, 4500, 2000] }, snow: { time: [118, 126, 141], score: [27000, 17000, 8000] } },
  { id: "entera", from: 120, to: 8050, dry: { time: [314, 331, 385], score: [26000, 17000, 8500] }, snow: { time: [377, 400, 446], score: [95000, 60000, 30000] } },
];
export const HOURS: Hour[] = ["tarde", "manana", "noche", "nieve"];
export const stageOf = (id: string) => STAGES.find((s) => s.id === id) ?? STAGES[0];
export const goalsOf = (id: string, hour: Hour) => stageOf(id)[hour === "nieve" ? "snow" : "dry"];
