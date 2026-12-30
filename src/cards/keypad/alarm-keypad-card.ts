import { css, html, nothing, type TemplateResult } from "lit";
import { BaseCard, registerCard } from "../../lib/base-card";
import { baseStyles, componentStyles } from "../../lib/styles";
import { KEYPAD_DEFAULTS, type KeypadConfig } from "./config";
import { keypadView, pressKey } from "./model";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "clear", "0", "back"];
/** How long to wait for the panel to leave its armed state before calling a code wrong. */
const CHECK_MS = 2500;

/**
 * Alarm keypad for a wall tablet. Off: one big button that turns the alarm on
 * (disabled, with the reason, while a door is open). On: the status, the code
 * as dots, a 3 × 4 keypad and a big Turn off button under it. Home Assistant
 * checks the code; if the alarm is still in the same state a moment later the card says "Wrong code".
 */
export class AlarmKeypadCard extends BaseCard<KeypadConfig> {
  static override properties = {
    ...BaseCard.properties,
    code: { state: true },
    message: { state: true },
  };

  /** Countdowns tick every second. */
  protected override tickMs = 1000;

  declare private code: string;
  declare private message: string;
  private checkTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    super();
    this.code = "";
    this.message = "";
  }

  static override styles = [
    baseStyles,
    componentStyles,
    css`
      .lead {
        display: flex;
        align-items: center;
        gap: 12px;
      }
      .lead > ha-icon {
        flex: none;
        color: var(--tone);
        --mdc-icon-size: 44px;
      }
      .lead > .grow {
        flex: 1;
        min-width: 0;
      }
      .count {
        flex: none;
        font-size: 44px;
        font-weight: 300;
        line-height: 1;
        color: var(--tone);
        font-variant-numeric: tabular-nums;
      }
      .label {
        font-size: 32px;
        font-weight: 300;
        line-height: 1.1;
      }
      .alerting .label {
        color: var(--tone);
        font-weight: 400;
      }
      .detail {
        margin-top: 2px;
        font-size: 14px;
        color: var(--secondary-text-color);
      }
      .big {
        all: unset;
        box-sizing: border-box;
        cursor: pointer;
        width: 100%;
        min-height: 68px;
        margin-top: 16px;
        border-radius: 16px;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 10px;
        font-size: 21px;
        font-weight: 500;
        color: var(--text-primary-color, #fff);
        background: var(--tone);
        --mdc-icon-size: 28px;
      }
      .big:focus-visible {
        outline: 3px solid var(--primary-color);
        outline-offset: 2px;
      }
      .big[disabled] {
        cursor: default;
        opacity: 0.4;
      }
      .reason,
      .message {
        margin-top: 10px;
        text-align: center;
        font-size: 14px;
        color: var(--secondary-text-color);
      }
      .message.wrong {
        color: var(--tone-danger);
        font-weight: 500;
      }
      .dots {
        display: flex;
        justify-content: center;
        gap: 12px;
        height: 18px;
        margin: 18px 0 14px;
      }
      .dot {
        width: 14px;
        height: 14px;
        border-radius: 50%;
        border: 2px solid var(--secondary-text-color);
        box-sizing: border-box;
      }
      .dot.filled {
        background: var(--primary-text-color);
        border-color: var(--primary-text-color);
      }
      .keys {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 10px;
      }
      .key {
        all: unset;
        box-sizing: border-box;
        cursor: pointer;
        height: 64px;
        border-radius: 14px;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 28px;
        font-variant-numeric: tabular-nums;
        background: color-mix(in srgb, var(--primary-text-color) 7%, transparent);
        --mdc-icon-size: 26px;
        user-select: none;
      }
      .key:active {
        background: color-mix(in srgb, var(--primary-text-color) 16%, transparent);
      }
      .key:focus-visible {
        outline: 2px solid var(--primary-color);
      }
      .key.small {
        font-size: 16px;
        color: var(--secondary-text-color);
      }
    `,
  ];

  protected defaultConfig(): Omit<KeypadConfig, "type"> {
    return KEYPAD_DEFAULTS;
  }

  override getCardSize(): number {
    return 8;
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearTimeout(this.checkTimer);
  }

  private press(key: string): void {
    this.code = pressKey(this.code, key, this.config!.max_digits);
    this.message = "";
  }

  private disarm(): void {
    const c = this.config!;
    if (this.code.length < c.min_digits) return;
    // A right code may leave the panel disarmed or, when Home Assistant decides so (e.g. everyone
    // away), armed_home: so the code was wrong only if the panel is still in the state it was in.
    const before = this.reader().state(c.entity);
    this.callService("alarm_control_panel", "alarm_disarm", { entity_id: c.entity, code: this.code });
    this.code = "";
    this.message = "Checking…";
    clearTimeout(this.checkTimer);
    this.checkTimer = setTimeout(() => {
      const state = this.reader().state(c.entity);
      this.message = state === before && state !== "disarmed" ? "Wrong code" : "";
    }, CHECK_MS);
  }

  private arm(): void {
    const c = this.config!;
    this.callService("alarm_control_panel", c.arm_service, { entity_id: c.entity });
  }

  private key(k: string): TemplateResult {
    if (k === "clear") return html`<button class="key small" aria-label="Clear" @click=${() => this.press("clear")}>Clear</button>`;
    if (k === "back")
      return html`<button class="key small" aria-label="Delete" @click=${() => this.press("back")}><ha-icon icon="mdi:backspace-outline"></ha-icon></button>`;
    return html`<button class="key" @click=${() => this.press(k)}>${k}</button>`;
  }

  protected override render(): TemplateResult {
    const c = this.config!;
    const v = keypadView(this.reader(), c);
    // A finished check: once the alarm is off, forget any message
    if (v.mode !== "disarm" && this.message) queueMicrotask(() => (this.message = ""));
    if (v.mode !== "disarm" && this.code) queueMicrotask(() => (this.code = ""));
    const toneVar = v.tone === "neutral" ? "var(--secondary-text-color)" : `var(--tone-${v.tone})`;
    const dots = Math.max(c.min_digits, this.code.length);
    return html`
      <ha-card style="--tone: ${toneVar}">
        ${this.titleRow()}
        <div class="lead ${v.tone === "danger" || v.tone === "warning" ? "alerting" : ""}">
          <ha-icon .icon=${v.icon}></ha-icon>
          <div class="grow">
            <div class="label">${v.label}</div>
            ${v.detail ? html`<div class="detail">${v.detail}</div>` : nothing}
          </div>
          ${v.countdown ? html`<div class="count" aria-label="${v.countdown} left">${v.countdown}</div>` : nothing}
        </div>
        ${v.mode === "arm"
          ? html`<button class="big arm" style="--tone: var(--tone-success)" ?disabled=${!v.canArm} @click=${() => this.arm()}>
                <ha-icon icon="mdi:shield-lock"></ha-icon>${c.arm_text}
              </button>
              ${v.blocked ? html`<div class="reason">${v.blocked}</div>` : nothing}`
          : nothing}
        ${v.mode === "disarm"
          ? html`<div class="dots" aria-label="${this.code.length} digits entered">
                ${Array.from({ length: dots }, (_, i) => html`<span class="dot ${i < this.code.length ? "filled" : ""}"></span>`)}
              </div>
              <div class="keys">${KEYS.map((k) => this.key(k))}</div>
              <button class="big disarm" style="--tone: var(--tone-danger)" ?disabled=${this.code.length < c.min_digits} @click=${() => this.disarm()}>
                <ha-icon icon="mdi:shield-off-outline"></ha-icon>Turn off
              </button>
              ${this.message ? html`<div class="message ${this.message === "Wrong code" ? "wrong" : ""}">${this.message}</div>` : nothing}`
          : nothing}
      </ha-card>
    `;
  }
}

registerCard("alarm-keypad-card", AlarmKeypadCard, {
  name: "Alarm keypad",
  description: "Big turn-on button while off; keypad and big Turn off button while on (for a wall tablet)",
});
