import { html, type TemplateResult } from "lit";
import { BaseCard, registerCard } from "../../lib/base-card";
import { listRow, pillButton, rowSwitch } from "../../lib/components";
import { toggleService } from "../../lib/extras";
import { baseStyles, componentStyles } from "../../lib/styles";
import { HOT_WATER_DEFAULTS } from "../hot-water/config";
import type { HouseConfig, HouseRowConfig } from "./config";
import { houseRows, type HouseRowView, type RowControl } from "./model";

/** How long a first tap on a confirm button waits for the second. */
const CONFIRM_MS = 4000;

/**
 * Things around the house, one row each: status and how long, and a switch or
 * button on the right. Row types: switch (default), cover, hot-water.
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

  /** The button waiting for its confirming tap, by entity. */
  private armed: string | null = null;
  private armTimer?: ReturnType<typeof setTimeout>;

  protected defaultConfig() {
    return { rows: [] } as Omit<HouseConfig, "type">;
  }

  override setConfig(config: Partial<HouseConfig> & { type: string }): void {
    if (!Array.isArray(config?.rows) || config.rows.length === 0) throw new Error("Add at least one row under rows:");
    const rows = config.rows.map((row: HouseRowConfig) => {
      if (row?.type === "hot-water") return { ...HOT_WATER_DEFAULTS, ...row };
      if (!row?.name || !row?.entity) throw new Error("Each row needs a name and an entity (or type: hot-water)");
      return row;
    });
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
    clearTimeout(this.armTimer);
    this.armed = null;
  }

  protected override render(): TemplateResult {
    const views = houseRows(this.reader(), this.config!.rows);
    return html`
      <ha-card>
        ${this.titleRow()} ${views.map((v) => this.row(v))}
      </ha-card>
    `;
  }

  private row(v: HouseRowView): TemplateResult {
    return listRow({ icon: v.icon, tone: v.tone, name: v.name, detail: v.detail, onTap: () => this.moreInfo(v.entity), trailing: this.control(v) });
  }

  private control(v: HouseRowView): TemplateResult | null {
    const c = v.control;
    if (!c) return null;
    if (c.kind === "switch") {
      return rowSwitch({ checked: c.on, label: v.name, onTap: () => this.callService(...toggleService(c.entity), { entity_id: c.entity }) });
    }
    const armed = this.armed === c.entity;
    return pillButton({ label: armed ? `${c.label}?` : c.label, armed, onTap: () => this.press(c) });
  }

  private press(c: Extract<RowControl, { kind: "button" }>): void {
    clearTimeout(this.armTimer);
    if (c.confirm && this.armed !== c.entity) {
      this.armed = c.entity;
      this.armTimer = setTimeout(() => {
        this.armed = null;
        this.requestUpdate();
      }, CONFIRM_MS);
    } else {
      this.armed = null;
      this.callService(c.domain, c.service, { entity_id: c.entity });
    }
    this.requestUpdate();
  }
}

registerCard("house-controls-card", HouseControlsCard, {
  name: "House controls card",
  description: "Things around the house, one row each: status, how long, and a switch or button",
});
