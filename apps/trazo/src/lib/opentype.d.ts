declare module "opentype.js" {
  export type Command = { type: "M" | "L" | "C" | "Q" | "Z"; x: number; y: number; x1: number; y1: number; x2: number; y2: number };
  export type Glyph = { advanceWidth: number; getPath(x: number, y: number, size: number): { commands: Command[] } };
  export type Font = { unitsPerEm: number; stringToGlyphs(text: string): Glyph[]; getKerningValue(a: Glyph, b: Glyph): number };
  export function parse(data: ArrayBuffer): Font;
}
