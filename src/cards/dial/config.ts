import type { ZoneConfig } from "../zone/config";

/**
 * A thermostat shown as a dial. The dial only shows readings; the target is set
 * with the − / + below it. Takes every key the zone card does, plus:
 *
 * ```yaml
 * type: custom:thermostat-dial-card
 * climate: climate.first_floor
 * room: sensor.first_floor_room_average
 * heating: binary_sensor.first_floor_pump_on
 * aim: sensor.first_floor_room_aim        # what the controller is actually aiming at
 * reason: sensor.first_floor_heat_reason  # e.g. "away −2.6°F"
 * dial_min: 62
 * dial_max: 78
 * lines:
 *   - entity: input_text.first_floor_direct_plan
 *     label: Plan
 * ```
 */
export interface DialConfig extends ZoneConfig {
  /**
   * The target the controller is really using when it differs from the thermostat's
   * (a setback, Power Save). Shown as a second marker, with the gap between them shaded.
   */
  aim?: string;
  /** Temperatures at the two ends of the dial. */
  dial_min?: number;
  dial_max?: number;
}

export const DIAL_DEFAULTS: Omit<DialConfig, "type" | "climate"> = {
  icon: "mdi:heating-coil",
  dial_min: 62,
  dial_max: 78,
};
