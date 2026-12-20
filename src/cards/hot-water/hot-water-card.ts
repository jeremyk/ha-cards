import { html, nothing, type TemplateResult } from "lit";
import { BaseCard, registerCard } from "../../lib/base-card";
import { boxRow, header, toggleButton } from "../../lib/components";
import { baseStyles, componentStyles } from "../../lib/styles";
import { HOT_WATER_DEFAULTS, type HotWaterConfig } from "./config";
import { hotWaterView } from "./model";

/**
 * Hot water recirculation: what the pump is doing and why, the on/off and schedule
 * switches, readings and setpoints. Sections for `hide`: toggle, schedule, readings, setpoints.
 */
export class HotWaterCard extends BaseCard<HotWaterConfig> {
  static override styles = [baseStyles, componentStyles];

  protected defaultConfig() {
    return HOT_WATER_DEFAULTS;
  }

  static getStubConfig() {
    return {};
  }

  override getCardSize() {
    return ["toggle", "readings", "setpoints"].filter((s) => this.shows(s)).length + 1;
  }

  getGridOptions() {
    return { columns: 12, min_columns: 6 };
  }

  protected override render(): TemplateResult {
    const c = this.config!;
    const r = this.reader();
    const v = hotWaterView(r, c);
    const open = (entity: string) => () => this.moreInfo(entity);
    const toggle = (entity: string) => () =>
      this.callService(entity.split(".")[0] === "automation" ? "automation" : "switch", "toggle", { entity_id: entity });

    const switches: TemplateResult[] = [];
    const both = this.shows("toggle") && this.shows("schedule");
    if (this.shows("toggle")) {
      switches.push(toggleButton({ title: "Recirculation", subtitle: "Hot water ready at the taps", checked: v.enabled, wide: !both, disabled: v.state === "offline", onTap: toggle(c.enable) }));
    }
    if (this.shows("schedule")) {
      switches.push(toggleButton({ title: "Schedule", subtitle: c.schedule_text, checked: v.scheduleOn, wide: !both, disabled: r.state(c.schedule) === undefined, onTap: toggle(c.schedule) }));
    }

    return html`
      <ha-card>
        ${this.titleRow()}
        ${header({
          icon: v.state === "recirculating" ? "mdi:water-sync" : "mdi:water-boiler",
          tone: v.tone,
          title: v.returnTemp,
          aside: `return · outlet ${v.outletTemp}`,
          headline: v.headline,
          detail: v.detail,
          onTap: open(c.pump),
        })}
        ${switches.length ? html`<div class="button-grid">${switches}</div>` : nothing}
        ${this.shows("readings")
          ? boxRow(v.readings.map((b) => ({ label: b.label, value: b.value, active: b.active, onTap: open(b.entity) })))
          : nothing}
        ${this.shows("setpoints")
          ? boxRow(
              v.setpoints.map((s) => ({ label: s.label, value: s.value, active: false, onTap: open(s.entity) })),
              { minColumns: 2 },
            )
          : nothing}
      </ha-card>
    `;
  }
}

registerCard("hot-water-card", HotWaterCard, {
  name: "Hot water card",
  description: "Hot water recirculation: pump status and why, switches, readings and setpoints",
});
