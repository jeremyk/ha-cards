import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { ClimateZoneCard } from "../src/cards/zone/radiant-zone-card";
import { zoneView } from "../src/cards/zone/model";
import { StateReader } from "../src/lib/hass";
import { NOW, entity, fakeHass } from "./fixtures";

// The garage mini split on 2026-12-19
const GARAGE = {
  state: "heat",
  attributes: {
    current_temperature: 65.5,
    temperature: 62.5,
    min_temp: 62.5,
    max_temp: 86,
    target_temp_step: 0.5,
    fan_mode: "medium",
    hvac_modes: ["off", "heat_cool", "cool", "heat", "fan_only", "dry"],
    fan_modes: ["auto", "silent", "low", "medium", "high", "turbo"],
  },
};
const states = (spec = GARAGE) => ({
  "climate.garage": entity("climate.garage", spec),
  "sensor.garage_temperature": entity("sensor.garage_temperature", { state: "61.51", attributes: { unit_of_measurement: "°F" } }),
});

describe("mode and fan choices", () => {
  const view = (cfg: object, spec = GARAGE) => zoneView(new StateReader(states(spec), NOW), { climate: "climate.garage", ...cfg });

  it("lists the configured modes in order, marking the current one", () => {
    const v = view({ hvac_modes: ["off", "heat", "cool", "fan_only", "dry"] });
    expect(v.modes.map((m) => [m.label, m.active])).toEqual([["Off", false], ["Heat", true], ["Cool", false], ["Fan", false], ["Dry", false]]);
  });

  it("uses every mode or speed the unit offers with true", () => {
    expect(view({ hvac_modes: true }).modes.map((m) => m.label)).toEqual(["Off", "Auto", "Cool", "Heat", "Fan", "Dry"]);
    expect(view({ fan_modes: true }).fans.map((f) => [f.label, f.active])).toEqual([
      ["Auto", false], ["Silent", false], ["Low", false], ["Med", true], ["High", false], ["Turbo", false],
    ]);
  });

  it("skips values the unit doesn't support and shows nothing when not configured", () => {
    expect(view({ fan_modes: ["auto", "boost", "high"] }).fans.map((f) => f.value)).toEqual(["auto", "high"]);
    expect(view({})).toMatchObject({ modes: [], fans: [] });
  });

  it("uses the room sensor for the big temperature", () => {
    expect(view({ room: "sensor.garage_temperature" }).room).toBe("62°");
  });
});

describe("zone card mode and fan rows", () => {
  beforeAll(async () => {
    await import("../src/index");
  });
  afterEach(() => {
    document.body.innerHTML = "";
  });

  async function mount(config: object) {
    const { hass, calls } = fakeHass(states());
    const card = document.createElement("climate-zone-card") as ClimateZoneCard;
    card.setConfig({ type: "custom:climate-zone-card", climate: "climate.garage", ...config });
    card.hass = hass;
    document.body.appendChild(card);
    await card.updateComplete;
    return { calls, root: card.shadowRoot! };
  }

  it("sets the mode and fan speed", async () => {
    const { calls, root } = await mount({ hvac_modes: ["off", "heat", "cool"], fan_modes: ["auto", "high"] });
    const button = (label: string) => [...root.querySelectorAll<HTMLButtonElement>(".segment")].find((b) => b.textContent!.trim() === label)!;
    expect(button("Heat").getAttribute("aria-pressed")).toBe("true");
    button("Cool").click();
    button("High").click();
    expect(calls).toEqual([
      { domain: "climate", service: "set_hvac_mode", data: { entity_id: "climate.garage", hvac_mode: "cool" } },
      { domain: "climate", service: "set_fan_mode", data: { entity_id: "climate.garage", fan_mode: "high" } },
    ]);
  });

  it("hides the rows listed in hide", async () => {
    const { root } = await mount({ hvac_modes: true, fan_modes: true, hide: ["fans"] });
    expect(root.querySelectorAll(".segmented")).toHaveLength(1);
  });
});
