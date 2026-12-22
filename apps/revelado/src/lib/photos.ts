import type { Source } from "./engine/engine";
import type { Exif, Photo } from "./types";

const credit = (author: string, es: string, en = es) => ({ author, place: { es, en } });
const pagsa = "Pablo García Saldaña";
const canon = { camera: "Canon EOS 5D Mark III", lens: "24-70mm f/2.8", iso: 160 };

/** Photos of Chile released as CC0. */
export const SAMPLES: Photo[] = [
  { id: "bus", w: 2880, h: 1920, exif: { ...canon, shutter: "1/4000", aperture: 5.6, focal: 35, date: "2015" }, credit: credit(pagsa, "San Pedro de Atacama") },
  { id: "valparaiso", w: 2880, h: 1804, exif: { camera: "Canon EOS 1200D", lens: "18-55mm f/3.5-5.6", iso: 100, shutter: "1/250", aperture: 10, focal: 18, date: "2016" }, credit: credit("Loïc Mermilliod", "Valparaíso") },
  { id: "santiago", w: 2880, h: 1920, exif: { ...canon, shutter: "1/25", aperture: 5.6, focal: 50, date: "2015" }, credit: credit(pagsa, "Santiago") },
  { id: "cuernos", w: 2880, h: 1920, exif: {}, credit: credit("Olga Stalska", "Torres del Paine") },
  { id: "lluvia", w: 2880, h: 1706, exif: {}, credit: credit("Todd Diemer", "Noche de lluvia", "Rainy night") },
  { id: "puerta", w: 2880, h: 2160, exif: { camera: "Kodak EasyShare Z990", iso: 125, shutter: "1/320", aperture: 4, focal: 20.2, date: "2016" }, credit: credit("Yan Viveros", "Victoria, Araucanía") },
  { id: "flamenco", w: 2880, h: 1920, exif: { ...canon, shutter: "1/6400", aperture: 4.5, focal: 70, date: "2015" }, credit: credit(pagsa, "Salar de Atacama") },
  { id: "ruta", w: 2880, h: 1920, exif: {}, credit: credit(pagsa, "Altiplano") },
  { id: "pinguinos", w: 2880, h: 1920, exif: {}, credit: credit("Loïc Mermilliod", "Isla Magdalena", "Magdalena Island") },
].map(({ w, h, id, ...p }) => ({ ...p, id, name: p.credit.place.es, width: w, height: h, url: `/photos/${id}.jpg`, thumb: `/photos/${id}-s.jpg` }));

const RAW = /\.(cr2|cr3|nef|nrw|arw|sr2|raf|dng|orf|rw2|pef|srw|x3f|3fr|iiq|erf|mrw)$/i;
export const ACCEPT = "image/jpeg,image/png,image/webp,image/avif,.cr2,.cr3,.nef,.nrw,.arw,.raf,.dng,.orf,.rw2,.pef,.srw";
export const isRaw = (name: string) => RAW.test(name);
export const isPhoto = (f: File) => f.type.startsWith("image/") || isRaw(f.name);

export type Decoded = { source: Source; width: number; height: number; air: number[]; tones: Tones; thumb: Blob | null; exif?: Exif };
/** Encoded luminance percentiles and mean colour: what the automatic correction looks at. */
export type Tones = { p1: number; p10: number; p50: number; p90: number; p99: number; mean: number[]; chroma: number };

export async function decode(blob: Blob, name: string, limit: number): Promise<Decoded> {
  if (isRaw(name)) return decodeRaw(blob);
  let image = await createImageBitmap(blob);
  const long = Math.max(image.width, image.height);
  if (long > limit) {
    const k = limit / long;
    const small = await createImageBitmap(image, { resizeWidth: Math.round(image.width * k), resizeHeight: Math.round(image.height * k), resizeQuality: "high" });
    image.close();
    image = small;
  }
  const { data, canvas } = shrink(image, image.width, image.height);
  return { source: { image }, width: image.width, height: image.height, ...study(data), thumb: await toBlob(canvas) };
}

function shrink(image: CanvasImageSource, w: number, h: number) {
  const k = 300 / Math.max(w, h);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w * k));
  canvas.height = Math.max(1, Math.round(h * k));
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return { canvas, data: ctx.getImageData(0, 0, canvas.width, canvas.height) };
}
const toBlob = (c: HTMLCanvasElement) => new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.8));

const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const encoded = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

/** Tone percentiles, and the colour of the air: the brightest place where even the darkest channel is bright. */
function study({ data, width, height }: ImageData): { air: number[]; tones: Tones } {
  const n = width * height;
  const lum = new Float32Array(n);
  const dark: [number, number][] = [];
  const mean = [0, 0, 0];
  let chroma = 0;
  for (let i = 0; i < n; i++) {
    const [r, g, b] = [data[i * 4] / 255, data[i * 4 + 1] / 255, data[i * 4 + 2] / 255];
    lum[i] = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    mean[0] += r / n;
    mean[1] += g / n;
    mean[2] += b / n;
    chroma += (Math.max(r, g, b) - Math.min(r, g, b)) / n;
    dark.push([Math.min(r, g, b), i]);
  }
  const sorted = Float32Array.from(lum).sort();
  const at = (p: number) => sorted[Math.min(n - 1, Math.floor(p * n))];
  dark.sort((a, b) => b[0] - a[0]);
  const top = dark.slice(0, Math.max(8, Math.round(n * 0.004)));
  const air = [0, 1, 2].map((c) => Math.max(0.3, Math.min(1, linear(top.reduce((s, [, i]) => s + data[i * 4 + c] / 255, 0) / top.length))));
  return { air, tones: { p1: at(0.01), p10: at(0.1), p50: at(0.5), p90: at(0.9), p99: at(0.99), mean, chroma } };
}

