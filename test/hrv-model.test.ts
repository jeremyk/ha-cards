import { describe, expect, it } from "vitest";
import { HRV_DEFAULTS, type HrvConfig } from "../src/cards/hrv/config";
import { hrvView, thresholds } from "../src/cards/hrv/model";
import { StateReader } from "../src/lib/hass";
import { NOW, minutesAgo, minutesAhead, states } from "./fixtures";

const config: HrvConfig = { type: "custom:hrv-status-card", ...HRV_DEFAULTS };
const view = (overrides: Parameters<typeof states>[0] = {}) =>
  hrvView(new StateReader(states(overrides), NOW), config);
const active = (v: ReturnType<typeof view>) => v.triggers.filter((t) => t.active).map((t) => t.key);

const boosting = (reason: string, extra: Parameters<typeof states>[0] = {}) => ({
  "climate.zehnder_hrv_ventilation": { state: "fan_only", attributes: { fan_mode: "high" } },
  "sensor.zehnder_hrv_supply_air_level": "80.0",
  "sensor.zehnder_hrv_return_air_level": "70.0",
  "input_text.hrv_boost_reason": reason,
  ...extra,
});

describe("status line", () => {
  it("is Steady at the home level with nothing boosting", () => {
    const v = view();
    expect(v).toMatchObject({ running: "medium", headline: "Steady", detail: "", tone: "success" });
    expect(v.supplyPct).toBe(54);
    expect(v.exhaustPct).toBe(45);
    expect(active(v)).toEqual([]);
  });

  it("shows an auto boost as lasting until its trigger clears", () => {
    const v = view(
      boosting("VOC", {
        "timer.hrv_boost": { state: "active", attributes: { duration: "0:30:00", finishes_at: minutesAhead(28) } },
        "automation.bathroom_humidity_hrv_boost": { state: "on", attributes: { last_triggered: minutesAgo(2) } },
        "binary_sensor.first_floor_voc_high": { state: "on", attributes: { upper: 200, hysteresis: 20 }, changed: 37 },
      }),
    );
    expect(v).toMatchObject({ running: "high", headline: "Auto boost", detail: "VOC · until it clears", tone: "warning" });
    expect(active(v)).toEqual(["voc"]);
  });

  it("counts down the 5-minute wind-down once an air boost clears", () => {
    const v = view(
      boosting("VOC", {
        "timer.hrv_boost": { state: "active", attributes: { duration: "0:05:00", finishes_at: minutesAhead(4) } },
        "automation.bathroom_humidity_hrv_boost": { state: "on", attributes: { last_triggered: minutesAgo(1) } },
      }),
    );
    expect(v.detail).toBe("VOC cleared · back to Medium in 4 min");
  });

  it("counts down a shower boost's 30-minute run-on after the last trigger", () => {
    const v = view(
      boosting("shower humidity", {
        "timer.hrv_boost": { state: "active", attributes: { duration: "0:30:00", finishes_at: minutesAhead(22) } },
        "automation.bathroom_humidity_hrv_boost": { state: "on", attributes: { last_triggered: minutesAgo(8) } },
      }),
    );
    expect(v.detail).toBe("shower humidity cleared · back to Medium in 22 min");
  });

  it("shows minutes left for a dashboard boost", () => {
    const v = view(
      boosting("dashboard", {
        "timer.hrv_boost": { state: "active", attributes: { duration: "0:30:00", finishes_at: minutesAhead(17) } },
      }),
    );
    expect(v).toMatchObject({ headline: "Boost", detail: "started from the dashboard · 17 min left" });
  });

  it("reports a wall-button boost as a manual boost at High", () => {
    const v = view({ "binary_sensor.hrv_manual_boost": "on", "sensor.zehnder_hrv_supply_air_level": "80.0" });
    expect(v).toMatchObject({ running: "high", headline: "Manual boost", detail: "" });
    expect(active(v)).toEqual(["manual"]);
  });

  it("shows Away when everyone is out and the unit is at the away level", () => {
    const v = view({
      "person.jeremy": "not_home",
      "person.grace": "not_home",
      "input_select.hrv_base_level": { state: "low", changed: 90 },
      "climate.zehnder_hrv_ventilation": { state: "fan_only", attributes: { fan_mode: "low" } },
    });
    expect(v).toMatchObject({ headline: "Away", tone: "info", everyoneAway: true });
    expect(v.detail).toMatch(/^since /);
  });

  it("flags a level set on the ComfoSense panel", () => {
    const v = view({ "climate.zehnder_hrv_ventilation": { state: "fan_only", attributes: { fan_mode: "low" } } });
    expect(v).toMatchObject({ headline: "Set from the panel", detail: "Home Assistant's level is Medium" });
  });

  it("puts a lost link above everything else", () => {
    const v = view({ "binary_sensor.zehnder_hrv_communication": "off", "binary_sensor.hrv_manual_boost": "on" });
    expect(v).toMatchObject({ headline: "No link to the HRV", tone: "danger" });
    expect(v.unit.linkUp).toBe(false);
    expect(active(v)).toEqual([]);
  });
});

