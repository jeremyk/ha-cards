import type { Tone } from "../../lib/components";
import type { CardConfig } from "../../lib/hass";
import type { ReadingSpec, RowConfig } from "../../lib/rows";

/** A big reading at the top, label underneath. */
export interface HeroSpec {
  entity: string;
  label: string;
  digits?: number;
  /** Leave the unit off ("30.7" over "kWh today"). */
  show_unit?: boolean;
}

/**
 * One line comparing a reading with another reading or a number. `{diff}` in
 * the text is the gap, in the reading's unit.
 */
export interface VerdictSpec {
  value: string;
  /** An entity or a number (default 0). */
  against?: string | number;
  digits?: number;
  above: { text: string; tone?: Tone };
  below: { text: string; tone?: Tone };
}

/** Power use ranked, one bar each. */
export interface BarsSpec {
  title?: string;
  items: Array<{ entity: string; name: string }>;
  /** How many bars before the rest fold into "N more" (default 8). */
  show?: number;
  /** A remainder (e.g. unmonitored power), shown dimmed last when above zero. */
  other?: { entity: string; name: string };
}

/** A number or input_number to adjust with −/+. */
export interface SettingSpec {
  entity: string;
  label: string;
  digits?: number;
}

/**
 * A rolling total from Home Assistant's long-term statistics, e.g. the last
 * 30 days of an energy meter. Kept indefinitely, unlike state history.
 */
export interface RollingSpec {
  entity: string;
  days: number;
  /** Another meter to subtract over the same window, e.g. a plug-metered load on a metered circuit. */
  minus?: string;
}

/** Energy by device and period: one row per device, one value per column (an entity or a rolling total). */
export interface EnergySpec {
  title?: string;
  columns: string[];
  rows: Array<{ name: string; values: Array<string | RollingSpec> }>;
}

export interface SpaceConfig extends CardConfig {
  /** Small reading on the right of the title row, label first ("Outside dew point 41°"). */
  aside?: ReadingSpec;
  readings?: HeroSpec[];
  verdict?: VerdictSpec;
  rows?: RowConfig[];
  bars?: BarsSpec;
  settings?: SettingSpec[];
  /** Start with settings unfolded (default false). */
  settings_open?: boolean;
  energy?: EnergySpec;
}

export const SPACE_SECTIONS = ["readings", "verdict", "rows", "bars", "settings", "energy"] as const;
