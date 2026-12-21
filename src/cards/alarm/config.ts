import type { CardConfig } from "../../lib/hass";

/** One choice in the mode control. `option` is the input_select option it selects. */
export interface AlarmModeConfig {
  option: string;
  label?: string;
  icon?: string;
  /** Binary sensor that's on while this mode can be turned on. Off = the button is disabled. */
  ready?: string;
  /** Shown under the control while the button is disabled. `{open}` = the open doors. */
  blocked_text?: string;
}

/**
 * A way into the house: a row in the entry list, counted in the doors chip and
 * named in `{open}`. `door` is an open/close sensor or a cover (garage door);
 * `lock` is optional.
 */
export interface AlarmEntryConfig {
  name: string;
  door: string;
  lock?: string;
  /** "door" (default) or "garage": picks the row's icons. */
  kind?: "door" | "garage";
}

/**
 * The house alarm. Home Assistant decides everything (status, delays, when a
 * mode can be turned on); the card shows it and switches the mode. Override any key in YAML.
 */
export interface AlarmConfig extends CardConfig {
  /** input_select with the modes (Off / Partial / Full). */
  mode: string;
  /** Template sensor: off, arming, partial, full, entry_delay or triggered. */
  status: string;
  /** Timer running while the alarm is arming after being turned on. */
  exit_timer: string;
  /** Timer running between an entry door opening and the alert. */
  entry_timer: string;
  /** input_text holding the last trigger ("Kitchen Door Sensor opened · Full · Sun 2:14 PM"). */
  last_event: string;
  modes: AlarmModeConfig[];
  entry_points: AlarmEntryConfig[];
  /** What each armed mode watches, shown under the status. */
  partial_text: string;
  full_text: string;
}

export const ALARM_DEFAULTS: Omit<AlarmConfig, "type"> = {
  mode: "input_select.alarm_mode",
  status: "sensor.alarm_status",
  exit_timer: "timer.alarm_exit_delay",
  entry_timer: "timer.alarm_entry_delay",
  last_event: "input_text.alarm_last_event",
  modes: [
    { option: "Off", icon: "mdi:shield-off-outline" },
    {
      option: "Partial",
      icon: "mdi:shield-half-full",
      ready: "binary_sensor.alarm_partial_ready",
      blocked_text: "only while you're both away",
    },
    {
      option: "Full",
      icon: "mdi:shield-lock",
      ready: "binary_sensor.alarm_full_ready",
      blocked_text: "close {open} first",
    },
  ],
  entry_points: [
    { name: "Front door", door: "binary_sensor.front_door_door", lock: "lock.front_door" },
    { name: "Kitchen door", door: "binary_sensor.kitchen_kitchen_door_sensor", lock: "lock.kitchen_back_door" },
    { name: "Garage side door", door: "binary_sensor.garage_garage_side_door_sensor", lock: "lock.garage_side_door" },
    { name: "Garage door", door: "cover.smart_garage_door_2104205305991536101448e1e96d6f97_garage", kind: "garage" },
  ],
  partial_text: "Watching the bedroom and garage",
  full_text: "Watching the whole house",
};
