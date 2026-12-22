import type { StateReader } from "./hass";

// Config-driven extras any card can offer: small value boxes, toggles and
// one-line text readouts, each pointing at an entity. Cards declare them in
// YAML, so adding a reading never needs a code change.

export interface BoxSpec {
  entity: string;
  label: string;
  /** Decimal places for numbers (default 0). */
  digits?: number;
}

export interface ToggleSpec {
  entity: string;
  name: string;
  subtitle?: string;
}

export interface LineSpec {
  entity: string;
  label: string;
}

export interface ExtrasConfig {
  boxes?: BoxSpec[];
  toggles?: ToggleSpec[];
  lines?: LineSpec[];
}

export interface BoxView {
  entity: string;
  label: string;
  value: string;
  active: boolean;
}

export interface ToggleView {
  entity: string;
  name: string;
  subtitle?: string;
  checked: boolean;
  /** False when the entity is missing or unavailable; shown disabled. */
  available: boolean;
}

export interface LineView {
  entity: string;
  label: string;
  text: string;
}

export interface ExtrasView {
  boxes: BoxView[];
  toggles: ToggleView[];
  lines: LineView[];
}

const ON_OFF = new Set(["on", "off"]);

/** A state as short display text: 74°, 42%, 3.2 kW, On/Off, or the raw text. */
export function displayValue(r: StateReader, entityId: string, digits = 0): string {
  const state = r.state(entityId);
  if (state === undefined) return "–";
  if (ON_OFF.has(state)) return state === "on" ? "On" : "Off";
  const n = r.num(entityId);
  if (n === null) return state;
  const unit = r.attr<string>(entityId, "unit_of_measurement") ?? "";
  const value = n.toFixed(digits);
  if (unit === "°F" || unit === "°C") return `${value}°`;
  if (unit === "%" || unit === "") return `${value}${unit}`;
  return `${value} ${unit}`;
}

/** Service that toggles an entity, by domain. */
export function toggleService(entityId: string): [string, string] {
  const domain = entityId.split(".")[0];
  return ["automation", "input_boolean", "switch", "light", "fan"].includes(domain)
    ? [domain, "toggle"]
    : ["homeassistant", "toggle"];
}

export function extrasView(r: StateReader, c: ExtrasConfig): ExtrasView {
  return {
    boxes: (c.boxes ?? []).map((b) => ({
      entity: b.entity,
      label: b.label,
      value: displayValue(r, b.entity, b.digits),
      active: r.isOn(b.entity),
    })),
    toggles: (c.toggles ?? []).map((t) => ({
      entity: t.entity,
      name: t.name,
      subtitle: t.subtitle,
      checked: r.isOn(t.entity),
      available: r.state(t.entity) !== undefined,
    })),
    lines: (c.lines ?? []).map((l) => ({ entity: l.entity, label: l.label, text: r.state(l.entity) ?? "–" })),
  };
}
