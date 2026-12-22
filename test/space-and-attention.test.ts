import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { attentionLines, summaryTiles, type AttentionItem, type SummaryTile } from "../src/cards/attention/model";
import type { SpaceCard } from "../src/cards/space/space-card";
import { barsView, spaceView, verdictView } from "../src/cards/space/model";
import type { SpaceConfig } from "../src/cards/space/config";
import { StateReader } from "../src/lib/hass";
import { rowView } from "../src/lib/rows";
import { NOW, entity, fakeHass } from "./fixtures";

type Spec = Parameters<typeof entity>[1];
const statesOf = (specs: Record<string, Spec>) => Object.fromEntries(Object.entries(specs).map(([id, s]) => [id, entity(id, s)]));
const u = (unit: string) => ({ unit_of_measurement: unit });
const reader = (specs: Record<string, Spec>) => new StateReader(statesOf(specs), NOW);

// Readings from the garage and the van on 2026-12-19 evening
const GARAGE: Record<string, Spec> = {
  "sensor.garage_humidity": { state: "55.92", attributes: u("%") },
  "sensor.garage_temperature": { state: "60.7", attributes: u("°F") },
  "sensor.garage_dew_point_2": { state: "44.89", attributes: u("°F") },
  "sensor.outside_dew_point_2": { state: "40.8", attributes: u("°F") },
  "sensor.garage_grain_depression": { state: "-6.46", attributes: u("gr/lb") },
  "binary_sensor.dehumidifier_running": "off",
  "sensor.dehumidifier_power": { state: "3.13", attributes: u("W") },
  "climate.mini_split": { state: "heat", attributes: { hvac_action: "heating", temperature: 62.5, current_temperature: 64.5 } },
  "sensor.mini_split_power": { state: "304.8", attributes: u("W") },
  "light.l_side": "on",
  "light.r_side": "on",
  "switch.shop_lights": "off",
  "sensor.mini_split_today": { state: "4.54", attributes: u("kWh") },
  "sensor.mini_split_month": { state: "67.79", attributes: u("kWh") },
};

const GARAGE_CONFIG: SpaceConfig = {
  type: "custom:space-card",
  title: "Garage",
  aside: { entity: "sensor.outside_dew_point_2", label: "Outside dew point" },
  readings: [
    { entity: "sensor.garage_humidity", label: "Humidity" },
    { entity: "sensor.garage_temperature", label: "Temperature" },
    { entity: "sensor.garage_dew_point_2", label: "Dew point" },
  ],
  verdict: {
    value: "sensor.garage_grain_depression",
    above: { text: "Drier than outside by {diff}", tone: "success" },
    below: { text: "Wetter than outside by {diff}", tone: "warning" },
  },
  rows: [
    { type: "status", name: "Dehumidifier", entity: "sensor.dehumidifier_power", active: "binary_sensor.dehumidifier_running", readings: [{ entity: "sensor.dehumidifier_power" }] },
    { type: "climate", name: "Mini split", entity: "climate.mini_split", readings: [{ entity: "sensor.mini_split_power" }] },
    { name: "Lights", entities: [{ entity: "light.l_side", name: "Side lights" }, { entity: "light.r_side", name: "Side lights" }, { entity: "switch.shop_lights", name: "Shop" }] },
  ],
  energy: { columns: ["Today", "Month"], rows: [{ name: "Mini split", values: ["sensor.mini_split_today", "sensor.mini_split_month"] }] },
};

