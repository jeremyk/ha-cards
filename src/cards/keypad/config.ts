import type { CardConfig } from "../../lib/hass";
import { ALARM_DEFAULTS, type AlarmEntryConfig } from "../alarm/config";

/**
 * A keypad for a code-protected alarm panel (e.g. a wall tablet). While the
 * alarm is off it is one big "turn on" button; while it is on, a keypad with a
 * big "Turn off" button under it. Home Assistant checks the code. Override any key in YAML.
 */
export interface KeypadConfig extends CardConfig {
  /** alarm_control_panel that takes the code (code_format: number). */
  entity: string;
  /** Binary sensor that's on while the alarm can be turned on. Off = the button is disabled. */
  ready: string;
  /** Doors named in the reason when the alarm can't be turned on. */
  entry_points: AlarmEntryConfig[];
  /** Timer for the exit delay, counted down while turning on. */
  exit_timer: string;
  /** Timer for the entry delay, counted down after a door opens. */
  entry_timer: string;
  /** input_text with the last trigger, shown while triggered. */
  last_event: string;
  /** Text on the turn-on button. */
  arm_text: string;
  /** Service that turns the alarm on: alarm_arm_away or alarm_arm_home. */
  arm_service: "alarm_arm_away" | "alarm_arm_home";
  /** Shortest code the Turn off button accepts. */
  min_digits: number;
  /** Longest code that can be typed. */
  max_digits: number;
}

export const KEYPAD_DEFAULTS: Omit<KeypadConfig, "type"> = {
  entity: "alarm_control_panel.house_alarm",
  ready: "binary_sensor.alarm_full_ready",
  entry_points: ALARM_DEFAULTS.entry_points,
  exit_timer: ALARM_DEFAULTS.exit_timer,
  entry_timer: ALARM_DEFAULTS.entry_timer,
  last_event: ALARM_DEFAULTS.last_event,
  arm_text: "Turn on alarm",
  arm_service: "alarm_arm_away",
  min_digits: 4,
  max_digits: 8,
};
