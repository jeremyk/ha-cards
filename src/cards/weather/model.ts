import type { Tone } from "../../lib/components";
import type { CardConfig, StateReader } from "../../lib/hass";

export interface WeatherConfig extends CardConfig {
  entity: string;
  /** Your own outdoor sensor, shown small next to the forecast temperature. */
  local?: { entity: string; label?: string };
  /** NWS radar site for the radar loop, e.g. KATX (Seattle). */
  radar_station?: string;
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

export interface DayView {
  label: string;
  icon: string;
  high: string;
  low: string;
  rain: string;
}

export interface HourView {
  label: string;
  temp: string;
  amount: number;
  amountText: string;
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
  days: DayView[];
  hours: HourView[];
  /** Largest hourly amount, for scaling the bars (at least a light-rain hour). */
  hourMax: number;
  unit: string;
}

const deg = (n: number | null | undefined) => (n === null || n === undefined ? "–" : `${Math.round(n)}°`);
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

  const days = daily.slice(0, c.days ?? 6).map((d, i) => {
    const date = new Date(d.datetime);
    const today = sameDay(date, now);
    return {
      label: today ? "Today" : date.toLocaleDateString("en-US", { weekday: "short" }),
      // Today's icon says what the next few hours hold
      icon: conditionIcon(i === 0 && today ? (dominantCondition(nextHours) ?? d.condition) : d.condition),
      high: deg(d.temperature),
      low: deg(d.templow),
      rain: (d.precipitation ?? 0) >= 0.01 ? amountText(d.precipitation!, unit) : "",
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
    hours: nextHours.map((h) => ({
      label: hourShort(h.datetime),
      temp: deg(h.temperature),
      amount: h.precipitation ?? 0,
      amountText: (h.precipitation ?? 0) >= TRACE ? amountText(h.precipitation!, unit) : "",
    })),
    hourMax: Math.max(unit === "mm" ? 2.5 : 0.1, ...nextHours.map((h) => h.precipitation ?? 0)),
    unit,
  };
}
