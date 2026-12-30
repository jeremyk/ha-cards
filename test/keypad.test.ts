import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { AlarmKeypadCard } from "../src/cards/keypad/alarm-keypad-card";
import { KEYPAD_DEFAULTS, type KeypadConfig } from "../src/cards/keypad/config";
import { keypadView, pressKey } from "../src/cards/keypad/model";
import { StateReader } from "../src/lib/hass";
import { NOW, entity, fakeHass } from "./fixtures";

type Spec = Parameters<typeof entity>[1];
const statesOf = (specs: Record<string, Spec>) => Object.fromEntries(Object.entries(specs).map(([id, s]) => [id, entity(id, s)]));
const CONFIG: KeypadConfig = { type: "custom:alarm-keypad-card", ...KEYPAD_DEFAULTS };
const PANEL = "alarm_control_panel.house_alarm";
const HOUSE: Record<string, Spec> = {
  [PANEL]: "disarmed",
  "binary_sensor.alarm_full_ready": "on",
  "binary_sensor.front_door_door": "off",
  "binary_sensor.kitchen_kitchen_door_sensor": "off",
  "binary_sensor.garage_garage_side_door_sensor": "off",
  "cover.smart_garage_door_2104205305991536101448e1e96d6f97_garage": "closed",
  "input_text.alarm_last_event": "Kitchen door opened · Full · Thu 4:03 PM",
};
const view = (o: Record<string, Spec> = {}) => keypadView(new StateReader(statesOf({ ...HOUSE, ...o }), NOW), CONFIG);

describe("keypad model", () => {
  it("is one turn-on button while off, disabled with the open doors named", () => {
    expect(view()).toMatchObject({ mode: "arm", label: "Off", canArm: true, blocked: "" });
    const blocked = view({
      "binary_sensor.alarm_full_ready": "off",
      "binary_sensor.kitchen_kitchen_door_sensor": "on",
      "cover.smart_garage_door_2104205305991536101448e1e96d6f97_garage": "open",
    });
    expect(blocked).toMatchObject({ mode: "arm", canArm: false, blocked: "Close Kitchen door and Garage door first" });
    expect(view({ "binary_sensor.alarm_full_ready": "off" }).blocked).toBe("Can't turn on right now");
  });

  it("treats Partial like Off: one button that turns on Full, no keypad", () => {
    expect(view({ [PANEL]: "armed_home" })).toMatchObject({ mode: "arm", label: "Partial", tone: "info", canArm: true });
  });

  it("is a keypad while on, and names what set it off while triggered", () => {
    expect(view({ [PANEL]: "armed_away" })).toMatchObject({ mode: "disarm", label: "Full", tone: "success" });
    expect(view({ [PANEL]: "arming" })).toMatchObject({ mode: "disarm", label: "Arming", tone: "warning" });
    expect(view({ [PANEL]: "pending" })).toMatchObject({ mode: "disarm", label: "Entry delay", detail: "Enter a code now to turn it off" });
    expect(view({ [PANEL]: "triggered" })).toMatchObject({ mode: "disarm", label: "Triggered", tone: "danger", detail: "Kitchen door opened" });
  });

  it("counts down the exit and entry delays", () => {
    const timer = (secs: number) => ({ state: "active", attributes: { finishes_at: new Date(NOW + secs * 1000).toISOString() } });
    expect(view({ [PANEL]: "arming", "timer.alarm_exit_delay": timer(102) }).countdown).toBe("1:42");
    expect(view({ [PANEL]: "pending", "timer.alarm_entry_delay": timer(9) }).countdown).toBe("0:09");
    expect(view({ [PANEL]: "arming", "timer.alarm_exit_delay": "idle" }).countdown).toBe("");
    expect(view({ [PANEL]: "armed_away", "timer.alarm_entry_delay": timer(30) }).countdown).toBe("");
  });

  it("shows offline when the panel is missing", () => {
    expect(view({ [PANEL]: "unavailable" })).toMatchObject({ mode: "offline", canArm: false });
  });

  it("edits the code: digits up to the limit, delete, clear", () => {
    expect(pressKey("12", "3", 8)).toBe("123");
    expect(pressKey("1234", "5", 4)).toBe("1234");
    expect(pressKey("123", "back", 8)).toBe("12");
    expect(pressKey("123", "clear", 8)).toBe("");
    expect(pressKey("12", "x", 8)).toBe("12");
  });
});

