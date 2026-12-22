import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { ZoneConfig } from "../src/cards/zone/config";
import { stepTarget, zoneView } from "../src/cards/zone/model";
import type { ClimateZoneCard as RadiantZoneCard } from "../src/cards/zone/radiant-zone-card";
import { displayValue } from "../src/lib/extras";
import { StateReader } from "../src/lib/hass";
import { NOW, entity, fakeHass } from "./fixtures";

type Spec = Parameters<typeof entity>[1];
const statesOf = (specs: Record<string, Spec>) =>
  Object.fromEntries(Object.entries(specs).map(([id, s]) => [id, entity(id, s)]));

const thermostat = (state: string, attrs: Record<string, unknown> = {}) => ({
  state,
  attributes: { current_temperature: 66.9, temperature: 68, min_temp: 41, max_temp: 97, target_temp_step: 0.5, hvac_action: "idle", unit_of_measurement: "°F", ...attrs },
});

// Readings from the house on 2026-12-19
const BEDROOM: Record<string, Spec> = {
  "climate.master_bedroom_thermostat": thermostat("heat", { hvac_action: "heating" }),
  "sensor.master_bedroom_room_average": { state: "67.12", attributes: { unit_of_measurement: "°F" } },
  "sensor.master_bedroom_thermostat_pi_heating_demand": { state: "42", attributes: { unit_of_measurement: "%" } },
  "input_boolean.master_bedroom_floor_warm": "on",
  "input_number.master_bedroom_floor_warm_max": { state: "70.0", attributes: { unit_of_measurement: "°F" } },
};
const bedroom: ZoneConfig = {
  type: "custom:radiant-zone-card",
  icon: "mdi:heating-coil",
  climate: "climate.master_bedroom_thermostat",
  room: "sensor.master_bedroom_room_average",
  demand: "sensor.master_bedroom_thermostat_pi_heating_demand",
  toggles: [{ entity: "input_boolean.master_bedroom_floor_warm", name: "Floor warm", subtitle: "9:30–11 pm, 6–7:30 am" }],
  boxes: [{ entity: "input_number.master_bedroom_floor_warm_max", label: "Warm max" }],
};

const FIRST_FLOOR: Record<string, Spec> = {
  "climate.first_floor": thermostat("heat", { current_temperature: 72.4, temperature: 72, min_temp: 64, max_temp: 74 }),
  "sensor.first_floor_room_average": { state: "72.36", attributes: { unit_of_measurement: "°F" } },
  "binary_sensor.first_floor_pump_on": "off",
  "sensor.first_floor_slab": { state: "73.76", attributes: { unit_of_measurement: "°F" } },
  "input_number.first_floor_predicted_low": { state: "71.24", attributes: { unit_of_measurement: "°F" } },
  "input_text.first_floor_direct_plan": "0% for 12 h (low 71.24)",
};
const firstFloor: ZoneConfig = {
  type: "custom:radiant-zone-card",
  climate: "climate.first_floor",
  room: "sensor.first_floor_room_average",
  heating: "binary_sensor.first_floor_pump_on",
  boxes: [
    { entity: "sensor.first_floor_slab", label: "Slab" },
    { entity: "input_number.first_floor_predicted_low", label: "Low 12 h", digits: 1 },
    { entity: "binary_sensor.first_floor_pump_on", label: "Pump" },
  ],
  lines: [{ entity: "input_text.first_floor_direct_plan", label: "Plan" }],
};

const view = (c: ZoneConfig, specs: Record<string, Spec>) => zoneView(new StateReader(statesOf(specs), NOW), c);

