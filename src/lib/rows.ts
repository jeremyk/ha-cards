/**
 * Row types shared by list cards (house-controls-card, space-card): each row is
 * a device or reading with a status line and an optional switch or button.
 */
import type { HotWaterConfig } from "../cards/hot-water/config";
import { HOT_WATER_DEFAULTS } from "../cards/hot-water/config";
import { hotWaterView } from "../cards/hot-water/model";
import { zoneView } from "../cards/zone/model";
import type { Tone } from "./components";
import { degrees, shortDuration } from "./format";
import type { StateReader } from "./hass";

/** A value added to a row's status line, e.g. power or a tank level. */
export interface ReadingSpec {
  entity: string;
  /** Words before the value, e.g. "tank". */
  label?: string;
  /** Words after the value, e.g. "avg". */
  suffix?: string;
  digits?: number;
}

/** One on/off device, or several switched together (all off if any is on). */
export interface SwitchRowConfig {
  type?: "switch";
  name: string;
  entity?: string;
  /** Several entities as one row; a `name` groups them in the status ("Side lights on · Shop off"). */
  entities?: Array<string | { entity: string; name?: string }>;
  icon?: string;
  /** Fixed text in place of "On · 3h". */
  subtitle?: string;
  /** Tone while on (default warning); e.g. info for an automation switch. */
  tone?: Tone;
  /** A reading shown while on, e.g. average power from a statistics sensor. */
  reading?: string;
  /** Words after the reading, e.g. "avg". */
  reading_label?: string;
}

/** A cover such as a garage door: status, how long, and Open / Close / Stop. */
export interface CoverRowConfig {
  type?: "cover";
  name: string;
  entity: string;
  icon?: string;
  /** Ask for a second tap before acting (default true). */
  confirm?: boolean;
}

/** Hot water recirculation as one row; any hot-water-card key can be overridden. */
export interface HotWaterRowConfig extends Partial<Omit<HotWaterConfig, "type">> {
  type: "hot-water";
  name?: string;
  icon?: string;
}

/** Something that runs on its own, e.g. a dehumidifier: Running / Idle / Offline plus readings. */
export interface StatusRowConfig {
  type: "status";
  name: string;
  /** Opened on tap. */
  entity: string;
  icon?: string;
  /** On while running (default: the entity itself). Leave out `entity`-style on/off with `active: false`. */
  active?: string | false;
  /** Off or unavailable means offline. */
  online?: string;
  active_text?: string;
  idle_text?: string;
  /** Fixed tone, in place of warning-while-running. */
  tone?: Tone;
  readings?: ReadingSpec[];
}

/** A climate entity: Heating / Idle / Off with its target, plus readings. */
export interface ClimateRowConfig {
  type: "climate";
  name: string;
  entity: string;
  icon?: string;
  readings?: ReadingSpec[];
}

export type RowConfig = SwitchRowConfig | CoverRowConfig | HotWaterRowConfig | StatusRowConfig | ClimateRowConfig;
export type RowType = "switch" | "cover" | "hot-water" | "status" | "climate";

/** What the control on the right of a row does. */
export type RowControl =
  | { kind: "switch"; on: boolean; entities: string[]; disabled?: boolean }
  | { kind: "button"; label: string; domain: string; service: string; entity: string; confirm: boolean; disabled?: boolean };

export interface RowView {
  name: string;
  icon: string;
  tone: Tone;
  detail: string;
  /** Opened by tapping the row. */
  entity: string;
  control: RowControl | null;
}

/** cover supported_features bit for stop_cover. */
const COVER_STOP = 8;

export const rowType = (row: RowConfig): RowType => {
  if (row.type) return row.type;
  const entity = (row as SwitchRowConfig | CoverRowConfig).entity ?? "";
  return entity.startsWith("cover.") ? "cover" : "switch";
};

/** Fill in defaults a row needs before its entities can be watched; throws on a row that can't work. */
export function normalizeRow(row: RowConfig): RowConfig {
  if (row?.type === "hot-water") return { ...HOT_WATER_DEFAULTS, ...row };
  const r = row as SwitchRowConfig;
  if (!r?.name || !(r.entity || (rowType(row) === "switch" && r.entities?.length)))
    throw new Error("Each row needs a name and an entity (or type: hot-water)");
  return row;
}

const since = (r: StateReader, entity: string): string => {
  const changed = r.get(entity)?.last_changed;
  return changed ? shortDuration(r.minutesSince(changed)) : "";
};

