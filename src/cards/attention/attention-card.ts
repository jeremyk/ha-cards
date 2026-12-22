import { css, html, type TemplateResult } from "lit";
import { BaseCard, registerCard } from "../../lib/base-card";
import { baseStyles, componentStyles } from "../../lib/styles";
import { attentionLines, summaryTiles, type AttentionConfig, type AttentionTone, type SummaryView } from "./model";

const TONE: Record<AttentionTone, string> = { alert: "var(--tone-danger)", warning: "var(--tone-warning)", info: "var(--tone-info)" };

/**
 * What needs attention around the house, one line each — leaks, a door left
 * open, a boost running — and a single "All clear" line when nothing does.
 * An optional summary row on top gives the house at a glance (alarm, lights, locks, people).
 */
export class AttentionCard extends BaseCard<AttentionConfig> {
  static override styles = [
    baseStyles,
    componentStyles,
    css`
      ha-card {
        padding-top: 8px;
        padding-bottom: 8px;
      }
      .line {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 6px 0;
        cursor: pointer;
      }
      .line + .line {
        border-top: 1px solid var(--faint-line);
      }
      .dot {
        flex: none;
        width: 9px;
        height: 9px;
        border-radius: 50%;
        background: var(--dot);
      }
      .what {
        flex: 1;
        min-width: 0;
        font-size: 14px;
        font-weight: 500;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .what span {
        font-weight: 400;
        color: var(--secondary-text-color);
      }
      .time {
        flex: none;
        font-size: 12.5px;
        color: var(--secondary-text-color);
      }
      .clear {
        cursor: default;
      }
      .summary {
        display: grid;
        grid-template-columns: repeat(var(--tiles), minmax(0, 1fr));
        gap: 6px;
        padding: 2px 0 8px;
        margin-bottom: 2px;
        border-bottom: 1px solid var(--faint-line);
      }
      .tile {
        min-width: 0;
        padding: 6px 7px 7px;
        border-radius: 12px;
        background: color-mix(in srgb, var(--tone) 14%, transparent);
        cursor: pointer;
      }
      .tile .name {
        display: flex;
        align-items: center;
        gap: 4px;
        font-size: 11.5px;
        color: var(--secondary-text-color);
        white-space: nowrap;
        overflow: hidden;
      }
      .tile ha-icon {
        flex: none;
        --mdc-icon-size: 15px;
        color: var(--tone);
      }
      .tile .text {
        margin-top: 2px;
        font-size: 13px;
        font-weight: 600;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .clear .what {
        font-weight: 400;
        color: var(--secondary-text-color);
      }
      .clear .dot {
        opacity: 0.7;
      }
    `,
  ];

  protected override tickMs = 60_000;

  protected defaultConfig() {
    return { items: [] } as Omit<AttentionConfig, "type">;
  }

  override setConfig(config: Partial<AttentionConfig> & { type: string }): void {
    if (!Array.isArray(config?.items) || config.items.length === 0) throw new Error("Add at least one item under items:");
    for (const item of config.items) {
      if (!item?.name || !(item.entity || item.entities?.length)) throw new Error("Each item needs a name and an entity or entities");
    }
    super.setConfig(config);
  }

  static getStubConfig() {
    return { items: [{ name: "Something on", entity: "binary_sensor.example" }] };
  }

  getGridOptions() {
    return { columns: 12, min_columns: 6 };
  }

  private tile(t: SummaryView): TemplateResult {
    const tone = t.tone === "neutral" ? "var(--secondary-text-color)" : `var(--tone-${t.tone})`;
    return html`<div class="tile" style="--tone: ${tone}" @click=${() => (t.navigate ? this.navigate(t.navigate) : this.moreInfo(t.entity))}>
      <div class="name"><ha-icon .icon=${t.icon}></ha-icon>${t.name}</div>
      <div class="text">${t.text}</div>
    </div>`;
  }

  protected override render(): TemplateResult {
    const r = this.reader();
    const lines = attentionLines(r, this.config!.items);
    const tiles = summaryTiles(r, this.config!.summary ?? []);
    return html`
      <ha-card>
        ${this.titleRow()}
        ${tiles.length ? html`<div class="summary" style="--tiles: ${tiles.length}">${tiles.map((t) => this.tile(t))}</div>` : ""}
        ${lines.length
          ? lines.map(
              (l) => html`<div class="line" @click=${() => this.moreInfo(l.entity)}>
                <span class="dot" style="--dot: ${TONE[l.tone]}"></span>
                <span class="what">${l.name}${l.detail ? html` <span>· ${l.detail}</span>` : ""}</span>
                <span class="time">${l.time}</span>
              </div>`,
            )
          : html`<div class="line clear">
              <span class="dot" style="--dot: var(--tone-success)"></span>
              <span class="what">${this.config!.empty_text ?? "All clear"}</span>
            </div>`}
      </ha-card>
    `;
  }
}

registerCard("attention-card", AttentionCard, {
  name: "Attention card",
  description: "What needs attention around the house, one line each, or All clear",
});
