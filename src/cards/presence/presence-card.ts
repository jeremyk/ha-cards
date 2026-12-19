import { html, nothing, type TemplateResult } from "lit";
import { BaseCard, registerCard } from "../../lib/base-card";
import { boxRow } from "../../lib/components";
import { titleCase } from "../../lib/format";
import type { CardConfig, StateReader } from "../../lib/hass";
import { baseStyles, componentStyles } from "../../lib/styles";

/**
 * Who's home and which rooms are occupied. Sections for `hide`: people, rooms.
 *
 * ```yaml
 * type: custom:presence-card
 * people: [person.jeremy, person.grace]
 * rooms:
 *   - name: Bedroom
 *     entity: binary_sensor.mbr_presence
 * ```
 */
export interface PresenceConfig extends CardConfig {
  people: Array<string | { entity: string; name?: string }>;
  rooms: Array<{ entity: string; name: string }>;
}

export interface PresenceBox {
  entity: string;
  name: string;
  /** People: where and how long (Home · 3h). Rooms: how long occupied. */
  detail: string;
  active: boolean;
  /** False when the entity is missing or unavailable. */
  known: boolean;
}

/** How long it's been in this state, short enough for a small box: 12m, 3h, 2d. */
const durationText = (r: StateReader, entity: string): string => {
  const changed = r.get(entity)?.last_changed;
  if (!changed) return "";
  const minutes = r.minutesSince(changed);
  if (minutes < 60) return `${Math.max(1, Math.round(minutes))}m`;
  if (minutes < 24 * 60) return `${Math.round(minutes / 60)}h`;
  return `${Math.round(minutes / (24 * 60))}d`;
};

/**
 * Each box is a name; color carries the state (green home, blue occupied).
 * People's small line says where and for how long (Home · 3h); rooms show how long they've been occupied.
 */
export function presenceView(r: StateReader, c: PresenceConfig): { people: PresenceBox[]; rooms: PresenceBox[] } {
  const people = c.people.map((p) => {
    const { entity, name } = typeof p === "string" ? { entity: p, name: undefined } : p;
    const state = r.state(entity);
    const where = state === undefined ? "" : state === "home" ? "Home" : state === "not_home" ? "Away" : titleCase(state);
    const duration = state === undefined ? "" : durationText(r, entity);
    return {
      entity,
      name: name ?? r.attr<string>(entity, "friendly_name") ?? entity.split(".")[1],
      detail: [where, duration].filter(Boolean).join(" · "),
      active: state === "home",
      known: state !== undefined,
    };
  });
  const rooms = c.rooms.map((room) => {
    const state = r.state(room.entity);
    return {
      entity: room.entity,
      name: room.name,
      detail: state === "on" ? durationText(r, room.entity) : "",
      active: state === "on",
      known: state !== undefined,
    };
  });
  return { people, rooms };
}

export class PresenceCard extends BaseCard<PresenceConfig> {
  static override styles = [baseStyles, componentStyles];

  // Keeps the "12m" counters moving.
  protected override tickMs = 60_000;

  protected defaultConfig() {
    return { people: [], rooms: [] } as Omit<PresenceConfig, "type">;
  }

  static getStubConfig(_hass: unknown, entities: string[]) {
    return { people: entities.filter((e) => e.startsWith("person.")).slice(0, 2), rooms: [] };
  }

  override getCardSize() {
    return 3;
  }

  getGridOptions() {
    return { columns: 12, min_columns: 6 };
  }

  protected override render(): TemplateResult {
    const c = this.config!;
    const v = presenceView(this.reader(), c);
    const boxes = (items: PresenceBox[], tone: "success" | "info") =>
      boxRow(
        items.map((b) => ({
          label: b.name,
          value: b.known ? "" : "–",
          hint: b.detail || undefined,
          active: b.active,
          tone,
          named: true,
          onTap: () => this.moreInfo(b.entity),
        })),
        { minColumns: 2 },
      );
    const showPeople = v.people.length > 0 && this.shows("people");
    const showRooms = v.rooms.length > 0 && this.shows("rooms");
    const both = showPeople && showRooms;
    return html`
      <ha-card>
        ${this.titleRow()}
        ${showPeople ? html`${both ? html`<div class="group-label">People</div>` : nothing}${boxes(v.people, "success")}` : nothing}
        ${showRooms ? html`${both ? html`<div class="group-label">Rooms</div>` : nothing}${boxes(v.rooms, "info")}` : nothing}
      </ha-card>
    `;
  }
}

registerCard("presence-card", PresenceCard, {
  name: "Presence card",
  description: "Who's home and which rooms are occupied",
});