describe("zone model", () => {
  it("shows a heating zone with its demand", () => {
    const v = view(bedroom, BEDROOM);
    expect(v).toMatchObject({ mode: "heating", room: "67°", targetText: "68°", headline: "Heating", detail: "demand 42%", tone: "warning" });
    expect(v.limits).toEqual({ min: 41, max: 97, step: 0.5 });
    expect(v.extras.toggles).toEqual([
      { entity: "input_boolean.master_bedroom_floor_warm", name: "Floor warm", subtitle: "9:30–11 pm, 6–7:30 am", checked: true, available: true },
    ]);
    expect(v.extras.boxes[0]).toMatchObject({ label: "Warm max", value: "70°" });
  });

  it("uses the heating entity over the thermostat's own action", () => {
    expect(view(firstFloor, FIRST_FLOOR).mode).toBe("idle");
    const v = view(firstFloor, { ...FIRST_FLOOR, "binary_sensor.first_floor_pump_on": "on" });
    expect(v.mode).toBe("heating");
    expect(v.extras.boxes.map((b) => [b.value, b.active])).toEqual([["74°", false], ["71.2°", false], ["On", true]]);
    expect(v.extras.lines).toEqual([{ entity: "input_text.first_floor_direct_plan", label: "Plan", text: "0% for 12 h (low 71.24)" }]);
  });

  it("shows an off zone without a stepper", () => {
    const v = view(bedroom, { ...BEDROOM, "climate.master_bedroom_thermostat": thermostat("off", { temperature: null }) });
    expect(v).toMatchObject({ mode: "off", headline: "Off", detail: "", limits: null });
  });

  it("shows an unavailable thermostat as Offline in grey", () => {
    const v = view(bedroom, { ...BEDROOM, "climate.master_bedroom_thermostat": "unavailable" });
    expect(v).toMatchObject({ mode: "offline", headline: "Offline", tone: "neutral", limits: null });
  });

  it("keeps configured mode and fan buttons while offline, none selected", () => {
    const split: ZoneConfig = { type: "custom:climate-zone-card", climate: "climate.ac_loft", hvac_modes: ["off", "heat", "cool"], fan_modes: true };
    const v = view(split, { "climate.ac_loft": "unavailable" });
    expect(v.modes.map((m) => [m.label, m.active])).toEqual([["Off", false], ["Heat", false], ["Cool", false]]);
    // `true` means whatever the unit offers, which isn't known while it's offline
    expect(v.fans).toEqual([]);
  });

  it("marks a toggle whose entity is unavailable", () => {
    const v = view(bedroom, { ...BEDROOM, "input_boolean.master_bedroom_floor_warm": "unavailable" });
    expect(v.extras.toggles[0]).toMatchObject({ checked: false, available: false });
  });

  it("falls back to the thermostat's own temperature without a room sensor", () => {
    const { room: _room, ...noRoom } = bedroom;
    expect(view(noRoom as ZoneConfig, BEDROOM).room).toBe("67°");
  });

  it("steps the target on the thermostat's grid within its limits", () => {
    const limits = { min: 64, max: 74, step: 0.5 };
    expect(stepTarget(72, 1, limits)).toBe(72.5);
    expect(stepTarget(72, -3, limits)).toBe(70.5);
    expect(stepTarget(73.8, 1, limits)).toBe(74);
    expect(stepTarget(64, -1, limits)).toBe(64);
  });
});

describe("displayValue", () => {
  const r = new StateReader(
    statesOf({
      "sensor.t": { state: "73.76", attributes: { unit_of_measurement: "°F" } },
      "sensor.p": { state: "41.6", attributes: { unit_of_measurement: "%" } },
      "sensor.w": { state: "3.2", attributes: { unit_of_measurement: "kW" } },
      "binary_sensor.b": "on",
      "input_text.x": "hello",
      "sensor.gone": "unavailable",
    }),
    NOW,
  );
  it("formats by unit", () => {
    expect(["sensor.t", "sensor.p", "binary_sensor.b", "input_text.x", "sensor.gone", "sensor.missing"].map((e) => displayValue(r, e))).toEqual(
      ["74°", "42%", "On", "hello", "–", "–"],
    );
    expect(displayValue(r, "sensor.w", 1)).toBe("3.2 kW");
  });
});

