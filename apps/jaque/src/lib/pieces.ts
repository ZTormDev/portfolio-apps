import { BufferAttribute, BufferGeometry } from "three";
import type { PieceSymbol } from "chess.js";

/** The models written by scripts/build-pieces.py: positions, normals with baked occlusion, indices. */
export type Pieces = Record<PieceSymbol, { geometry: BufferGeometry; height: number }>;

let cache: Promise<Pieces> | null = null;

export function loadPieces() {
  return (cache ??= fetch("/pieces.bin")
    .then((r) => r.arrayBuffer())
    .then((buf) => {
      const text = new DataView(buf).getUint32(0, true);
      const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, text))) as Record<string, { at: number; vertices: number; indices: number; height: number }>;
      const start = 4 + text;
      const out = {} as Pieces;
      for (const [name, h] of Object.entries(header)) {
        const at = start + h.at;
        const packed = new Int16Array(buf, at, h.vertices * 3);
        const position = Float32Array.from(packed, (v) => v / 20000);
        let p = h.at + h.vertices * 6;
        p += -p & 3;
        const extra = new Int8Array(buf, start + p, h.vertices * 4);
        const normal = new Int8Array(h.vertices * 4);
        const ao = new Uint8Array(h.vertices);
        for (let i = 0; i < h.vertices; i++) {
          normal.set(extra.subarray(i * 4, i * 4 + 3), i * 4);
          ao[i] = 128 + extra[i * 4 + 3];
        }
        const g = new BufferGeometry();
        g.setAttribute("position", new BufferAttribute(position, 3));
        // stride of four bytes keeps the GPU aligned; the shader only reads xyz
        g.setAttribute("normal", new BufferAttribute(Float32Array.from({ length: h.vertices * 3 }, (_, i) => normal[((i / 3) | 0) * 4 + (i % 3)] / 127), 3));
        g.setAttribute("ao", new BufferAttribute(ao, 1, true));
        g.setIndex(new BufferAttribute(new Uint16Array(buf, start + p + h.vertices * 4, h.indices), 1));
        g.computeBoundingSphere();
        out[name as PieceSymbol] = { geometry: g, height: h.height };
      }
      return out;
    }));
}
