import type { Tone } from "../../lib/components";
import type { CardConfig, StateReader } from "../../lib/hass";

export interface WeatherConfig extends CardConfig {
  entity: string;
  /** Your own outdoor sensor, shown small next to the forecast temperature. */
  local?: { entity: string; label?: string };
  /** Radar map reach from the house to each edge, in miles (default 45; pinch or −/+ to change). */
  radar_miles?: number;
  /** Map centre (default: the home zone). */
  latitude?: number;
  longitude?: number;
  /** NWS Alerts sensor (state = count, attribute Alerts = list). */
  alerts?: string;
  /** Hours in the rain panel (default 8). */
  hours?: number;
  /** Days in the forecast row (default 6). */
  days?: number;
  /** Mention wind in the outlook at or above this speed (default 20, in the entity's unit). */
  wind_warn?: number;
  /** Sun entity for sunrise and sunset (default sun.sun). */
  sun?: string;
}

/** One entry of a weather entity's forecast, as Home Assistant sends it. */
export interface Forecast {
  datetime: string;
  condition?: string;
  temperature?: number;
  templow?: number;
  precipitation?: number;
  precipitation_probability?: number;
  wind_speed?: number;
}

export const CONDITION_ICONS: Record<string, string> = {
  "clear-night": "mdi:weather-night",
  cloudy: "mdi:weather-cloudy",
  exceptional: "mdi:alert-circle-outline",
  fog: "mdi:weather-fog",
  hail: "mdi:weather-hail",
  lightning: "mdi:weather-lightning",
  "lightning-rainy": "mdi:weather-lightning-rainy",
  partlycloudy: "mdi:weather-partly-cloudy",
  pouring: "mdi:weather-pouring",
  rainy: "mdi:weather-rainy",
  snowy: "mdi:weather-snowy",
  "snowy-rainy": "mdi:weather-snowy-rainy",
  sunny: "mdi:weather-sunny",
  windy: "mdi:weather-windy",
  "windy-variant": "mdi:weather-windy-variant",
};

const CONDITION_TEXT: Record<string, string> = {
  "clear-night": "Clear",
  partlycloudy: "Partly cloudy",
  "lightning-rainy": "Thunderstorms",
  "snowy-rainy": "Rain and snow",
  "windy-variant": "Windy",
  exceptional: "Unusual",
  lightning: "Lightning",
};

export const conditionText = (c: string | undefined) =>
  !c ? "–" : (CONDITION_TEXT[c] ?? c.charAt(0).toUpperCase() + c.slice(1));
export const conditionIcon = (c: string | undefined) => CONDITION_ICONS[c ?? ""] ?? "mdi:weather-cloudy";

const WET = new Set(["rainy", "pouring", "snowy", "snowy-rainy", "hail", "lightning-rainy"]);
const SNOW = new Set(["snowy", "snowy-rainy"]);
/** Below this (in or mm per hour) an hour counts as dry. */
const TRACE = 0.005;

const isWet = (f: Forecast) => (f.precipitation ?? 0) >= TRACE || WET.has(f.condition ?? "");

const COMPASS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
export const compass = (deg: number | null) => (deg === null ? "" : COMPASS[Math.round(deg / 45) % 8]);

/** "8 am", "12 pm". */
export function hourText(iso: string): string {
  const h = new Date(iso).getHours();
  return `${h % 12 || 12} ${h < 12 ? "am" : "pm"}`;
}
/** "8a", "12p" — for the narrow hour labels. */
export const hourShort = (iso: string) => hourText(iso).replace(" am", "a").replace(" pm", "p");

/** "7:56a". */
export function clockShort(iso: string): string {
  const d = new Date(iso);
  const h = d.getHours();
  return `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, "0")}${h < 12 ? "a" : "p"}`;
}

/** Rain amounts: "1.0″", ".06″" in inches; "3 mm" in millimetres. */
export function amountText(n: number, unit: string): string {
  if (unit === "mm") return `${n < 10 ? n.toFixed(1) : Math.round(n)} mm`;
  const s = n >= 1 ? n.toFixed(1) : n.toFixed(2).replace(/^0/, "");
  return `${s}″`;
}

