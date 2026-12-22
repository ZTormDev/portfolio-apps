export type Lang = "es" | "en";

const es = {
  search: "Buscar una ciudad",
  noResults: "Sin resultados",
  views: "Vistas recomendadas",
  here: "Usar mi ubicación",
  close: "Cerrar",
  feels: "Sensación",
  rain: "Lluvia",
  snowfall: "Nieve",
  wind: "Viento",
  humidity: "Humedad",
  clouds: "Nubes",
  uv: "Índice UV",
  pressure: "Presión",
  air: "Calidad del aire",
  sun: "Sol",
  moon: "Luna",
  now: "Ahora",
  today: "hoy",
  play: "Reproducir los 10 días",
  pause: "Pausar",
  timeline: "Momento del pronóstico",
  look: "Arrastra para mirar alrededor",
  radar: "Radar",
  radarNote: "Los radares no cubren todas las zonas",
  loading: "Levantando el terreno",
  error: "No se pudo cargar el pronóstico.",
  retry: "Reintentar",
  noGl: "Tu navegador no puede dibujar el cielo (falta WebGL 2). Aquí está el pronóstico.",
  code: "Código",
  credits: "Datos: Open-Meteo, terreno de AWS, Wikidata",
  toF: "Cambiar a Fahrenheit",
  toC: "Cambiar a Celsius",
  aqi: ["buena", "moderada", "dañina para sensibles", "dañina", "muy dañina", "peligrosa"],
  cardinals: ["N", "NE", "E", "SE", "S", "SO", "O", "NO"],
};
export type Copy = typeof es;

const en: Copy = {
  search: "Search for a city",
  noResults: "No results",
  views: "Recommended views",
  here: "Use my location",
  close: "Close",
  feels: "Feels like",
  rain: "Rain",
  snowfall: "Snow",
  wind: "Wind",
  humidity: "Humidity",
  clouds: "Clouds",
  uv: "UV index",
  pressure: "Pressure",
  air: "Air quality",
  sun: "Sun",
  moon: "Moon",
  now: "Now",
  today: "today",
  play: "Play the 10 days",
  pause: "Pause",
  timeline: "Forecast time",
  look: "Drag to look around",
  radar: "Radar",
  radarNote: "Radar does not cover every region",
  loading: "Raising the terrain",
  error: "The forecast could not be loaded.",
  retry: "Try again",
  noGl: "Your browser cannot draw the sky (WebGL 2 is missing). Here is the forecast.",
  code: "Code",
  credits: "Data: Open-Meteo, AWS terrain, Wikidata",
  toF: "Switch to Fahrenheit",
  toC: "Switch to Celsius",
  aqi: ["good", "moderate", "unhealthy for sensitive groups", "unhealthy", "very unhealthy", "hazardous"],
  cardinals: ["N", "NE", "E", "SE", "S", "SW", "W", "NW"],
};

export const T: Record<Lang, Copy> = { es, en };

const CODES: Record<number, [string, string]> = {
  0: ["Despejado", "Clear"],
  1: ["Mayormente despejado", "Mostly clear"],
  2: ["Parcialmente nublado", "Partly cloudy"],
  3: ["Nublado", "Overcast"],
  45: ["Niebla", "Fog"],
  48: ["Niebla helada", "Freezing fog"],
  51: ["Llovizna débil", "Light drizzle"],
  53: ["Llovizna", "Drizzle"],
  55: ["Llovizna densa", "Heavy drizzle"],
  56: ["Llovizna helada", "Freezing drizzle"],
  57: ["Llovizna helada", "Freezing drizzle"],
  61: ["Lluvia débil", "Light rain"],
  63: ["Lluvia", "Rain"],
  65: ["Lluvia intensa", "Heavy rain"],
  66: ["Lluvia helada", "Freezing rain"],
  67: ["Lluvia helada", "Freezing rain"],
  71: ["Nieve débil", "Light snow"],
  73: ["Nieve", "Snow"],
  75: ["Nieve intensa", "Heavy snow"],
  77: ["Granos de nieve", "Snow grains"],
  80: ["Chubascos débiles", "Light showers"],
  81: ["Chubascos", "Showers"],
  82: ["Chubascos fuertes", "Heavy showers"],
  85: ["Chubascos de nieve", "Snow showers"],
  86: ["Chubascos de nieve", "Snow showers"],
  95: ["Tormenta", "Thunderstorm"],
  96: ["Tormenta con granizo", "Thunderstorm with hail"],
  99: ["Tormenta con granizo", "Thunderstorm with hail"],
};
export const condition = (l: Lang, code: number) => (CODES[code] ?? CODES[3])[l === "es" ? 0 : 1];

const MOON: [string, string][] = [
  ["nueva", "new"],
  ["creciente", "waxing crescent"],
  ["cuarto creciente", "first quarter"],
  ["gibosa creciente", "waxing gibbous"],
  ["llena", "full"],
  ["gibosa menguante", "waning gibbous"],
  ["cuarto menguante", "last quarter"],
  ["menguante", "waning crescent"],
];
export const moonName = (l: Lang, phase: number) => MOON[Math.round(phase * 8) % 8][l === "es" ? 0 : 1];

const locale = (l: Lang) => (l === "es" ? "es-CL" : "en-US");

// building an Intl formatter is far slower than using one
const numbers = new Map<string, Intl.NumberFormat>();
export function num(l: Lang, v: number, dp = 0) {
  const key = l + dp;
  let f = numbers.get(key);
  if (!f) numbers.set(key, (f = new Intl.NumberFormat(locale(l), { minimumFractionDigits: dp, maximumFractionDigits: dp })));
  return f.format(v);
}

const dates = new Map<string, Intl.DateTimeFormat>();
function format(l: Lang, tz: string, o: Intl.DateTimeFormatOptions) {
  const key = l + tz + JSON.stringify(o);
  let f = dates.get(key);
  if (!f) dates.set(key, (f = new Intl.DateTimeFormat(locale(l), { timeZone: tz, ...o })));
  return f;
}
export const clock = (l: Lang, tz: string, t: number) => format(l, tz, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(t);
export const longDate = (l: Lang, tz: string, t: number) => format(l, tz, { weekday: "long", day: "numeric", month: "long" }).format(t);
export const weekday = (l: Lang, tz: string, t: number, width: "short" | "narrow" = "short") => format(l, tz, { weekday: width }).format(t).replace(".", "");
