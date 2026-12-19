import { html, nothing, type TemplateResult } from "lit";
import { BaseCard, registerCard } from "../../lib/base-card";
import { boxRow, header, stepper, textLines, toggleButton } from "../../lib/components";
import { toggleService } from "../../lib/extras";
import { setting } from "../../lib/format";
import { baseStyles, componentStyles } from "../../lib/styles";
import { ZONE_DEFAULTS, type ZoneConfig } from "./config";
import { stepTarget, zoneView } from "./model";

/** How long to wait after the last −/+ press before sending the new target. */
const TARGET_SEND_DELAY_MS = 900;

/** A heating zone: room temperature, target stepper, heating status, plus optional boxes, toggles and lines. */
export class RadiantZoneCard extends BaseCard<ZoneConfig> {
  static override styles = [baseStyles, componentStyles];

  static override properties = {
    ...BaseCard.properties,
    pendingTarget: { state: true },
  };

  /** Target shown while presses are being collected, before it's sent. */
  declare private pendingTarget?: number;
  private sendTimer?: ReturnType<typeof setTimeout>;

  protected defaultConfig() {
    return ZONE_DEFAULTS as Omit<ZoneConfig, "type">;
  }

  override setConfig(config: Partial<ZoneConfig> & { type: string }): void {
    if (!config?.climate) throw new Error("radiant-zone-card needs a climate entity");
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
    clearTimeout(this.sendTimer);
  }

  protected override render(): TemplateResult {
    const c = this.config!;
    const v = zoneView(this.reader(), c);
    const open = (entity: string) => () => this.moreInfo(entity);
    const shown = this.pendingTarget ?? v.target;

    const control = v.limits && shown !== null
      ? stepper({
          label: "target",
          value: `${setting(shown)}°`,
          pending: this.pendingTarget !== undefined,
          onDown: () => this.nudge(shown, -1, v.limits!),
          onUp: () => this.nudge(shown, 1, v.limits!),
        })
      : undefined;

    return html`
      <ha-card>
        ${header({
          icon: c.icon!,
          tone: v.tone,
          title: v.room,
          aside: v.limits || v.target === null ? undefined : `target ${v.targetText}`,
          headline: v.headline,
          detail: v.detail,
          chip: control,
          onTap: open(c.climate),
        })}
        ${v.extras.toggles.length
          ? html`<div class="button-grid">
              ${v.extras.toggles.map((t, i, all) =>
                toggleButton({
                  title: t.name,
                  subtitle: t.subtitle,
                  checked: t.checked,
                  wide: all.length % 2 === 1 && i === all.length - 1,
                  onTap: () => {
                    const [domain, service] = toggleService(t.entity);
                    this.callService(domain, service, { entity_id: t.entity });
                  },
                }),
              )}
            </div>`
          : nothing}
        ${v.extras.boxes.length
          ? boxRow(v.extras.boxes.map((b) => ({ label: b.label, value: b.value, active: b.active, onTap: open(b.entity) })))
          : nothing}
        ${v.extras.lines.length
          ? html`<div class="info">${textLines(v.extras.lines.map((l) => ({ ...l, onTap: open(l.entity) })))}</div>`
          : nothing}
      </ha-card>
    `;
  }

  /** Collect quick presses into one change, then send it. */
  private nudge(from: number, steps: number, limits: { min: number; max: number; step: number }): void {
    this.pendingTarget = stepTarget(from, steps, limits);
    clearTimeout(this.sendTimer);
    this.sendTimer = setTimeout(() => {
      const temperature = this.pendingTarget;
      this.pendingTarget = undefined;
      if (temperature !== undefined) {
        this.callService("climate", "set_temperature", { entity_id: this.config!.climate, temperature });
      }
    }, TARGET_SEND_DELAY_MS);
  }
}

registerCard("radiant-zone-card", RadiantZoneCard, {
  name: "Radiant zone card",
  description: "Heating zone: room temperature, target, heating status and extras",
});