/** The most common condition, with precipitation winning when any hour has it. */
export function dominantCondition(hours: Forecast[]): string | undefined {
  const wet = hours.filter(isWet);
  const pool = wet.length ? wet : hours;
  const counts = new Map<string, number>();
  for (const h of pool) if (h.condition) counts.set(h.condition, (counts.get(h.condition) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
}

export interface Outlook {
  text: string;
  tone: Tone;
}

/** One plain line about the next day: when rain starts or stops, how much, snow mix, strong wind. */
export function outlook(hourly: Forecast[], opts: { unit: string; windWarn: number; windUnit: string }): Outlook | null {
  const day = hourly.slice(0, 24);
  if (!day.length) return null;
  const parts: string[] = [];
  const firstWet = day.findIndex(isWet);
  if (firstWet === -1) parts.push("Dry for the next 24 hours");
  else {
    // The spell runs until two dry hours in a row
    let end = firstWet;
    for (let i = firstWet; i < day.length; i++) {
      if (isWet(day[i])) end = i;
      else if (i + 1 < day.length && !isWet(day[i + 1])) break;
    }
    const total = day.slice(firstWet, end + 1).reduce((s, h) => s + (h.precipitation ?? 0), 0);
    const amount = total >= TRACE ? ` · ${amountText(total, opts.unit)}` : "";
    const stops = end + 1 < day.length ? day[end + 1].datetime : null;
    if (firstWet === 0) parts.push(stops ? `Rain until about ${hourText(stops)}${amount}` : `Rain for the next day${amount}`);
    else parts.push(`Dry until about ${hourText(day[firstWet].datetime)}, then rain${amount}`);
  }
  const snowHours = day.filter((h) => SNOW.has(h.condition ?? ""));
  if (snowHours.length) {
    const from = hourText(snowHours[0].datetime);
    const to = hourText(new Date(new Date(snowHours[snowHours.length - 1].datetime).getTime() + 3600_000).toISOString());
    // "6–8 am", or "11 am–1 pm" across noon
    const range = from.slice(-2) === to.slice(-2) ? `${from.slice(0, -3)}–${to}` : `${from}–${to}`;
    parts.push(snowHours.length === 1 ? `snow mix possible around ${from}` : `snow mix possible ${range}`);
  }
  const gust = Math.max(0, ...day.map((h) => h.wind_speed ?? 0));
  if (gust >= opts.windWarn) parts.push(`wind to ${Math.round(gust)} ${opts.windUnit}`);
  return { text: parts.join(" · "), tone: snowHours.length || gust >= opts.windWarn ? "warning" : "info" };
}

/** One column of the forecast chart: a day (high and low) or an hour (one temperature). */
export interface ChartColumn {
  label: string;
  icon: string;
  high: number | null;
  /** Null for hours, which have one temperature. */
  low: number | null;
  rain: number;
  /** ".25″", or ".00″" when dry so an all-dry row still reads as rain totals. */
  rainText: string;
  dry: boolean;
}

export interface AlertView {
  text: string;
  url?: string;
}

export interface WeatherView {
  icon: string;
  temp: string;
  condition: string;
  humidity: string;
  wind: string;
  sun: string;
  local: { value: string; label: string } | null;
  outlook: Outlook | null;
  alerts: AlertView[];
  days: ChartColumn[];
  hours: ChartColumn[];
  unit: string;
}

export const deg = (n: number | null | undefined) => (n === null || n === undefined ? "–" : `${Math.round(n)}°`);
const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

function alertViews(r: StateReader, entity: string | undefined): AlertView[] {
  if (!entity || !(r.num(entity) ?? 0)) return [];
  const list = r.attr<Array<Record<string, unknown>>>(entity, "Alerts") ?? r.attr<Array<Record<string, unknown>>>(entity, "alerts") ?? [];
  return list.map((a) => {
    const get = (k: string) => (a[k] ?? a[k.toLowerCase()]) as string | undefined;
    const ends = get("Ends") ?? get("Expires");
    const until = ends && !Number.isNaN(new Date(ends).getTime()) ? ` · until ${clockShort(ends)}` : "";
    return { text: `${get("Event") ?? "Weather alert"}${until}`, url: get("URL") };
  });
}

export function weatherView(r: StateReader, c: WeatherConfig, hourly: Forecast[], daily: Forecast[], now = new Date()): WeatherView {
  const e = c.entity;
  const unit = r.attr<string>(e, "precipitation_unit") ?? "in";
  const windUnit = r.attr<string>(e, "wind_speed_unit") ?? "mph";
  const humidity = r.numAttr(e, "humidity");
  const windSpeed = r.numAttr(e, "wind_speed");
  const sun = c.sun ?? "sun.sun";
  const rise = r.attr<string>(sun, "next_rising");
  const set = r.attr<string>(sun, "next_setting");
  const nextHours = hourly.slice(0, c.hours ?? 8);
  const localTemp = c.local ? r.num(c.local.entity) : null;

  const rainText = (n: number | undefined, min: number) => amountText((n ?? 0) >= min ? n! : 0, unit);
  const days = daily.slice(0, c.days ?? 6).map((d, i): ChartColumn => {
    const date = new Date(d.datetime);
    const today = sameDay(date, now);
    return {
      label: today ? "Today" : date.toLocaleDateString("en-US", { weekday: "short" }),
      // Today's icon says what the next few hours hold
      icon: conditionIcon(i === 0 && today ? (dominantCondition(nextHours) ?? d.condition) : d.condition),
      high: d.temperature ?? null,
      low: d.templow ?? null,
      rain: d.precipitation ?? 0,
      rainText: rainText(d.precipitation, 0.01),
      dry: (d.precipitation ?? 0) < 0.01,
    };
  });

  return {
    icon: conditionIcon(r.state(e)),
    temp: deg(r.numAttr(e, "temperature")),
    condition: conditionText(r.state(e)),
    humidity: humidity === null ? "" : `Humidity ${Math.round(humidity)}%`,
    wind: windSpeed === null ? "" : `Wind ${Math.round(windSpeed)} ${windUnit} ${compass(r.numAttr(e, "wind_bearing"))}`.trim(),
    sun: rise && set ? `${clockShort(rise)} · ${clockShort(set)}` : "",
    local: c.local ? { value: deg(localTemp), label: c.local.label ?? "Here" } : null,
    outlook: outlook(hourly, { unit, windWarn: c.wind_warn ?? 20, windUnit }),
    alerts: alertViews(r, c.alerts),
    days,
    hours: nextHours.map(
      (h): ChartColumn => ({
        label: hourShort(h.datetime),
        icon: conditionIcon(h.condition),
        high: h.temperature ?? null,
        low: null,
        rain: h.precipitation ?? 0,
        rainText: rainText(h.precipitation, TRACE),
        dry: (h.precipitation ?? 0) < TRACE,
      }),
    ),
    unit,
  };
}

export interface ChartGeometry {
  /** Points as [x, y] in a 100-wide box per column and 0–100 tall, y down. */
  high: Array<[number, number] | null>;
  low: Array<[number, number] | null>;
  /** Bar heights as a share of the tallest allowed, 0–1. */
  bars: number[];
}

/** Where the temperature lines and rain bars go; temperatures share one scale. */
export function chartGeometry(cols: ChartColumn[], unit: string): ChartGeometry {
  const temps = cols.flatMap((c) => [c.high, c.low]).filter((t): t is number => t !== null);
  const min = Math.min(...temps);
  const max = Math.max(...temps);
  const span = Math.max(max - min, 4);
  const mid = (max + min) / 2;
  // Leave room above the highs and below the lows for their labels
  const y = (t: number) => 72 - ((t - (mid - span / 2)) / span) * 46;
  const point = (t: number | null, i: number): [number, number] | null => (t === null ? null : [i * 100 + 50, y(t)]);
  const rainMax = Math.max(unit === "mm" ? 2.5 : 0.1, ...cols.map((c) => c.rain));
  return {
    high: cols.map((c, i) => point(c.high, i)),
    low: cols.map((c, i) => point(c.low, i)),
    bars: cols.map((c) => (c.rain > 0 ? c.rain / rainMax : 0)),
  };
}

/** A monotone smooth SVG path through the points (gaps break the line). */
export function smoothPath(points: Array<[number, number] | null>): string {
  const runs: Array<Array<[number, number]>> = [[]];
  for (const p of points) {
    if (p) runs[runs.length - 1].push(p);
    else if (runs[runs.length - 1].length) runs.push([]);
  }
  return runs
    .filter((r) => r.length > 1)
    .map((r) => {
      const n = r.length;
      const dx: number[] = [];
      const s: number[] = [];
      for (let i = 0; i < n - 1; i++) {
        const d = r[i + 1][0] - r[i][0];
        dx.push(d);
        s.push((r[i + 1][1] - r[i][1]) / d);
      }
      const m = new Array<number>(n).fill(0);
      if (n === 2) {
        m[0] = s[0];
        m[1] = s[0];
      } else {
        for (let i = 1; i < n - 1; i++) {
          if (s[i - 1] * s[i] <= 0) m[i] = 0;
          else {
            const w1 = 2 * dx[i] + dx[i - 1];
            const w2 = dx[i] + 2 * dx[i - 1];
            m[i] = (w1 + w2) / (w1 / s[i - 1] + w2 / s[i]);
          }
        }
        const clampEnd = (slope: number, secant: number) => {
          if (slope * secant <= 0) return 0;
          return Math.abs(slope) > 3 * Math.abs(secant) ? 3 * secant : slope;
        };
        m[0] = clampEnd((3 * s[0] - m[1]) / 2, s[0]);
        m[n - 1] = clampEnd((3 * s[n - 2] - m[n - 2]) / 2, s[n - 2]);
      }
      let d = `M${r[0][0]},${r[0][1].toFixed(1)}`;
      for (let i = 0; i < n - 1; i++) {
        const [x0, y0] = r[i];
        const [x1, y1] = r[i + 1];
        const step = dx[i] / 3;
        d += ` C${(x0 + step).toFixed(1)},${(y0 + m[i] * step).toFixed(1)} ${(x1 - step).toFixed(1)},${(y1 - m[i + 1] * step).toFixed(1)} ${x1},${y1.toFixed(1)}`;
      }
      return d;
    })
    .join(" ");
}

const EARTH = 6378137;
const WORLD = 2 * Math.PI * EARTH;
const mercator = (lat: number, lon: number): [number, number] => [
  (EARTH * lon * Math.PI) / 180,
  EARTH * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)),
];

