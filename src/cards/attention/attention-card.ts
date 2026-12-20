import { css, html, type TemplateResult } from "lit";
import { BaseCard, registerCard } from "../../lib/base-card";
import { baseStyles, componentStyles } from "../../lib/styles";
import { attentionLines, type AttentionConfig, type AttentionTone } from "./model";

const TONE: Record<AttentionTone, string> = { alert: "var(--tone-danger)", warning: "var(--tone-warning)", info: "var(--tone-info)" };

/**
 * What needs attention around the house, one line each — leaks, a door left
 * open, a boost running — and a single "All clear" line when nothing does.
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

  protected override render(): TemplateResult {
    const lines = attentionLines(this.reader(), this.config!.items);
    return html`
      <ha-card>
        ${this.titleRow()}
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
