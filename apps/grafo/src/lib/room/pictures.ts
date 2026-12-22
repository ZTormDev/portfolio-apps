import { DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, RGBAFormat, UnsignedByteType } from "three";

/** Pictures of the articles, one per layer of a single texture, so every plate is drawn in one call. */
export class Pictures {
  texture: DataArrayTexture;
  private layer = new Map<string, number>();
  private ready = new Map<string, number>();
  private free: number[];
  private pen: CanvasRenderingContext2D;
  private line: string[] = [];
  private busy = 0;

  constructor(private size: number, layers: number, anisotropy: number) {
    this.texture = new DataArrayTexture(new Uint8Array(size * size * layers * 4), size, size, layers);
    Object.assign(this.texture, { format: RGBAFormat, type: UnsignedByteType, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, anisotropy });
    this.texture.needsUpdate = true;
    this.free = Array.from({ length: layers }, (_, i) => layers - 1 - i);
    const c = document.createElement("canvas");
    c.width = c.height = size;
    this.pen = c.getContext("2d", { willReadFrequently: true })!;
  }

  /** Layer of a picture, or -1 while it is not there. `since` is when it arrived. */
  get(url: string | null) {
    const since = url ? this.ready.get(url) : undefined;
    return since === undefined ? null : { layer: this.layer.get(url!)!, since };
  }

  /** Keeps these pictures and lets the rest go. */
  want(urls: string[]) {
    const keep = new Set(urls);
    for (const [url, l] of this.layer)
      if (!keep.has(url)) {
        this.layer.delete(url);
        this.ready.delete(url);
        this.free.push(l);
      }
    this.line = [];
    for (const url of keep) {
      if (this.layer.has(url) || !this.free.length) continue;
      this.layer.set(url, this.free.pop()!);
      this.line.push(url);
    }
    this.next();
  }

  private next() {
    while (this.busy < 6 && this.line.length) {
      const url = this.line.shift()!;
      this.busy++;
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.decoding = "async";
      img.onload = () => {
        this.put(url, img);
        this.busy--;
        this.next();
      };
      img.onerror = () => {
        this.busy--;
        this.next();
      };
      img.src = url;
    }
  }

  private put(url: string, img: HTMLImageElement) {
    const l = this.layer.get(url);
    if (l === undefined) return;
    const { size, pen } = this;
    pen.fillStyle = "#fff";
    pen.fillRect(0, 0, size, size);
    const k = size / Math.min(img.naturalWidth, img.naturalHeight);
    const w = img.naturalWidth * k;
    const h = img.naturalHeight * k;
    // faces live in the upper part of a portrait
    pen.imageSmoothingQuality = "high";
    pen.drawImage(img, (size - w) / 2, (size - h) * 0.16, w, h);
    const { data } = pen.getImageData(0, 0, size, size);
    tone(data);
    (this.texture.image.data as Uint8Array).set(data, l * size * size * 4);
    this.texture.addLayerUpdate(l);
    this.texture.needsUpdate = true;
    this.ready.set(url, performance.now());
  }

  dispose() {
    this.line = [];
    this.texture.dispose();
  }
}

/** Leaves in the alpha channel the tone for the one-ink print: levels stretched, and half way to an even histogram. */
function tone(data: Uint8ClampedArray) {
  const bins = new Uint32Array(256);
  const n = data.length / 4;
  for (let i = 0; i < data.length; i += 4) bins[(data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8]++;
  const sum = new Float32Array(256);
  for (let i = 0, s = 0; i < 256; i++) sum[i] = (s += bins[i]) / n;
  const low = Math.max(0, sum.findIndex((v) => v > 0.02));
  const high = Math.max(low + 40, sum.findIndex((v) => v > 0.97));
  const map = sum.map((v, i) => 255 * (0.62 * Math.min(1, Math.max(0, (i - low) / (high - low))) + 0.38 * v));
  for (let i = 0; i < data.length; i += 4) data[i + 3] = map[(data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8];
}
