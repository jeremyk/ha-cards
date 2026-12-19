import { clockTime, reading, setting, titleCase } from "../../lib/format";
import type { StateReader } from "../../lib/hass";
import type { Level, Tone } from "../../lib/components";
import type { HrvConfig } from "./config";

// Everything the HRV card shows, worked out from entity states with no DOM.
// The view only lays this out; tests cover this file.

export type FanLevel = "high" | "medium" | "low" | "unknown";

export interface Trigger {
  key: "humidity" | "voc" | "co2" | "pm25" | "manual";
  label?: string;
  value: string;
  hint?: string;
  active: boolean;
  /** Entity opened when the box is tapped (its threshold helper). */
  entity: string;
}

export interface UnitStatus {
  linkUp: boolean;
  filter: Level;
  bypassOpen: boolean;
  frostProtection: boolean;
  error: string | null;
  temps: { outdoor: number | null; supply: number | null; ret: number | null; exhaust: number | null };
  /** 1-hour average recovery per side and their mean; null with the bypass open or in mild weather. */
  recovery: { supply: number | null; exhaust: number | null; overall: number | null };
}

export interface HrvView {
  running: FanLevel;
  supplyPct: number;
  exhaustPct: number;
  headline: string;
  detail: string;
  tone: Tone;
  everyoneAway: boolean;
  boostActive: boolean;
  awayEnabled: boolean;
  autoEnabled: boolean;
  triggers: Trigger[];
  unit: UnitStatus;
}

export interface Thresholds {
  /** [start, keep going while boosting] */
  humidity: [number, number];
  voc: [number, number];
  co2: number;
  pm25: [number, number];
}

/** Thresholds read live from the helpers the automations use; fallbacks are the original values. */
export function thresholds(r: StateReader, c: HrvConfig): Thresholds {
  const upper = r.numAttr(c.voc_high, "upper");
  const hysteresis = r.numAttr(c.voc_high, "hysteresis") ?? 0;
  return {
    humidity: [r.num(c.humidity_start) ?? 10, r.num(c.humidity_hold) ?? 8],
    // HA threshold helper: on above upper + hysteresis, off below upper - hysteresis.
    voc: upper === null ? [220, 180] : [upper + hysteresis, upper - hysteresis],
    co2: r.num(c.co2_start) ?? 1000,
    pm25: [r.num(c.pm25_start) ?? 15, r.num(c.pm25_hold) ?? 12],
  };
}

/** One box per auto-boost trigger plus manual; `active` mirrors the automation's conditions. */
export function triggers(r: StateReader, c: HrvConfig, boostActive: boolean, manualBoost: boolean): Trigger[] {
  const t = thresholds(r, c);
  const hum = r.num(c.humidity_delta);
  const voc = r.num(c.voc_index);
  const co2 = r.num(c.co2);
  const pm = r.num(c.pm25);
  const vocHeld = r.isOn(c.voc_high) && r.minutesSinceChange(c.voc_high) >= c.voc_hold_min;

  return [
    {
      key: "humidity",
      label: "Hum Δ",
      value: hum === null ? "–" : `${reading(hum, 1)}%`,
      hint: `>${setting(t.humidity[0])}`,
      active: hum !== null && (hum > t.humidity[0] || (boostActive && hum > t.humidity[1])),
      entity: c.humidity_start,
    },
    {
      key: "voc",
      label: "VOC",
      value: reading(voc),
      hint: `>${setting(t.voc[0])}`,
      active: vocHeld,
      entity: c.voc_high,
    },
    {
      key: "co2",
      label: "CO₂",
      value: reading(co2),
      hint: `>${setting(t.co2)}`,
      active: co2 !== null && co2 > t.co2,
      entity: c.co2_start,
    },
    {
      key: "pm25",
      label: "PM2.5",
      value: reading(pm, 1),
      hint: `>${setting(t.pm25[0])}`,
      active: pm !== null && (pm > t.pm25[0] || (boostActive && pm > t.pm25[1])),
      entity: c.pm25_start,
    },
    { key: "manual", value: "Manual", active: manualBoost, entity: c.manual_boost },
  ];
}

const NO_ERROR = new Set(["none", "unknown", "unavailable"]);