export interface MapTile {
  x: number;
  y: number;
  /** Position and size as percentages of the square map. */
  left: number;
  top: number;
  size: number;
}

export interface RadarGeometry {
  /** Web Mercator box: [minX, minY, maxX, maxY] in metres. */
  bbox: [number, number, number, number];
  zoom: number;
  tiles: MapTile[];
}

/**
 * A square map `miles` from the centre to each edge, with the basemap tiles that
 * cover it at a zoom sharp enough for `px` device pixels across.
 */
export function radarGeometry(lat: number, lon: number, miles: number, px = 720): RadarGeometry {
  const [cx, cy] = mercator(lat, lon);
  // Mercator stretches distances by 1/cos(latitude)
  const half = (miles * 1609.34) / Math.cos((lat * Math.PI) / 180);
  const bbox: [number, number, number, number] = [cx - half, cy - half, cx + half, cy + half];
  const zoom = Math.min(14, Math.max(2, Math.round(Math.log2((px * WORLD) / (256 * 2 * half)))));
  const tm = WORLD / 2 ** zoom;
  const x0 = Math.floor((bbox[0] + WORLD / 2) / tm);
  const x1 = Math.floor((bbox[2] + WORLD / 2) / tm);
  const y0 = Math.floor((WORLD / 2 - bbox[3]) / tm);
  const y1 = Math.floor((WORLD / 2 - bbox[1]) / tm);
  const size = (tm / (2 * half)) * 100;
  const tiles: MapTile[] = [];
  for (let x = x0; x <= x1; x++)
    for (let y = y0; y <= y1; y++)
      tiles.push({ x, y, size, left: ((x * tm - WORLD / 2 - bbox[0]) / (2 * half)) * 100, top: ((bbox[3] - (WORLD / 2 - y * tm)) / (2 * half)) * 100 });
  return { bbox, zoom, tiles };
}

/** Radar frame end times: 13 steps every 6 minutes (~72 min), oldest first. */
export function radarTimes(now: number, frames = 13, stepMs = 360_000): number[] {
  const end = Math.floor(now / stepMs) * stepMs;
  return Array.from({ length: frames }, (_, i) => end - (frames - 1 - i) * stepMs);
}
