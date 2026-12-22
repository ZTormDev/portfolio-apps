export type Place = { name: string; region: string; lat: number; lon: number };

export type Hour = {
  time: number; // ms
  temp: number;
  feels: number;
  humidity: number;
  rain: number; // mm, rain and showers
  snow: number; // cm
  prob: number;
  code: number;
  low: number; // cloud cover by height, 0..1
  mid: number;
  high: number;
  visibility: number; // km
  wind: number; // km/h
  windDir: number; // degrees it blows from
  gust: number;
  pressure: number;
  uv: number;
  freezing: number; // m
};

export type Day = { time: number; end: number; min: number; max: number; code: number; rain: number; prob: number; sunrise: number; sunset: number };
export type Forecast = { hours: Hour[]; days: Day[]; timezone: string; elevation: number; aqi: number | null; pm25: number | null };

const HOURLY = [
  "temperature_2m",
  "apparent_temperature",
  "relative_humidity_2m",
  "rain",
  "showers",
  "snowfall",
  "precipitation_probability",
  "weather_code",
  "cloud_cover_low",
  "cloud_cover_mid",
  "cloud_cover_high",
  "visibility",
  "wind_speed_10m",
  "wind_direction_10m",
  "wind_gusts_10m",
  "pressure_msl",
  "uv_index",
  "freezing_level_height",
];

type Series = Record<string, (number | null)[]>;

