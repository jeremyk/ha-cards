import { html, nothing, type TemplateResult } from "lit";
import { BaseCard, registerCard } from "../../lib/base-card";
import { boxRow } from "../../lib/components";
import { clockTime, titleCase } from "../../lib/format";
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
  value: string;
  since: string;
  active: boolean;
}

const sinceText = (r: StateReader, entity: string): string => {
  const changed = r.get(entity)?.last_changed;
  if (!changed) return "";
  const minutes = r.minutesSince(changed);
  if (minutes < 60) return `${Math.max(1, Math.round(minutes))} min`;
  if (minutes < 24 * 60) return `since ${clockTime(new Date(changed))}`;
  return `${Math.round(minutes / (24 * 60))} d`;
};

export function presenceView(r: StateReader, c: PresenceConfig): { people: PresenceBox[]; rooms: PresenceBox[] } {
  const people = c.people.map((p) => {
    const { entity, name } = typeof p === "string" ? { entity: p, name: undefined } : p;
    const state = r.state(entity);
    const value = state === undefined ? "–" : state === "home" ? "Home" : state === "not_home" ? "Away" : titleCase(state);
    return {
      entity,
      name: name ?? r.attr<string>(entity, "friendly_name") ?? entity.split(".")[1],
      value,
      since: state === undefined ? "" : sinceText(r, entity),
      active: state === "home",
    };
  });
  const rooms = c.rooms.map((room) => {
    const state = r.state(room.entity);
    return {
      entity: room.entity,
      name: room.name,
      value: state === undefined ? "–" : state === "on" ? "Occupied" : "Clear",
      since: state === "on" ? sinceText(r, room.entity) : "",
      active: state === "on",
    };
  });
  return { people, rooms };
}

export class PresenceCard extends BaseCard<PresenceConfig> {
  static override styles = [baseStyles, componentStyles];

  // Keeps the "12 min" counters moving.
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
        items.map((b) => ({ label: b.name, value: b.value, hint: b.since || undefined, active: b.active, tone, onTap: () => this.moreInfo(b.entity) })),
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
