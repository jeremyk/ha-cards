import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { HOT_WATER_DEFAULTS, type HotWaterConfig } from "../src/cards/hot-water/config";
import { hotWaterView } from "../src/cards/hot-water/model";
import { zoneView } from "../src/cards/zone/model";
import { outdoorTemp, type ClimateZonesCard } from "../src/cards/zones/climate-zones-card";
import { StateReader } from "../src/lib/hass";
import { NOW, entity, fakeHass, states as hrvStates } from "./fixtures";
import type { HrvStatusCard } from "../src/cards/hrv/hrv-status-card";

type Spec = Parameters<typeof entity>[1];
const statesOf = (specs: Record<string, Spec>) =>
  Object.fromEntries(Object.entries(specs).map(([id, s]) => [id, entity(id, s)]));
const F = { unit_of_measurement: "°F" };

// Readings from the house on 2026-12-19
const HOT_WATER: Record<string, Spec> = {
  "switch.hot_water_enable": "on",
  "switch.hot_water_pump": "off",
  "automation.hot_water_schedule": "on",
  "sensor.hot_water_pipe_temperature": { state: "104.2", attributes: F },
  "sensor.hot_water_outlet_temperature": { state: "77.684", attributes: F },
  "sensor.utility_navien_navien_water_flow": { state: "0.0", attributes: { unit_of_measurement: "gal/min" } },
  "number.hot_water_start_below": { state: "101", attributes: F },
  "number.hot_water_stop_above": { state: "103", attributes: F },
};
const hw: HotWaterConfig = { type: "custom:hot-water-card", ...HOT_WATER_DEFAULTS };
const hwView = (overrides: Record<string, Spec> = {}) =>
  hotWaterView(new StateReader(statesOf({ ...HOT_WATER, ...overrides }), NOW), hw);

describe("hot water model", () => {
  it("is Ready while the return is above the start point", () => {
    expect(hwView()).toMatchObject({ state: "ready", headline: "Ready", detail: "pump starts below 101°", returnTemp: "104°", outletTemp: "78°" });
  });

  it("explains a running pump", () => {
    const v = hwView({ "switch.hot_water_pump": "on", "sensor.hot_water_pipe_temperature": { state: "98", attributes: F } });
    expect(v).toMatchObject({ state: "recirculating", detail: "stops above 103°" });
    expect(v.readings.find((r) => r.key === "pump")).toMatchObject({ value: "On", active: true });
  });

  it("doesn't light Flow for the pump's own loop flow", () => {
    const running = (gpm: string) =>
      hwView({ "switch.hot_water_pump": "on", "sensor.utility_navien_navien_water_flow": { state: gpm, attributes: {} } })
        .readings.find((r) => r.key === "flow")!.active;
    expect(running("1.0")).toBe(false);
    expect(running("2.4")).toBe(true);
  });

  it("holds while a tap is open", () => {
    const v = hwView({
      "sensor.hot_water_pipe_temperature": { state: "96", attributes: F },
      "sensor.utility_navien_navien_water_flow": { state: "2.14", attributes: {} },
    });
    expect(v).toMatchObject({ state: "holding", detail: "water in use · 2.1 gpm" });
    expect(v.readings.find((r) => r.key === "flow")).toMatchObject({ value: "2.1 gpm", active: true });
  });

  it("is Starting when the return is cold and nothing is drawing", () => {
    expect(hwView({ "sensor.hot_water_pipe_temperature": { state: "96", attributes: F } })).toMatchObject({
      state: "waiting",
      detail: "return below 101°",
    });
  });

  it("is Off, noting a paused schedule", () => {
    expect(hwView({ "switch.hot_water_enable": "off" })).toMatchObject({ state: "off", detail: "" });
    expect(hwView({ "switch.hot_water_enable": "off", "automation.hot_water_schedule": "off" }).detail).toBe("schedule paused");
  });

  it("shows the Shelly being unreachable as Offline in grey", () => {
    expect(hwView({ "switch.hot_water_enable": "unavailable" })).toMatchObject({ state: "offline", headline: "Offline", tone: "neutral" });
  });
});

