import { css, html, nothing, type TemplateResult } from "lit";
import { BaseCard, registerCard } from "../../lib/base-card";
import { stepper } from "../../lib/components";
import { degrees, setting } from "../../lib/format";
import type { CardConfig, StateReader } from "../../lib/hass";
import { PendingValues } from "../../lib/pending-values";
import { baseStyles, componentStyles } from "../../lib/styles";
import type { ZoneConfig } from "../zone/config";
import { stepTarget, zoneView, type ZoneView } from "../zone/model";

export interface ZoneRowConfig extends Omit<ZoneConfig, "type" | "boxes" | "toggles" | "lines" | "hide"> {
  name: string;
}

/**
 * Several climate zones in one card, one row each: name and status, room
 * temperature, target −/+. Sections for `hide`: outdoor.
 *
 * ```yaml
 * type: custom:climate-zones-card
 * outdoor: weather.forecast_home
 * zones:
 *   - name: First floor
 *     climate: climate.first_floor
 *     room: sensor.first_floor_room_average
 *     heating: binary_sensor.first_floor_pump_on
 * ```
 */
export interface ZonesConfig extends CardConfig {
  zones: ZoneRowConfig[];
  /** Outdoor temperature: a sensor, or a weather entity (its temperature attribute). */
  outdoor?: string;
}

/** Outdoor reading for the top line; weather entities keep it in an attribute. */
export function outdoorTemp(r: StateReader, entity: string | undefined): string | null {
  if (!entity) return null;
  const value = entity.startsWith("weather.") ? r.numAttr(entity, "temperature") : r.num(entity);
  return value === null ? null : degrees(value);
}

export class ClimateZonesCard extends BaseCard<ZonesConfig> {
  static override styles = [
    baseStyles,
    componentStyles,
    css`
      .outdoor {
        font-size: 13px;
        color: var(--secondary-text-color);
        margin-bottom: 4px;
      }
      .zone {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 8px 0;
      }
      .zone + .zone {
        border-top: 1px solid var(--faint-line);
      }
      .dot-badge {
        width: 34px;
        height: 34px;
        border-radius: 50%;
        flex: none;
        display: flex;
        align-items: center;
        justify-content: center;
        color: var(--tone);
        background: color-mix(in srgb, var(--tone) 18%, transparent);
        --mdc-icon-size: 20px;
      }
      .zone-text {
        flex: 1;
        min-width: 0;
        cursor: pointer;
      }
      .zone-name {
        font-size: 15px;
        font-weight: 500;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .zone-status {
        font-size: 12.5px;
        color: var(--secondary-text-color);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .zone-temp {
        font-size: 20px;
        font-weight: 500;
        min-width: 40px;
        text-align: right;
        cursor: pointer;
      }
      /* Fixed width so temperatures line up whether or not a row has a stepper */
      .zone-control {
        width: 104px;
        flex: none;
        display: flex;
        justify-content: flex-end;
      }
      .zone-control .step {
        width: 28px;
        height: 28px;
        font-size: 16px;
      }
      .zone-control .step-value {
        min-width: 36px;
        font-size: 14px;
      }
    `,
  ];

  private pending = new PendingValues(
    (climate, temperature) => this.callService("climate", "set_temperature", { entity_id: climate, temperature }),
    () => this.requestUpdate(),
  );

  protected defaultConfig() {
    return { zones: [] } as Omit<ZonesConfig, "type">;
  }

  override setConfig(config: Partial<ZonesConfig> & { type: string }): void {
    if (!Array.isArray(config?.zones) || config.zones.length === 0) throw new Error("Add at least one zone under zones:");
    const missing = config.zones.find((z) => !z?.climate || !z?.name);
    if (missing) throw new Error("Each zone needs a name and a climate entity");
    super.setConfig(config);
  }

  static getStubConfig(_hass: unknown, entities: string[]) {
    const climate = entities.find((e) => e.startsWith("climate.")) ?? "climate.example";
    return { zones: [{ name: "Zone", climate }] };
  }

  override getCardSize() {
    return 1 + (this.config?.zones.length ?? 1);
  }

  getGridOptions() {
    return { columns: 12, min_columns: 6 };
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.pending.clear();
  }

  protected override render(): TemplateResult {
    const c = this.config!;
    const r = this.reader();
    const outdoor = this.shows("outdoor") ? outdoorTemp(r, c.outdoor) : null;
    const outdoorText = outdoor ? html`<span class="tap" @click=${() => this.moreInfo(c.outdoor)}>Outside ${outdoor}</span>` : null;
    return html`
      <ha-card>
        ${this.titleRow(outdoorText)}
        ${outdoorText && !c.title ? html`<div class="outdoor">${outdoorText}</div>` : nothing}
        ${c.zones.map((z) => this.row(z, zoneView(r, z)))}
      </ha-card>
    `;
  }

  private row(z: ZoneRowConfig, v: ZoneView): TemplateResult {
    const open = () => this.moreInfo(z.climate);
    const pending = this.pending.get(z.climate);
    const shown = pending ?? v.target;
    const limits = v.limits;
    return html`
      <div class="zone" style="--tone: var(--tone-${v.tone})">
        <div class="dot-badge tap" @click=${open}><ha-icon .icon=${z.icon ?? "mdi:thermostat"}></ha-icon></div>
        <div class="zone-text" @click=${open}>
          <div class="zone-name">${z.name}</div>
          <div class="zone-status">${v.headline}${v.demandPct !== null ? ` · ${v.demandPct}%` : v.detail ? ` · ${v.detail}` : nothing}</div>
        </div>
        <div class="zone-temp" @click=${() => this.moreInfo(z.room ?? z.climate)}>${v.room}</div>
        <div class="zone-control">
          ${limits && shown !== null
            ? stepper({
                value: `${setting(shown)}°`,
                pending: pending !== undefined,
                onDown: () => this.pending.set(z.climate, stepTarget(shown, -1, limits)),
                onUp: () => this.pending.set(z.climate, stepTarget(shown, 1, limits)),
              })
            : nothing}
        </div>
      </div>
    `;
  }
}

registerCard("climate-zones-card", ClimateZonesCard, {
  name: "Climate zones card",
  description: "Several thermostats or mini splits in one card: status, room temperature and target",
});