describe("radiant-zone-card", () => {
  beforeAll(async () => {
    await import("../src/index");
  });
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = "";
  });

  async function mount(config: ZoneConfig, specs: Record<string, Spec>) {
    const { hass, calls } = fakeHass(statesOf(specs));
    const card = document.createElement("radiant-zone-card") as RadiantZoneCard;
    card.setConfig(config);
    card.hass = hass;
    document.body.appendChild(card);
    await card.updateComplete;
    return { card, calls, root: card.shadowRoot! };
  }

  it("requires a climate entity", () => {
    const card = document.createElement("radiant-zone-card") as RadiantZoneCard;
    expect(() => card.setConfig({ type: "custom:radiant-zone-card" })).toThrow(/climate/);
  });

  it("renders temperature, status, toggle and boxes", async () => {
    const { root } = await mount(bedroom, BEDROOM);
    const text = root.textContent!.replace(/\s+/g, " ");
    for (const s of ["67°", "Heating", "demand 42%", "target", "68°", "Floor warm", "Warm max", "70°"]) expect(text).toContain(s);
  });

  it("collects quick target presses into one service call", async () => {
    vi.useFakeTimers();
    const { card, calls, root } = await mount(bedroom, BEDROOM);
    const up = root.querySelector<HTMLButtonElement>('[aria-label="Raise"]')!;
    up.click();
    await card.updateComplete;
    root.querySelector<HTMLButtonElement>('[aria-label="Raise"]')!.click();
    await card.updateComplete;
    expect(root.querySelector(".step-value")!.textContent).toContain("69°");
    expect(calls).toEqual([]);
    vi.advanceTimersByTime(1000);
    expect(calls).toEqual([{ domain: "climate", service: "set_temperature", data: { entity_id: "climate.master_bedroom_thermostat", temperature: 69 } }]);
  });

  it("goes disabled when the thermostat is offline", async () => {
    const config: ZoneConfig = { ...bedroom, hvac_modes: ["off", "heat"] };
    const { calls, root } = await mount(config, { ...BEDROOM, "climate.master_bedroom_thermostat": "unavailable" });
    const text = root.textContent!.replace(/\s+/g, " ");
    expect(text).toContain("Offline");
    expect(text).not.toContain("Heating");
    expect(root.querySelector(".step-value")!.textContent).toContain("–");
    const controls = [...root.querySelectorAll<HTMLButtonElement>(".step, .segment")];
    expect(controls).toHaveLength(4);
    expect(controls.every((b) => b.disabled)).toBe(true);
    expect(root.querySelector(".segment.on")).toBeNull();
    for (const b of controls) b.click();
    // The toggle is its own entity, still available, so it stays usable
    expect(root.querySelector<HTMLButtonElement>(".toggle")!.disabled).toBe(false);
    expect(calls).toEqual([]);
  });

  it("disables a toggle whose entity is offline", async () => {
    const { calls, root } = await mount(bedroom, { ...BEDROOM, "input_boolean.master_bedroom_floor_warm": "unavailable" });
    const toggle = root.querySelector<HTMLButtonElement>(".toggle")!;
    expect(toggle.disabled).toBe(true);
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    toggle.click();
    expect(calls).toEqual([]);
  });

  it("toggles an input_boolean with its own service", async () => {
    const { calls, root } = await mount(bedroom, BEDROOM);
    root.querySelector<HTMLButtonElement>(".toggle")!.click();
    expect(calls).toEqual([{ domain: "input_boolean", service: "toggle", data: { entity_id: "input_boolean.master_bedroom_floor_warm" } }]);
  });

  it("re-renders when an entity listed in its extras changes", async () => {
    const { card } = await mount(firstFloor, FIRST_FLOOR);
    const render = vi.spyOn(card as unknown as { render: () => unknown }, "render");
    card.hass = fakeHass(statesOf({ ...FIRST_FLOOR, "sensor.first_floor_slab": { state: "75.1", attributes: { unit_of_measurement: "°F" } } })).hass;
    await card.updateComplete;
    expect(render).toHaveBeenCalledTimes(1);
  });
});
