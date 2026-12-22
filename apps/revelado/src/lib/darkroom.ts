import type { Engine } from "./engine/engine";

/** The one WebGL engine of the page, for whoever needs it outside the stage (export, film strips). */
export const darkroom: { engine: Engine | null; films: ((d: Uint8ClampedArray, w: number, h: number) => void) | null } = { engine: null, films: null };
