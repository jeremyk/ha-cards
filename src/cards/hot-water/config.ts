import type { CardConfig } from "../../lib/hass";

/** Hot water recirculation (Shelly recirc controller + Navien). Override any key in YAML. */
export interface HotWaterConfig extends CardConfig {
  /** Recirculation allowed (the Shelly's enable boolean). */
  enable: string;
  /** The recirc pump call (Shelly relay). */
  pump: string;
  /** Automation that turns `enable` on and off on a schedule. */
  schedule: string;
  /** Shown under the Schedule toggle. */
  schedule_text: string;
  return_temp: string;
  outlet_temp: string;
  /** Navien water flow (gpm). */
  flow: string;
  start_below: string;
  stop_above: string;
  /**
   * Flow above this with the pump off means a tap is open, so the pump holds.
   * Mirrors idleDrawFlowGpm in the Shelly script; only used for the status text.
   */
  idle_draw_gpm: number;
  /** Same while the pump runs (recirc alone moves about 1 gpm). Mirrors runDrawFlowGpm. */
  run_draw_gpm: number;
}

export const HOT_WATER_DEFAULTS: Omit<HotWaterConfig, "type"> = {
  enable: "switch.hot_water_enable",
  pump: "switch.hot_water_pump",
  schedule: "automation.hot_water_schedule",
  schedule_text: "6–9 am, 6 pm–1 am when home",
  return_temp: "sensor.hot_water_pipe_temperature",
  outlet_temp: "sensor.hot_water_outlet_temperature",
  flow: "sensor.utility_navien_navien_water_flow",
  start_below: "number.hot_water_start_below",
  stop_above: "number.hot_water_stop_above",
  idle_draw_gpm: 0.3,
  run_draw_gpm: 1.3,
};
