import type { Tone } from "../../lib/components";
import { shortDuration } from "../../lib/format";
import type { StateReader } from "../../lib/hass";
import type { AlarmConfig, AlarmEntryConfig } from "./config";

export type AlarmStatus = "off" | "arming" | "partial" | "full" | "entry_delay" | "triggered" | "unknown";

export interface AlarmModeButton {
  option: string;
  label: string;
  icon: string;
  selected: boolean;
  disabled: boolean;
  /** Why it's disabled, e.g. "close Kitchen door first". */
  reason: string;
  tone: Tone;
}

export interface EntryRow {
  name: string;
  icon: string;
  tone: Tone;
  /** "Closed · Locked", "Open · Unlocked", "Closed" (garage), or "–". */
  detail: string;
  /** Time since the door last opened or closed: 12m, 3h, 2d ("" when unknown). */
  since: string;
  door: string;
  lock: string | undefined;
  open: boolean;
  /** The lock's own state: locked, unlocked, locking, unlocking, jammed, or undefined. */
  lockState: string | undefined;
  /** Offer a one-tap Lock: the lock reports unlocked. */
  canLock: boolean;
}

export interface AlarmView {
  status: AlarmStatus;
  /** Big word: Off, Partial, Full, Arming, Entry delay, Triggered. */
  label: string;
  icon: string;
  tone: Tone;
  /** Line under the label: what's watched, a countdown, or what tripped it. */
  detail: string;
  doors: { text: string; tone: Tone; entity: string | undefined };
  modes: AlarmModeButton[];
  entries: EntryRow[];
  /** One line naming the disabled modes and why ("Partial: only while you're both away"). */
  blocked: string;
  /** The last trigger, shown small while the alarm isn't triggered ("" when there's none). */
  lastEvent: string;
}

const OPEN = new Set(["on", "open", "opening", "closing"]);
const STATUSES: AlarmStatus[] = ["off", "arming", "partial", "full", "entry_delay", "triggered"];
const MODE_TONE: Record<string, Tone> = { Off: "neutral", Partial: "info", Full: "success" };

const STYLE: Record<AlarmStatus, { label: string; icon: string; tone: Tone }> = {
  off: { label: "Off", icon: "mdi:shield-off-outline", tone: "neutral" },
  arming: { label: "Arming", icon: "mdi:shield-sync-outline", tone: "warning" },
  partial: { label: "Partial", icon: "mdi:shield-half-full", tone: "info" },
  full: { label: "Full", icon: "mdi:shield-lock", tone: "success" },
  entry_delay: { label: "Entry delay", icon: "mdi:timer-sand", tone: "warning" },
  triggered: { label: "Triggered", icon: "mdi:alarm-light", tone: "danger" },
  unknown: { label: "–", icon: "mdi:shield-alert-outline", tone: "neutral" },
};

