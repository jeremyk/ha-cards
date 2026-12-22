import type { Tone } from "../../lib/components";
import { extrasView, type ExtrasView } from "../../lib/extras";
import { degrees, setting, titleCase } from "../../lib/format";
import type { StateReader } from "../../lib/hass";
import type { ZoneConfig } from "./config";

/**
 * What a zone is doing. `heating`…`idle` come from the thermostat's hvac_action
 * (or the `heating` entity); `on` is for units that don't report an action,
 * such as many mini splits, where only the selected mode is known.
 */
export type ZoneMode = "heating" | "cooling" | "drying" | "fan" | "idle" | "on" | "off" | "offline";

export interface Limits {
  min: number;
  max: number;
  step: number;
}

export interface ZoneView {
  mode: ZoneMode;
  room: string;
  target: number | null;
  targetText: string;
  headline: string;
  detail: string;
  /** Why it's running beyond the usual schedule (e.g. "floor warm"), or null. */
  reason: string | null;
  /** Heat demand while heating, for compact layouts. */
  demandPct: number | null;
  tone: Tone;
  /** Target limits for the stepper; null when the target can't be adjusted. */
  limits: Limits | null;
  extras: ExtrasView;
  /** Mode and fan buttons, when configured. */
  modes: Choice[];
  fans: Choice[];
}

export interface Choice {
  value: string;
  label: string;
  active: boolean;
}

const MODE_LABELS: Record<string, string> = {
  off: "Off",
  heat: "Heat",
  cool: "Cool",
  heat_cool: "Auto",
  auto: "Auto",
  dry: "Dry",
  fan_only: "Fan",
};

const ACTIONS: Record<string, [ZoneMode, string, Tone]> = {
  heating: ["heating", "Heating", "warning"],
  preheating: ["heating", "Heating", "warning"],
  cooling: ["cooling", "Cooling", "info"],
  drying: ["drying", "Drying", "info"],
  fan: ["fan", "Fan", "neutral"],
  idle: ["idle", "Idle", "success"],
  off: ["idle", "Idle", "success"],
};

/** The selected mode, for units that don't report an action. */
const MODES: Record<string, [string, Tone]> = {
  heat: ["Heat", "warning"],
  cool: ["Cool", "info"],
  heat_cool: ["Auto", "success"],
  auto: ["Auto", "success"],
  dry: ["Dry", "info"],
  fan_only: ["Fan", "neutral"],
};

/** Reason states that mean "nothing special". */
const NO_REASON = new Set(["none", "off"]);

/** "lowMedium" → "low-medium", "auto" → "auto". */
const fanText = (fan: string) => fan.replace(/([a-z])([A-Z])/g, "$1-$2").replace(/_/g, " ").toLowerCase();

/** Short button labels, so six speeds fit across a phone. */
const FAN_SHORT: Record<string, string> = { medium: "Med", "low-medium": "Low-med", "medium-high": "Med-high" };
const fanLabel = (fan: string) => {
  const text = fanText(fan);
  return FAN_SHORT[text] ?? titleCase(text);
};

/** Buttons for the configured values (or all the entity offers), marking the current one. */
function choices(
  wanted: string[] | true | undefined,
  offered: string[] | undefined,
  current: string | undefined,
  label: (value: string) => string,
): Choice[] {
  if (!wanted) return [];
  const values = wanted === true ? (offered ?? []) : wanted.filter((v) => !offered || offered.includes(v));
  return values.map((value) => ({ value, label: label(value), active: value === current }));
}

export function zoneView(r: StateReader, c: Omit<ZoneConfig, "type">): ZoneView {
  const hvac = r.state(c.climate);
  const action = r.attr<string>(c.climate, "hvac_action");
  const fan = r.attr<string>(c.climate, "fan_mode");
  const demand = r.num(c.demand);

  let mode: ZoneMode;
  let headline: string;
  let tone: Tone;
  if (hvac === undefined) [mode, headline, tone] = ["offline", "Offline", "neutral"];
  else if (hvac === "off") [mode, headline, tone] = ["off", "Off", "neutral"];
  else if (c.heating) [mode, headline, tone] = r.isOn(c.heating) ? ACTIONS.heating : ACTIONS.idle;
  else if (action && ACTIONS[action]) [mode, headline, tone] = ACTIONS[action];
  else [mode, headline, tone] = ["on", ...(MODES[hvac] ?? [titleCase(hvac), "neutral"])] as [ZoneMode, string, Tone];

  let detail = "";
  if (mode === "heating" && demand !== null) detail = `demand ${Math.round(demand)}%`;
  else if (mode !== "off" && mode !== "offline" && fan && !c.heating) detail = `fan ${fanText(fan)}`;

  const reasonText = r.state(c.reason)?.trim();
  const reason = mode !== "off" && mode !== "offline" && reasonText && !NO_REASON.has(reasonText.toLowerCase())
    ? reasonText
    : null;

  const roomTemp = c.room ? r.num(c.room) : r.numAttr(c.climate, "current_temperature");
  const target = r.numAttr(c.climate, "temperature");
  const min = r.numAttr(c.climate, "min_temp");
  const max = r.numAttr(c.climate, "max_temp");
  const step = r.numAttr(c.climate, "target_temp_step") ?? 0.5;

  return {
    mode,
    room: degrees(roomTemp),
    target,
    targetText: target === null ? "–" : `${setting(target)}°`,
    headline,
    detail: [detail, reason].filter(Boolean).join(" · "),
    reason,
    demandPct: mode === "heating" && demand !== null ? Math.round(demand) : null,
    tone,
    limits: mode !== "offline" && mode !== "off" && target !== null && min !== null && max !== null
      ? { min, max, step }
      : null,
    extras: extrasView(r, c),
    // Offline: the configured buttons stay (none selected) so the card can show them disabled
    modes: choices(c.hvac_modes, r.attr<string[]>(c.climate, "hvac_modes"), hvac, (m) => MODE_LABELS[m] ?? titleCase(m)),
    fans: choices(c.fan_modes, r.attr<string[]>(c.climate, "fan_modes"), hvac === undefined ? undefined : fan, fanLabel),
  };
}

/** Next target after `steps` presses, kept inside the thermostat's limits. */
export function stepTarget(current: number, steps: number, limits: Limits): number {
  const next = Math.round((current + steps * limits.step) / limits.step) * limits.step;
  return Math.min(limits.max, Math.max(limits.min, next));
}