describe("space card model", () => {
  it("lays out the garage: readings, verdict, rows and energy", () => {
    const v = spaceView(reader(GARAGE), GARAGE_CONFIG);
    expect(v.aside).toBe("Outside dew point 41°");
    expect(v.readings.map((h) => h.value)).toEqual(["56%", "61°", "45°"]);
    expect(v.verdict).toEqual({ text: "Wetter than outside by 6 gr/lb", tone: "warning" });
    expect(v.rows.map((r) => r.detail)).toEqual(["Idle · 3 W", "Heating to 62.5° · 305 W", "Side lights on · shop off"]);
    expect(v.rows[2].control).toEqual({ kind: "switch", on: true, entities: ["light.l_side", "light.r_side", "switch.shop_lights"] });
    expect(v.energy).toEqual({ title: "Energy, kWh", columns: ["Today", "Month"], rows: [{ name: "Mini split", cells: [{ text: "4.5", entity: "sensor.mini_split_today" }, { text: "68", entity: "sensor.mini_split_month" }] }] });
  });

  it("compares the van's dew point with its target", () => {
    const r = reader({ "sensor.dp": { state: "33.8", attributes: u("°F") }, "input_number.target": { state: "36", attributes: u("°F") } });
    const spec = { value: "sensor.dp", against: "input_number.target", above: { text: "Drying: dew point {diff} over target", tone: "warning" as const }, below: { text: "Dry enough: dew point {diff} under target", tone: "success" as const } };
    expect(verdictView(r, spec)).toEqual({ text: "Dry enough: dew point 2° under target", tone: "success" });
    expect(verdictView(reader({ "sensor.dp": { state: "33.8", attributes: u("°F") }, "input_number.target": "34" }), spec)!.text).toBe("Dry enough: dew point 0.2° under target");
    expect(verdictView(reader({ "sensor.dp": "unavailable", "input_number.target": "36" }), spec)).toBeNull();
  });

  it("ranks power bars, folds the rest and shows the remainder dimmed", () => {
    const items = ["a", "b", "c", "d"].map((k) => ({ entity: `sensor.${k}`, name: k.toUpperCase() }));
    const r = reader({ "sensor.a": "100", "sensor.b": "305", "sensor.c": "0", "sensor.d": "1500", "sensor.other": "45" });
    const v = barsView(r, { items, show: 2, other: { entity: "sensor.other", name: "Unmonitored" } });
    expect(v.items.map((i) => [i.name, i.value, i.dim])).toEqual([
      ["D", "1.50 kW", false],
      ["B", "305 W", false],
      ["1 more", "100 W", true],
      ["Unmonitored", "45 W", true],
    ]);
    expect(v.items[0].fraction).toBe(1);
    expect(barsView(r, { items, show: 2 }, true).items.map((i) => i.name)).toEqual(["D", "B", "A"]);
  });

  it("shows a status row offline when its online sensor drops", () => {
    const v = rowView(reader({ "humidifier.d": "off", "binary_sensor.online": "off" }), { type: "status", name: "Dehumidifier", entity: "humidifier.d", online: "binary_sensor.online" });
    expect(v).toMatchObject({ detail: "Offline", tone: "neutral" });
  });
});

const ITEMS: AttentionItem[] = [
  { name: "HRV boost", tone: "info", entity: "sensor.hrv_boost_type", state_not: "none", detail_entity: "input_text.reason", timer: "timer.boost" },
  { name: "Garage door open", entity: "cover.garage", state: ["open", "opening", "closing"] },
  { name: "Leak", tone: "alert", entities: [{ entity: "binary_sensor.kitchen_leak", name: "Kitchen sink" }, { entity: "binary_sensor.bar_leak", name: "Bar sink" }] },
  { name: "Sprinter tank full", entity: "sensor.tank", above: 90 },
];
const QUIET: Record<string, Spec> = {
  "sensor.hrv_boost_type": "none",
  "input_text.reason": "Shower",
  "timer.boost": "idle",
  "cover.garage": "closed",
  "binary_sensor.kitchen_leak": "off",
  "binary_sensor.bar_leak": "off",
  "sensor.tank": "0",
};

describe("attention lines", () => {
  it("is empty when nothing needs attention", () => {
    expect(attentionLines(reader(QUIET), ITEMS)).toEqual([]);
  });

  it("lists what does, most urgent first, with how long or time left", () => {
    const finishes = new Date(NOW + 18 * 60000).toISOString();
    const lines = attentionLines(
      reader({
        ...QUIET,
        "sensor.hrv_boost_type": "bathroom",
        "timer.boost": { state: "active", attributes: { finishes_at: finishes } },
        "cover.garage": { state: "open", changed: 12 },
        "binary_sensor.kitchen_leak": { state: "on", changed: 2 },
        "sensor.tank": "100",
      }),
      ITEMS,
    );
    expect(lines.map((l) => [l.tone, l.name, l.detail, l.time])).toEqual([
      ["alert", "Leak", "Kitchen sink", "2m"],
      ["warning", "Garage door open", "", "12m"],
      ["warning", "Sprinter tank full", "", expect.any(String)],
      ["info", "HRV boost", "Shower", "18m left"],
    ]);
  });

  it("ignores unavailable entities", () => {
    expect(attentionLines(reader({ ...QUIET, "sensor.hrv_boost_type": "unavailable", "sensor.tank": "unavailable" }), ITEMS)).toEqual([]);
  });
});

