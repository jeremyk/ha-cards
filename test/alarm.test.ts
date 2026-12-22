import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { AlarmCard } from "../src/cards/alarm/alarm-card";
import { ALARM_DEFAULTS, type AlarmConfig } from "../src/cards/alarm/config";
import { alarmView, countdown, entryRow } from "../src/cards/alarm/model";
import { StateReader } from "../src/lib/hass";
import { NOW, entity, fakeHass, minutesAhead } from "./fixtures";

type Spec = Parameters<typeof entity>[1];
const statesOf = (specs: Record<string, Spec>) => Object.fromEntries(Object.entries(specs).map(([id, s]) => [id, entity(id, s)]));
const CONFIG: AlarmConfig = { type: "custom:alarm-card", ...ALARM_DEFAULTS };
const GARAGE = "cover.smart_garage_door_2104205305991536101448e1e96d6f97_garage";

// The house on 2026-12-20 afternoon: both home, alarm off, everything shut
const HOUSE: Record<string, Spec> = {
  "input_select.alarm_mode": { state: "Off", changed: 180 },
  "sensor.alarm_status": "off",
  "timer.alarm_exit_delay": "idle",
  "timer.alarm_entry_delay": "idle",
  "input_text.alarm_last_event": "None yet",
  "binary_sensor.alarm_partial_ready": "off",
  "binary_sensor.alarm_full_ready": "on",
  "binary_sensor.front_door_door": "off",
  "binary_sensor.kitchen_kitchen_door_sensor": "off",
  "binary_sensor.garage_garage_side_door_sensor": "off",
  [GARAGE]: "closed",
  "lock.front_door": "locked",
  "lock.kitchen_back_door": "locked",
  "lock.garage_side_door": "locked",
};
const view = (overrides: Record<string, Spec> = {}) => alarmView(new StateReader(statesOf({ ...HOUSE, ...overrides }), NOW), CONFIG);
const timer = (secondsLeft: number) => ({ state: "active", attributes: { finishes_at: new Date(NOW + secondsLeft * 1000).toISOString() } });