export async function fetchForecast(p: Place, signal: AbortSignal): Promise<Forecast> {
  const at = `latitude=${p.lat}&longitude=${p.lon}`;
  const [res, air] = await Promise.all([
    fetch(
      `https://api.open-meteo.com/v1/forecast?${at}&hourly=${HOURLY.join(",")}&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_sum,precipitation_probability_max&timezone=auto&timeformat=unixtime&forecast_days=10`,
      { signal },
    ),
    fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?${at}&current=us_aqi,pm2_5`, { signal })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null) as Promise<{ current: { us_aqi: number | null; pm2_5: number | null } } | null>,
  ]);
  if (!res.ok) throw new Error(`Open-Meteo ${res.status}`);
  const j = (await res.json()) as { hourly: Series; daily: Series; timezone: string; elevation: number };
  const h = j.hourly;
  // models differ in what they publish; hold the last known value through any gap
  const read = (key: string, fallback: number) => {
    let last = fallback;
    return h.time.map((_, i) => (last = h[key]?.[i] ?? last));
  };
  const v = Object.fromEntries(HOURLY.map((k) => [k, read(k, k === "visibility" ? 24000 : k === "freezing_level_height" ? 4000 : k === "pressure_msl" ? 1013 : 0)]));
  const hours = h.time.map((time, i) => ({
    time: (time as number) * 1000,
    temp: v.temperature_2m[i],
    feels: v.apparent_temperature[i],
    humidity: v.relative_humidity_2m[i],
    rain: v.rain[i] + v.showers[i],
    snow: v.snowfall[i],
    prob: v.precipitation_probability[i],
    code: v.weather_code[i],
    low: v.cloud_cover_low[i] / 100,
    mid: v.cloud_cover_mid[i] / 100,
    high: v.cloud_cover_high[i] / 100,
    visibility: v.visibility[i] / 1000,
    wind: v.wind_speed_10m[i],
    windDir: v.wind_direction_10m[i],
    gust: v.wind_gusts_10m[i],
    pressure: v.pressure_msl[i],
    uv: v.uv_index[i],
    freezing: v.freezing_level_height[i],
  }));
  const d = j.daily;
  const n = (k: string, i: number) => d[k]?.[i] ?? 0;
  const days = d.time.map((time, i) => ({
    time: (time as number) * 1000,
    end: ((d.time[i + 1] as number) ?? (time as number) + 86400) * 1000,
    min: n("temperature_2m_min", i),
    max: n("temperature_2m_max", i),
    code: n("weather_code", i),
    rain: n("precipitation_sum", i),
    prob: n("precipitation_probability_max", i),
    sunrise: n("sunrise", i) * 1000,
    sunset: n("sunset", i) * 1000,
  }));
  return { hours, days, timezone: j.timezone, elevation: j.elevation, aqi: air?.current.us_aqi ?? null, pm25: air?.current.pm2_5 ?? null };
}

/** Weather at any instant, blended between the surrounding hours. */
export function weatherAt(hours: Hour[], time: number): Hour {
  const x = Math.min(hours.length - 1.001, Math.max(0, (time - hours[0].time) / 3600_000));
  const i = Math.floor(x);
  const f = x - i;
  const a = hours[i];
  const b = hours[i + 1];
  const out = { ...a, time };
  for (const k of Object.keys(a) as (keyof Hour)[]) {
    if (k === "time" || k === "code" || k === "windDir") continue;
    out[k] = a[k] + (b[k] - a[k]) * f;
  }
  const turn = ((b.windDir - a.windDir + 540) % 360) - 180;
  out.windDir = (a.windDir + turn * f + 360) % 360;
  out.code = f < 0.5 ? a.code : b.code;
  return out;
}

export async function searchPlaces(q: string, lang: string, signal: AbortSignal): Promise<Place[]> {
  const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=${lang}`, { signal });
  const j = (await res.json()) as { results?: { name: string; admin1?: string; country?: string; latitude: number; longitude: number }[] };
  const places = (j.results ?? []).map((r) => ({
    name: r.name,
    region: [r.admin1 !== r.name ? r.admin1 : null, r.country].filter(Boolean).join(", "),
    lat: r.latitude,
    lon: r.longitude,
  }));
  // a town and its municipality come as two identical entries
  return places.filter((p, i) => places.findIndex((o) => o.name === p.name && o.region === p.region) === i);
}

/** Places whose skyline is worth a look. */
export const PRESETS: Place[] = [
  { name: "Santiago", region: "Chile", lat: -33.4372, lon: -70.6506 },
  { name: "Puerto Varas", region: "Chile", lat: -41.3195, lon: -72.9854 },
  { name: "Innsbruck", region: "Austria", lat: 47.2627, lon: 11.3945 },
  { name: "Zermatt", region: "Suiza", lat: 46.0207, lon: 7.7491 },
  { name: "Reykjavík", region: "Islandia", lat: 64.1355, lon: -21.8954 },
  { name: "Katmandú", region: "Nepal", lat: 27.7017, lon: 85.3206 },
  { name: "Ciudad del Cabo", region: "Sudáfrica", lat: -33.9258, lon: 18.4232 },
  { name: "Fujiyoshida", region: "Japón", lat: 35.4875, lon: 138.8077 },
  { name: "Vancouver", region: "Canadá", lat: 49.2497, lon: -123.1193 },
];

export type Peak = { name: string; ele: number; lat: number; lon: number };

async function peaksWithin(p: Place, km: number, limit: number, lang: string, signal: AbortSignal): Promise<Peak[]> {
  const query = `SELECT DISTINCT ?m ?mLabel ?loc ?ele WHERE {
    SERVICE wikibase:around { ?m wdt:P625 ?loc . bd:serviceParam wikibase:center "Point(${p.lon.toFixed(2)} ${p.lat.toFixed(2)})"^^geo:wktLiteral ; wikibase:radius "${km}" . }
    ?m wdt:P31/wdt:P279* wd:Q8502 ; wdt:P2044 ?ele .
    SERVICE wikibase:label { bd:serviceParam wikibase:language "${lang},en,de,fr,it,mul" . }
  } ORDER BY DESC(?ele) LIMIT ${limit}`;
  const res = await fetch(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(query)}`, { signal });
  if (!res.ok) return [];
  const j = (await res.json()) as { results: { bindings: { mLabel: { value: string }; loc: { value: string }; ele: { value: string } }[] } };
  return j.results.bindings.flatMap((b) => {
    const name = b.mLabel.value.replace(/\s*\(.*\)$/, "");
    const c = b.loc.value.match(/Point\(([-\d.]+) ([-\d.]+)\)/);
    return c && !/^Q\d+$/.test(name) ? [{ name, ele: Number(b.ele.value), lon: Number(c[1]), lat: Number(c[2]) }] : [];
  });
}

/** Named mountains around a place: the giants on the horizon and the hills next door (Wikidata). */
export async function fetchPeaks(p: Place, lang: string, signal: AbortSignal): Promise<Peak[]> {
  const lists = await Promise.allSettled([peaksWithin(p, 80, 200, lang, signal), peaksWithin(p, 20, 200, lang, signal)]);
  const all = new Map<string, Peak>();
  for (const l of lists) if (l.status === "fulfilled") for (const k of l.value) if (!all.has(k.name)) all.set(k.name, k);
  return [...all.values()];
}
