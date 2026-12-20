import type { ExtrasConfig } from "../../lib/extras";
import type { CardConfig } from "../../lib/hass";

/**
 * One heating zone. Only `climate` is required; everything else is optional,
 * so the same card covers a plain thermostat and the first-floor slab.
 *
 * ```yaml
 * type: custom:radiant-zone-card
 * climate: climate.master_bedroom_thermostat
 * room: sensor.master_bedroom_room_average
 * demand: sensor.master_bedroom_thermostat_pi_heating_demand
 * toggles:
 *   - entity: input_boolean.master_bedroom_floor_warm
 *     name: Floor warm
 *     subtitle: 9:30–11 pm, 6–7:30 am
 * ```
 */
export interface ZoneConfig extends CardConfig, ExtrasConfig {
  climate: string;
  /** Room temperature shown big; defaults to the thermostat's own reading. */
  room?: string;
  /** Heat demand (%), shown on the status line while heating. */
  demand?: string;
  /** On while heat is actually flowing (e.g. a pump), when the thermostat's own action can't tell. */
  heating?: string;
  /** Header icon. */
  icon?: string;
  /**
   * Status shown in grey, in place of a red "Thermostat offline", when the unit is
   * unavailable on purpose (e.g. "Breaker off" for a mini split shut off for winter).
   */
  offline_text?: string;
  /** Mode buttons, e.g. [off, heat, cool, fan_only, dry]; `true` = every mode the unit offers. */
  hvac_modes?: string[] | true;
  /** Fan speed buttons, e.g. [auto, low, medium, high]; `true` = every speed the unit offers. */
  fan_modes?: string[] | true;
}

export const ZONE_DEFAULTS: Omit<ZoneConfig, "type" | "climate"> = {
  icon: "mdi:heating-coil",
};
