import { css, html, nothing, type TemplateResult } from "lit";
import { BaseCard, registerCard } from "../../lib/base-card";
import { listRow, pillButton } from "../../lib/components";
import { baseStyles, componentStyles } from "../../lib/styles";
import { ALARM_DEFAULTS, type AlarmConfig } from "./config";
import { alarmView, type AlarmModeButton, type EntryRow } from "./model";

/**
 * The house alarm: one big status (like the weather card's temperature), a
 * doors chip, an Off / Partial / Full control, and a row per entry point (open
 * or closed, locked or not, and since when). Modes Home Assistant says can't be
 * turned on right now are disabled, with the reason underneath. An offline lock
 * or mode control stays in place, disabled.
 */
export class AlarmCard extends BaseCard<AlarmConfig> {
  static override styles = [
    baseStyles,
    componentStyles,
    css`
      .top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      /* The status word never shrinks; the doors chip wraps instead */
      .lead {
        flex: none;
        display: flex;
        align-items: center;
        gap: 10px;
        cursor: pointer;
      }
      .lead > ha-icon {
        flex: none;
        color: var(--tone);
        --mdc-icon-size: 44px;
      }
      .now {
        font-size: 34px;
        font-weight: 300;
        line-height: 1.05;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .alerting .now {
        color: var(--tone);
        font-weight: 400;
      }
      .detail {
        margin-top: 6px;
        font-size: 13px;
        color: var(--secondary-text-color);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        font-variant-numeric: tabular-nums;
      }
      .detail.alerting {
        color: var(--primary-text-color);
      }
      /* Tinted chip on the right, like the weather card's own reading */
      .doors {
        flex: 0 1 auto;
        min-width: 0;
        display: flex;
        align-items: center;
        gap: 4px;
        line-height: 1.25;
        padding: 5px 10px;
        border-radius: 12px;
        font-size: 12px;
        color: color-mix(in srgb, var(--chip) 60%, var(--primary-text-color));
        background: color-mix(in srgb, var(--chip) 13%, transparent);
        --mdc-icon-size: 15px;
      }
      .doors ha-icon {
        flex: none;
      }
      .doors.tap {
        cursor: pointer;
      }
      .tabs {
        display: flex;
        margin-top: 12px;
        border-bottom: 1px solid var(--faint-line);
      }
      .tabs button {
        all: unset;
        flex: 1;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        padding: 8px 0 7px;
        font-size: 13.5px;
        color: var(--secondary-text-color);
        border-bottom: 2px solid transparent;
        margin-bottom: -1px;
        cursor: pointer;
        --mdc-icon-size: 17px;
      }
      .tabs button[aria-selected="true"] {
        color: var(--sel);
        border-bottom-color: var(--sel);
        font-weight: 500;
      }
      .tabs button:disabled {
        opacity: 0.35;
        cursor: default;
      }
      .tabs button:focus-visible {
        outline: 2px solid var(--primary-color);
        outline-offset: -2px;
      }
      .note {
        margin-top: 8px;
        font-size: 12px;
        color: var(--secondary-text-color);
      }
      .note + .note {
        margin-top: 2px;
      }
      .last {
        cursor: pointer;
      }
      .entries {
        margin-top: 6px;
      }
      .since {
        flex: none;
        font-size: 13px;
        color: var(--secondary-text-color);
        font-variant-numeric: tabular-nums;
        cursor: pointer;
      }
      .entries .pill {
        margin-left: 4px;
      }
    `,
  ];

  /** Countdowns tick every second. */
  protected override tickMs = 1000;

  protected defaultConfig() {
    return ALARM_DEFAULTS;
  }

  static getStubConfig() {
    return {};
  }

  getGridOptions() {
    return { columns: 12, min_columns: 6 };
  }

  override getCardSize(): number {
    return 3 + (this.config?.entry_points.length ?? 0);
  }

  private select(m: AlarmModeButton): void {
    if (m.disabled || m.selected) return;
    this.callService("input_select", "select_option", { entity_id: this.config!.mode, option: m.option });
  }

  private entry(e: EntryRow): TemplateResult {
    return listRow({
      icon: e.icon,
      tone: e.tone,
      name: e.name,
      detail: e.detail,
      onTap: () => this.moreInfo(e.lock ?? e.door),
      trailing: html`
        ${e.since ? html`<span class="since" @click=${() => this.moreInfo(e.door)}>${e.since}</span>` : nothing}
        ${e.canLock || e.lockOffline
          ? pillButton({ label: "Lock", disabled: e.lockOffline, onTap: () => this.callService("lock", "lock", { entity_id: e.lock }) })
          : nothing}
      `,
    });
  }

  protected override render(): TemplateResult {
    const c = this.config!;
    const v = alarmView(this.reader(), c);
    const alerting = v.status === "triggered" || v.status === "entry_delay";
    return html`
      <ha-card>
        ${this.titleRow()}
        <div class="top ${alerting ? "alerting" : ""}" style="--tone: var(--tone-${v.tone})">
          <div class="lead" @click=${() => this.moreInfo(c.mode)}>
            <ha-icon .icon=${v.icon}></ha-icon>
            <div class="now">${v.label}</div>
          </div>
          ${this.shows("doors")
            ? html`<div
                class="doors ${v.doors.entity ? "tap" : ""}"
                style="--chip: var(--tone-${v.doors.tone})"
                @click=${() => this.moreInfo(v.doors.entity)}
              >
                <ha-icon .icon=${v.doors.icon}></ha-icon>${v.doors.text}
              </div>`
            : nothing}
        </div>
        <div class="detail ${alerting ? "alerting" : ""}">${v.detail}</div>
        ${this.shows("modes")
          ? html`<div class="tabs" role="tablist" aria-label="Alarm mode">
          ${v.modes.map(
            (m) => html`<button
              role="tab"
              aria-selected=${m.selected ? "true" : "false"}
              ?disabled=${m.disabled}
              title=${m.reason || m.label}
              style="--sel: ${m.tone === "neutral" ? "var(--primary-text-color)" : `var(--tone-${m.tone})`}"
              @click=${() => this.select(m)}
            >
              <ha-icon .icon=${m.icon}></ha-icon>${m.label}
            </button>`,
          )}
        </div>`
          : nothing}
        ${v.blocked && this.shows("modes") ? html`<div class="note">${v.blocked}</div>` : nothing}
        ${v.lastEvent && this.shows("last")
          ? html`<div class="note last" @click=${() => this.moreInfo(c.last_event)}>Last alarm: ${v.lastEvent}</div>`
          : nothing}
        ${v.entries.length && this.shows("entries") ? html`<div class="entries">${v.entries.map((e) => this.entry(e))}</div>` : nothing}
      </ha-card>
    `;
  }
}

registerCard("alarm-card", AlarmCard, {
  name: "Alarm card",
  description: "House alarm status with an Off / Partial / Full control",
});
