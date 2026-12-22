export type Lang = "es" | "en";

const es = {
  tagline: "Monitor sísmico global",
  period: "Últimos 30 días · M ≥ 2,5",
  events: "sismos",
  strong: "de M 5 o más",
  largest: "mayor magnitud",
  energy: "energía liberada",
  loading: "Descargando el catálogo del USGS",
  error: "No se pudo descargar el catálogo del USGS.",
  retry: "Reintentar",
  columns: "Columnas",
  points: "Puntos",
  density: "Densidad",
  plates: "Placas",
  globe: "Globo",
  flat: "Plano",
  view: "Vista",
  minMag: "Magnitud mínima",
  depth: "Profundidad",
  shallow: "Superficial",
  intermediate: "Intermedio",
  deep: "Profundo",
  list: "Eventos",
  recent: "Recientes",
  strongest: "Más fuertes",
  empty: "Ningún sismo con estos filtros.",
  gr: "Ley de Gutenberg–Richter",
  grNote: "Por cada grado de magnitud que sube, los sismos son unas {x} veces menos frecuentes.",
  grAxis: "Sismos de magnitud ≥ M (escala log)",
  observed: "observado",
  fit: "ajuste",
  few: "Muy pocos sismos para calcular el ajuste.",
  play: "Reproducir",
  pause: "Pausar",
  now: "Ahora",
  live: "En vivo",
  replay: "Repetición",
  speed: "horas/s",
  scrub: "Momento de la repetición",
  km: "km",
  time: "Hora local",
  coords: "Coordenadas",
  felt: "Reportes de personas",
  stations: "Estaciones",
  released: "Energía",
  tnt: "de TNT",
  status: "Estado",
  reviewed: "Revisado",
  automatic: "Automático",
  tsunami: "Evaluado por riesgo de tsunami",
  nearby: "A menos de 200 km",
  nearbyN: "sismos en el mes",
  official: "Ficha del USGS",
  close: "Cerrar",
  code: "Código",
  data: "Datos",
  newQuake: "Nuevo sismo",
  drum: "Registro del mes",
  filters: "Filtros",
};

export type Copy = typeof es;

const en: Copy = {
  tagline: "Global earthquake monitor",
  period: "Last 30 days · M ≥ 2.5",
  events: "earthquakes",
  strong: "of M 5 or more",
  largest: "largest magnitude",
  energy: "energy released",
  loading: "Downloading the USGS catalog",
  error: "The USGS catalog could not be downloaded.",
  retry: "Try again",
  columns: "Columns",
  points: "Points",
  density: "Density",
  plates: "Plates",
  globe: "Globe",
  flat: "Flat",
  view: "View",
  minMag: "Minimum magnitude",
  depth: "Depth",
  shallow: "Shallow",
  intermediate: "Intermediate",
  deep: "Deep",
  list: "Events",
  recent: "Latest",
  strongest: "Strongest",
  empty: "No earthquakes match these filters.",
  gr: "Gutenberg–Richter law",
  grNote: "For each step up in magnitude, earthquakes are about {x} times less frequent.",
  grAxis: "Earthquakes of magnitude ≥ M (log scale)",
  observed: "observed",
  fit: "fit",
  few: "Too few earthquakes to compute the fit.",
  play: "Play",
  pause: "Pause",
  now: "Now",
  live: "Live",
  replay: "Replay",
  speed: "hours/s",
  scrub: "Replay position",
  km: "km",
  time: "Local time",
  coords: "Coordinates",
  felt: "Felt reports",
  stations: "Stations",
  released: "Energy",
  tnt: "of TNT",
  status: "Status",
  reviewed: "Reviewed",
  automatic: "Automatic",
  tsunami: "Evaluated for tsunami risk",
  nearby: "Within 200 km",
  nearbyN: "earthquakes this month",
  official: "USGS event page",
  close: "Close",
  code: "Code",
  data: "Data",
  newQuake: "New earthquake",
  drum: "Record of the month",
  filters: "Filters",
};

export const T: Record<Lang, Copy> = { es, en };

const locale = (l: Lang) => (l === "es" ? "es-CL" : "en-US");

// building an Intl formatter is far slower than using one
const formats = new Map<string, Intl.NumberFormat>();
export function num(l: Lang, v: number, dp = 0) {
  const key = l + dp;
  let f = formats.get(key);
  if (!f) formats.set(key, (f = new Intl.NumberFormat(locale(l), { minimumFractionDigits: dp, maximumFractionDigits: dp })));
  return f.format(v);
}

export const dateTime = (l: Lang, t: number) =>
  new Date(t).toLocaleString(locale(l), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

export const day = (l: Lang, t: number) => new Date(t).toLocaleDateString(locale(l), { day: "numeric", month: "short" });

const RELATIVE = { es: new Intl.RelativeTimeFormat("es", { style: "short" }), en: new Intl.RelativeTimeFormat("en", { style: "short" }) };

export function ago(l: Lang, t: number, now: number) {
  const min = Math.max(0, Math.round((now - t) / 60000));
  const f = RELATIVE[l];
  if (min < 60) return f.format(-min, "minute");
  if (min < 48 * 60) return f.format(-Math.round(min / 60), "hour");
  return f.format(-Math.round(min / 1440), "day");
}

/** Joules as tons of TNT, scaled to t / kt / Mt. */
export function tnt(l: Lang, joules: number) {
  const tons = joules / 4.184e9;
  if (tons >= 1e6) return `${num(l, tons / 1e6, tons < 1e7 ? 1 : 0)} Mt`;
  if (tons >= 1e3) return `${num(l, tons / 1e3, tons < 1e4 ? 1 : 0)} kt`;
  return `${num(l, tons, tons < 10 ? 1 : 0)} t`;
}

const DIR_ES: Record<string, string> = { W: "O", NW: "NO", SW: "SO", WNW: "ONO", WSW: "OSO", NNW: "NNO", SSW: "SSO" };
const SIDE_ES: Record<string, string> = {
  north: "norte",
  south: "sur",
  east: "este",
  west: "oeste",
  northeast: "noreste",
  northwest: "noroeste",
  southeast: "sureste",
  southwest: "suroeste",
};

/** USGS places come in English ("20 km N of X"); only the locating phrase is translated. */
export function placeName(l: Lang, place: string) {
  if (l === "en") return place;
  let m = place.match(/^(\d+)\s?km ([NSEW]{1,3}) of (.+)$/);
  if (m) return `${m[1]} km al ${DIR_ES[m[2]] ?? m[2]} de ${m[3]}`;
  m = place.match(/^(north|south|east|west|northeast|northwest|southeast|southwest) of (?:the )?(.+)$/i);
  if (m) return `Al ${SIDE_ES[m[1].toLowerCase()]} de ${m[2]}`;
  m = place.match(/^off (?:the )?(?:\w+ )?coast of (?:the )?(.+)$/i);
  if (m) return `Frente a la costa de ${m[1]}`;
  m = place.match(/^near (?:the )?(?:\w+ )?coast of (?:the )?(.+)$/i);
  if (m) return `Cerca de la costa de ${m[1]}`;
  m = place.match(/^(.+) region$/i);
  if (m) return `Región de ${m[1]}`;
  return place;
}