export function unitStatus(r: StateReader, c: HrvConfig, linkUp: boolean): UnitStatus {
  const filterStatus = r.state(c.filter_status)?.toLowerCase();
  const hours = r.num(c.filter_hours);
  const weeks = r.num(c.filter_interval);
  const filterDue =
    r.isOn(c.filter_full) ||
    (filterStatus !== undefined && filterStatus !== "ok") ||
    (hours !== null && !!weeks && hours >= weeks * 168);
  const filterSoon = hours !== null && !!weeks && hours >= (weeks - c.filter_warn_weeks) * 168;

  const error = r.state(c.error_status);
  const bypassOpen = r.isOn(c.bypass_open);
  const side = (id: string) => (bypassOpen ? null : r.num(id));
  const supply = side(c.recovery_supply);
  const exhaust = side(c.recovery_exhaust);

  return {
    linkUp,
    filter: filterDue ? "bad" : filterSoon ? "soon" : "ok",
    bypassOpen,
    frostProtection: r.isOn(c.frost_protection),
    error: error && !NO_ERROR.has(error.toLowerCase()) ? error : null,
    temps: {
      outdoor: r.num(c.t_outdoor),
      supply: r.num(c.t_supply),
      ret: r.num(c.t_return),
      exhaust: r.num(c.t_exhaust),
    },
    recovery: {
      supply: supply === null ? null : Math.round(supply),
      exhaust: exhaust === null ? null : Math.round(exhaust),
      overall: supply === null || exhaust === null ? null : Math.round((supply + exhaust) / 2),
    },
  };
}

/** Headline, detail and tone for the status line under the fan level. */
function statusLine(
  r: StateReader,
  c: HrvConfig,
  s: { linkUp: boolean; boostActive: boolean; manualBoost: boolean; everyoneAway: boolean; level?: string; baseLevel?: string },
): Pick<HrvView, "headline" | "detail" | "tone"> {
  if (!s.linkUp) return { headline: "No link to the HRV", detail: "Boosts fall back to the Shelly", tone: "danger" };

  if (s.boostActive) {
    const reason = r.state(c.boost_reason) ?? "dashboard";
    const finishesAt = r.attr<string>(c.boost_timer, "finishes_at");
    const minutesLeft = finishesAt ? r.minutesUntil(finishesAt) : 0;
    if (reason === "dashboard") {
      return { headline: "Boost", detail: `started from the dashboard · ${minutesLeft} min left`, tone: "warning" };
    }
    // The auto-boost automation re-runs every 5 min while a trigger holds, restarting
    // the 30-min timer. A run in the last ~6 min means a trigger is still there.
    // 'HRV air boost clear' cuts air boosts to a 5-min wind-down (duration 0:05:00).
    const lastRun = r.attr<string>(c.auto_automation, "last_triggered");
    const windingDown = r.attr<string>(c.boost_timer, "duration") === "0:05:00";
    const stillTriggered = !windingDown && !!lastRun && r.minutesSince(lastRun) < 6;
    return {
      headline: "Auto boost",
      detail: stillTriggered
        ? `${reason} · until it clears`
        : `${reason} cleared · back to ${titleCase(s.baseLevel)} in ${minutesLeft} min`,
      tone: "warning",
    };
  }

  if (s.manualBoost) return { headline: "Manual boost", detail: "", tone: "warning" };

  if (s.level === s.baseLevel) {
    if (s.everyoneAway) {
      const since = r.get(c.base_level)?.last_changed;
      return { headline: "Away", detail: since ? `since ${clockTime(new Date(since))}` : "", tone: "info" };
    }
    return { headline: "Steady", detail: "", tone: "success" };
  }

  return {
    headline: "Set from the panel",
    detail: `Home Assistant's level is ${titleCase(s.baseLevel)}`,
    tone: "neutral",
  };
}

export function hrvView(r: StateReader, c: HrvConfig): HrvView {
  const linkUp = r.isOn(c.link);
  const level = r.attr<string>(c.climate, "fan_mode");
  const manualBoost = linkUp && r.isOn(c.manual_boost);
  const boostActive = r.is(c.boost_timer, "active");
  const baseLevel = r.state(c.base_level);
  const everyoneAway = c.people.every((p) => !r.is(p, "home"));
  const running: FanLevel =
    manualBoost || level === "high" ? "high" : level === "medium" || level === "low" ? level : "unknown";

  return {
    running,
    supplyPct: Math.round(r.num(c.supply_pct) ?? 0),
    exhaustPct: Math.round(r.num(c.exhaust_pct) ?? 0),
    ...statusLine(r, c, { linkUp, boostActive, manualBoost, everyoneAway, level, baseLevel }),
    everyoneAway,
    boostActive,
    awayEnabled: r.isOn(c.away_automation),
    autoEnabled: r.isOn(c.auto_automation),
    triggers: triggers(r, c, boostActive, manualBoost),
    unit: unitStatus(r, c, linkUp),
  };
}
