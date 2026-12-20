import type { CardConfig, StateReader } from "../../lib/hass";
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

export interface AttentionConfig extends CardConfig {
  items: AttentionItem[];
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
