import type { Tone } from "../../lib/components";
import type { StateReader } from "../../lib/hass";
import { readingText, rowView, type RowView } from "../../lib/rows";
import type { BarsSpec, EnergySpec, HeroSpec, RollingSpec, SettingSpec, SpaceConfig, VerdictSpec } from "./config";

export interface HeroView {
  value: string;
  label: string;
  entity: string;
}

export interface BarView {
  name: string;
  value: string;
  /** Share of the longest bar, 0–1. */
  fraction: number;
  dim: boolean;
  /** Opened on tap; null for the folded "N more" bar. */
  entity: string | null;
}

export interface SettingView {
  entity: string;
  label: string;
  value: number | null;
  text: string;
  min: number;
  max: number;
  step: number;
}

export interface EnergyView {
  title: string;
  columns: string[];
  rows: Array<{ name: string; cells: Array<{ text: string; entity: string }> }>;
}

export interface SpaceView {
  aside: string | null;
  readings: HeroView[];
  verdict: { text: string; tone: Tone } | null;
  rows: RowView[];
  bars: { title: string; items: BarView[] } | null;
  settings: SettingView[];
  energy: EnergyView | null;
}

const unitOf = (r: StateReader, entity: string) => r.attr<string>(entity, "unit_of_measurement") ?? "";

export function heroView(r: StateReader, h: HeroSpec): HeroView {
  let value = readingText(r, { entity: h.entity, digits: h.digits }) ?? "–";
  if (h.show_unit === false && value !== "–") value = value.replace(/\s*[^\d.,\-−°%]+$/, "");
  return { value, label: h.label, entity: h.entity };
}

/** "6 gr/lb", "2°" — a gap in the reading's own unit. */
function gapText(n: number, unit: string, digits: number): string {
  const v = n.toFixed(digits);
  if (unit === "°F" || unit === "°C") return `${v}°`;
  if (!unit || unit === "%") return `${v}${unit}`;
  return `${v} ${unit}`;
}

export function verdictView(r: StateReader, v: VerdictSpec): { text: string; tone: Tone } | null {
  const value = r.num(v.value);
  const against = typeof v.against === "string" ? r.num(v.against) : (v.against ?? 0);
  if (value === null || against === null) return null;
  const diff = value - against;
  const side = diff >= 0 ? v.above : v.below;
  const digits = v.digits ?? 0;
  // A gap that rounds to nothing gets one more digit ("0.2° under", not "0° under")
  const shown = Number(Math.abs(diff).toFixed(digits)) === 0 && diff !== 0 ? digits + 1 : digits;
  const gap = gapText(Math.abs(diff), unitOf(r, v.value), shown);
  return { text: side.text.replace("{diff}", gap), tone: side.tone ?? "neutral" };
}

const watts = (w: number) => (Math.abs(w) >= 1000 ? `${(w / 1000).toFixed(2)} kW` : `${Math.round(w)} W`);

/** Bars for everything drawing power, largest first; past `show` they fold into one "N more" bar. */
export function barsView(r: StateReader, b: BarsSpec, expanded = false): { title: string; items: BarView[] } {
  const drawing = b.items
    .map((i) => ({ ...i, w: r.num(i.entity) ?? 0 }))
    .filter((i) => i.w >= 1)
    .sort((x, y) => y.w - x.w);
  const show = expanded ? drawing.length : (b.show ?? 8);
  const shown = drawing.slice(0, show);
  const rest = drawing.slice(show);
  const restW = rest.reduce((s, i) => s + i.w, 0);
  const otherW = b.other ? (r.num(b.other.entity) ?? 0) : 0;
  const max = Math.max(1, ...shown.map((i) => i.w), restW, otherW);
  const items: BarView[] = shown.map((i) => ({ name: i.name, value: watts(i.w), fraction: i.w / max, dim: false, entity: i.entity }));
  if (rest.length) items.push({ name: `${rest.length} more`, value: watts(restW), fraction: restW / max, dim: true, entity: null });
  if (b.other && otherW >= 1) items.push({ name: b.other.name, value: watts(otherW), fraction: otherW / max, dim: true, entity: b.other.entity });
  return { title: b.title ?? "Drawing now", items };
}

export function settingView(r: StateReader, s: SettingSpec): SettingView {
  const value = r.num(s.entity);
  const step = r.numAttr(s.entity, "step") ?? 1;
  // As many decimals as the step needs, unless set (a 0.5 step shows "4.5 h")
  const digits = s.digits ?? (Number.isInteger(step) || (value !== null && Number.isInteger(value)) ? 0 : (step.toString().split(".")[1]?.length ?? 1));
  return {
    entity: s.entity,
    label: s.label,
    value,
    text: readingText(r, { entity: s.entity, digits }) ?? "–",
    min: r.numAttr(s.entity, "min") ?? -Infinity,
    max: r.numAttr(s.entity, "max") ?? Infinity,
    step,
  };
}

/** Energy figures: one decimal under 10, whole numbers above. */
const energyText = (n: number | null) => (n === null ? "–" : Math.abs(n) < 10 ? n.toFixed(1) : Math.round(n).toString());

/** Rolling totals fetched from long-term statistics, by `rollingKey`. */
export type RollingTotals = ReadonlyMap<string, number | null>;

export const rollingKey = (r: RollingSpec) => `${r.entity}|${r.days}|${r.minus ?? ""}`;

/** The rolling totals an energy table needs. */
export const rollingSpecs = (e: EnergySpec | undefined): RollingSpec[] =>
  (e?.rows ?? []).flatMap((row) => row.values.filter((v): v is RollingSpec => typeof v !== "string"));

export function energyView(r: StateReader, e: EnergySpec, rolling: RollingTotals = new Map()): EnergyView {
  const first = e.rows[0]?.values[0];
  const firstEntity = typeof first === "string" ? first : first?.entity;
  const unit = firstEntity ? unitOf(r, firstEntity) : "";
  return {
    title: e.title ?? (unit ? `Energy, ${unit}` : "Energy"),
    columns: e.columns,
    rows: e.rows.map((row) => ({
      name: row.name,
      cells: row.values.map((v) =>
        typeof v === "string"
          ? { text: energyText(r.num(v)), entity: v }
          : { text: energyText(rolling.get(rollingKey(v)) ?? null), entity: v.entity },
      ),
    })),
  };
}

export function spaceView(r: StateReader, c: SpaceConfig, opts: { barsExpanded?: boolean; rolling?: RollingTotals } = {}): SpaceView {
  return {
    aside: c.aside ? readingText(r, c.aside) : null,
    readings: (c.readings ?? []).map((h) => heroView(r, h)),
    verdict: c.verdict ? verdictView(r, c.verdict) : null,
    rows: (c.rows ?? []).map((row) => rowView(r, row)),
    bars: c.bars ? barsView(r, c.bars, opts.barsExpanded) : null,
    settings: (c.settings ?? []).map((s) => settingView(r, s)),
    energy: c.energy ? energyView(r, c.energy, opts.rolling) : null,
  };
}
