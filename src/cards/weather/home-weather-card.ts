import { css, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { BaseCard, registerCard } from "../../lib/base-card";
import { baseStyles, componentStyles } from "../../lib/styles";
import { weatherView, type Forecast, type WeatherConfig, type WeatherView } from "./model";

type Panel = "days" | "rain" | "radar";
const PANELS: Array<{ key: Panel; icon: string; label: string }> = [
  { key: "days", icon: "mdi:calendar-week", label: "Days" },
  { key: "rain", icon: "mdi:umbrella", label: "Rain, next hours" },
  { key: "radar", icon: "mdi:radar", label: "Radar" },
];

/**
 * Condensed weather: now, your own reading beside it, a one-line outlook (rain,
 * snow mix, wind), alerts, and a Days / Rain / Radar toggle for the panel below.
 */
export class HomeWeatherCard extends BaseCard<WeatherConfig> {
  static override styles = [
    baseStyles,
    componentStyles,
    css`
      .alert {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 13px;
        font-weight: 500;
        padding: 6px 10px;
        margin-bottom: 8px;
        border-radius: 8px;
        color: var(--tone-danger);
        background: color-mix(in srgb, var(--tone-danger) 14%, transparent);
        cursor: pointer;
        --mdc-icon-size: 16px;
      }
      .top {
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .w-icon {
        flex: none;
        display: flex;
        align-self: flex-start;
        margin-top: 2px;
        color: var(--secondary-text-color);
        --mdc-icon-size: 28px;
      }
      .now {
        flex: none;
      }
      .now .t {
        cursor: pointer;
      }
      .now .t {
        font-size: 28px;
        font-weight: 300;
        line-height: 1.05;
      }
      .sun {
        display: flex;
        align-items: center;
        gap: 2px;
        font-size: 10.5px;
        color: var(--secondary-text-color);
        white-space: nowrap;
        margin-top: 3px;
        --mdc-icon-size: 12px;
      }
      .now .line {
        display: flex;
        align-items: flex-start;
        gap: 5px;
      }
      /* Your own reading, small and tinted so it reads as a pair with the forecast */
      .local {
        text-align: center;
        margin-top: 3px;
        color: color-mix(in srgb, var(--tone-info) 45%, var(--primary-text-color));
        cursor: pointer;
      }
      .local .v {
        font-size: 14px;
        line-height: 1.1;
      }
      .local .l {
        font-size: 9.5px;
        opacity: 0.85;
      }
      .cond {
        flex: 1;
        min-width: 0;
        font-size: 12px;
        color: var(--secondary-text-color);
        line-height: 1.35;
      }
      .cond b {
        display: block;
        font-size: 14px;
        font-weight: 500;
        color: var(--primary-text-color);
      }
      .cond span,
      .cond b {
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .cond span {
        display: block;
      }
      .seg {
        flex: none;
        align-self: flex-start;
        display: flex;
        border: 1px solid var(--divider-color);
        border-radius: 16px;
        overflow: hidden;
      }
      .seg button {
        all: unset;
        width: 27px;
        height: 28px;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        color: var(--secondary-text-color);
        --mdc-icon-size: 16px;
      }
      .seg button + button {
        border-left: 1px solid var(--divider-color);
      }
      .seg button[aria-pressed="true"] {
        color: var(--tone-info);
        background: color-mix(in srgb, var(--tone-info) 16%, transparent);
      }
      .seg button:focus-visible {
        outline: 2px solid var(--primary-color);
        outline-offset: -2px;
      }
      .outlook {
        font-size: 13px;
        margin: 10px 0 4px;
        padding: 6px 10px;
        border-radius: 8px;
        color: var(--tone);
        background: color-mix(in srgb, var(--tone) 13%, transparent);
      }
      .days {
        display: grid;
        grid-template-columns: repeat(var(--days), 1fr);
        text-align: center;
        margin-top: 6px;
      }
      .days > div {
        font-size: 12px;
        color: var(--secondary-text-color);
        padding: 4px 0;
        --mdc-icon-size: 22px;
      }
      .days .ic {
        display: flex;
        justify-content: center;
        margin: 3px 0;
        color: var(--primary-text-color);
      }
      .days b {
        display: block;
        font-size: 13px;
        font-weight: 500;
        color: var(--primary-text-color);
      }
      .days .p {
        min-height: 14px;
        font-size: 11px;
        color: var(--tone-info);
      }
      .hours {
        display: grid;
        grid-template-columns: repeat(var(--hours), 1fr);
        gap: 4px;
        margin-top: 10px;
        text-align: center;
      }
      .hours .bar {
        height: 64px;
        display: flex;
        flex-direction: column;
        justify-content: flex-end;
        align-items: center;
        font-size: 10.5px;
        color: var(--secondary-text-color);
      }
      .hours .bar i {
        display: block;
        width: 70%;
        margin-top: 2px;
        border-radius: 3px 3px 0 0;
        background: var(--tone-info);
      }
      .hours .lbl {
        font-size: 11px;
        color: var(--secondary-text-color);
        border-top: 1px solid var(--faint-line);
        padding-top: 3px;
      }
      .hours .lbl b {
        display: block;
        font-weight: 400;
        font-size: 12px;
        color: var(--primary-text-color);
      }
      .cap {
        display: flex;
        justify-content: space-between;
        font-size: 11px;
        color: var(--secondary-text-color);
        margin-top: 4px;
      }
      .radar {
        display: block;
        width: 100%;
        margin-top: 10px;
        border-radius: 8px;
        background: var(--subtle-bg);
        aspect-ratio: 600 / 550;
        object-fit: cover;
        cursor: pointer;
        /* No alt text over the placeholder while it loads or if it can't */
        color: transparent;
      }
    `,
  ];

  /** Durations and the radar image refresh on this clock. */
  protected override tickMs = 5 * 60_000;

  private panel: Panel = "days";
  private hourly: Forecast[] = [];
  private daily: Forecast[] = [];
  private unsubs: Array<Promise<() => Promise<void>>> = [];
  private subscribedTo: string | null = null;

  protected defaultConfig() {
    return { radar_station: "KATX", hours: 8, days: 6, wind_warn: 20 } as Omit<WeatherConfig, "type">;
  }

  override setConfig(config: Partial<WeatherConfig> & { type: string }): void {
    if (!config?.entity?.startsWith("weather.")) throw new Error("Set entity: to a weather entity");
    super.setConfig(config);
  }

  static getStubConfig(_hass: unknown, entities: string[]) {
    return { entity: entities.find((e) => e.startsWith("weather.")) ?? "weather.home" };
  }

  getGridOptions() {
    return { columns: 12, min_columns: 6 };
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.unsubscribe();
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    if (this.isConnected && this.hass?.connection && this.config && this.subscribedTo !== this.config.entity) this.subscribe();
  }

  private subscribe(): void {
    this.unsubscribe();
    const entity = this.config!.entity;
    this.subscribedTo = entity;
    const sub = (forecast_type: "hourly" | "daily", set: (f: Forecast[]) => void) =>
      this.hass!.connection!.subscribeMessage<{ forecast?: Forecast[] | null }>(
        (msg) => {
          set(msg.forecast ?? []);
          this.requestUpdate();
        },
        { type: "weather/subscribe_forecast", forecast_type, entity_id: entity },
      );
    this.unsubs = [sub("hourly", (f) => (this.hourly = f)), sub("daily", (f) => (this.daily = f))];
    // A forecast type the integration doesn't offer rejects; leave that panel empty
    this.unsubs.forEach((p) => p.catch(() => undefined));
  }

  private unsubscribe(): void {
    this.unsubs.forEach((p) => p.then((off) => off()).catch(() => undefined));
    this.unsubs = [];
    this.subscribedTo = null;
  }

  private show(panel: Panel): void {
    this.panel = panel;
    this.requestUpdate();
  }

  protected override render(): TemplateResult {
    const c = this.config!;
    const v = weatherView(this.reader(), c, this.hourly, this.daily);
    return html`
      <ha-card>
        ${this.titleRow()}
        ${v.alerts.map(
          (a) => html`<div class="alert" @click=${() => (a.url ? window.open(a.url, "_blank") : this.moreInfo(c.alerts))}>
            <ha-icon .icon=${"mdi:alert"}></ha-icon>${a.text}
          </div>`,
        )}
        <div class="top">
          <div class="w-icon"><ha-icon .icon=${v.icon}></ha-icon></div>
          <div class="now">
            <div class="line">
              <div class="t" @click=${() => this.moreInfo(c.entity)}>${v.temp}</div>
              ${v.local
                ? html`<div class="local" @click=${() => this.moreInfo(c.local!.entity)}>
                    <div class="v">${v.local.value}</div>
                    <div class="l">${v.local.label}</div>
                  </div>`
                : nothing}
            </div>
            ${v.sun ? html`<div class="sun"><ha-icon .icon=${"mdi:weather-sunset-up"}></ha-icon>${v.sun}</div>` : nothing}
          </div>
          <div class="cond">
            <b>${v.condition}</b>${v.humidity ? html`<span>${v.humidity}</span>` : nothing}${v.wind ? html`<span>${v.wind}</span>` : nothing}
          </div>
          <div class="seg" role="group" aria-label="Show">
            ${PANELS.map(
              (p) => html`<button aria-label=${p.label} aria-pressed=${this.panel === p.key ? "true" : "false"} @click=${() => this.show(p.key)}>
                <ha-icon .icon=${p.icon}></ha-icon>
              </button>`,
            )}
          </div>
        </div>
        ${v.outlook ? html`<div class="outlook" style="--tone: var(--tone-${v.outlook.tone})">${v.outlook.text}</div>` : nothing}
        ${this.panel === "days" ? this.days(v) : this.panel === "rain" ? this.hours(v) : this.radar()}
      </ha-card>
    `;
  }

  private days(v: WeatherView): TemplateResult {
    return html`<div class="days" style="--days: ${Math.max(1, v.days.length)}">
      ${v.days.map((d) => html`<div>${d.label}<div class="ic"><ha-icon .icon=${d.icon}></ha-icon></div><b>${d.high}</b>${d.low}<div class="p">${d.rain}</div></div>`)}
    </div>`;
  }

  private hours(v: WeatherView): TemplateResult {
    return html`
      <div class="hours" style="--hours: ${Math.max(1, v.hours.length)}">
        ${v.hours.map(
          (h) => html`<div>
            <div class="bar">${h.amountText}<i style="height: ${h.amount > 0 ? Math.max(2, (h.amount / v.hourMax) * 48) : 0}px"></i></div>
            <div class="lbl"><b>${h.temp}</b>${h.label}</div>
          </div>`,
        )}
      </div>
      <div class="cap"><span>Rain per hour${v.unit === "mm" ? ", mm" : ", inches"}</span><span>Forecast</span></div>
    `;
  }

  private radar(): TemplateResult {
    const station = this.config!.radar_station ?? "KATX";
    const url = `https://radar.weather.gov/ridge/standard/${station}_loop.gif`;
    // A new query string every 5 minutes so the loop doesn't go stale in the cache
    const bust = Math.floor(Date.now() / 300_000);
    return html`
      <img class="radar" src="${url}?t=${bust}" alt="Radar loop, ${station}" @click=${() => window.open(url, "_blank")} />
      <div class="cap"><span>NWS radar, ${station}, last hour</span><span>Tap to enlarge</span></div>
    `;
  }
}

registerCard("home-weather-card", HomeWeatherCard, {
  name: "Home weather card",
  description: "Condensed weather with your own reading, a one-line outlook, alerts, and Days / Rain / Radar panels",
});
