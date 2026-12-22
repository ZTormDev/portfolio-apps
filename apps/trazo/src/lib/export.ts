import type { Item } from "./model";
import { boundsOf, drawItems } from "./paint";

export async function png(items: Item[], light: number, scale: number): Promise<Blob | null> {
  const b = boundsOf(items, light), w = b.x1 - b.x0, h = b.y1 - b.y0;
  if (!Number.isFinite(w) || w <= 0) return null;
  // Browsers refuse canvases that are too big.
  const k = Math.min(scale, 12000 / Math.max(w, h)), c = document.createElement("canvas");
  c.width = Math.ceil(w * k); c.height = Math.ceil(h * k);
  const ctx = c.getContext("2d")!;
  ctx.setTransform(k, 0, 0, k, -b.x0 * k, -b.y0 * k);
  drawItems(ctx, items, light, null);
  return new Promise((ok) => c.toBlob(ok, "image/png"));
}
export function saveFile(b: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(b);
  a.download = name.replace(/[\\/:*?"<>|]/g, "-");
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