describe("alarm-keypad-card", () => {
  beforeAll(async () => {
    await import("../src/cards/keypad/alarm-keypad-card");
  });
  afterEach(() => {
    document.body.innerHTML = "";
    vi.useRealTimers();
  });

  async function mount(o: Record<string, Spec> = {}) {
    const { hass, calls } = fakeHass(statesOf({ ...HOUSE, ...o }));
    const card = document.createElement("alarm-keypad-card") as AlarmKeypadCard & { updateComplete: Promise<boolean> };
    card.setConfig({ type: "custom:alarm-keypad-card" });
    card.hass = hass;
    document.body.appendChild(card);
    await card.updateComplete;
    return { card, calls, root: card.shadowRoot! };
  }

  it("turns the alarm on with one button and shows no keypad while off", async () => {
    const { root, calls } = await mount();
    expect(root.querySelector(".keys")).toBeNull();
    root.querySelector<HTMLButtonElement>(".big.arm")!.click();
    expect(calls).toEqual([{ domain: "alarm_control_panel", service: "alarm_arm_away", data: { entity_id: PANEL } }]);
  });

  it("sends the typed code from the big Turn off button under the keypad", async () => {
    const { card, root, calls } = await mount({ [PANEL]: "pending" });
    const off = root.querySelector<HTMLButtonElement>(".big.disarm")!;
    expect(off.disabled).toBe(true);
    const keys = [...root.querySelectorAll<HTMLButtonElement>(".key")];
    for (const k of ["4", "8", "2", "1"]) keys.find((b) => b.textContent === k)!.click();
    await card.updateComplete;
    expect(root.querySelectorAll(".dot.filled").length).toBe(4);
    expect(off.disabled).toBe(false);
    off.click();
    await card.updateComplete;
    expect(calls).toEqual([{ domain: "alarm_control_panel", service: "alarm_disarm", data: { entity_id: PANEL, code: "4821" } }]);
    expect(root.querySelectorAll(".dot.filled").length).toBe(0);
    // The button sits after the keypad
    expect(root.querySelector(".keys")!.compareDocumentPosition(off) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("accepts a code that drops the alarm to Partial instead of Off", async () => {
    vi.useFakeTimers();
    const { card, root } = await mount({ [PANEL]: "armed_away" });
    const keys = [...root.querySelectorAll<HTMLButtonElement>(".key")];
    for (const k of ["4", "8", "2", "1"]) keys.find((b) => b.textContent === k)!.click();
    await card.updateComplete;
    root.querySelector<HTMLButtonElement>(".big.disarm")!.click();
    card.hass = fakeHass(statesOf({ ...HOUSE, [PANEL]: "armed_home" })).hass;
    vi.advanceTimersByTime(3000);
    await card.updateComplete;
    expect(root.querySelector(".message")?.textContent ?? "").not.toBe("Wrong code");
    expect(root.querySelector(".big.arm")).not.toBeNull();
  });

  it("says Wrong code when the alarm is still on after the check", async () => {
    vi.useFakeTimers();
    const { card, root } = await mount({ [PANEL]: "armed_away" });
    const keys = [...root.querySelectorAll<HTMLButtonElement>(".key")];
    for (const k of ["1", "1", "1", "1"]) keys.find((b) => b.textContent === k)!.click();
    await card.updateComplete;
    root.querySelector<HTMLButtonElement>(".big.disarm")!.click();
    await card.updateComplete;
    expect(root.querySelector(".message")!.textContent).toBe("Checking…");
    vi.advanceTimersByTime(3000);
    await card.updateComplete;
    expect(root.querySelector(".message")!.textContent).toBe("Wrong code");
  });
});
