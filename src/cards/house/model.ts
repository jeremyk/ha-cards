import type { Tone } from "../../lib/components";
import { degrees, shortDuration } from "../../lib/format";
import type { StateReader } from "../../lib/hass";
import { HOT_WATER_DEFAULTS } from "../hot-water/config";
import { hotWaterView } from "../hot-water/model";
import type { CoverRowConfig, HotWaterRowConfig, HouseRowConfig, SwitchRowConfig } from "./config";

/** What the control on the right of a row does. */
export type RowControl =
  | { kind: "switch"; on: boolean; entity: string }
  | { kind: "button"; label: string; domain: string; service: string; entity: string; confirm: boolean };

export interface HouseRowView {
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

export const rowType = (row: HouseRowConfig): "switch" | "cover" | "hot-water" =>
  row.type ?? (row.entity.startsWith("cover.") ? "cover" : "switch");

const since = (r: StateReader, entity: string): string => {
  const changed = r.get(entity)?.last_changed;
  return changed ? shortDuration(r.minutesSince(changed)) : "";
};

const join = (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(" · ");

export function switchRow(r: StateReader, row: SwitchRowConfig): HouseRowView {
  const state = r.state(row.entity);
  const icon = row.icon ?? "mdi:power-plug";
  if (state === undefined) return { name: row.name, icon, tone: "neutral", detail: "Offline", entity: row.entity, control: null };
  const on = state === "on";
  const value = on && row.reading ? r.num(row.reading) : null;
  const unit = row.reading ? r.attr<string>(row.reading, "unit_of_measurement") : undefined;
  const reading = value === null ? null : [`${Math.round(value)}${unit ? ` ${unit}` : ""}`, row.reading_label].filter(Boolean).join(" ");
  return {
    name: row.name,
    icon,
    tone: on ? "warning" : "neutral",
    detail: join(on ? "On" : "Off", since(r, row.entity), reading),
    entity: row.entity,
    control: { kind: "switch", on, entity: row.entity },
  };
}

export function coverRow(r: StateReader, row: CoverRowConfig): HouseRowView {
  const state = r.state(row.entity);
  const confirm = row.confirm ?? true;
  const garage = (open: boolean) => row.icon ?? (open ? "mdi:garage-open" : "mdi:garage");
  const button = (label: string, service: string, ask = confirm): RowControl => ({ kind: "button", label, domain: "cover", service, entity: row.entity, confirm: ask });
  const base = { name: row.name, entity: row.entity };
  switch (state) {
    case "closed":
      return { ...base, icon: garage(false), tone: "neutral", detail: join("Closed", since(r, row.entity)), control: button("Open", "open_cover") };
    case "open":
      return { ...base, icon: garage(true), tone: "warning", detail: join("Open", since(r, row.entity)), control: button("Close", "close_cover") };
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
    default:
      return { ...base, icon: garage(false), tone: state === undefined ? "neutral" : "warning", detail: state === undefined ? "Offline" : state, control: null };
  }
}

export function hotWaterRow(r: StateReader, row: HotWaterRowConfig): HouseRowView {
  const c = { ...HOT_WATER_DEFAULTS, ...row, type: "custom:hot-water-card" };
  const v = hotWaterView(r, c);
  const detail =
    v.state === "offline" ? "Offline" : v.state === "off" ? join("Off", since(r, c.enable)) : join(v.headline, v.returnTemp === degrees(null) ? null : v.returnTemp);
  return {
    name: row.name ?? "Hot water",
    icon: row.icon ?? (v.state === "recirculating" ? "mdi:water-sync" : "mdi:water-boiler"),
    tone: v.tone,
    detail,
    entity: c.pump,
    control: v.state === "offline" ? null : { kind: "switch", on: v.enabled, entity: c.enable },
  };
}

export function houseRows(r: StateReader, rows: HouseRowConfig[]): HouseRowView[] {
  return rows.map((row) => {
    switch (rowType(row)) {
      case "hot-water":
        return hotWaterRow(r, row as HotWaterRowConfig);
      case "cover":
        return coverRow(r, row as CoverRowConfig);
      default:
        return switchRow(r, row as SwitchRowConfig);
    }
  });
}
