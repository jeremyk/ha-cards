import type { CardConfig } from "../../lib/hass";

/** Every entity the HRV card reads. Override any key in the dashboard YAML. */
export interface HrvConfig extends CardConfig {
  /** Shortcut for `hide: [toggles, triggers, unit]`: just the status and Boost / End boost. */
  compact: boolean;
  climate: string;
  link: string;
  manual_boost: string;
  boost_timer: string;
  boost_reason: string;
  base_level: string;
  supply_pct: string;
  exhaust_pct: string;
  boost_script: string;
  away_automation: string;
  auto_automation: string;
  people: string[];

  // Auto-boost trigger readings
  humidity_delta: string;
  voc_index: string;
  voc_high: string;
  co2: string;
  pm25: string;

  // Auto-boost thresholds, shared with the automations
  humidity_start: string;
  humidity_hold: string;
  co2_start: string;
  pm25_start: string;
  pm25_hold: string;
  /** The automation's "VOC high for N minutes" before it boosts. */
  voc_hold_min: number;

  // Unit health
  filter_status: string;
  filter_full: string;
  filter_hours: string;
  filter_interval: string;
  /** Filter dot turns yellow this many weeks before the interval ends. */
  filter_warn_weeks: number;
  bypass_open: string;
  frost_protection: string;
  error_status: string;

  // Temperatures and heat recovery (1-hour averages)
  t_outdoor: string;
  t_supply: string;
  t_return: string;
  t_exhaust: string;
  recovery_supply: string;
  recovery_exhaust: string;
}

export const HRV_DEFAULTS: Omit<HrvConfig, "type"> = {
  compact: false,
  climate: "climate.zehnder_hrv_ventilation",
  link: "binary_sensor.zehnder_hrv_communication",
  manual_boost: "binary_sensor.hrv_manual_boost",
  boost_timer: "timer.hrv_boost",
  boost_reason: "input_text.hrv_boost_reason",
  base_level: "input_select.hrv_base_level",
  supply_pct: "sensor.zehnder_hrv_supply_air_level",
  exhaust_pct: "sensor.zehnder_hrv_return_air_level",
  boost_script: "script.hrv_bath_boost",
  away_automation: "automation.hrv_presence_level",
  auto_automation: "automation.bathroom_humidity_hrv_boost",
  people: ["person.jeremy", "person.grace"],

  humidity_delta: "sensor.bathroom_humidity_delta",
  voc_index: "sensor.first_floor_air_quality_voc_index",
  voc_high: "binary_sensor.first_floor_voc_high",
  co2: "sensor.first_floor_air_quality_co2",
  pm25: "sensor.first_floor_air_quality_pm2_5",

  humidity_start: "input_number.hrv_boost_humidity_start",
  humidity_hold: "input_number.hrv_boost_humidity_hold",
  co2_start: "input_number.hrv_boost_co2_start",
  pm25_start: "input_number.hrv_boost_pm2_5_start",
  pm25_hold: "input_number.hrv_boost_pm2_5_hold",
  voc_hold_min: 10,

  filter_status: "sensor.zehnder_hrv_filter_status",
  filter_full: "binary_sensor.zehnder_hrv_filter_full",
  filter_hours: "sensor.zehnder_hrv_filter_hours",
  filter_interval: "sensor.zehnder_hrv_filter_interval_setting",
  filter_warn_weeks: 2,
  bypass_open: "binary_sensor.zehnder_hrv_bypass_open",
  frost_protection: "binary_sensor.zehnder_hrv_frost_protection_active",
  error_status: "sensor.zehnder_hrv_error_status",

  t_outdoor: "sensor.zehnder_hrv_outdoor_air_t1",
  t_supply: "sensor.zehnder_hrv_supply_air_t2",
  t_return: "sensor.zehnder_hrv_return_air_t3",
  t_exhaust: "sensor.zehnder_hrv_exhaust_air_t4",
  recovery_supply: "sensor.hrv_heat_recovery_1h",
  recovery_exhaust: "sensor.hrv_exhaust_recovery_1h",
};
