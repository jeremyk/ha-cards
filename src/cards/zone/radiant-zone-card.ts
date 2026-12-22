import { html, nothing, type TemplateResult } from "lit";
import { BaseCard, registerCard } from "../../lib/base-card";
import { boxRow, header, segmented, stepper, textLines, toggleButton } from "../../lib/components";
import { toggleService } from "../../lib/extras";
import { setting } from "../../lib/format";
import { PendingValues } from "../../lib/pending-values";
import { baseStyles, componentStyles } from "../../lib/styles";
import { ZONE_DEFAULTS, type ZoneConfig } from "./config";
import { stepTarget, zoneView } from "./model";

/**
 * One climate zone (radiant thermostat, mini split, …): room temperature, target stepper,
 * status, optional mode and fan buttons, boxes, toggles and lines.
 * Sections for `hide`: modes, fans, toggles, boxes, lines.
 */
export class ClimateZoneCard extends BaseCard<ZoneConfig> {
  static override styles = [baseStyles, componentStyles];

  private pending = new PendingValues(
    (_climate, temperature) =>
      this.callService("climate", "set_temperature", { entity_id: this.config!.climate, temperature }),
    () => this.requestUpdate(),
  );

  protected defaultConfig() {
    return ZONE_DEFAULTS as Omit<ZoneConfig, "type">;
  }

  override setConfig(config: Partial<ZoneConfig> & { type: string }): void {
    if (!config?.climate) throw new Error("This card needs a climate entity");
    super.setConfig(config);
  }

  static getStubConfig(_hass: unknown, entities: string[]) {
    return { climate: entities.find((e) => e.startsWith("climate.")) ?? "climate.example" };
  }

  override getCardSize() {
    return 3;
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
    const v = zoneView(this.reader(), c);
    const open = (entity: string) => () => this.moreInfo(entity);
    const pending = this.pending.get(c.climate);
    const shown = pending ?? v.target;
    const limits = v.limits;
    const offline = v.mode === "offline";

    const control = limits && shown !== null
      ? stepper({
          label: "target",
          value: `${setting(shown)}°`,
          pending: pending !== undefined,
          onDown: () => this.pending.set(c.climate, stepTarget(shown, -1, limits)),
          onUp: () => this.pending.set(c.climate, stepTarget(shown, 1, limits)),
        })
      : offline
        ? stepper({ label: "target", value: "–", disabled: true, onDown: () => {}, onUp: () => {} })
        : undefined;

    const { toggles, boxes, lines } = v.extras;
    // The Fan row already shows the speed
    const fanRow = v.fans.length > 0 && this.shows("fans");
    const detail = fanRow && v.detail.startsWith("fan ") ? (v.reason ?? "") : v.detail;
    return html`
      <ha-card>
        ${this.titleRow()}
        ${header({
          icon: c.icon!,
          tone: v.tone,
          title: v.room,
          aside: limits || v.target === null ? undefined : `target ${v.targetText}`,
          headline: v.headline,
          detail,
          chip: control,
          onTap: open(c.climate),
        })}
        ${v.modes.length && this.shows("modes")
          ? segmented({
              label: "Mode",
              disabled: offline,
              options: v.modes.map((m) => ({
                label: m.label,
                active: m.active,
                onTap: () => this.callService("climate", "set_hvac_mode", { entity_id: c.climate, hvac_mode: m.value }),
              })),
            })
          : nothing}
        ${fanRow
          ? segmented({
              label: "Fan",
              disabled: offline,
              options: v.fans.map((f) => ({
                label: f.label,
                active: f.active,
                onTap: () => this.callService("climate", "set_fan_mode", { entity_id: c.climate, fan_mode: f.value }),
              })),
            })
          : nothing}
        ${toggles.length && this.shows("toggles")
          ? html`<div class="button-grid">
              ${toggles.map((t, i, all) =>
                toggleButton({
                  title: t.name,
                  subtitle: t.subtitle,
                  checked: t.checked,
                  wide: all.length % 2 === 1 && i === all.length - 1,
                  disabled: !t.available,
                  onTap: () => {
                    const [domain, service] = toggleService(t.entity);
                    this.callService(domain, service, { entity_id: t.entity });
                  },
                }),
              )}
            </div>`
          : nothing}
        ${boxes.length && this.shows("boxes")
          ? boxRow(boxes.map((b) => ({ label: b.label, value: b.value, active: b.active, onTap: open(b.entity) })))
          : nothing}
        ${lines.length && this.shows("lines")
          ? html`<div class="info">${textLines(lines.map((l) => ({ ...l, onTap: open(l.entity) })))}</div>`
          : nothing}
      </ha-card>
    `;
  }
}

const META = { name: "Climate zone card", description: "One climate zone: room temperature, target, status and extras" };
registerCard("climate-zone-card", ClimateZoneCard, META);
// The original name, kept for existing dashboards.
registerCard("radiant-zone-card", class extends ClimateZoneCard {}, { ...META, name: "Radiant zone card" });
