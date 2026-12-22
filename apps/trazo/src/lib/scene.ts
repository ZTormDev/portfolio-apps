// What is happening on the sheet right now: drafts, guides and handles. It changes too fast for React.
import type { Box, Knot } from "./geo";
import type { Item } from "./model";
import type { Guide } from "./snap";

export type Pen = { k: Knot[]; closed: boolean; hover: { x: number; y: number } | null };
export const scene = {
  draft: null as Item | null,
  guides: [] as Guide[],
  marquee: null as Box | null,
  hover: null as string | null,
  pen: null as Pen | null,
  /** Chosen node of the item being edited: which line and which point. */
  node: null as { sub: number; i: number } | null,
  /** Pointer over the sheet, −1 to 1, for the reflection. */
  eye: [0, 0] as [number, number],
  busy: false,
  tick: 0,
};
export const poke = () => { scene.tick++; };
