import { html, type TemplateResult } from "lit";
import { BaseCard, registerCard } from "../../lib/base-card";
import { RowControls } from "../../lib/row-controls";
import { normalizeRow } from "../../lib/rows";
import { baseStyles, componentStyles } from "../../lib/styles";
import type { HouseConfig } from "./config";
import { houseRows } from "./model";

/**
 * Things around the house, one row each: status and how long, and a switch or
 * button on the right. Row types: switch (default), cover, hot-water, status, climate.
 *
 * ```yaml
 * type: custom:house-controls-card
 * rows:
 *   - type: hot-water
 *   - name: Espresso
 *     entity: switch.espresso_lever
 *     reading: sensor.espresso_power_15_min
 *     reading_label: avg
 *   - name: Garage door
 *     entity: cover.garage_door
 * ```
 */
export class HouseControlsCard extends BaseCard<HouseConfig> {
  static override styles = [baseStyles, componentStyles];

  /** Durations ("Closed · 3h") move on without state changes. */
  protected override tickMs = 60_000;

  private controls = new RowControls({
    callService: (d, sv, data) => this.callService(d, sv, data),
    moreInfo: (e) => this.moreInfo(e),
    requestUpdate: () => this.requestUpdate(),
  });

  protected defaultConfig() {
    return { rows: [] } as Omit<HouseConfig, "type">;
  }

  override setConfig(config: Partial<HouseConfig> & { type: string }): void {
    if (!Array.isArray(config?.rows) || config.rows.length === 0) throw new Error("Add at least one row under rows:");
    const rows = config.rows.map(normalizeRow);
    // Hot water rows carry their defaults so their entities are watched
    super.setConfig({ ...config, rows });
  }

  static getStubConfig(_hass: unknown, entities: string[]) {
    const entity = entities.find((e) => e.startsWith("switch.")) ?? "switch.example";
    return { rows: [{ name: "Switch", entity }] };
  }

  override getCardSize() {
    return 1 + (this.config?.rows.length ?? 1);
  }

  getGridOptions() {
    return { columns: 12, min_columns: 6 };
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.controls.dispose();
  }

  protected override render(): TemplateResult {
    const views = houseRows(this.reader(), this.config!.rows);
    return html`
      <ha-card>
        ${this.titleRow()} ${views.map((v) => this.controls.row(v))}
      </ha-card>
    `;
  }
}

registerCard("house-controls-card", HouseControlsCard, {
  name: "House controls card",
  description: "Things around the house, one row each: status, how long, and a switch or button",
});