describe("alarm model", () => {
  it("shows Off with the doors closed, and disables Partial while someone's home", () => {
    const v = view();
    expect([v.label, v.tone, v.detail]).toEqual(["Off", "neutral", "Nothing is watched"]);
    expect(v.doors).toEqual({ text: "Doors closed", icon: "mdi:door-closed", tone: "success", entity: undefined });
    expect(v.modes.map((m) => [m.option, m.selected, m.disabled])).toEqual([
      ["Off", true, false],
      ["Partial", false, true],
      ["Full", false, false],
    ]);
    expect(v.blocked).toBe("Partial: only while you're both away");
  });

  it("disables Full while a door is open and names it", () => {
    const v = view({ "binary_sensor.kitchen_kitchen_door_sensor": "on", "binary_sensor.alarm_full_ready": "off" });
    expect(v.doors).toEqual({ text: "Kitchen door open", icon: "mdi:door-open", tone: "warning", entity: "binary_sensor.kitchen_kitchen_door_sensor" });
    expect(v.modes[2]).toMatchObject({ disabled: true, reason: "close Kitchen door first" });
    expect(view({ "binary_sensor.kitchen_kitchen_door_sensor": "on", [GARAGE]: "open" }).doors.text).toBe("2 doors open");
  });

  it("never says the doors are closed while a door sensor is offline", () => {
    const offline = { "binary_sensor.front_door_door": "unavailable" };
    expect(view(offline).doors).toEqual({ text: "Front door unknown", icon: "mdi:help-circle-outline", tone: "neutral", entity: "binary_sensor.front_door_door" });
    expect(view({ ...offline, [GARAGE]: "unknown" }).doors.text).toBe("2 doors unknown");
    // A door known to be open matters more
    expect(view({ ...offline, [GARAGE]: "open" }).doors).toMatchObject({ text: "Garage door open", tone: "warning" });
  });

  it("counts down while arming and during the entry delay", () => {
    const arming = view({ "input_select.alarm_mode": "Full", "sensor.alarm_status": "arming", "timer.alarm_exit_delay": timer(92) });
    expect([arming.label, arming.tone, arming.detail]).toEqual(["Arming", "warning", "Full in 1:32"]);
    const entry = view({
      "input_select.alarm_mode": "Full",
      "sensor.alarm_status": "entry_delay",
      "timer.alarm_entry_delay": timer(42),
      "input_text.alarm_last_event": "Kitchen Door Sensor opened · Full · Sun 2:14 PM",
    });
    expect([entry.label, entry.detail, entry.lastEvent]).toEqual(["Entry delay", "Kitchen Door Sensor opened · alert in 0:42", ""]);
  });

  it("shows what tripped it once triggered, and keeps a selected mode enabled even when not ready", () => {
    const v = view({
      "input_select.alarm_mode": "Partial",
      "sensor.alarm_status": "triggered",
      "input_text.alarm_last_event": "MBR Presence FP2 detected someone · Partial · Sun 2:14 PM",
    });
    expect([v.label, v.tone, v.detail]).toEqual(["Triggered", "danger", "MBR Presence FP2 detected someone · Partial · Sun 2:14 PM"]);
    expect(v.modes[1]).toMatchObject({ selected: true, disabled: false, reason: "" });
  });

  it("says what's watched and for how long once armed", () => {
    const v = view({ "input_select.alarm_mode": { state: "Full", changed: 125 }, "sensor.alarm_status": "full", "input_text.alarm_last_event": "Front Door Door opened · Full · Sat 9:02 AM" });
    expect([v.label, v.tone, v.detail]).toEqual(["Full", "success", "Watching the whole house · 2h"]);
    expect(v.lastEvent).toBe("Front Door Door opened · Full · Sat 9:02 AM");
  });

  it("tolerates missing entities", () => {
    const v = alarmView(new StateReader({}, NOW), CONFIG);
    expect([v.status, v.label, v.detail]).toEqual(["offline", "Offline", "Status unavailable"]);
    expect(view({ "sensor.alarm_status": "bogus" })).toMatchObject({ status: "unknown", label: "–" });
    expect(v.modes.every((m) => m.disabled)).toBe(true);
    // A missing ready sensor never blocks a mode
    expect(view({ "binary_sensor.alarm_partial_ready": "unavailable" }).modes[1].disabled).toBe(false);
  });

  it("keeps showing the status while only the mode control is offline", () => {
    const v = view({ "input_select.alarm_mode": { state: "unavailable", changed: 5 }, "sensor.alarm_status": "full" });
    expect([v.label, v.tone, v.detail]).toEqual(["Full", "success", "Watching the whole house"]);
    expect(v.modes.map((m) => [m.selected, m.disabled, m.reason])).toEqual([
      [false, true, ""],
      [false, true, ""],
      [false, true, ""],
    ]);
    expect(v.blocked).toBe("Mode control offline");
  });

  it("formats timer countdowns", () => {
    const r = new StateReader(statesOf({ "timer.t": timer(5), "timer.idle": "idle", "timer.past": { state: "active", attributes: { finishes_at: minutesAhead(-1) } } }), NOW);
    expect([countdown(r, "timer.t"), countdown(r, "timer.idle"), countdown(r, "timer.past")]).toEqual(["0:05", "", "0:00"]);
  });
});

describe("alarm entry points", () => {
  const rows = (overrides: Record<string, Spec> = {}) => view(overrides).entries;

  it("lists each entry with its door and lock state, and how long since the door moved", () => {
    const r = rows({ "binary_sensor.kitchen_kitchen_door_sensor": { state: "off", changed: 125 }, [GARAGE]: { state: "closed", changed: 30 } });
    expect(r.map((e) => [e.name, e.detail, e.tone, e.icon])).toEqual([
      ["Front door", "Closed · Locked", "success", "mdi:door-closed-lock"],
      ["Kitchen door", "Closed · Locked", "success", "mdi:door-closed-lock"],
      ["Garage side door", "Closed · Locked", "success", "mdi:door-closed-lock"],
      ["Garage door", "Closed", "success", "mdi:garage-variant"],
    ]);
    expect([r[1].since, r[3].since]).toEqual(["2h", "30m"]);
  });

  it("flags open doors, unlocked and jammed locks, and offers Lock only when unlocked", () => {
    const r = rows({
      "binary_sensor.front_door_door": "on",
      "lock.front_door": "unlocked",
      "lock.kitchen_back_door": "unlocked",
      "lock.garage_side_door": "jammed",
      [GARAGE]: "opening",
    });
    expect(r.map((e) => [e.detail, e.tone, e.canLock])).toEqual([
      ["Open · Unlocked", "warning", true],
      ["Closed · Unlocked", "info", true],
      ["Closed · Jammed", "danger", false],
      ["Opening…", "warning", false],
    ]);
    expect(r[3].icon).toBe("mdi:garage-open-variant");
  });

  it("shows a dash for a missing door and Offline for a missing lock", () => {
    const e = entryRow(new StateReader({}, NOW), { name: "Shed", door: "binary_sensor.shed", lock: "lock.shed" });
    expect([e.detail, e.tone, e.since, e.canLock, e.lockOffline]).toEqual(["– · Offline", "neutral", "", false, true]);
    expect(rows({ "lock.front_door": "unavailable" })[0]).toMatchObject({ detail: "Closed · Offline", tone: "neutral", lockOffline: true });
    expect(rows()[3].lockOffline).toBe(false);
  });
});

