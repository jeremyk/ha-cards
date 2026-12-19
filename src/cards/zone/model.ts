import type { Tone } from "../../lib/components";
import { extrasView, type ExtrasView } from "../../lib/extras";
import { degrees, setting } from "../../lib/format";
import type { StateReader } from "../../lib/hass";
import type { ZoneConfig } from "./config";

export type ZoneMode = "heating" | "idle" | "off" | "offline";

export interface ZoneView {
  mode: ZoneMode;
  room: string;
  target: number | null;
  targetText: string;
  headline: string;
  detail: string;
  tone: Tone;
  /** Target limits for the stepper; null when the thermostat can't be adjusted. */
  limits: { min: number; max: number; step: number } | null;
  extras: ExtrasView;
}

const HEADLINES: Record<ZoneMode, [string, Tone]> = {
  heating: ["Heating", "warning"],
  idle: ["Idle", "success"],
  off: ["Off", "neutral"],
  offline: ["Thermostat offline", "danger"],
};

export function zoneView(r: StateReader, c: ZoneConfig): ZoneView {
  const hvac = r.state(c.climate);
  const action = r.attr<string>(c.climate, "hvac_action");
  const heatingNow = c.heating ? r.isOn(c.heating) : action === "heating";
  const mode: ZoneMode =
    hvac === undefined ? "offline" : hvac === "off" ? "off" : heatingNow ? "heating" : "idle";

  const roomTemp = c.room ? r.num(c.room) : r.numAttr(c.climate, "current_temperature");
  const target = r.numAttr(c.climate, "temperature");
  const demand = r.num(c.demand);
  const [headline, tone] = HEADLINES[mode];

  const min = r.numAttr(c.climate, "min_temp");
  const max = r.numAttr(c.climate, "max_temp");
  const step = r.numAttr(c.climate, "target_temp_step") ?? 0.5;

  return {
    mode,
    room: degrees(roomTemp),
    target,
    targetText: target === null ? "–" : `${setting(target)}°`,
    headline,
    detail: mode === "heating" && demand !== null ? `demand ${Math.round(demand)}%` : "",
    tone,
    limits: mode !== "offline" && mode !== "off" && target !== null && min !== null && max !== null
      ? { min, max, step }
      : null,
    extras: extrasView(r, c),
  };
}

/** Next target after `steps` presses, kept inside the thermostat's limits. */
export function stepTarget(current: number, steps: number, limits: { min: number; max: number; step: number }): number {
  const next = Math.round((current + steps * limits.step) / limits.step) * limits.step;
  return Math.min(limits.max, Math.max(limits.min, next));
}