// The Home tab's summary row
const SUMMARY: SummaryTile[] = [
  {
    name: "Security",
    entity: "sensor.alarm_status",
    icon: "mdi:shield-home",
    icons: { off: "mdi:shield-off-outline" },
    text: { off: "Off", partial: "Partial", full: "Full", arming: "Arming", entry_delay: "Entry", triggered: "Triggered" },
    tones: { partial: "info", full: "success", arming: "warning", entry_delay: "warning", triggered: "danger" },
    navigate: "/phone-home/security",
  },
  { name: "Lights", entity: "sensor.rooms_with_lights_on", icon: "mdi:lightbulb-group", text: { "0": "Off", "1": "1 room" }, format: "{state} rooms", tone: "warning", tones: { "0": "neutral" } },
  { name: "Locks", entity: "sensor.door_locks", icon: "mdi:lock-open-variant", icons: { Locked: "mdi:lock" }, tone: "warning", tones: { Locked: "success", Jammed: "danger" } },
  { name: "People", entity: "sensor.people_home", icon: "mdi:home-account" },
];

describe("attention summary", () => {
  it("turns each sensor into a short word, an icon and a tone", () => {
    const tiles = summaryTiles(
      reader({ "sensor.alarm_status": "partial", "sensor.rooms_with_lights_on": "8", "sensor.door_locks": "Locked", "sensor.people_home": "Away" }),
      SUMMARY,
    );
    expect(tiles.map((t) => [t.name, t.text, t.tone, t.icon])).toEqual([
      ["Security", "Partial", "info", "mdi:shield-home"],
      ["Lights", "8 rooms", "warning", "mdi:lightbulb-group"],
      ["Locks", "Locked", "success", "mdi:lock"],
      ["People", "Away", "neutral", "mdi:home-account"],
    ]);
    expect(tiles[0].navigate).toBe("/phone-home/security");
  });

  it("maps special states and shows a dash for missing sensors", () => {
    const tiles = summaryTiles(reader({ "sensor.alarm_status": "off", "sensor.rooms_with_lights_on": "0", "sensor.door_locks": "Unlocked", "sensor.people_home": "unavailable" }), SUMMARY);
    expect(tiles.map((t) => [t.text, t.tone, t.icon])).toEqual([
      ["Off", "neutral", "mdi:shield-off-outline"],
      ["Off", "neutral", "mdi:lightbulb-group"],
      ["Unlocked", "warning", "mdi:lock-open-variant"],
      ["–", "neutral", "mdi:home-account"],
    ]);
  });
});

