import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { presenceView, type PresenceConfig } from "../src/cards/presence/presence-card";
import { StateReader } from "../src/lib/hass";
import { NOW, entity, fakeHass, states as hrvStates } from "./fixtures";

const s = (id: string, state: string, changed: number, attributes: Record<string, unknown> = {}) => entity(id, { state, changed, attributes });
const STATES = {
  "person.jeremy": s("person.jeremy", "home", 45, { friendly_name: "Jeremy" }),
  "person.grace": s("person.grace", "not_home", 30, { friendly_name: "Grace" }),
  "person.david": s("person.david", "unknown", 30, { friendly_name: "David" }),
  "binary_sensor.mbr_presence": s("binary_sensor.mbr_presence", "on", 12),
  "binary_sensor.loft_presence_presence": s("binary_sensor.loft_presence_presence", "off", 200),
};
const config: PresenceConfig = {
  type: "custom:presence-card",
  people: ["person.jeremy", { entity: "person.grace", name: "G" }, "person.david"],
  rooms: [
    { name: "Bedroom", entity: "binary_sensor.mbr_presence" },
    { name: "Loft", entity: "binary_sensor.loft_presence_presence" },
  ],
};

describe("presence model", () => {
  it("shows who's home, where and for how long", () => {
    const v = presenceView(new StateReader(STATES, NOW), config);
    expect(v.people.map((p) => [p.name, p.detail, p.active, p.known])).toEqual([
      ["Jeremy", "Home · 45m", true, true],
      ["G", "Away · 30m", false, true],
      ["David", "", false, false],
    ]);
  });

  it("names a known zone for someone away", () => {
    const v = presenceView(new StateReader({ ...STATES, "person.grace": s("person.grace", "work", 150, { friendly_name: "Grace" }) }, NOW), config);
    expect(v.people[1].detail).toBe("Work · 3h");
  });

  it("shows occupied rooms by color, with how long", () => {
    const v = presenceView(new StateReader(STATES, NOW), config);
    expect(v.rooms.map((r) => [r.name, r.detail, r.active])).toEqual([
      ["Bedroom", "12m", true],
      ["Loft", "", false],
    ]);
  });
});

describe("cards", () => {
  beforeAll(async () => {
    await import("../src/index");
  });
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("presence-card groups people and rooms", async () => {
    const { hass } = fakeHass(STATES);
    const card = document.createElement("presence-card") as HTMLElement & { setConfig(c: unknown): void; hass: unknown; updateComplete: Promise<boolean> };
    card.setConfig(config);
    card.hass = hass;
    document.body.appendChild(card);
    await card.updateComplete;
    const text = card.shadowRoot!.textContent!.replace(/\s+/g, " ");
    for (const t of ["People", "Jeremy", "Rooms", "Bedroom"]) expect(text).toContain(t);
    expect(text).toMatch(/Bedroom \d+[mhd]/);
    for (const t of ["Occupied", "Clear", "since"]) expect(text).not.toContain(t);
  });

  it("any card shows a small title with an icon", async () => {
    const { hass } = fakeHass(hrvStates());
    const card = document.createElement("hrv-status-card") as HTMLElement & { setConfig(c: unknown): void; hass: unknown; updateComplete: Promise<boolean> };
    card.setConfig({ type: "custom:hrv-status-card", title: "HRV circulation", title_icon: "mdi:fan", hide: ["toggles", "unit"] });
    card.hass = hass;
    document.body.appendChild(card);
    await card.updateComplete;
    const title = card.shadowRoot!.querySelector(".card-title")!;
    expect(title.textContent!.trim()).toBe("HRV circulation");
    expect(title.querySelector("ha-icon")).not.toBeNull();
  });
});
