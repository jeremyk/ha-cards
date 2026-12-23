import { setting } from "../../lib/format";
import type { StateReader } from "../../lib/hass";
import { zoneView, type ZoneView } from "../zone/model";
import type { DialConfig } from "./config";

/** The dial is a 270° arc open at the bottom, starting at the lower left. */
export const DIAL_START = 135;
export const DIAL_SWEEP = 270;

/** A stretch of the arc, as fractions from the low end (0) to the high end (1). */
export interface Band {
  from: number;
  to: number;
}

export interface DialView extends ZoneView {
  /** Room temperature with one decimal, e.g. "72.4°". */
  roomText: string;
  /** Where each reading sits on the dial (0–1), or null when unknown. */
  roomAt: number | null;
  targetAt: number | null;
  /** The controller's own target, only when it differs from the thermostat's. */
  aim: number | null;
  aimAt: number | null;
  /** "aiming 69.4°" while something sets the target back, else "". The − / + shows the target itself. */
  aimLine: string;
  /** Heat still to come while heating: from the room up to what it's aiming at. */
  heatBand: Band | null;
  /** The gap between the target and the aim. */
  setbackBand: Band | null;
  heating: boolean;
  /** Off or offline: the dial is drawn faded. */
  dimmed: boolean;
  /** Labels at the two ends of the dial. */
  minLabel: string;
  maxLabel: string;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export function dialView(r: StateReader, c: Omit<DialConfig, "type">): DialView {
  const base = zoneView(r, c);
  const low = c.dial_min ?? 62;
  const high = c.dial_max !== undefined && c.dial_max > low ? c.dial_max : low + 16;
  const at = (v: number | null) => (v === null ? null : clamp01((v - low) / (high - low)));

  const room = c.room ? r.num(c.room) : r.numAttr(c.climate, "current_temperature");
  const target = base.target;
  const aimReading = r.num(c.aim);
  // A hair's difference is rounding, not a setback
  const aim = target !== null && aimReading !== null && Math.abs(target - aimReading) >= 0.05 ? aimReading : null;
  const goal = aim ?? target;
  const heating = base.mode === "heating";
  const dimmed = base.mode === "off" || base.mode === "offline";

  const band = (a: number | null, b: number | null): Band | null => {
    const fa = at(a);
    const fb = at(b);
    if (fa === null || fb === null || fa === fb) return null;
    return { from: Math.min(fa, fb), to: Math.max(fa, fb) };
  };

  return {
    ...base,
    roomText: room === null ? "–" : `${room.toFixed(1)}°`,
    roomAt: at(room),
    targetAt: at(target),
    aim,
    aimAt: at(aim),
    aimLine: aim === null ? "" : `aiming ${setting(Math.round(aim * 10) / 10)}°`,
    heatBand: heating && room !== null && goal !== null && room < goal ? band(room, goal) : null,
    setbackBand: !dimmed && aim !== null ? band(aim, target) : null,
    heating,
    dimmed,
    minLabel: `${setting(low)}°`,
    maxLabel: `${setting(high)}°`,
  };
}

/** A point on the dial at fraction `f`, `radius` from the centre of a 200 × 200 box. */
export function dialPoint(f: number, radius: number): [number, number] {
  const a = ((DIAL_START + DIAL_SWEEP * clamp01(f)) * Math.PI) / 180;
  return [100 + radius * Math.cos(a), 100 + radius * Math.sin(a)];
}

/** SVG path for the arc between two fractions, clockwise. */
export function arcPath(from: number, to: number, radius: number): string {
  const [x1, y1] = dialPoint(from, radius);
  const [x2, y2] = dialPoint(to, radius);
  const large = (to - from) * DIAL_SWEEP > 180 ? 1 : 0;
  const n = (v: number) => v.toFixed(2);
  return `M ${n(x1)} ${n(y1)} A ${radius} ${radius} 0 ${large} 1 ${n(x2)} ${n(y2)}`;
}
