import type { HassEntity, HomeAssistant } from "../src/lib/hass";

export const NOW = new Date("2026-12-19T10:00:00-08:00").getTime();
export const minutesAgo = (m: number) => new Date(NOW - m * 60_000).toISOString();
export const minutesAhead = (m: number) => new Date(NOW + m * 60_000).toISOString();

type Spec = string | { state: string; attributes?: Record<string, unknown>; changed?: number };

export function entity(id: string, spec: Spec): HassEntity {
  const s = typeof spec === "string" ? { state: spec } : spec;
  const changed = minutesAgo(s.changed ?? 60);
  return { entity_id: id, state: s.state, attributes: s.attributes ?? {}, last_changed: changed, last_updated: changed };
}

/** Real readings from the house on 2026-12-19, fan on Medium, nothing boosting. */
export const STEADY: Record<string, Spec> = {
  "climate.zehnder_hrv_ventilation": { state: "fan_only", attributes: { fan_mode: "medium" } },
  "binary_sensor.zehnder_hrv_communication": "on",
  "binary_sensor.hrv_manual_boost": "off",
  "timer.hrv_boost": { state: "idle", attributes: { duration: "0:30:00" } },
  "input_text.hrv_boost_reason": "VOC",
  "input_select.hrv_base_level": "medium",
  "sensor.zehnder_hrv_supply_air_level": "54.0",
  "sensor.zehnder_hrv_return_air_level": "45.0",
  "automation.hrv_presence_level": "on",
  "automation.bathroom_humidity_hrv_boost": { state: "on", attributes: { last_triggered: minutesAgo(40) } },
  "person.jeremy": "home",
  "person.grace": "home",
  "sensor.bathroom_humidity_delta": "3.1",
  "sensor.first_floor_air_quality_voc_index": "170",
  "binary_sensor.first_floor_voc_high": { state: "off", attributes: { upper: 200, hysteresis: 20 } },
  "sensor.first_floor_air_quality_co2": "540",
  "sensor.first_floor_air_quality_pm2_5": "0.3",
  "input_number.hrv_boost_humidity_start": "10.0",
  "input_number.hrv_boost_humidity_hold": "8.0",
  "input_number.hrv_boost_co2_start": "1000.0",
  "input_number.hrv_boost_pm2_5_start": "15.0",
  "input_number.hrv_boost_pm2_5_hold": "12.0",
  "sensor.zehnder_hrv_filter_status": "Ok",
  "binary_sensor.zehnder_hrv_filter_full": "off",
  "sensor.zehnder_hrv_filter_hours": "754.0",
  "sensor.zehnder_hrv_filter_interval_setting": "26.0",
  "binary_sensor.zehnder_hrv_bypass_open": "off",
  "binary_sensor.zehnder_hrv_frost_protection_active": "off",
  "sensor.zehnder_hrv_error_status": "None",
  "sensor.zehnder_hrv_outdoor_air_t1": "42.8",
  "sensor.zehnder_hrv_supply_air_t2": "61.7",
  "sensor.zehnder_hrv_return_air_t3": "69.8",
  "sensor.zehnder_hrv_exhaust_air_t4": "45.5",
  "sensor.hrv_heat_recovery_1h": "70.4",
  "sensor.hrv_exhaust_recovery_1h": "93.2",
};

/** STEADY with some entities replaced (or removed with `null`). */
export function states(overrides: Record<string, Spec | null> = {}): HomeAssistant["states"] {
  const merged: Record<string, Spec | null> = { ...STEADY, ...overrides };
  const out: HomeAssistant["states"] = {};
  for (const [id, spec] of Object.entries(merged)) if (spec !== null) out[id] = entity(id, spec);
  return out;
}

export function fakeHass(s: HomeAssistant["states"]) {
  const calls: Array<{ domain: string; service: string; data?: Record<string, unknown> }> = [];
  const hass: HomeAssistant = {
    states: s,
    callService: async (domain, service, data) => {
      calls.push({ domain, service, data });
    },
  };
  return { hass, calls };
}