/** Camera files, demosaiced by LibRaw in a worker and kept in linear 16 bits. */
async function decodeRaw(blob: Blob): Promise<Decoded> {
  const worker = new Worker("/raw/worker.js", { type: "module" });
  let id = 0;
  const call = <T,>(fn: string, ...args: unknown[]) =>
    new Promise<T>((resolve, reject) => {
      const mine = id++;
      const on = ({ data }: MessageEvent) => {
        if (data?.id !== mine) return;
        worker.removeEventListener("message", on);
        if (data.error) reject(new Error(data.error));
        else resolve(data.out as T);
      };
      worker.addEventListener("message", on);
      worker.addEventListener("error", () => reject(new Error("raw")), { once: true });
      worker.postMessage({ id: mine, fn, args }, args.filter((a): a is Uint8Array => a instanceof Uint8Array).map((a) => a.buffer));
    });
  try {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    await call("open", bytes, { outputBps: 16, gamm: [1, 1], noAutoBright: true, useCameraWb: true, outputColor: 1, userQual: 3, highlight: 0, halfSize: blob.size > 60e6 });
    type Meta = { camera_make?: string; camera_model?: string; iso_speed?: number; shutter?: number; aperture?: number; focal_len?: number; timestamp?: number };
    const meta = await call<Meta>("metadata", false);
    const out = await call<{ width: number; height: number; colors: number; bits: number; data: Uint16Array | Uint8Array }>("imageData");
    const { width, height } = out;
    const px = out.data instanceof Uint16Array ? out.data : new Uint16Array(out.data.buffer, out.data.byteOffset, out.data.byteLength >> 1);
    const table = halves();
    const half = new Uint16Array(width * height * 4);
    for (let i = 0, j = 0; j < half.length; i += 3, j += 4) {
      half[j] = table[px[i]];
      half[j + 1] = table[px[i + 1]];
      half[j + 2] = table[px[i + 2]];
      half[j + 3] = 0x3c00;
    }
    // a camera meters for the middle grey, so lift the typical tone to where a developed photo has it
    const small = Math.max(1, Math.round(Math.max(width, height) / 300));
    const w = Math.floor(width / small);
    const h = Math.floor(height / small);
    const lum: number[] = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) lum.push(px[(y * small * width + x * small) * 3 + 1] / 65535);
    const mid = Math.exp(lum.reduce((s, v) => s + Math.log(v + 0.0005), 0) / lum.length);
    const gain = Math.max(1, Math.min(8, 0.16 / mid));
    const image = new ImageData(w, h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = (y * small * width + x * small) * 3;
        for (let c = 0; c < 3; c++) image.data[(y * w + x) * 4 + c] = 255 * encoded(Math.min(1, soft((px[i + c] / 65535) * gain)));
        image.data[(y * w + x) * 4 + 3] = 255;
      }
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    canvas.getContext("2d")!.putImageData(image, 0, 0);
    const exif: Exif = {
      camera: tidy([meta?.camera_make, meta?.camera_model]),
      iso: meta?.iso_speed || undefined,
      shutter: shutter(meta?.shutter),
      aperture: meta?.aperture ? Math.round(meta.aperture * 10) / 10 : undefined,
      focal: meta?.focal_len || undefined,
    };
    return { source: { half, w: width, h: height, gain }, width, height, ...study(image), thumb: await toBlob(canvas), exif };
  } finally {
    worker.terminate();
  }
}
const soft = (x: number) => (x < 0.6 ? x : 1 - 0.4 * Math.exp(-(x - 0.6) / 0.4));

let table: Uint16Array | null = null;
/** 16-bit integers (0…1) to half floats. */
function halves() {
  if (table) return table;
  table = new Uint16Array(65536);
  for (let i = 1; i < 65536; i++) {
    const v = i / 65535;
    const e = Math.floor(Math.log2(v));
    table[i] = e < -14 ? Math.round(v * 2 ** 24) : ((e + 15) << 10) + Math.round((v / 2 ** e - 1) * 1024);
  }
  return table;
}

const tidy = (parts: (string | undefined)[]) => {
  const [make, model] = parts.map((p) => p?.trim());
  if (!model) return make || undefined;
  const brand = make?.split(/\s+/)[0] ?? "";
  const nice = brand.length > 4 ? brand[0] + brand.slice(1).toLowerCase() : brand;
  return model.toLowerCase().startsWith(brand.toLowerCase()) ? model : `${nice} ${model}`.trim();
};
const shutter = (s?: number) => (!s ? undefined : s >= 0.4 ? `${Math.round(s * 10) / 10}s` : `1/${Math.round(1 / s)}`);

export async function readExif(file: Blob): Promise<Exif> {
  try {
    const { default: exifr } = await import("exifr");
    const d = await exifr.parse(file, ["Make", "Model", "LensModel", "ISO", "ExposureTime", "FNumber", "FocalLength", "DateTimeOriginal"]);
    if (!d) return {};
    return {
      camera: tidy([d.Make, d.Model]),
      lens: d.LensModel,
      iso: typeof d.ISO === "number" ? d.ISO : undefined,
      shutter: shutter(d.ExposureTime),
      aperture: d.FNumber,
      focal: d.FocalLength,
      date: d.DateTimeOriginal instanceof Date ? String(d.DateTimeOriginal.getFullYear()) : undefined,
    };
  } catch {
    return {};
  }
}