describe("trigger boxes", () => {
  it("use the lower hold limits while a boost is running", () => {
    const humid = { "sensor.bathroom_humidity_delta": "9.1", "sensor.first_floor_air_quality_pm2_5": "13" };
    expect(active(view(humid))).toEqual([]);
    expect(active(view({ ...humid, "timer.hrv_boost": { state: "active", attributes: {} } }))).toEqual(["humidity", "pm25"]);
  });

  it("only count VOC once it has been high for the hold time", () => {
    const voc = (changed: number) => ({
      "binary_sensor.first_floor_voc_high": { state: "on", attributes: { upper: 200, hysteresis: 20 }, changed },
    });
    expect(active(view(voc(4)))).toEqual([]);
    expect(active(view(voc(12)))).toEqual(["voc"]);
  });

  it("show each start threshold and open its helper", () => {
    const v = view();
    expect(v.triggers.map((t) => t.hint)).toEqual([">10", ">220", ">1000", ">15", undefined]);
    expect(v.triggers.map((t) => t.entity)).toEqual([
      "input_number.hrv_boost_humidity_start",
      "binary_sensor.first_floor_voc_high",
      "input_number.hrv_boost_co2_start",
      "input_number.hrv_boost_pm2_5_start",
      "binary_sensor.hrv_manual_boost",
    ]);
  });
});

describe("thresholds", () => {
  it("follow the helpers", () => {
    const r = new StateReader(
      states({
        "input_number.hrv_boost_humidity_start": "12.5",
        "binary_sensor.first_floor_voc_high": { state: "off", attributes: { upper: 250, hysteresis: 10 } },
      }),
      NOW,
    );
    expect(thresholds(r, config)).toMatchObject({ humidity: [12.5, 8], voc: [260, 240] });
  });

  it("fall back to the original values when helpers are missing", () => {
    const r = new StateReader({}, NOW);
    expect(thresholds(r, config)).toEqual({ humidity: [10, 8], voc: [220, 180], co2: 1000, pm25: [15, 12] });
  });
});

describe("unit status", () => {
  it("rounds per-side recovery and averages them", () => {
    expect(view().unit.recovery).toEqual({ supply: 70, exhaust: 93, overall: 82 });
  });

  it("hides recovery while the bypass is open", () => {
    expect(view({ "binary_sensor.zehnder_hrv_bypass_open": "on" }).unit.recovery).toEqual({
      supply: null,
      exhaust: null,
      overall: null,
    });
  });

  it("grades the filter by hours against the unit's interval", () => {
    const filter = (hours: string, extra = {}) => view({ "sensor.zehnder_hrv_filter_hours": hours, ...extra }).unit.filter;
    expect(filter("754")).toBe("ok");
    expect(filter("4100")).toBe("soon"); // last 2 weeks of 26
    expect(filter("4400")).toBe("bad"); // past 26 weeks
    expect(filter("754", { "binary_sensor.zehnder_hrv_filter_full": "on" })).toBe("bad");
  });

  it("surfaces unit errors and frost protection", () => {
    const u = view({
      "sensor.zehnder_hrv_error_status": "A5",
      "binary_sensor.zehnder_hrv_frost_protection_active": "on",
    }).unit;
    expect(u).toMatchObject({ error: "A5", frostProtection: true });
  });
});

it("copes with every entity missing", () => {
  const v = hrvView(new StateReader({}, NOW), config);
  expect(v).toMatchObject({ running: "unknown", headline: "No link to the HRV" });
  expect(v.triggers.map((t) => t.value)).toEqual(["–", "–", "–", "–", "Manual"]);
});
