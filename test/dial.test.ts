import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { DialConfig } from "../src/cards/dial/config";
import { arcPath, dialPoint, dialView } from "../src/cards/dial/model";
import type { ThermostatDialCard } from "../src/cards/dial/thermostat-dial-card";
import { StateReader } from "../src/lib/hass";
import { NOW, entity, fakeHass } from "./fixtures";

type Spec = Parameters<typeof entity>[1];
const statesOf = (specs: Record<string, Spec>) =>
  Object.fromEntries(Object.entries(specs).map(([id, s]) => [id, entity(id, s)]));

// The first floor on 2026-12-23: target 72, room 71.6, pump idle
const FIRST_FLOOR: Record<string, Spec> = {
  "climate.first_floor": {
    state: "heat",
    attributes: { current_temperature: 71.6, temperature: 72, min_temp: 64, max_temp: 76, target_temp_step: 0.5, hvac_action: "idle" },
  },
  "sensor.first_floor_room_average": { state: "71.62", attributes: { unit_of_measurement: "°F" } },
  "binary_sensor.first_floor_pump_on": "off",
  "sensor.first_floor_room_aim": { state: "72.0", attributes: { unit_of_measurement: "°F" } },
  "sensor.first_floor_heat_reason": "none",
  "input_text.first_floor_direct_plan": "50% now, 0% at 5:45 PM (low 71.42)",
};
const config: DialConfig = {
  type: "custom:thermostat-dial-card",
  climate: "climate.first_floor",
  room: "sensor.first_floor_room_average",
  heating: "binary_sensor.first_floor_pump_on",
  aim: "sensor.first_floor_room_aim",
  reason: "sensor.first_floor_heat_reason",
  dial_min: 62,
  dial_max: 78,
  lines: [{ entity: "input_text.first_floor_direct_plan", label: "Plan" }],
};
const SET_BACK = {
  ...FIRST_FLOOR,
  "sensor.first_floor_room_aim": { state: "69.4", attributes: { unit_of_measurement: "°F" } },
  "sensor.first_floor_heat_reason": "away −2.6°F",
};
const HEATING = { ...FIRST_FLOOR, "binary_sensor.first_floor_pump_on": "on" };

const view = (specs: Record<string, Spec>, c: DialConfig = config) => dialView(new StateReader(statesOf(specs), NOW), c);

describe("dial model", () => {
  it("places the room and target on the dial", () => {
    const v = view(FIRST_FLOOR);
    expect(v.roomText).toBe("71.6°");
    expect(v.headline).toBe("Idle");
    expect(v.roomAt).toBeCloseTo((71.62 - 62) / 16);
    expect(v.targetAt).toBeCloseTo(10 / 16);
    expect(v.minLabel).toBe("62°");
    expect(v.maxLabel).toBe("78°");
  });

  it("shows no aim, setback or heat band when idle at the normal target", () => {
    const v = view(FIRST_FLOOR);
    expect(v.aim).toBeNull();
    expect(v.aimLine).toBe("");
    expect(v.setbackBand).toBeNull();
    expect(v.heatBand).toBeNull();
    expect(v.heating).toBe(false);
  });

  it("marks a setback between the aim and the target, with its reason", () => {
    const v = view(SET_BACK);
    expect(v.aim).toBe(69.4);
    expect(v.aimLine).toBe("aiming 69.4°");
    expect(v.setbackBand!.from).toBeCloseTo((69.4 - 62) / 16);
    expect(v.setbackBand!.to).toBeCloseTo(10 / 16);
    expect(v.detail).toBe("away −2.6°F");
  });

  it("ignores an aim that only differs by rounding", () => {
    const v = view({ ...FIRST_FLOOR, "sensor.first_floor_room_aim": "71.98" });
    expect(v.aim).toBeNull();
  });

  it("shows the heat still to come while heating", () => {
    const v = view(HEATING);
    expect(v.heating).toBe(true);
    expect(v.headline).toBe("Heating");
    expect(v.heatBand!.from).toBeCloseTo((71.62 - 62) / 16);
    expect(v.heatBand!.to).toBeCloseTo(10 / 16);
  });

  it("heats only up to the aim while set back, and not at all once the room is past it", () => {
    const setBackHeating = { ...SET_BACK, "binary_sensor.first_floor_pump_on": "on" };
    expect(view(setBackHeating).heatBand).toBeNull();
    const cold = { ...setBackHeating, "sensor.first_floor_room_average": "68.0" };
    expect(view(cold).heatBand!.to).toBeCloseTo((69.4 - 62) / 16);
  });

  it("keeps readings off the dial inside its ends", () => {
    const v = view({ ...FIRST_FLOOR, "sensor.first_floor_room_average": "55.0" });
    expect(v.roomAt).toBe(0);
    expect(v.roomText).toBe("55.0°");
  });

  it("tolerates a missing aim, room and thermostat", () => {
    const v = view({ "climate.first_floor": "unavailable" });
    expect(v.mode).toBe("offline");
    expect(v.dimmed).toBe(true);
    expect(v.roomText).toBe("–");
    expect(v.roomAt).toBeNull();
    expect(v.targetAt).toBeNull();
    expect(v.aim).toBeNull();
  });

  it("falls back to a 16° range when the ends are the wrong way round", () => {
    const v = view(FIRST_FLOOR, { ...config, dial_min: 70, dial_max: 60 });
    expect(v.maxLabel).toBe("86°");
  });
});

