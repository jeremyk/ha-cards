import type { CardConfig } from "../../lib/hass";
import type { HotWaterConfig } from "../hot-water/config";

/** A plain on/off device: switch, light, fan, input_boolean. */
export interface SwitchRowConfig {
  type?: "switch";
  name: string;
  entity: string;
  icon?: string;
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

export type HouseRowConfig = SwitchRowConfig | CoverRowConfig | HotWaterRowConfig;

export interface HouseConfig extends CardConfig {
  rows: HouseRowConfig[];
}
