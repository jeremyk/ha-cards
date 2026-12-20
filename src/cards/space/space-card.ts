import { css, html, nothing, type TemplateResult } from "lit";
import { BaseCard, registerCard } from "../../lib/base-card";
import { stepper } from "../../lib/components";
import { PendingValues } from "../../lib/pending-values";
import { RowControls } from "../../lib/row-controls";
import { normalizeRow } from "../../lib/rows";
import { baseStyles, componentStyles } from "../../lib/styles";
import type { SpaceConfig } from "./config";
import { rollingKey, rollingSpecs, spaceView, type SettingView, type SpaceView } from "./model";

/**
 * A place and what runs in it — the garage, the van, the whole house's power:
 * a few big readings, a one-line verdict, a row per device, power bars,
 * settings, and an energy table. Every section is optional.
 */
export class SpaceCard extends BaseCard<SpaceConfig> {
  static override styles = [
    baseStyles,
    componentStyles,
    css`
      .hero {
        display: flex;
        gap: 10px;
        margin-bottom: 2px;
      }
      .hero > div {
        flex: 1;
        min-width: 0;
        cursor: pointer;
      }
      .hero b {
        display: block;
        font-size: 26px;
        font-weight: 400;
        line-height: 1.15;
        white-space: nowrap;
      }
      .hero span {
        font-size: 12px;
        color: var(--secondary-text-color);
      }
      .verdict {
        font-size: 13px;
        margin: 8px 0 4px;
        padding: 6px 10px;
        border-radius: 8px;
        color: var(--tone);
        background: color-mix(in srgb, var(--tone) 13%, transparent);
      }
      .rows {
        margin-top: 4px;
      }
      .section-label {
        display: flex;
        justify-content: space-between;
        align-items: center;
        font-size: 12px;
        color: var(--secondary-text-color);
        margin: 10px 0 2px;
      }
      button.section-label {
        all: unset;
        box-sizing: border-box;
        width: 100%;
        display: flex;
        justify-content: space-between;
        font-size: 12px;
        color: var(--secondary-text-color);
        margin: 10px 0 2px;
        cursor: pointer;
      }
      .split {
        border-top: 1px solid var(--faint-line);
        margin-top: 4px;
      }
      .bar {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 4px 0;
        font-size: 13.5px;
        cursor: pointer;
      }
      .bar .n {
        width: 42%;
        flex: none;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .bar .t {
        flex: 1;
        height: 8px;
        border-radius: 4px;
        background: var(--subtle-bg);
        overflow: hidden;
      }
      .bar .t i {
        display: block;
        height: 100%;
        border-radius: 4px;
        background: var(--primary-color);
      }
      .bar .w {
        flex: none;
        width: 58px;
        text-align: right;
        color: var(--secondary-text-color);
      }
      .bar.dim .n,
      .bar.dim .w {
        color: var(--secondary-text-color);
      }
      .bar.dim .t i {
        background: var(--disabled-color);
      }
      .setting {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 3px 0;
        font-size: 14px;
      }
      .setting .t {
        flex: 1;
        min-width: 0;
      }
      table {
        width: 100%;
        border-collapse: collapse;
        font-size: 13px;
        margin-top: 8px;
      }
      th {
        font-weight: 400;
        color: var(--secondary-text-color);
        text-align: right;
        padding: 3px 0;
      }
      td {
        text-align: right;
        padding: 4px 0;
        border-top: 1px solid var(--faint-line);
        cursor: pointer;
      }
      th:first-child,
      td:first-child {
        text-align: left;
        cursor: default;
      }
    `,
  ];

  protected override tickMs = 60_000;

  /** Long-term statistics only move hourly; refetch at most this often. */
  private static readonly ROLLING_MS = 10 * 60_000;
  private rolling = new Map<string, number | null>();
  private rollingFetched = 0;

  private settingsOpen: boolean | null = null;
  private barsExpanded = false;

  private controls = new RowControls({
    callService: (d, s, data) => this.callService(d, s, data),
    moreInfo: (e) => this.moreInfo(e),
    requestUpdate: () => this.requestUpdate(),
  });

  private pending = new PendingValues(
    (entity, value) => this.callService(entity.split(".")[0], "set_value", { entity_id: entity, value }),
    () => this.requestUpdate(),
  );

  protected defaultConfig() {
    return {} as Omit<SpaceConfig, "type">;
  }

  override setConfig(config: Partial<SpaceConfig> & { type: string }): void {
    super.setConfig({ ...config, rows: (config?.rows ?? []).map(normalizeRow) });
    this.rolling = new Map();
    this.rollingFetched = 0;
  }

  static getStubConfig(_hass: unknown, entities: string[]) {
    const entity = entities.find((e) => e.startsWith("sensor.")) ?? "sensor.example";
    return { title: "Space", readings: [{ entity, label: "Reading" }] };
  }

  getGridOptions() {
    return { columns: 12, min_columns: 6 };
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.controls.dispose();
    this.pending.clear();
  }