export const joinParts = (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(" · ");

/** A reading as short text: "305 W", "tank 0%", "38 W avg"; null when missing. */
export function readingText(r: StateReader, spec: ReadingSpec): string | null {
  const n = r.num(spec.entity);
  if (n === null) return null;
  const unit = r.attr<string>(spec.entity, "unit_of_measurement") ?? "";
  const digits = spec.digits ?? 0;
  const value =
    unit === "°F" || unit === "°C"
      ? `${n.toFixed(digits)}°`
      : unit === "%" || unit === ""
        ? `${n.toFixed(digits)}${unit}`
        : unit === "W" && Math.abs(n) >= 1000
          ? `${(n / 1000).toFixed(2)} kW`
          : `${n.toFixed(digits)} ${unit}`;
  return [spec.label, value, spec.suffix].filter(Boolean).join(" ");
}

const readingsText = (r: StateReader, specs: ReadingSpec[] = []) => specs.map((s) => readingText(r, s));

export function switchRow(r: StateReader, row: SwitchRowConfig): RowView {
  const icon = row.icon ?? "mdi:power-plug";
  const members = row.entities?.length
    ? row.entities.map((e) => (typeof e === "string" ? { entity: e, name: undefined } : e))
    : [{ entity: row.entity!, name: undefined }];
  const entities = members.map((m) => m.entity);
  const states = entities.map((e) => r.state(e));
  const base = { name: row.name, icon, entity: entities[0] };
  if (states.every((s) => s === undefined))
    return { ...base, tone: "neutral", detail: "Offline", control: { kind: "switch", on: false, entities, disabled: true } };
  const on = states.some((s) => s === "on");

  let detail: string;
  if (row.subtitle) detail = row.subtitle;
  else if (members.length > 1 && members.some((m) => m.name)) {
    // Group by name: a name counts as on when any of its entities is on
    const groups = new Map<string, boolean>();
    members.forEach((m, i) => {
      const name = m.name ?? m.entity;
      groups.set(name, (groups.get(name) ?? false) || states[i] === "on");
    });
    const onNames = [...groups].filter(([, v]) => v).map(([k]) => k);
    const offNames = [...groups].filter(([, v]) => !v).map(([k]) => k);
    const lower = (s: string, i: number) => (i === 0 ? s : s.charAt(0).toLowerCase() + s.slice(1));
    detail = joinParts(
      onNames.length ? `${onNames.join(", ")} on` : null,
      offNames.length ? lower(`${offNames.join(", ")} off`, onNames.length ? 1 : 0) : null,
    );
  } else if (members.length > 1) {
    const count = states.filter((s) => s === "on").length;
    detail = count ? `${count} of ${members.length} on` : "Off";
  } else {
    const reading = on && row.reading ? readingText(r, { entity: row.reading, suffix: row.reading_label }) : null;
    detail = joinParts(on ? "On" : "Off", since(r, entities[0]), reading);
  }
  return { ...base, tone: on ? (row.tone ?? "warning") : "neutral", detail, control: { kind: "switch", on, entities } };
}

export function coverRow(r: StateReader, row: CoverRowConfig): RowView {
  const state = r.state(row.entity);
  const confirm = row.confirm ?? true;
  const garage = (open: boolean) => row.icon ?? (open ? "mdi:garage-open" : "mdi:garage");
  const button = (label: string, service: string, ask = confirm): RowControl => ({ kind: "button", label, domain: "cover", service, entity: row.entity, confirm: ask });
  const base = { name: row.name, entity: row.entity };
  switch (state) {
    case "closed":
      return { ...base, icon: garage(false), tone: "neutral", detail: joinParts("Closed", since(r, row.entity)), control: button("Open", "open_cover") };
    case "open":
      return { ...base, icon: garage(true), tone: "warning", detail: joinParts("Open", since(r, row.entity)), control: button("Close", "close_cover") };
    case "opening":
    case "closing": {
      const canStop = ((r.numAttr(row.entity, "supported_features") ?? 0) & COVER_STOP) !== 0;
      return {
        ...base,
        icon: garage(true),
        tone: "warning",
        detail: state === "opening" ? "Opening…" : "Closing…",
        // Stopping a moving door shouldn't wait for a second tap
        control: canStop ? button("Stop", "stop_cover", false) : null,
      };
    }
    case undefined:
      return { ...base, icon: garage(false), tone: "neutral", detail: "Offline", control: { ...button("Open", "open_cover"), disabled: true } };
    default:
      return { ...base, icon: garage(false), tone: "warning", detail: state, control: null };
  }
}

export function hotWaterRow(r: StateReader, row: HotWaterRowConfig): RowView {
  const c = { ...HOT_WATER_DEFAULTS, ...row, type: "custom:hot-water-card" };
  const v = hotWaterView(r, c);
  const detail =
    v.state === "offline" ? "Offline" : v.state === "off" ? joinParts("Off", since(r, c.enable)) : joinParts(v.headline, v.returnTemp === degrees(null) ? null : v.returnTemp);
  return {
    name: row.name ?? "Hot water",
    icon: row.icon ?? (v.state === "recirculating" ? "mdi:water-sync" : "mdi:water-boiler"),
    tone: v.tone,
    detail,
    entity: c.pump,
    control: { kind: "switch", on: v.enabled, entities: [c.enable], disabled: v.state === "offline" },
  };
}

export function statusRow(r: StateReader, row: StatusRowConfig): RowView {
  const base = { name: row.name, icon: row.icon ?? "mdi:power", entity: row.entity, control: null };
  const offline = row.online ? !r.isOn(row.online) : r.state(row.entity) === undefined;
  if (offline) return { ...base, tone: "neutral", detail: "Offline" };
  const active = row.active === false ? false : r.isOn(row.active ?? row.entity);
  const text = active ? (row.active_text ?? "Running") : (row.idle_text ?? "Idle");
  return { ...base, tone: row.tone ?? (active ? "warning" : "neutral"), detail: joinParts(text, ...readingsText(r, row.readings)) };
}

export function climateRow(r: StateReader, row: ClimateRowConfig): RowView {
  const v = zoneView(r, { climate: row.entity });
  const target = v.target !== null && v.mode !== "off" && v.mode !== "offline" ? ` to ${v.targetText}` : "";
  const status = v.mode === "offline" ? "Offline" : `${v.headline}${target}`;
  return {
    name: row.name,
    icon: row.icon ?? "mdi:thermostat",
    tone: v.tone,
    detail: joinParts(status, ...(v.mode === "offline" ? [] : readingsText(r, row.readings))),
    entity: row.entity,
    control: null,
  };
}

export function rowView(r: StateReader, row: RowConfig): RowView {
  switch (rowType(row)) {
    case "hot-water":
      return hotWaterRow(r, row as HotWaterRowConfig);
    case "cover":
      return coverRow(r, row as CoverRowConfig);
    case "status":
      return statusRow(r, row as StatusRowConfig);
    case "climate":
      return climateRow(r, row as ClimateRowConfig);
    default:
      return switchRow(r, row as SwitchRowConfig);
  }
}