describe("mini splits in the zone model", () => {
  const split = (state: string, attrs: Record<string, unknown> = {}) =>
    zoneView(
      new StateReader(
        statesOf({
          "climate.garage": {
            state,
            attributes: { current_temperature: 65.5, temperature: 62.5, min_temp: 62.5, max_temp: 86, target_temp_step: 0.5, fan_mode: "medium", hvac_action: null, ...attrs },
          },
        }),
        NOW,
      ),
      { climate: "climate.garage" },
    );

  it("shows the selected mode and fan when the unit reports no action", () => {
    expect(split("heat")).toMatchObject({ mode: "on", headline: "Heat", detail: "fan medium", tone: "warning", room: "66°" });
    expect(split("cool").headline).toBe("Cool");
    expect(split("heat_cool").headline).toBe("Auto");
    expect(split("fan_only", { fan_mode: "lowMedium" })).toMatchObject({ headline: "Fan", detail: "fan low-medium" });
  });

  it("uses the reported action when there is one", () => {
    expect(split("cool", { hvac_action: "cooling" })).toMatchObject({ mode: "cooling", headline: "Cooling" });
  });

  it("drops the stepper when off", () => {
    expect(split("off")).toMatchObject({ mode: "off", headline: "Off", detail: "", limits: null });
  });
});

describe("heat reason in the zone model", () => {
  const bedroom = (hvac: string, reason: string | undefined, demand = "45") =>
    zoneView(
      new StateReader(
        statesOf({
          "climate.mbr": { state: hvac, attributes: { current_temperature: 66, temperature: 72, min_temp: 41, max_temp: 86, hvac_action: hvac === "off" ? "off" : "heating" } },
          "sensor.mbr_demand": { state: demand, attributes: { unit_of_measurement: "%" } },
          ...(reason === undefined ? {} : { "sensor.mbr_reason": reason }),
        }),
        NOW,
      ),
      { climate: "climate.mbr", demand: "sensor.mbr_demand", reason: "sensor.mbr_reason" },
    );

  it("adds the reason after the demand", () => {
    expect(bedroom("heat", "floor warm")).toMatchObject({ headline: "Heating", detail: "demand 45% · floor warm", reason: "floor warm", demandPct: 45 });
  });

  it("hides none, missing and unavailable reasons", () => {
    for (const reason of ["none", "unavailable", undefined]) {
      expect(bedroom("heat", reason)).toMatchObject({ detail: "demand 45%", reason: null });
    }
  });

  it("never shows a reason while the zone is off", () => {
    expect(bedroom("off", "floor warm")).toMatchObject({ detail: "", reason: null });
  });
});

describe("outdoorTemp", () => {
  const r = new StateReader(
    statesOf({ "weather.home": { state: "rainy", attributes: { temperature: 42 } }, "sensor.out": { state: "43.6", attributes: F } }),
    NOW,
  );
  it("reads weather entities from their attribute", () => {
    expect([outdoorTemp(r, "weather.home"), outdoorTemp(r, "sensor.out"), outdoorTemp(r, undefined), outdoorTemp(r, "sensor.none")]).toEqual(
      ["42°", "44°", null, null],
    );
  });
});

