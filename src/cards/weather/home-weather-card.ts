import { css, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { keyed } from "lit/directives/keyed.js";
import { BaseCard, registerCard } from "../../lib/base-card";
import { baseStyles, componentStyles } from "../../lib/styles";
import { chartGeometry, deg, radarGeometry, radarTimes, smoothPath, weatherView, type ChartColumn, type Forecast, type WeatherConfig } from "./model";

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
      .notices {
        display: flex;
        flex-direction: column;
        gap: 6px;
        margin: 10px 0 4px;
      }
      .alerts {
        display: flex;
        flex-direction: column;
        gap: 4px;
        padding: 6px 10px;
        border-radius: 8px;
        color: var(--tone-danger);
        background: color-mix(in srgb, var(--tone-danger) 14%, transparent);
      }
      .alert {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 13px;
        font-weight: 500;
        cursor: pointer;
        --mdc-icon-size: 16px;
      }
      .alert ha-icon {
        flex: none;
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
        padding: 6px 10px;
        border-radius: 8px;
        color: var(--tone);
        background: color-mix(in srgb, var(--tone) 13%, transparent);
      }
      .fc,
      .radar,
      .panel-empty {
        margin-top: 8px;
        height: 196px;
        display: flex;
        flex-direction: column;
      }
      .fc-head,
      .fc-rain {
        display: grid;
        grid-template-columns: repeat(var(--n), 1fr);
        text-align: center;
        flex: none;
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
        flex: 1;
        min-height: 0;
        border-bottom: 1px solid var(--faint-line);
      }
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
      .dot {
        position: absolute;
        width: 6px;
        height: 6px;
        border-radius: 50%;
        transform: translate(-50%, -50%);
        background: var(--tone-warning);
        box-shadow: 0 0 0 1.5px var(--card-background-color, var(--ha-card-background, #1c1c1e));
        pointer-events: none;
      }
      .dot.lo {
        background: var(--tone-info);
      }
      .pt {
        position: absolute;
        transform: translate(-50%, calc(-100% - 6px));
        font-size: 12.5px;
        font-weight: 500;
        white-space: nowrap;
      }
      .pt.lo {
        transform: translate(-50%, 6px);
        font-weight: 400;
        color: var(--secondary-text-color);
      }
      .fc-rain > div {
        min-height: 14px;
        padding-top: 3px;
        font-size: 10.5px;
        color: var(--tone-info);
      }
      .fc-rain > div.dry {
        color: var(--secondary-text-color);
        opacity: 0.55;
      }
      .cap {
        flex: none;
        display: flex;
        justify-content: space-between;
        font-size: 11px;
        color: var(--secondary-text-color);
        margin-top: 4px;
      }
      .map {
        position: relative;
        flex: 1;
        min-height: 0;
        width: 100%;
        border-radius: 10px;
        overflow: hidden;
        background: #1e1e20;
        touch-action: pan-y;
        user-select: none;
      }
      .layers {
        position: absolute;
        left: 0;
        top: 50%;
        width: 100%;
        aspect-ratio: 1;
        transform-origin: 50% 50%;
      }
      .map img {
        position: absolute;
        display: block;
        max-width: none;
        pointer-events: none;
        -webkit-user-drag: none;
      }
      .tile.base {
        filter: brightness(1.12) contrast(1.08);
      }
      .tile.labels {
        filter: brightness(1.35) contrast(1.15);
      }
      .frame {
        inset: 0;
        width: 100%;
        height: 100%;
        opacity: 0;
      }
      .frame.on {
        opacity: 0.85;
      }
      .ring {
        position: absolute;
        left: 50%;
        top: 50%;
        width: 33.333%;
        height: 33.333%;
        transform: translate(-50%, -50%);
        border: 1px dashed rgba(255, 255, 255, 0.28);
        border-radius: 50%;
      }
      .home {
        position: absolute;
        left: 50%;
        top: 50%;
        width: 9px;
        height: 9px;
        margin: -5px 0 0 -5px;
        border-radius: 50%;
        background: #fff;
        box-shadow: 0 0 0 3px color-mix(in srgb, var(--tone-info) 70%, transparent);
      }
      .zoom {
        position: absolute;
        right: 8px;
        top: 8px;
        display: flex;
        flex-direction: column;
        border-radius: 8px;
        overflow: hidden;
        background: rgba(20, 20, 22, 0.75);
      }
      .zoom button {
        all: unset;
        width: 30px;
        height: 30px;
        display: flex;
        align-items: center;
        justify-content: center;
        color: #eee;
        cursor: pointer;
        --mdc-icon-size: 17px;
      }
      .zoom button + button {
        border-top: 1px solid rgba(255, 255, 255, 0.12);
      }
      .zoom button:focus-visible {
        outline: 2px solid var(--primary-color);
        outline-offset: -2px;
      }
      .badge {
        position: absolute;
        left: 8px;
        bottom: 6px;
        padding: 2px 6px;
        border-radius: 5px;
        font-size: 10px;
        line-height: 1.3;
        color: rgba(255, 255, 255, 0.82);
        background: rgba(20, 20, 22, 0.7);
        pointer-events: none;
      }
      .attr {
        position: absolute;
        right: 8px;
        bottom: 6px;
        font-size: 9.5px;
        line-height: 1.3;
        color: rgba(255, 255, 255, 0.52);
        pointer-events: none;
      }
      .controls {
        flex: none;
        display: flex;
        align-items: center;
        gap: 8px;
        height: 28px;
        margin-top: 4px;
      }
      .play {
        all: unset;
        flex: none;
        width: 28px;
        height: 28px;
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        color: var(--primary-text-color);
        background: color-mix(in srgb, var(--primary-text-color) 10%, transparent);
        cursor: pointer;
        --mdc-icon-size: 18px;
      }
      .play:focus-visible {
        outline: 2px solid var(--primary-color);
        outline-offset: -2px;
      }
      .scrub {
        flex: 1;
        min-width: 0;
        height: 28px;
        margin: 0;
        accent-color: var(--tone-info);
        cursor: pointer;
      }
      .time {
        flex: none;
        min-width: 72px;
        text-align: right;
        font-size: 11px;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
        color: var(--secondary-text-color);
      }
    `,
  ];

  /** Durations and the radar image refresh on this clock. */
  protected override tickMs = 5 * 60_000;

  private panel: Panel = "days";

  /** Radar map reach, changed by pinch or −/+; null until set from the config. */
  private radarMiles: number | null = null;
  private frame = 0;
  private playing = false;
  private frameTimer?: ReturnType<typeof setTimeout>;
  private loadedFrames = new Set<string>();
  /** Live pinch scale while two fingers are down. */
  private pinchScale = 1;
  private pointers = new Map<number, { x: number; y: number }>();
  private pinchStart = 0;
  private hourly: Forecast[] = [];
  private daily: Forecast[] = [];
  private unsubs: Array<Promise<() => Promise<void>>> = [];
  private subscribedTo: string | null = null;

  protected defaultConfig() {
    return { radar_miles: 45, hours: 8, days: 6, wind_warn: 20 } as Omit<WeatherConfig, "type">;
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
    clearTimeout(this.frameTimer);
    this.frameTimer = undefined;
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

  private clearFrameTimer(): void {
    clearTimeout(this.frameTimer);
    this.frameTimer = undefined;
  }

  private show(panel: Panel): void {
    this.clearFrameTimer();
    this.panel = panel;
    if (panel === "radar") {
      this.frame = 0;
      this.playing = true;
    } else {
      this.playing = false;
    }
    this.requestUpdate();
  }

  private togglePlay(count: number): void {
    this.clearFrameTimer();
    if (this.playing) {
      this.playing = false;
    } else {
      if (this.frame >= count - 1) this.frame = 0;
      this.playing = true;
    }
    this.requestUpdate();
  }

  private scrubTo(index: number): void {
    this.clearFrameTimer();
    this.playing = false;
    this.frame = index;
    this.requestUpdate();
  }

  private stepRadar(urls: string[]): void {
    if (this.frameTimer || !this.playing || this.panel !== "radar" || !this.isConnected) return;
    if (this.frame >= urls.length - 1) {
      this.playing = false;
      return;
    }
    const nextReady = this.loadedFrames.has(urls[this.frame + 1]);
    this.frameTimer = setTimeout(() => {
      this.frameTimer = undefined;
      if (!this.playing || this.panel !== "radar") return;
      this.frame = Math.min(urls.length - 1, this.frame + 1);
      if (this.frame >= urls.length - 1) this.playing = false;
      this.requestUpdate();
    }, nextReady ? 350 : 900);
  }

  private zoomTo(miles: number): void {
    const min = 5;
    const max = 200;
    this.radarMiles = Math.round(Math.min(max, Math.max(min, miles)));
    this.loadedFrames.clear();
    this.requestUpdate();
  }

  private onPointerDown(e: PointerEvent): void {
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      this.pinchStart = Math.hypot(a.x - b.x, a.y - b.y);
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    }
  }

  private onPointerMove(e: PointerEvent): void {
    if (!this.pointers.has(e.pointerId)) return;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 2 && this.pinchStart > 0) {
      const [a, b] = [...this.pointers.values()];
      this.pinchScale = Math.min(6, Math.max(0.2, Math.hypot(a.x - b.x, a.y - b.y) / this.pinchStart));
      this.requestUpdate();
    }
  }

  private onPointerUp(e: PointerEvent): void {
    this.pointers.delete(e.pointerId);
    if (this.pinchStart > 0 && this.pointers.size < 2) {
      // Spreading fingers zooms in: a smaller reach
      const scale = this.pinchScale;
      this.pinchStart = 0;
      this.pinchScale = 1;
      if (Math.abs(scale - 1) > 0.05) this.zoomTo(this.miles() / scale);
      else this.requestUpdate();
    }
  }

  private miles(): number {
    return this.radarMiles ?? this.config!.radar_miles ?? 45;
  }

  protected override render(): TemplateResult {
    const c = this.config!;
    const v = weatherView(this.reader(), c, this.hourly, this.daily);
    return html`
      <ha-card>
        ${this.titleRow()}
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
        ${v.alerts.length || v.outlook
          ? html`<div class="notices">
              ${v.alerts.length
                ? html`<div class="alerts">
                    ${v.alerts.map(
                      (a) => html`<div class="alert" @click=${() => (a.url ? window.open(a.url, "_blank") : this.moreInfo(c.alerts))}>
                        <ha-icon .icon=${"mdi:alert"}></ha-icon><span>${a.text}</span>
                      </div>`,
                    )}
                  </div>`
                : nothing}
              ${v.outlook ? html`<div class="outlook" style="--tone: var(--tone-${v.outlook.tone})">${v.outlook.text}</div>` : nothing}
            </div>`
          : nothing}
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
    if (!cols.length) return html`<div class="panel-empty"><div class="cap"><span>Forecast loading…</span></div></div>`;
    const g = chartGeometry(cols, unit);
    const n = cols.length;
    const dot = (p: [number, number] | null, cls: string) =>
      p ? html`<i class="dot ${cls}" style="left: ${p[0] / n}%; top: ${p[1]}%"></i>` : nothing;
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
          ${cols.map((_, i) => dot(g.high[i], "hi"))} ${cols.map((_, i) => dot(g.low[i], "lo"))}
          ${cols.map((c, i) => label(g.high[i], c.high, "hi"))} ${cols.map((c, i) => label(g.low[i], c.low, "lo"))}
        </div>
        <div class="fc-rain">${cols.map((c) => html`<div class=${c.dry ? "dry" : ""}>${c.rainText}</div>`)}</div>
      </div>
    `;
  }

  private radar(): TemplateResult {
    const c = this.config!;
    const home = this.hass?.states["zone.home"]?.attributes as { latitude?: number; longitude?: number } | undefined;
    const lat = c.latitude ?? home?.latitude;
    const lon = c.longitude ?? home?.longitude;
    if (lat === undefined || lon === undefined) return html`<div class="panel-empty"><div class="cap"><span>Set latitude and longitude for the radar</span></div></div>`;
    const miles = this.miles();
    const g = radarGeometry(lat, lon, miles);
    const times = radarTimes(Date.now());
    if (this.frame >= times.length) this.frame = times.length - 1;
    const radarUrl = (t: number) =>
      `https://mapservices.weather.noaa.gov/eventdriven/rest/services/radar/radar_base_reflectivity_time/ImageServer/exportImage?${new URLSearchParams({
        bbox: g.bbox.join(","),
        bboxSR: "3857",
        imageSR: "3857",
        size: "960,960",
        format: "png",
        transparent: "true",
        time: `${t - 480_000},${t}`,
        interpolation: "RSP_BilinearInterpolation",
        f: "image",
      })}`;
    const urls = times.map(radarUrl);
    this.stepRadar(urls);
    const hidden = (e: Event) => ((e.target as HTMLElement).style.visibility = "hidden");
    const shown = (e: Event) => ((e.target as HTMLElement).style.visibility = "");
    const frameLoaded = (url: string) => (e: Event) => {
      shown(e);
      this.loadedFrames.add(url);
    };
    const tile = (layer: string, cls: string) =>
      g.tiles.map(
        (t) => html`<img
          class="tile ${cls}"
          style="left: ${t.left}%; top: ${t.top}%; width: ${t.size}%; height: ${t.size}%"
          src="https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/${layer}/MapServer/tile/${g.zoom}/${t.y}/${t.x}"
          alt=""
          @load=${shown}
          @error=${hidden}
        />`,
      );
    const clock = (t: number) => new Date(t).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(" AM", "a").replace(" PM", "p");
    const latest = this.frame === times.length - 1;
    const playIcon = this.playing ? "mdi:pause" : latest ? "mdi:replay" : "mdi:play";
    const playLabel = this.playing ? "Pause" : latest ? "Replay" : "Play";
    return html`
      <div class="radar">
        <div
          class="map"
          @pointerdown=${(e: PointerEvent) => this.onPointerDown(e)}
          @pointermove=${(e: PointerEvent) => this.onPointerMove(e)}
          @pointerup=${(e: PointerEvent) => this.onPointerUp(e)}
          @pointercancel=${(e: PointerEvent) => this.onPointerUp(e)}
        >
          ${keyed(
            miles,
            html`<div class="layers" style="transform: translateY(-50%) scale(${this.pinchScale})">
              ${tile("World_Dark_Gray_Base", "base")}
              ${urls.map((url, i) => html`<img class="frame ${i === this.frame ? "on" : ""}" src=${url} alt="" @load=${frameLoaded(url)} @error=${hidden} />`)}
              ${tile("World_Dark_Gray_Reference", "labels")}
              <div class="ring"></div>
            </div>`,
          )}
          <div class="home"></div>
          <div class="zoom">
            <button aria-label="Zoom in" @click=${() => this.zoomTo(miles / 1.5)}><ha-icon .icon=${"mdi:plus"}></ha-icon></button>
            <button aria-label="Zoom out" @click=${() => this.zoomTo(miles * 1.5)}><ha-icon .icon=${"mdi:minus"}></ha-icon></button>
          </div>
          <div class="badge">${miles} mi · ring ${Math.round(miles / 3)} mi</div>
          <div class="attr">NOAA · Esri</div>
        </div>
        <div class="controls">
          <button class="play" aria-label=${playLabel} @click=${() => this.togglePlay(times.length)}>
            <ha-icon .icon=${playIcon}></ha-icon>
          </button>
          <input
            class="scrub"
            type="range"
            min="0"
            max=${times.length - 1}
            .value=${String(this.frame)}
            aria-label="Radar time"
            @input=${(e: Event) => this.scrubTo(Number((e.target as HTMLInputElement).value))}
          />
          <span class="time">${clock(times[this.frame])}${latest ? " · live" : ""}</span>
        </div>
      </div>
    `;
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    if (this.isConnected && this.hass?.connection && this.config && this.subscribedTo !== this.config.entity) this.subscribe();
  }
}

registerCard("home-weather-card", HomeWeatherCard, {
  name: "Home weather card",
  description: "Condensed weather with your own reading, a one-line outlook, alerts, and Days / Rain / Radar panels",
});