describe("alarm-card", () => {
  beforeAll(async () => {
    await import("../src/index");
  });
  afterEach(() => {
    document.body.innerHTML = "";
  });

  async function mount(overrides: Record<string, Spec> = {}, hide?: string[]) {
    const { hass, calls } = fakeHass(statesOf({ ...HOUSE, ...overrides }));
    const card = document.createElement("alarm-card") as AlarmCard;
    card.setConfig({ type: "custom:alarm-card", ...(hide ? { hide } : {}) });
    card.hass = hass;
    document.body.appendChild(card);
    await card.updateComplete;
    return { calls, root: card.shadowRoot! };
  }

  it("turns Full on, and ignores taps on a disabled or selected mode", async () => {
    const { calls, root } = await mount();
    const tabs = [...root.querySelectorAll<HTMLButtonElement>(".tabs button")];
    expect(tabs.map((t) => [t.textContent?.trim(), t.disabled])).toEqual([
      ["Off", false],
      ["Partial", true],
      ["Full", false],
    ]);
    tabs[0].click();
    tabs[1].click();
    tabs[2].click();
    expect(calls).toEqual([{ domain: "input_select", service: "select_option", data: { entity_id: "input_select.alarm_mode", option: "Full" } }]);
    expect(root.querySelector(".note")?.textContent).toBe("Partial: only while you're both away");
    expect(root.querySelectorAll(".entries .list-row").length).toBe(4);
  });

  it("locks an unlocked door from its row", async () => {
    const { calls, root } = await mount({ "lock.kitchen_back_door": "unlocked" });
    const pills = [...root.querySelectorAll<HTMLButtonElement>(".entries .pill")];
    expect(pills.map((p) => p.textContent?.trim())).toEqual(["Lock"]);
    pills[0].click();
    expect(calls).toEqual([{ domain: "lock", service: "lock", data: { entity_id: "lock.kitchen_back_door" } }]);
  });

  it("keeps an offline lock's button and the mode tabs in place, disabled", async () => {
    const { calls, root } = await mount({ "lock.kitchen_back_door": "unavailable", "input_select.alarm_mode": "unavailable" });
    const pills = [...root.querySelectorAll<HTMLButtonElement>(".entries .pill")];
    expect(pills.map((p) => [p.textContent?.trim(), p.disabled])).toEqual([["Lock", true]]);
    const tabs = [...root.querySelectorAll<HTMLButtonElement>(".tabs button")];
    expect(tabs.map((t) => t.disabled)).toEqual([true, true, true]);
    expect(root.querySelector(".note")?.textContent).toBe("Mode control offline");
    for (const b of [...pills, ...tabs]) b.click();
    expect(calls).toEqual([]);
  });

  it("can hide the mode control (for a status-only copy) or the entry rows", async () => {
    const statusOnly = await mount({}, ["modes"]);
    expect(statusOnly.root.querySelector(".tabs")).toBeNull();
    expect(statusOnly.root.querySelectorAll(".entries .list-row").length).toBe(4);
    document.body.innerHTML = "";
    const controlOnly = await mount({}, ["entries", "last"]);
    expect(controlOnly.root.querySelectorAll(".tabs button").length).toBe(3);
    expect(controlOnly.root.querySelector(".entries")).toBeNull();
  });
});