describe("cards", () => {
  beforeAll(async () => {
    await import("../src/index");
  });
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = "";
  });

  async function mount<T extends HTMLElement & { setConfig(c: unknown): void; hass?: unknown; updateComplete: Promise<boolean> }>(
    tag: string,
    config: Record<string, unknown>,
    s: Record<string, ReturnType<typeof entity> | undefined>,
  ) {
    const { hass, calls } = fakeHass(s);
    const card = document.createElement(tag) as T;
    card.setConfig({ type: `custom:${tag}`, ...config });
    card.hass = hass;
    document.body.appendChild(card);
    await card.updateComplete;
    return { card, calls, root: card.shadowRoot!, text: () => card.shadowRoot!.textContent!.replace(/\s+/g, " ") };
  }

  const ZONES = {
    ...HOT_WATER,
    "weather.forecast_home": { state: "rainy", attributes: { temperature: 42 } },
    "climate.ac_loft": { state: "off", attributes: { current_temperature: 68, temperature: 75, min_temp: 50, max_temp: 90, target_temp_step: 0.5, fan_mode: "auto" } },
    "climate.garage": { state: "heat", attributes: { current_temperature: 65.5, temperature: 62.5, min_temp: 62.5, max_temp: 86, target_temp_step: 0.5, fan_mode: "medium" } },
  } satisfies Record<string, Spec>;
  const zonesConfig = {
    outdoor: "weather.forecast_home",
    zones: [
      { name: "Loft", climate: "climate.ac_loft" },
      { name: "Garage", climate: "climate.garage", icon: "mdi:garage" },
    ],
  };

  it("climate-zones-card lists each zone with a stepper only when it's on", async () => {
    const { root, text } = await mount<ClimateZonesCard>("climate-zones-card", zonesConfig, statesOf(ZONES));
    expect(text()).toContain("Outside 42°");
    const rows = [...root.querySelectorAll(".list-row")].map((z) => z.textContent!.replace(/\s+/g, " ").trim());
    expect(rows[0]).toMatch(/Loft Off 68°$/);
    expect(rows[1]).toMatch(/Garage Heat · fan medium 66° − 62.5° \+/);
  });

  it("climate-zones-card shows an offline zone in grey with a disabled stepper", async () => {
    const states = statesOf({ ...ZONES, "climate.ac_loft": { state: "unavailable", attributes: {} } });
    const { calls, root } = await mount<ClimateZonesCard>("climate-zones-card", zonesConfig, states);
    const [loft] = [...root.querySelectorAll<HTMLElement>(".list-row")];
    expect(loft.textContent!.replace(/\s+/g, " ").trim()).toMatch(/^Loft Offline – − – \+$/);
    expect(loft.style.getPropertyValue("--tone")).toBe("var(--tone-neutral)");
    const steps = [...loft.querySelectorAll<HTMLButtonElement>(".step")];
    expect(steps.map((b) => b.disabled)).toEqual([true, true]);
    for (const b of steps) b.click();
    expect(calls).toEqual([]);
  });

  it("hot-water-card disables its switches when the Shelly is offline", async () => {
    const { calls, root, text } = await mount("hot-water-card", {}, statesOf({ ...HOT_WATER, "switch.hot_water_enable": "unavailable" }));
    expect(text()).toContain("Offline");
    const [recirc, schedule] = [...root.querySelectorAll<HTMLButtonElement>(".toggle")];
    expect(recirc.disabled).toBe(true);
    expect(schedule.disabled).toBe(false);
    recirc.click();
    expect(calls).toEqual([]);
  });

  it("climate-zones-card puts the reason after the demand", async () => {
    const states = statesOf({
      ...ZONES,
      "climate.mbr": { state: "heat", attributes: { current_temperature: 66.2, temperature: 72, min_temp: 41, max_temp: 86, target_temp_step: 0.5, hvac_action: "heating" } },
      "sensor.mbr_demand": { state: "45", attributes: {} },
      "sensor.mbr_reason": "floor warm",
    });
    const { root } = await mount<ClimateZonesCard>(
      "climate-zones-card",
      { zones: [{ name: "Bedroom", climate: "climate.mbr", demand: "sensor.mbr_demand", reason: "sensor.mbr_reason" }] },
      states,
    );
    expect(root.querySelector(".list-row")!.textContent!.replace(/\s+/g, " ")).toContain("Bedroom Heating · 45% · floor warm");
  });

  it("climate-zones-card sends one target per zone after quick presses", async () => {
    vi.useFakeTimers();
    const { card, calls, root } = await mount<ClimateZonesCard>("climate-zones-card", zonesConfig, statesOf(ZONES));
    const up = () => [...root.querySelectorAll(".list-row")].find((r) => r.textContent!.includes("Garage"))!.querySelector<HTMLButtonElement>('[aria-label="Raise"]')!;
    up().click();
    await card.updateComplete;
    up().click();
    await card.updateComplete;
    vi.advanceTimersByTime(1000);
    expect(calls).toEqual([{ domain: "climate", service: "set_temperature", data: { entity_id: "climate.garage", temperature: 63.5 } }]);
  });

  it("climate-zones-card rejects zones without a name or climate", () => {
    const card = document.createElement("climate-zones-card") as ClimateZonesCard;
    expect(() => card.setConfig({ type: "custom:climate-zones-card", zones: [] })).toThrow(/at least one zone/);
    expect(() => card.setConfig({ type: "custom:climate-zones-card", zones: [{ name: "x" }] } as never)).toThrow(/name and a climate/);
  });

  it("hot-water-card hides the sections listed in hide", async () => {
    const full = await mount("hot-water-card", {}, statesOf(HOT_WATER));
    for (const s of ["104°", "Ready", "Recirculation", "Schedule", "Return", "Flow", "Start below"]) expect(full.text()).toContain(s);
    document.body.innerHTML = "";
    const slim = await mount("hot-water-card", { hide: ["schedule", "readings", "setpoints"] }, statesOf(HOT_WATER));
    expect(slim.text()).toContain("Recirculation");
    for (const s of ["Schedule", "Flow", "Start below"]) expect(slim.text()).not.toContain(s);
    expect(slim.root.querySelector(".toggle.wide")).not.toBeNull();
  });

  it("hot-water-card toggles the enable switch and the schedule automation", async () => {
    const { calls, root } = await mount("hot-water-card", {}, statesOf(HOT_WATER));
    root.querySelectorAll<HTMLButtonElement>(".toggle").forEach((b) => b.click());
    expect(calls).toEqual([
      { domain: "switch", service: "toggle", data: { entity_id: "switch.hot_water_enable" } },
      { domain: "automation", service: "toggle", data: { entity_id: "automation.hot_water_schedule" } },
    ]);
  });

  it("hrv-status-card hides individual sections", async () => {
    const { text } = await mount<HrvStatusCard>("hrv-status-card", { hide: ["toggles", "unit"] }, hrvStates());
    expect(text()).toContain("Boost 30 min");
    expect(text()).toContain("Hum Δ");
    for (const s of ["Away → Low", "Link OK"]) expect(text()).not.toContain(s);
  });
});

describe("climate-zones-card title row", () => {
  beforeAll(async () => {
    await import("../src/index");
  });
  afterEach(() => {
    document.body.innerHTML = "";
  });
  it("puts Outside on the right of the title row when there's a title", async () => {
    const s = statesOf({
      "weather.forecast_home": { state: "rainy", attributes: { temperature: 43 } },
      "climate.x": { state: "off", attributes: { current_temperature: 68 } },
    });
    const { hass } = fakeHass(s);
    const card = document.createElement("climate-zones-card") as ClimateZonesCard;
    card.setConfig({ type: "custom:climate-zones-card", title: "Heat", outdoor: "weather.forecast_home", zones: [{ name: "X", climate: "climate.x" }] });
    card.hass = hass;
    document.body.appendChild(card);
    await card.updateComplete;
    const root = card.shadowRoot!;
    expect(root.querySelector(".card-title .card-title-aside")!.textContent!.trim()).toBe("Outside 43°");
    expect(root.querySelector(".outdoor")).toBeNull();
  });
});
