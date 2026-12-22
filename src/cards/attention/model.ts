import type { CardConfig, StateReader } from "../../lib/hass";
import type { Tone } from "../../lib/components";
import { shortDuration } from "../../lib/format";

export type AttentionTone = "alert" | "warning" | "info";

/**
 * Something worth a line on the dashboard when it's true. Matches when any of
 * its entities is in `state` (default "on"), not in `state_not`, or above / below a number.
 */
export interface AttentionItem {
  name: string;
  tone?: AttentionTone;
  entity?: string;
  /** Several entities; the ones that match are named in the line ("Leak · Kitchen sink"). */
  entities?: Array<string | { entity: string; name?: string }>;
  state?: string | string[];
  state_not?: string | string[];
  above?: number;
  below?: number;
  /** Fixed grey text after the name. */
  detail?: string;
  /** An entity whose state is the grey text (e.g. a boost reason). */
  detail_entity?: string;
  /** A timer whose time left goes on the right, in place of how long it's been. */
  timer?: string;
}

/**
 * One tile in the summary row above the list: a sensor Home Assistant keeps
 * (alarm status, rooms with lights on, locks, people home), shown as a short word.
 */
export interface SummaryTile {
  name: string;
  entity: string;
  icon?: string;
  /** Icon per state, for states that need a different one. */
  icons?: Record<string, string>;
  /** Text per state ("0": "Off"). Any other state goes through `format`. */
  text?: Record<string, string>;
  /** Text for other states; `{state}` is replaced (default "{state}"). */
  format?: string;
  /** Tone per state; `tone` for the rest (default neutral). */
  tones?: Record<string, Tone>;
  tone?: Tone;
  /** Dashboard path opened on tap (e.g. /phone-home/security); otherwise the entity's details. */
  navigate?: string;
}

export interface SummaryView {
  name: string;
  icon: string;
  text: string;
  tone: Tone;
  entity: string;
  navigate?: string;
}

export interface AttentionConfig extends CardConfig {
  items: AttentionItem[];
  /** Short status tiles above the list. */
  summary?: SummaryTile[];
  /** Shown when nothing matches (default "All clear"). */
  empty_text?: string;
}

export interface AttentionLine {
  name: string;
  detail: string;
  /** "12m", "18m left". */
  time: string;
  tone: AttentionTone;
  /** Opened on tap. */
  entity: string;
}

const list = (v: string | string[] | undefined) => (v === undefined ? undefined : Array.isArray(v) ? v : [v]);
const ORDER: Record<AttentionTone, number> = { alert: 0, warning: 1, info: 2 };

function matches(r: StateReader, entity: string, item: AttentionItem): boolean {
  const state = r.state(entity);
  if (state === undefined) return false;
  if (item.above !== undefined || item.below !== undefined) {
    const n = r.num(entity);
    if (n === null) return false;
    return (item.above === undefined || n > item.above) && (item.below === undefined || n < item.below);
  }
  const not = list(item.state_not);
  if (not) return !not.includes(state);
  return (list(item.state) ?? ["on"]).includes(state);
}

export function attentionLines(r: StateReader, items: AttentionItem[]): AttentionLine[] {
  const lines: Array<AttentionLine & { order: number }> = [];
  items.forEach((item, index) => {
    const members = (item.entities ?? (item.entity ? [item.entity] : [])).map((e) => (typeof e === "string" ? { entity: e, name: undefined } : e));
    const hit = members.filter((m) => matches(r, m.entity, item));
    if (!hit.length) return;

    const names = hit.map((m) => m.name).filter(Boolean);
    const detail = item.detail ?? (item.detail_entity ? (r.state(item.detail_entity) ?? "") : names.join(", "));

    let time = "";
    if (item.timer && r.state(item.timer) === "active") {
      const ends = r.attr<string>(item.timer, "finishes_at");
      if (ends) time = `${shortDuration(r.minutesUntil(ends))} left`;
    } else {
      const since = Math.min(...hit.map((m) => r.get(m.entity)?.last_changed).filter((t): t is string => !!t).map((t) => new Date(t).getTime()));
      if (Number.isFinite(since)) time = shortDuration(r.minutesSince(new Date(since).toISOString()));
    }
    const tone = item.tone ?? "warning";
    lines.push({ name: item.name, detail, time, tone, entity: hit[0].entity, order: ORDER[tone] * 1000 + index });
  });
  return lines.sort((a, b) => a.order - b.order).map(({ order: _order, ...line }) => line);
}

/** The summary row: each tile's text and tone from its sensor's state; "–" while it's missing. */
export function summaryTiles(r: StateReader, tiles: SummaryTile[]): SummaryView[] {
  return tiles.map((t) => {
    const state = r.state(t.entity);
    const icon = (state !== undefined && t.icons?.[state]) || t.icon || "mdi:information-outline";
    const base = { name: t.name, icon, entity: t.entity, navigate: t.navigate };
    if (state === undefined) return { ...base, text: "–", tone: "neutral" as Tone };
    const text = t.text?.[state] ?? (t.format ?? "{state}").replace("{state}", state);
    return { ...base, text, tone: t.tones?.[state] ?? t.tone ?? "neutral" };
  });
}
