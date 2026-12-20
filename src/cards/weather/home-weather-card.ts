import { css, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { BaseCard, registerCard } from "../../lib/base-card";
import { baseStyles, componentStyles } from "../../lib/styles";
import { chartGeometry, deg, smoothPath, weatherView, type ChartColumn, type Forecast, type WeatherConfig } from "./model";

type Panel = "days" | "hours" | "radar";
const PANELS: Array<{ key: Panel; icon: string; label: string }> = [
  { key: "days", icon: "mdi:calendar-week", label: "Days" },
  { key: "hours", icon: "mdi:clock-outline", label: "Hours" },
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
        justify-content: space-between;
        gap: 8px;
      }
      .lead {
        flex: none;
        display: flex;
        align-items: center;
        gap: 6px;
        cursor: pointer;
      }
      .w-icon {
        display: flex;
        flex-direction: column;
        align-items: center;
        font-size: 11px;
        line-height: 1.1;
        color: var(--secondary-text-color);
        --mdc-icon-size: 44px;
      }
      .w-icon ha-icon {
        color: var(--primary-text-color);
      }
      .now {
        font-size: 40px;
        font-weight: 300;
        line-height: 1;
      }
      /* Your own reading: a tinted chip so it reads as the house's own, next to the forecast */
      .local {
        flex: none;
        display: flex;
        flex-direction: column;
        align-items: center;
        padding: 5px 10px 4px;
        border-radius: 12px;
        color: color-mix(in srgb, var(--tone-info) 55%, var(--primary-text-color));
        background: color-mix(in srgb, var(--tone-info) 12%, transparent);
        cursor: pointer;
      }
      .local .v {
        display: flex;
        align-items: center;
        gap: 2px;
        font-size: 19px;
        line-height: 1.1;
        --mdc-icon-size: 16px;
      }
      .local .l {
        font-size: 10px;
        opacity: 0.85;
      }
      .cond {
        flex: 0 1 auto;
        min-width: 0;
        text-align: right;
        font-size: 12px;
        line-height: 1.45;
        color: var(--secondary-text-color);
      }
      .cond span {
        display: flex;
        justify-content: flex-end;
        align-items: center;
        gap: 2px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        --mdc-icon-size: 13px;
      }
      .tabs {
        display: flex;
        margin-top: 10px;
        border-bottom: 1px solid var(--faint-line);
      }
      .tabs button {
        all: unset;
        flex: 1;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        padding: 7px 0 6px;
        font-size: 13px;
        color: var(--secondary-text-color);
        border-bottom: 2px solid transparent;
        margin-bottom: -1px;
        cursor: pointer;
        --mdc-icon-size: 16px;
      }
      .tabs button[aria-selected="true"] {
        color: var(--tone-info);
        border-bottom-color: var(--tone-info);
      }
      .tabs button:focus-visible {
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
      .fc {
        margin-top: 6px;
      }
      .fc-head,
      .fc-rain {
        display: grid;
        grid-template-columns: repeat(var(--n), 1fr);
        text-align: center;
      }
      .fc-head > div {
        font-size: 12px;
        color: var(--secondary-text-color);
        --mdc-icon-size: 22px;
      }
      .fc-head .ic {
        display: flex;
        justify-content: center;
        margin: 2px 0 0;
        color: var(--primary-text-color);
      }
      .fc-plot {
        position: relative;
        height: 92px;
        border-bottom: 1px solid var(--faint-line);
      }
      /* Rain rises from the axis behind the temperature lines */
      .fc-plot .bar {
        position: absolute;
        bottom: 0;
        width: calc(100% / var(--n) * 0.5);
        transform: translateX(-50%);
        border-radius: 3px 3px 0 0;
        background: color-mix(in srgb, var(--tone-info) 28%, transparent);
      }
      .fc-plot svg {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        overflow: visible;
      }
      .fc-plot path {
        fill: none;
        stroke-width: 2;
        vector-effect: non-scaling-stroke;
        stroke-linecap: round;
      }
      .fc-plot path.hi {
        stroke: var(--tone-warning);
      }
      .fc-plot path.lo {
        stroke: var(--tone-info);
      }
      .pt {
        position: absolute;
        transform: translate(-50%, -125%);
        font-size: 12.5px;
        font-weight: 500;
        white-space: nowrap;
      }
      .pt.lo {
        transform: translate(-50%, 25%);
        font-weight: 400;
        color: var(--secondary-text-color);
      }
      .fc-rain > div {
        min-height: 14px;
        padding-top: 2px;
        font-size: 10.5px;
        color: var(--tone-info);
      }
      .fc-rain > div.dry {
        color: var(--secondary-text-color);
        opacity: 0.55;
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
          <div class="lead" @click=${() => this.moreInfo(c.entity)}>
            <div class="w-icon"><ha-icon .icon=${v.icon}></ha-icon>${v.condition}</div>
            <div class="now">${v.temp}</div>
          </div>
          ${v.local
            ? html`<div class="local" @click=${() => this.moreInfo(c.local!.entity)}>
                <div class="v"><ha-icon .icon=${"mdi:home-thermometer-outline"}></ha-icon>${v.local.value}</div>
                <div class="l">${v.local.label}</div>
              </div>`
            : nothing}
          <div class="cond">
            ${v.humidity ? html`<span>${v.humidity}</span>` : nothing}${v.wind ? html`<span>${v.wind}</span>` : nothing}
            ${v.sun ? html`<span><ha-icon .icon=${"mdi:weather-sunset-up"}></ha-icon>${v.sun}</span>` : nothing}
          </div>
        </div>
        ${v.outlook ? html`<div class="outlook" style="--tone: var(--tone-${v.outlook.tone})">${v.outlook.text}</div>` : nothing}
        <div class="tabs" role="tablist">
          ${PANELS.map(
            (p) => html`<button role="tab" aria-selected=${this.panel === p.key ? "true" : "false"} @click=${() => this.show(p.key)}>
              <ha-icon .icon=${p.icon}></ha-icon>${p.label}
            </button>`,
          )}
        </div>
        ${this.panel === "radar" ? this.radar() : this.chart(this.panel === "days" ? v.days : v.hours, v.unit)}
      </ha-card>
    `;
  }

  /** Columns of label and icon, temperature lines with values, rain bars underneath. */
  private chart(cols: ChartColumn[], unit: string): TemplateResult {
    if (!cols.length) return html`<div class="cap"><span>Forecast loading…</span></div>`;
    const g = chartGeometry(cols, unit);
    const n = cols.length;
    const label = (p: [number, number] | null, t: number | null, cls: string) =>
      p ? html`<span class="pt ${cls}" style="left: ${p[0] / n}%; top: ${p[1]}%">${deg(t)}</span>` : nothing;
    return html`
      <div class="fc" style="--n: ${n}">
        <div class="fc-head">${cols.map((c) => html`<div>${c.label}<div class="ic"><ha-icon .icon=${c.icon}></ha-icon></div></div>`)}</div>
        <div class="fc-plot">
          ${cols.map((_, i) =>
            g.bars[i] > 0
              ? html`<i class="bar" style="left: ${((i + 0.5) / n) * 100}%; height: ${Math.max(3, g.bars[i] * 70)}%"></i>`
              : nothing,
          )}
          <svg viewBox="0 0 ${n * 100} 100" preserveAspectRatio="none" aria-hidden="true">
            <path class="hi" d=${smoothPath(g.high)}></path>
            <path class="lo" d=${smoothPath(g.low)}></path>
          </svg>
          ${cols.map((c, i) => label(g.high[i], c.high, "hi"))} ${cols.map((c, i) => label(g.low[i], c.low, "lo"))}
        </div>
        <div class="fc-rain">${cols.map((c) => html`<div class=${c.dry ? "dry" : ""}>${c.rainText}</div>`)}</div>
      </div>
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