describe("dial geometry", () => {
  it("runs from the lower left, over the top, to the lower right", () => {
    const [x0, y0] = dialPoint(0, 80);
    const [xm, ym] = dialPoint(0.5, 80);
    const [x1, y1] = dialPoint(1, 80);
    expect(x0).toBeLessThan(100);
    expect(y0).toBeGreaterThan(100);
    expect(xm).toBeCloseTo(100);
    expect(ym).toBeCloseTo(20);
    expect(x1).toBeGreaterThan(100);
    expect(y1).toBeCloseTo(y0);
  });

  it("uses the long way round only for arcs over 180°", () => {
    expect(arcPath(0, 1, 80)).toContain(" 0 1 1 ");
    expect(arcPath(0.2, 0.4, 80)).toContain(" 0 0 1 ");
  });
});

describe("thermostat-dial-card", () => {
  beforeAll(async () => {
    await import("../src/index");
  });
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = "";
  });

  async function mount(specs: Record<string, Spec>, c: DialConfig = config) {
    const { hass, calls } = fakeHass(statesOf(specs));
    const card = document.createElement("thermostat-dial-card") as ThermostatDialCard;
    card.setConfig(c);
    card.hass = hass;
    document.body.appendChild(card);
    await card.updateComplete;
    return { card, calls, root: card.shadowRoot! };
  }

  it("requires a climate entity", () => {
    const card = document.createElement("thermostat-dial-card") as ThermostatDialCard;
    expect(() => card.setConfig({ type: "custom:thermostat-dial-card" })).toThrow(/climate/);
  });

  it("renders the room, status, target and plan", async () => {
    const { root } = await mount(FIRST_FLOOR);
    const text = root.textContent!.replace(/\s+/g, " ");
    for (const s of ["71.6°", "Idle", "target", "72°", "Plan", "50% now"]) expect(text).toContain(s);
    expect(root.querySelector(".marker.target")).not.toBeNull();
    expect(root.querySelector(".marker.aim")).toBeNull();
    expect(root.querySelector(".marker.set-back")).toBeNull();
    expect(root.querySelector("ha-card")!.classList.contains("heating")).toBe(false);
  });

  it("glows and draws the heat band while heating", async () => {
    const { root } = await mount(HEATING);
    expect(root.querySelector("ha-card")!.classList.contains("heating")).toBe(true);
    expect(root.querySelector(".band.heat")).not.toBeNull();
  });

  it("shows the aim marker, setback band and reason while set back", async () => {
    const { root } = await mount(SET_BACK);
    const text = root.textContent!.replace(/\s+/g, " ");
    expect(text).toContain("aiming 69.4°");
    expect(text).toContain("away −2.6°F");
    expect(root.querySelector("line.marker.aim")).not.toBeNull();
    expect(root.querySelector(".band.setback")).not.toBeNull();
    // The aim takes the white; the normal target is marked as set back (blue)
    expect(root.querySelector("line.marker.target.set-back")).not.toBeNull();
  });

  it("puts the reason in the dial centre and the end temperatures in the arc ends", async () => {
    const { root } = await mount(SET_BACK);
    expect(root.querySelector(".center .detail")!.textContent).toContain("away −2.6°F");
    const ends = [...root.querySelectorAll<SVGTextElement>("text.end")];
    expect(ends.map((e) => e.textContent)).toEqual(["62°", "78°"]);
    const [lx, ly] = dialPoint(0, 82);
    expect(Number(ends[0].getAttribute("x"))).toBeCloseTo(lx, 0);
    expect(Number(ends[0].getAttribute("y"))).toBeCloseTo(ly, 0);
  });

  it("draws the target as a bar that stays inside the track", async () => {
    const { root } = await mount(FIRST_FLOOR);
    const bar = root.querySelector<SVGLineElement>("line.marker.target")!;
    const len = Math.hypot(
      Number(bar.getAttribute("x2")) - Number(bar.getAttribute("x1")),
      Number(bar.getAttribute("y2")) - Number(bar.getAttribute("y1")),
    );
    // 15.5 long plus 1.25 of round cap at each end: 18, the track's width
    expect(len).toBeCloseTo(15.5, 1);
    const room = root.querySelector<SVGLineElement>("line.marker.room")!;
    expect(Number(room.getAttribute("x1"))).not.toBeCloseTo(Number(bar.getAttribute("x1")), 1);
  });

  it("leaves out the reason line when there is none", async () => {
    const { root } = await mount(FIRST_FLOOR);
    expect(root.querySelector(".center .detail")).toBeNull();
  });

  it("sets the target from the stepper, not the dial", async () => {
    vi.useFakeTimers();
    const { card, calls, root } = await mount(FIRST_FLOOR);
    root.querySelector<HTMLButtonElement>('[aria-label="Lower"]')!.click();
    await card.updateComplete;
    expect(root.querySelector(".step-value")!.textContent).toContain("71.5°");
    vi.advanceTimersByTime(1000);
    expect(calls).toEqual([{ domain: "climate", service: "set_temperature", data: { entity_id: "climate.first_floor", temperature: 71.5 } }]);
  });

  it("fades and disables the stepper when offline", async () => {
    const { calls, root } = await mount({ "climate.first_floor": "unavailable" });
    expect(root.querySelector("ha-card")!.classList.contains("dimmed")).toBe(true);
    const steps = [...root.querySelectorAll<HTMLButtonElement>(".step")];
    expect(steps.every((b) => b.disabled)).toBe(true);
    for (const b of steps) b.click();
    expect(calls).toEqual([]);
  });
});