/** Time left on an active timer as m:ss, or "" when it isn't running. */
export function countdown(r: StateReader, timer: string): string {
  if (r.state(timer) !== "active") return "";
  const ends = r.attr<string>(timer, "finishes_at");
  if (!ends) return "";
  const secs = Math.max(0, Math.ceil((new Date(ends).getTime() - r.now) / 1000));
  return `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
}

const LOCK_TEXT: Record<string, string> = {
  locked: "Locked",
  unlocked: "Unlocked",
  locking: "Locking…",
  unlocking: "Unlocking…",
  jammed: "Jammed",
  open: "Unlatched",
};

/** One entry point: whether it's open, whether its lock is locked, and for how long. */
export function entryRow(r: StateReader, e: AlarmEntryConfig): EntryRow {
  const doorState = r.state(e.door);
  const lockState = e.lock ? r.state(e.lock) : undefined;
  const known = doorState !== undefined;
  const open = known && OPEN.has(doorState);
  const garage = e.kind === "garage";
  const doorText = !known ? "–" : doorState === "opening" ? "Opening…" : doorState === "closing" ? "Closing…" : open ? "Open" : "Closed";
  const lockText = e.lock ? (lockState ? (LOCK_TEXT[lockState] ?? lockState) : "–") : "";

  let tone: Tone;
  if (lockState === "jammed") tone = "danger";
  else if (!known) tone = "neutral";
  else if (open) tone = "warning";
  else if (e.lock && lockState !== "locked") tone = lockState === undefined ? "neutral" : "info";
  else tone = "success";

  const icon = garage
    ? open
      ? "mdi:garage-open-variant"
      : "mdi:garage-variant"
    : open
      ? "mdi:door-open"
      : lockState === "locked"
        ? "mdi:door-closed-lock"
        : "mdi:door-closed";

  return {
    name: e.name,
    icon,
    tone,
    detail: lockText ? `${doorText} · ${lockText}` : doorText,
    since: known ? shortDuration(r.minutesSinceChange(e.door)) : "",
    door: e.door,
    lock: e.lock,
    open,
    lockState,
    canLock: !!e.lock && lockState === "unlocked",
  };
}

/** "Kitchen Door Sensor opened · Full · Sun 2:14 PM" → "Kitchen Door Sensor opened". */
const eventLead = (text: string) => text.split(" · ")[0];

export function alarmView(r: StateReader, c: AlarmConfig): AlarmView {
  const raw = r.state(c.status);
  const status: AlarmStatus = STATUSES.includes(raw as AlarmStatus) ? (raw as AlarmStatus) : "unknown";
  const mode = r.state(c.mode);
  const style = STYLE[status];

  const event = r.state(c.last_event) ?? "";
  const hasEvent = event !== "" && event !== "None yet";
  const armedFor = shortDuration(r.minutesSinceChange(c.mode));

  let detail: string;
  switch (status) {
    case "off":
      detail = "Nothing is watched";
      break;
    case "partial":
      detail = `${c.partial_text} · ${armedFor}`;
      break;
    case "full":
      detail = `${c.full_text} · ${armedFor}`;
      break;
    case "arming": {
      const left = countdown(r, c.exit_timer);
      detail = left ? `${mode ?? "On"} in ${left}` : `${mode ?? "On"} shortly`;
      break;
    }
    case "entry_delay": {
      const left = countdown(r, c.entry_timer);
      const what = hasEvent ? eventLead(event) : "Door opened";
      detail = left ? `${what} · alert in ${left}` : what;
      break;
    }
    case "triggered":
      detail = hasEvent ? event : "Alert sent";
      break;
    default:
      detail = "Status unavailable";
  }

  const entries = c.entry_points.map((e) => entryRow(r, e));
  const open = entries.filter((e) => e.open);
  const doors =
    open.length === 0
      ? { text: "Doors closed", tone: "success" as Tone, entity: undefined }
      : { text: open.length === 1 ? `${open[0].name} open` : `${open.length} doors open`, tone: "warning" as Tone, entity: open[0].door };
  const openNames = open.length ? open.map((d) => d.name).join(", ") : "the doors";

  const modes: AlarmModeButton[] = c.modes.map((m) => {
    const selected = mode === m.option;
    // Block only on an explicit "off": a missing or unavailable ready sensor never locks you out.
    const notReady = !!m.ready && r.state(m.ready) === "off";
    const disabled = mode === undefined || (!selected && notReady);
    return {
      option: m.option,
      label: m.label ?? m.option,
      icon: m.icon ?? "mdi:shield-outline",
      selected,
      disabled,
      reason: !selected && notReady ? (m.blocked_text ?? "not ready").replace("{open}", openNames) : "",
      tone: MODE_TONE[m.option] ?? "info",
    };
  });
  const blocked = modes
    .filter((m) => m.reason)
    .map((m) => `${m.label}: ${m.reason}`)
    .join(" · ");

  return {
    status,
    label: style.label,
    icon: style.icon,
    tone: style.tone,
    detail,
    doors,
    modes,
    entries,
    blocked,
    lastEvent: hasEvent && status !== "triggered" && status !== "entry_delay" ? event : "",
  };
}
