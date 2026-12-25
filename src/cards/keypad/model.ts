import type { Tone } from "../../lib/components";
import type { StateReader } from "../../lib/hass";
import { countdown } from "../alarm/model";
import type { KeypadConfig } from "./config";

export interface KeypadView {
  /** "arm": one big button (Off, or Partial when the button turns on Full); "disarm": keypad + Turn off; "offline": nothing to press. */
  mode: "arm" | "disarm" | "offline";
  /** Big word: Off, Arming, Full, Partial, Entry delay, Triggered, Offline. */
  label: string;
  icon: string;
  tone: Tone;
  /** Line under the label. */
  detail: string;
  /** The turn-on button can be pressed (arm mode only). */
  canArm: boolean;
  /** Why it can't ("Close Kitchen door first"), or "". */
  blocked: string;
  /** Time left as m:ss while turning on or in the entry delay, else "". */
  countdown: string;
}

const OPEN = new Set(["on", "open", "opening"]);

const ARMED: Record<string, { label: string; icon: string; tone: Tone; detail: string }> = {
  arming: { label: "Arming", icon: "mdi:shield-sync", tone: "warning", detail: "Enter a code to stop it" },
  armed_away: { label: "Full", icon: "mdi:shield-lock", tone: "success", detail: "Enter a code to turn it off" },
  armed_home: { label: "Partial", icon: "mdi:shield-half-full", tone: "info", detail: "Enter a code to turn it off" },
  armed_night: { label: "Night", icon: "mdi:shield-moon", tone: "info", detail: "Enter a code to turn it off" },
  armed_vacation: { label: "Vacation", icon: "mdi:shield-airplane", tone: "info", detail: "Enter a code to turn it off" },
  armed_custom_bypass: { label: "On", icon: "mdi:shield", tone: "info", detail: "Enter a code to turn it off" },
  pending: { label: "Entry delay", icon: "mdi:timer-sand", tone: "warning", detail: "Enter a code now to turn it off" },
  triggered: { label: "Triggered", icon: "mdi:alarm-light", tone: "danger", detail: "Enter a code to turn it off" },
  disarming: { label: "Turning off", icon: "mdi:shield-sync", tone: "neutral", detail: "" },
};

/** "Kitchen door", "Kitchen door and Garage door", "Front door, Kitchen door and Garage door". */
function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** What the keypad shows for the alarm panel's state. */
export function keypadView(r: StateReader, c: KeypadConfig): KeypadView {
  const state = r.state(c.entity);
  if (state === undefined) {
    return { mode: "offline", label: "Offline", icon: "mdi:shield-off-outline", tone: "neutral", detail: "The alarm isn't available", canArm: false, blocked: "", countdown: "" };
  }
  // Partial looks like Off: the same big button turns on Full (Partial turns itself off)
  const partial = state === "armed_home" && c.arm_service === "alarm_arm_away";
  if (state === "disarmed" || partial) {
    const ready = r.get(c.ready) === undefined || r.isOn(c.ready);
    const open = c.entry_points.filter((e) => OPEN.has(r.state(e.door) ?? "")).map((e) => e.name);
    const blocked = ready ? "" : open.length ? `Close ${joinNames(open)} first` : "Can't turn on right now";
    const look = partial
      ? { label: "Partial", icon: "mdi:shield-half-full", tone: "info" as Tone }
      : { label: "Off", icon: "mdi:shield-off-outline", tone: "neutral" as Tone };
    return { mode: "arm", ...look, detail: "", canArm: ready, blocked, countdown: "" };
  }
  const known = ARMED[state] ?? { label: "On", icon: "mdi:shield", tone: "info" as Tone, detail: "Enter a code to turn it off" };
  // While triggered, say what set it off: the part of the last event before " · "
  const last = (r.state(c.last_event) ?? "").split(" · ")[0];
  const detail = state === "triggered" && last ? last : known.detail;
  const timer = state === "arming" ? c.exit_timer : state === "pending" ? c.entry_timer : "";
  const left = timer ? countdown(r, timer) : "";
  return { mode: "disarm", label: known.label, icon: known.icon, tone: known.tone, detail, canArm: false, blocked: "", countdown: left };
}

/** Code after a key press: a digit appends (up to max), "back" removes one, "clear" empties. */
export function pressKey(code: string, key: string, maxDigits: number): string {
  if (key === "clear") return "";
  if (key === "back") return code.slice(0, -1);
  if (/^[0-9]$/.test(key) && code.length < maxDigits) return code + key;
  return code;
}