  protected override render(): TemplateResult {
    const c = this.config!;
    this.fetchRolling();
    const v = spaceView(this.reader(), c, { barsExpanded: this.barsExpanded, rolling: this.rolling });
    return html`
      <ha-card>
        ${this.titleRow(v.aside ? html`<span class="tap" @click=${() => this.moreInfo(c.aside!.entity)}>${v.aside}</span>` : null)}
        ${this.shows("readings") && v.readings.length
          ? html`<div class="hero">
              ${v.readings.map((h) => html`<div @click=${() => this.moreInfo(h.entity)}><b>${h.value}</b><span>${h.label}</span></div>`)}
            </div>`
          : nothing}
        ${this.shows("verdict") && v.verdict ? html`<div class="verdict" style="--tone: var(--tone-${v.verdict.tone})">${v.verdict.text}</div>` : nothing}
        ${this.shows("bars") && v.bars ? this.bars(v.bars) : nothing}
        ${this.shows("rows") && v.rows.length ? html`<div class="rows">${v.rows.map((row) => this.controls.row(row))}</div>` : nothing}
        ${this.shows("settings") && v.settings.length ? this.settings(v.settings) : nothing}
        ${this.shows("energy") && v.energy ? this.energy(v.energy) : nothing}
      </ha-card>
    `;
  }

  /** Rolling totals (e.g. the last 30 days) from Home Assistant's long-term statistics. */
  private fetchRolling(): void {
    const specs = rollingSpecs(this.config?.energy);
    const callWS = this.hass?.callWS;
    if (!specs.length || !callWS || Date.now() - this.rollingFetched < SpaceCard.ROLLING_MS) return;
    this.rollingFetched = Date.now();
    const change = async (statistic_id: string, days: number): Promise<number | null> => {
      try {
        const res = await callWS.call(this.hass, {
          type: "recorder/statistic_during_period",
          statistic_id,
          rolling_window: { duration: { days } },
          types: ["change"],
        });
        const value = (res as { change?: number | null } | null)?.change;
        return typeof value === "number" ? value : null;
      } catch {
        return null;
      }
    };
    void Promise.all(
      specs.map(async (spec) => {
        const [total, less] = await Promise.all([change(spec.entity, spec.days), spec.minus ? change(spec.minus, spec.days) : 0]);
        this.rolling.set(rollingKey(spec), total === null || less === null ? null : total - less);
      }),
    ).then(() => this.requestUpdate());
  }

  private bars(b: NonNullable<SpaceView["bars"]>): TemplateResult {
    return html`
      <div class="split"></div>
      <div class="section-label"><span>${b.title}</span></div>
      ${b.items.map(
        (i) => html`
          <div
            class="bar ${i.dim ? "dim" : ""}"
            @click=${() => (i.entity ? this.moreInfo(i.entity) : ((this.barsExpanded = true), this.requestUpdate()))}
          >
            <span class="n">${i.name}</span><span class="t"><i style="width: ${(i.fraction * 100).toFixed(1)}%"></i></span
            ><span class="w">${i.value}</span>
          </div>
        `,
      )}
    `;
  }

  private settings(items: SettingView[]): TemplateResult {
    const open = this.settingsOpen ?? this.config!.settings_open ?? false;
    const toggle = () => {
      this.settingsOpen = !open;
      this.requestUpdate();
    };
    return html`
      <button class="section-label" aria-expanded=${open ? "true" : "false"} @click=${toggle}>
        <span>Settings</span><span>${open ? "▾" : "▸"}</span>
      </button>
      ${open
        ? items.map((s) => {
            const pending = this.pending.get(s.entity);
            const shown = pending ?? s.value;
            const step = (dir: number) => {
              if (shown === null) return;
              const next = Math.min(s.max, Math.max(s.min, Math.round((shown + dir * s.step) / s.step) * s.step));
              this.pending.set(s.entity, Number(next.toFixed(4)));
            };
            const text = pending === undefined ? s.text : s.text.replace(/^-?[\d.]+/, String(pending));
            return html`<div class="setting">
              <span class="t">${s.label}</span>
              ${stepper({ value: text, pending: pending !== undefined, disabled: shown === null, onDown: () => step(-1), onUp: () => step(1) })}
            </div>`;
          })
        : nothing}
    `;
  }

  private energy(e: NonNullable<SpaceView["energy"]>): TemplateResult {
    return html`
      <table>
        <tr>
          <th>${e.title}</th>
          ${e.columns.map((col) => html`<th>${col}</th>`)}
        </tr>
        ${e.rows.map(
          (row) => html`<tr>
            <td>${row.name}</td>
            ${row.cells.map((cell) => html`<td @click=${() => this.moreInfo(cell.entity)}>${cell.text}</td>`)}
          </tr>`,
        )}
      </table>
    `;
  }
}

registerCard("space-card", SpaceCard, {
  name: "Space card",
  description: "A place and what runs in it: big readings, a verdict, device rows, power bars, settings and energy",
});