describe("space-card and attention-card", () => {
  beforeAll(async () => {
    await import("../src/index");
  });
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = "";
  });

  it("turns a group of lights off together and steps a setting", async () => {
    vi.useFakeTimers();
    const { hass, calls } = fakeHass(statesOf({ ...GARAGE, "input_number.frost": { state: "38", attributes: { ...u("°F"), min: 30, max: 50, step: 1 } } }));
    const card = document.createElement("space-card") as SpaceCard;
    card.setConfig({ ...GARAGE_CONFIG, settings: [{ entity: "input_number.frost", label: "Frost heat below" }] });
    card.hass = hass;
    document.body.appendChild(card);
    await card.updateComplete;
    const root = card.shadowRoot!;
    root.querySelector<HTMLButtonElement>('[aria-label="Lights"]')!.click();
    expect(calls).toEqual([{ domain: "homeassistant", service: "turn_off", data: { entity_id: ["light.l_side", "light.r_side", "switch.shop_lights"] } }]);

    // Settings start folded
    expect(root.querySelector(".setting")).toBeNull();
    root.querySelector<HTMLButtonElement>("button.section-label")!.click();
    await card.updateComplete;
    root.querySelector<HTMLButtonElement>('.setting [aria-label="Raise"]')!.click();
    await card.updateComplete;
    expect(root.querySelector(".setting .step-value")!.textContent).toContain("39°");
    vi.advanceTimersByTime(1000);
    expect(calls.at(-1)).toEqual({ domain: "input_number", service: "set_value", data: { entity_id: "input_number.frost", value: 39 } });
  });

  it("says All clear when nothing matches", async () => {
    const { hass } = fakeHass(statesOf(QUIET));
    const card = document.createElement("attention-card") as HTMLElement & { setConfig(c: unknown): void; hass: unknown; updateComplete: Promise<boolean> };
    card.setConfig({ type: "custom:attention-card", items: ITEMS });
    card.hass = hass;
    document.body.appendChild(card);
    await card.updateComplete;
    expect(card.shadowRoot!.textContent!.replace(/\s+/g, " ").trim()).toBe("All clear");
  });

  it("puts the summary row on top; a tile opens its view or the sensor's details", async () => {
    const { hass } = fakeHass(statesOf({ ...QUIET, "sensor.alarm_status": "full", "sensor.rooms_with_lights_on": "1", "sensor.door_locks": "Locked", "sensor.people_home": "2 home" }));
    const card = document.createElement("attention-card") as HTMLElement & { setConfig(c: unknown): void; hass: unknown; updateComplete: Promise<boolean> };
    card.setConfig({ type: "custom:attention-card", items: ITEMS, summary: SUMMARY });
    card.hass = hass;
    document.body.appendChild(card);
    await card.updateComplete;
    const tiles = [...card.shadowRoot!.querySelectorAll<HTMLElement>(".summary .tile")];
    expect(tiles.map((t) => t.textContent!.replace(/\s+/g, " ").trim())).toEqual(["Security Full", "Lights 1 room", "Locks Locked", "People 2 home"]);

    const opened: string[] = [];
    card.addEventListener("hass-more-info", (e) => opened.push((e as CustomEvent).detail.entityId));
    const moved: string[] = [];
    window.addEventListener("location-changed", () => moved.push(location.pathname), { once: true });
    tiles[0].click();
    tiles[1].click();
    expect(moved).toEqual(["/phone-home/security"]);
    expect(opened).toEqual(["sensor.rooms_with_lights_on"]);
    expect(card.shadowRoot!.textContent).toContain("All clear");
  });
});

describe("space-card rolling energy", () => {
  beforeAll(async () => {
    await import("../src/index");
  });
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("fills rolling columns from long-term statistics", async () => {
    const { hass } = fakeHass(statesOf({ "sensor.heater_24h": { state: "0.4", attributes: u("kWh") }, "sensor.heater_total": { state: "12", attributes: u("kWh") } }));
    const asked: Array<Record<string, unknown>> = [];
    hass.callWS = async <T,>(msg: Record<string, unknown>) => {
      asked.push(msg);
      if (msg.statistic_id === "sensor.plug_total") return { change: 1.6 } as T;
      return { change: (msg.rolling_window as { duration: { days: number } }).duration.days === 7 ? 2.34 : 11.6 } as T;
    };
    const card = document.createElement("space-card") as SpaceCard;
    card.setConfig({
      type: "custom:space-card",
      energy: {
        columns: ["24 h", "7 days", "30 days"],
        rows: [
          { name: "Heater", values: ["sensor.heater_24h", { entity: "sensor.heater_total", days: 7 }, { entity: "sensor.heater_total", days: 30 }] },
          { name: "Rest of circuit", values: ["sensor.heater_24h", { entity: "sensor.heater_total", days: 7, minus: "sensor.plug_total" }, { entity: "sensor.heater_total", days: 30, minus: "sensor.plug_total" }] },
        ],
      },
    });
    card.hass = hass;
    document.body.appendChild(card);
    await card.updateComplete;
    await new Promise((r) => setTimeout(r, 0));
    await card.updateComplete;
    const cells = [...card.shadowRoot!.querySelectorAll("td")].map((td) => td.textContent!.trim());
    expect(cells).toEqual(["Heater", "0.4", "2.3", "12", "Rest of circuit", "0.4", "0.7", "10"]);
    expect(asked[0]).toEqual({ type: "recorder/statistic_during_period", statistic_id: "sensor.heater_total", rolling_window: { duration: { days: 7 } }, types: ["change"] });
  });
});
