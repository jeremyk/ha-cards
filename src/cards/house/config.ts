import type { CardConfig } from "../../lib/hass";
import type { RowConfig } from "../../lib/rows";

export type { CoverRowConfig, HotWaterRowConfig, SwitchRowConfig, StatusRowConfig, ClimateRowConfig } from "../../lib/rows";
export type HouseRowConfig = RowConfig;

export interface HouseConfig extends CardConfig {
  rows: HouseRowConfig[];
}
