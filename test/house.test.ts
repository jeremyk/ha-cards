import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { HouseControlsCard } from "../src/cards/house/house-controls-card";
import { houseRows } from "../src/cards/house/model";
import type { HouseRowConfig } from "../src/cards/house/config";
import { StateReader } from "../src/lib/hass";
import { NOW, entity, fakeHass } from "./fixtures";

type Spec = Parameters<typeof entity>[1];
const statesOf = (specs: Record<string, Spec>) => Object.fromEntries(Object.entries(specs).map(([id, s]) => [id, entity(id, s)]));
const F = { unit_of_measurement: "°F" };
const GARAGE = "cover.garage_door";

// Readings from the house on 2026-12-19 (hot water off since 9 am, espresso on, garage shut)
const HOUSE: Record<string, Spec> = {
  "switch.hot_water_enable": { state: "off", changed: 240 },
  "switch.hot_water_pump": "off",
  "automation.hot_water_schedule": "on",
  "sensor.hot_water_pipe_temperature": { state: "71.4", attributes: F },
  "sensor.hot_water_outlet_temperature": { state: "70.1", attributes: F },
  "sensor.utility_navien_navien_water_flow": "0.0",
  "number.hot_water_start_below": { state: "101", attributes: F },
  "number.hot_water_stop_above": { state: "103", attributes: F },
  "switch.espresso_lever": { state: "on", changed: 96 },
  "sensor.espresso_power_15_min": { state: "38.4", attributes: { unit_of_measurement: "W" } },
  [GARAGE]: { state: "closed", changed: 1000, attributes: { supported_features: 3 } },
};

const ROWS: HouseRowConfig[] = [
  { type: "hot-water" },
  { name: "Espresso", entity: "switch.espresso_lever", icon: "mdi:coffee", reading: "sensor.espresso_power_15_min", reading_label: "avg" },
  { name: "Garage door", entity: GARAGE },
];
const rows = (overrides: Record<string, Spec> = {}) => houseRows(new StateReader(statesOf({ ...HOUSE, ...overrides }), NOW), ROWS);

describe("house rows", () => {
  it("shows each thing's state, how long, and its control", () => {
    expect(rows().map((r) => [r.name, r.detail, r.tone, r.control?.kind])).toEqual([
      ["Hot water", "Off · 4h", "neutral", "switch"],
      ["Espresso", "On · 2h · 38 W avg", "warning", "switch"],
      ["Garage door", "Closed · 17h", "neutral", "button"],
    ]);
    expect(rows()[2].control).toMatchObject({ label: "Open", service: "open_cover", confirm: true });
  });

  it("drops the reading when a switch is off, and goes quiet when it's unavailable", () => {
    expect(rows({ "switch.espresso_lever": { state: "off", changed: 30 } })[1].detail).toBe("Off · 30m");
    expect(rows({ "switch.espresso_lever": "unavailable" })[1]).toMatchObject({
      detail: "Offline",
      tone: "neutral",
      control: { kind: "switch", on: false, disabled: true },
    });
  });

  it("keeps an offline door's button, disabled, and hot water's switch too", () => {
    expect(rows({ [GARAGE]: "unavailable" })[2]).toMatchObject({ detail: "Offline", tone: "neutral", control: { label: "Open", disabled: true } });
    expect(rows({ "switch.hot_water_enable": "unavailable" })[0]).toMatchObject({ detail: "Offline", control: { kind: "switch", disabled: true } });
  });

  it("shows hot water's state with the return temperature while it's on", () => {
    const [ready] = rows({ "switch.hot_water_enable": "on", "sensor.hot_water_pipe_temperature": { state: "104.2", attributes: F } });
    expect(ready).toMatchObject({ detail: "Ready · 104°", tone: "success", control: { kind: "switch", on: true, entities: ["switch.hot_water_enable"] } });
    const [running] = rows({ "switch.hot_water_enable": "on", "switch.hot_water_pump": "on" });
    expect(running).toMatchObject({ detail: "Recirculating · 71°", icon: "mdi:water-sync" });
  });

  it("offers Close when the door is open and Stop only if the door supports it", () => {
    expect(rows({ [GARAGE]: { state: "open", changed: 12 } })[2]).toMatchObject({ detail: "Open · 12m", tone: "warning", control: { label: "Close" } });
    expect(rows({ [GARAGE]: { state: "closing", attributes: { supported_features: 3 } } })[2]).toMatchObject({ detail: "Closing…", control: null });
    expect(rows({ [GARAGE]: { state: "opening", attributes: { supported_features: 11 } } })[2].control).toMatchObject({ label: "Stop", confirm: false });
  });
});

describe("house-controls-card", () => {
  beforeAll(async () => {
    await import("../src/index");
  });
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = "";
  });

  async function mount(overrides: Record<string, Spec> = {}) {
    const { hass, calls } = fakeHass(statesOf({ ...HOUSE, ...overrides }));
    const card = document.createElement("house-controls-card") as HouseControlsCard;
    card.setConfig({ type: "custom:house-controls-card", title: "House", rows: ROWS });
    card.hass = hass;
    document.body.appendChild(card);
    await card.updateComplete;
    return { card, calls, root: card.shadowRoot! };
  }

  it("toggles a switch row", async () => {
    const { calls, root } = await mount();
    root.querySelector<HTMLButtonElement>('[aria-label="Espresso"]')!.click();
    expect(calls).toEqual([{ domain: "switch", service: "toggle", data: { entity_id: "switch.espresso_lever" } }]);
  });

  it("ignores taps on controls for offline rows", async () => {
    const { calls, root } = await mount({ "switch.espresso_lever": "unavailable", [GARAGE]: "unavailable" });
    const espresso = root.querySelector<HTMLButtonElement>('[aria-label="Espresso"]')!;
    const pill = root.querySelector<HTMLButtonElement>(".pill")!;
    expect([espresso.disabled, pill.disabled]).toEqual([true, true]);
    expect(espresso.getAttribute("aria-checked")).toBe("false");
    espresso.click();
    pill.click();
    pill.click();
    expect(calls).toEqual([]);
    expect(pill.textContent).toBe("Open");
  });

  it("asks for a second tap before opening the garage, and forgets after a few seconds", async () => {
    vi.useFakeTimers();
    const { card, calls, root } = await mount();
    const pill = () => root.querySelector<HTMLButtonElement>(".pill")!;
    pill().click();
    await card.updateComplete;
    expect(pill().textContent).toBe("Open?");
    expect(calls).toEqual([]);
    pill().click();
    expect(calls).toEqual([{ domain: "cover", service: "open_cover", data: { entity_id: GARAGE } }]);

    pill().click();
    await card.updateComplete;
    vi.advanceTimersByTime(5000);
    await card.updateComplete;
    expect(pill().textContent).toBe("Open");
    expect(calls).toHaveLength(1);
  });

  it("re-renders when a hot water entity it only gets from defaults changes", async () => {
    const { card } = await mount();
    const { hass } = fakeHass(statesOf({ ...HOUSE, "switch.hot_water_enable": "on" }));
    card.hass = hass;
    await card.updateComplete;
    expect(card.shadowRoot!.textContent).toContain("Starting · 71°");
  });

  it("needs rows, each with a name and entity", () => {
    const card = document.createElement("house-controls-card") as HouseControlsCard;
    expect(() => card.setConfig({ type: "custom:house-controls-card", rows: [] })).toThrow(/at least one row/);
    expect(() => card.setConfig({ type: "custom:house-controls-card", rows: [{ name: "x" }] } as never)).toThrow(/name and an entity/);
  });
});
