// Icons painted with the same brush as the signs.
import { dress, outline } from "@/lib/brush";
import { Geo, sample, subsGeo } from "@/lib/geo";
import type { Tip } from "@/lib/model";
import { way } from "@/lib/samples";
import { shapeSubs } from "@/lib/shapes";

type P = [number, number];
const stroke = (w: number, tip: Tip, ...p: P[]) => outline(dress(sample(way(...p)[0], 1.6), w, tip)).svg(2);
const vine = () => stroke(6.2, "filete", [3.5, 30], [4, 18], [12, 8], [23, 8], [27, 16], [21, 22], [15, 18], [18, 14.5]) + stroke(6.5, "gota", [6, 15], [3, 9], [5, 2.5]) + stroke(6, "gota", [13, 8], [14, 3.5], [20, 1.5]) + stroke(6, "gota", [5, 25], [12, 26], [16, 29.5]);
const flower = () => { const g = new Geo(); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; g.dot(16 + Math.cos(a) * 7.6, 16 + Math.sin(a) * 7.6, 5, 4.4, a); } return g.svg(2); };
const move = (d: string) => d;

export const ART = {
  pick: move("M8 3.5L8 26.5L13.4 21.2L17 29L20.9 27.2L17.3 19.6L25 19.2Z"),
  nodes: stroke(3.4, "parejo", [7, 24], [9, 11], [23, 20], [25, 8]) + "M3.5 21h6.5v6.5h-6.5zM22 4.5h6.500v6.500h-6.500z",
  pen: "M16 2.500C18.500 9 23.500 13 23.500 18.500L20.200 25H11.800L8.500 18.500C8.500 13 13.500 9 16 2.500ZM15.300 8V16.200A2.400 2.400 0 1 0 16.700 16.200V8ZM11.500 26.500H20.500V29.500H11.500Z",
  brush: stroke(5.4, "latigo", [15, 17.500], [21, 10], [28, 3]) + stroke(9.500, "gota", [3.500, 29], [8, 25], [14, 18.500]),
  vine: vine(),
  word: stroke(5.400, "latigo", [15.800, 3.500], [11, 16], [4.500, 28]) + stroke(6.800, "gota", [15, 4], [20, 16], [26, 27.500]) + stroke(3.600, "filete", [8.500, 19.500], [15, 18.200], [22, 19.500]),
  drop: "M20.200 4.800A4.700 4.700 0 0 1 27.200 11.800L23.600 15.400L16.600 8.400ZM15 8.800L23.200 17L21.400 18.800L13.200 10.600ZM13.800 13.200L18.800 18.200L10.600 26.400L5.200 28.600L3.400 26.800L5.600 21.400Z",
  rect: subsGeo(shapeSubs({ type: "rect", w: 25, h: 20, r: 5, corner: "scoop" })).shift(16, 16).svg(2),
  oval: new Geo().dot(16, 16, 12.500, 9.500).svg(2),
  star: subsGeo(shapeSubs({ type: "star", w: 27, h: 27, points: 5, deep: 0.54, soft: 0 })).shift(16, 17).svg(2),
  flower: flower(),
  band: "M7 9H25V20H7ZM1.500 13H5.500V23H11V25.500H1.500L4.500 19.200ZM30.500 13H26.500V23H21V25.500H30.500L27.500 19.200Z",
  undo: "M12 5L4 12.500L12 20V15.200C19 14.500 23.500 17 26 25C27.500 14.500 21 9.500 12 9.600Z",
  play: stroke(4, "filete", [4, 25], [10, 8], [17, 22], [27, 9]) + "M25 3L31 9L23 12Z",
  save: "M13.600 4H18.400V14H24L16 23L8 14H13.600ZM5 25.500H27V29H5Z",
  eye: "M16 7C23 7 28 12.500 30 16C28 19.500 23 25 16 25C9 25 4 19.500 2 16C4 12.500 9 7 16 7ZM16 11A5 5 0 1 0 16.010 11ZM16 13.600A2.400 2.400 0 1 1 15.990 13.600Z",
  shut: stroke(3.200, "parejo", [3, 14], [16, 22], [29, 14]) + stroke(2.600, "parejo", [9, 20], [7, 24]) + stroke(2.600, "parejo", [16, 22], [16, 26.500]) + stroke(2.600, "parejo", [23, 20], [25, 24]),
  lock: "M10 14V10A6 6 0 0 1 22 10V14H25V28H7V14ZM13 14H19V10A3 3 0 0 0 13 10Z",
  open: "M10 14V8A6 6 0 0 1 21.500 6L18.700 7.200A3 3 0 0 0 13 8V14H25V28H7V14Z",
  plus: "M14 5H18V14H27V18H18V27H14V18H5V14H14Z",
  minus: "M5 14H27V18H5Z",
  fit: "M4 4H12V7.500H7.500V12H4ZM20 4H28V12H24.500V7.500H20ZM4 20H7.500V24.500H12V28H4ZM24.500 20H28V28H20V24.500H24.500Z",
  cross: "M7 4.500L16 13.500L25 4.500L27.500 7L18.500 16L27.500 25L25 27.500L16 18.500L7 27.500L4.500 25L13.500 16L4.500 7Z",
  bin: "M12 3H20V6H27V9.500H5V6H12ZM7 11.500H25L23.500 29H8.500Z",
  down: "M5 11H27L16 23Z",
  left: "M4 3H7.500V29H4ZM10 8H27V13.500H10ZM10 18.500H20V24H10Z",
  center: "M14.250 3H17.750V8H26V13.500H17.750V18.500H22V24H17.750V29H14.250V24H10V18.500H14.250V13.500H6V8H14.250Z",
  spread: "M4 4H7.500V28H4ZM24.500 4H28V28H24.500ZM11.500 9H20.500V23H11.500Z",
  flip: "M14.700 3H17.300V29H14.700ZM12 8V24H2ZM20 8L30 24H20Z",
  up: "M16 4L27 16H20V28H12V16H5Z",
  group: "M3 3H18V10H10V18H3ZM13 13H29V29H13Z",
  twin: "M4 4H20V9H9V20H4ZM12 12H28V28H12Z",
  unite: "M3 3H20V12H29V29H12V20H3Z",
  subtract: "M3 3H20V11H11V20H3ZM13 13H29V29H13ZM15.500 15.500V26.500H26.500V15.500Z",
  intersect: "M3 3H20V12H29V29H12V20H3ZM5.500 5.500V17.500H12V12H17.500V5.500ZM20 14.500V20H14.500V26.500H26.500V14.500Z",
  exclude: "M3 3H20V12H29V29H12V20H3ZM12 12V20H20V12Z",
} as const;
export type Art = keyof typeof ART;
export const Icon = ({ name, size = 22, turn = 0 }: { name: Art; size?: number; turn?: number }) => (
  <svg viewBox="0 0 32 32" width={size} height={size} fill="currentColor" fillRule={["pen", "eye", "lock", "subtract", "intersect", "exclude"].includes(name) ? "evenodd" : "nonzero"} style={turn ? { rotate: `${turn}deg` } : undefined} aria-hidden><path d={ART[name]} /></svg>
);
export const TipArt = ({ tip }: { tip: Tip }) => <svg viewBox="0 0 60 24" width="48" height="20" style={{ maxWidth: "100%" }} fill="currentColor" aria-hidden><path d={stroke(9, tip, [5, 17], [20, 7], [38, 16], [55, 8])} /></svg>;
