export type Lang = "es" | "en";

export type RingId =
  | "exposure" | "contrast" | "highlights" | "shadows" | "whites" | "blacks"
  | "temp" | "tint" | "vibrance" | "saturation"
  | "clarity" | "texture" | "dehaze" | "sharpen"
  | "film" | "grain" | "halo" | "vignette";

/** hue, saturation and lightness of one of the eight colour families, each −100…100 */
export type Mix = [number, number, number];

/** Crop frame. Centre and size are fractions of the photo after its quarter turns; angle in degrees. */
export type Crop = { cx: number; cy: number; w: number; h: number; angle: number; turns: number; flip: boolean };

/** One pass of the dodge (+) or burn (−) tool. Points are fractions of the photo as shot. */
export type Stroke = { stops: number; radius: number; edges: boolean; points: number[] };

export type Edit = {
  rings: Record<RingId, number>;
  /** offset of each of the eleven zones, −1…1 */
  zones: number[];
  mix: Mix[];
  stock: string;
  crop: Crop;
  strokes: Stroke[];
};

export type Exif = { camera?: string; lens?: string; iso?: number; shutter?: string; aperture?: number; focal?: number; date?: string };

export type Photo = {
  id: string;
  name: string;
  /** set for the photos that come with the app */
  url?: string;
  credit?: { author: string; place: { es: string; en: string } };
  thumb: string;
  width: number;
  height: number;
  exif: Exif;
  raw?: boolean;
};
