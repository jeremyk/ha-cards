import { css, html, nothing, svg, type TemplateResult } from "lit";
import { BaseCard, registerCard } from "../../lib/base-card";
import { segmented, stepper, textLines } from "../../lib/components";
import { setting } from "../../lib/format";
import { PendingValues } from "../../lib/pending-values";
import { baseStyles, componentStyles } from "../../lib/styles";
import { stepTarget } from "../zone/model";
import { DIAL_DEFAULTS, type DialConfig } from "./config";
import { arcPath, dialPoint, dialView, type Band } from "./model";

const RADIUS = 82;

/**
 * A thermostat as a dial: room temperature in the middle, the target and (when a
 * setback is on) the controller's aim as markers, the heat still to come as a glowing
 * band while heating. The dial is display only; − / + in the open bottom of the arc
 * set the target. The title sits in the top-left corner beside the arc.
 * Sections for `hide`: modes, lines.
 */
export class ThermostatDialCard extends BaseCard<DialConfig> {
  static override styles = [
    baseStyles,
    componentStyles,
    css`
      ha-card {
        position: relative;
        padding-top: 8px;
      }
      /* The title sits in the corner beside the top of the arc instead of taking a row */
      .card-title {
        position: absolute;
        top: 14px;
        left: 16px;
        margin: 0;
        white-space: nowrap;
        z-index: 1;
      }
      .dial {
        position: relative;
        width: 100%;
        max-width: 338px;
        margin: 2px auto 0;
        cursor: pointer;
      }
      .dial svg {
        display: block;
        width: 100%;
        height: auto;
        overflow: visible;
      }
      /* Soft warm light behind the dial while heat is flowing */
      .dial::before {
        content: "";
        position: absolute;
        inset: 8%;
        border-radius: 50%;
        background: radial-gradient(circle, color-mix(in srgb, var(--tone-warning) 30%, transparent) 0%, transparent 70%);
        opacity: 0;
        transition: opacity 1.5s ease;
        pointer-events: none;
      }
      .heating .dial::before {
        opacity: 1;
        animation: breathe 4s ease-in-out infinite;
      }
      @keyframes breathe {
        0%,
        100% {
          opacity: 0.65;
        }
        50% {
          opacity: 1;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .heating .dial::before {
          animation: none;
        }
      }
      .track {
        stroke: var(--divider-color);
      }
      .track,
      .band {
        fill: none;
        stroke-width: 18;
      }
      .track {
        stroke-linecap: round;
      }
      /* Flat ends, so a band stops under the tick that bounds it */
      .band {
        stroke-linecap: butt;
      }
      .band.setback {
        stroke: var(--tone-info);
        opacity: 0.45;
      }
      .band.heat {
        stroke: var(--tone-warning);
        filter: drop-shadow(0 0 5px var(--tone-warning));
      }
      /* The bar the heat works toward (the target, or the aim while set back) takes the
         status colour, orange heating or green idle. The room tick is white like the
         big room number and sits under it. */
      .marker.target {
        stroke: var(--tone);
        stroke-width: 2.5;
        stroke-linecap: round;
      }
      .marker.target-edge {
        stroke: var(--card-background-color, var(--ha-card-background, #fff));
        stroke-width: 6;
        stroke-linecap: butt;
      }
      /* While set back, the normal target turns blue */
      .marker.target.set-back {
        stroke: var(--tone-info);
      }
      .marker.aim {
        stroke: var(--tone);
        stroke-width: 2.5;
        stroke-linecap: round;
      }
      .marker.aim-edge {
        stroke: var(--card-background-color, var(--ha-card-background, #fff));
        stroke-width: 6;
        stroke-linecap: butt;
      }
      .marker.room {
        stroke: var(--primary-text-color);
        stroke-width: 3.5;
        stroke-linecap: round;
      }
      /* Outline so the tick still shows on top of the heat band */
      .marker.room-edge {
        stroke: var(--card-background-color, var(--ha-card-background, #fff));
        stroke-width: 7;
        stroke-linecap: round;
      }
      /* The dial's end temperatures, inside the rounded ends of the arc */
      .end {
        fill: var(--secondary-text-color);
        font-size: 7px;
        font-weight: 500;
      }
      .center {
        position: absolute;
        inset: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        text-align: center;
        pointer-events: none;
        transform: translateY(-5%);
      }
      .room {
        font-size: 46px;
        font-weight: 400;
        line-height: 1;
        letter-spacing: -0.02em;
      }
      .state {
        margin-top: 6px;
        font-size: 15px;
        font-weight: 500;
        color: var(--tone);
      }
      .target-line {
        margin-top: 2px;
        font-size: 13px;
        color: var(--secondary-text-color);
      }
      /* − target + sit in the open bottom of the arc */
      .controls {
        position: relative;
        display: flex;
        justify-content: center;
        margin: -92px 0 4px;
      }
      .controls .stepper {
        gap: 2px;
      }
      .controls .step {
        width: 40px;
        height: 40px;
        font-size: 20px;
      }
      .controls .step-value {
        min-width: 46px;
        font-size: 17px;
        color: var(--tone);
      }
      .controls .stepper.pending .step-value {
        color: var(--primary-color);
      }
      .dimmed svg,
      .dimmed .center {
        opacity: 0.45;
      }
    `,
  ];

  private pending = new PendingValues(
    (_climate, temperature) =>
      this.callService("climate", "set_temperature", { entity_id: this.config!.climate, temperature }),
    () => this.requestUpdate(),
  );

  protected defaultConfig() {
    return DIAL_DEFAULTS as Omit<DialConfig, "type">;
  }

  override setConfig(config: Partial<DialConfig> & { type: string }): void {
    if (!config?.climate) throw new Error("This card needs a climate entity");
    super.setConfig(config);
  }

  static getStubConfig(_hass: unknown, entities: string[]) {
    return { climate: entities.find((e) => e.startsWith("climate.")) ?? "climate.example" };
  }

  override getCardSize() {
    return 6;
  }

  getGridOptions() {
    return { columns: 12, min_columns: 6 };
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.pending.clear();
  }

  private band(b: Band | null, cls: string) {
    return b ? svg`<path class="band ${cls}" d=${arcPath(b.from, b.to, RADIUS)}></path>` : nothing;
  }


  /** A bar across the track at `at`: `half` either side of the arc, outlined out to `edge` */
  private tick(at: number | null, cls: string, half: number, edge: number) {
    if (at === null) return nothing;
    const [name, ...mods] = cls.split(" ");
    const line = (c: string, h: number) => {
      const [x1, y1] = dialPoint(at, RADIUS - h);
      const [x2, y2] = dialPoint(at, RADIUS + h);
      return svg`<line class="marker ${c}" x1=${x1.toFixed(2)} y1=${y1.toFixed(2)} x2=${x2.toFixed(2)} y2=${y2.toFixed(2)}></line>`;
    };
    return [line(`${name}-edge`, edge), line([name, ...mods].join(" "), half)];
  }

  protected override render(): TemplateResult {
    const c = this.config!;
    const v = dialView(this.reader(), c);
    const pending = this.pending.get(c.climate);
    const shown = pending ?? v.target;
    const limits = v.limits;
    const offline = v.mode === "offline";

    // The room reading: a tick across the track in the status colour, a little longer
    // than the track is wide. The target: a bar that stays inside the track.
    const roomTick = this.tick(v.roomAt, "room", 13, 13);
    // Set-point bars are thinner than the room tick (2.5 vs 3.5) so they cover less of it
    const targetBar = this.tick(v.targetAt, v.aimAt !== null ? "target set-back" : "target", 7.75, 9);
    const aimBar = this.tick(v.aimAt, "aim", 7.75, 9);
    const [lx, ly] = dialPoint(0, RADIUS);
    const [hx, hy] = dialPoint(1, RADIUS);

    const control =
      limits && shown !== null
        ? stepper({
            label: "target",
            value: `${setting(shown)}°`,
            pending: pending !== undefined,
            onDown: () => this.pending.set(c.climate, stepTarget(shown, -1, limits)),
            onUp: () => this.pending.set(c.climate, stepTarget(shown, 1, limits)),
          })
        : stepper({ label: "target", value: shown === null ? "–" : `${setting(shown)}°`, disabled: true, onDown: () => {}, onUp: () => {} });

    const { lines } = v.extras;
    return html`
      <ha-card class="${v.heating ? "heating" : ""} ${v.dimmed ? "dimmed" : ""}" style="--tone: var(--tone-${v.tone})">
        ${this.titleRow()}
        <div class="dial" @click=${() => this.moreInfo(c.climate)}>
          <svg viewBox="0 0 200 200" role="img" aria-label="${v.roomText}, ${v.headline}${v.aimLine ? `, ${v.aimLine}` : ""}">
            <path class="track" d=${arcPath(0, 1, RADIUS)}></path>
            ${this.band(v.setbackBand, "setback")} ${this.band(v.heatBand, "heat")} ${roomTick}
            ${targetBar} ${aimBar}
            <text class="end" x=${lx.toFixed(1)} y=${ly.toFixed(1)} text-anchor="middle" dominant-baseline="central">${v.minLabel}</text>
            <text class="end" x=${hx.toFixed(1)} y=${hy.toFixed(1)} text-anchor="middle" dominant-baseline="central">${v.maxLabel}</text>
          </svg>
          <div class="center">
            <div class="room">${v.roomText}</div>
            <div class="state">${v.headline}</div>
            ${v.aimLine ? html`<div class="target-line">${v.aimLine}</div>` : nothing}
            ${v.detail ? html`<div class="target-line detail">${v.detail}</div>` : nothing}
          </div>
        </div>
        <div class="controls">${control}</div>
        ${v.modes.length && this.shows("modes")
          ? segmented({
              label: "Mode",
              disabled: offline,
              options: v.modes.map((m) => ({
                label: m.label,
                active: m.active,
                onTap: () => this.callService("climate", "set_hvac_mode", { entity_id: c.climate, hvac_mode: m.value }),
              })),
            })
          : nothing}
        ${lines.length && this.shows("lines")
          ? html`<div class="info">${textLines(lines.map((l) => ({ ...l, onTap: () => this.moreInfo(l.entity) })))}</div>`
          : nothing}
      </ha-card>
    `;
  }
}

registerCard("thermostat-dial-card", ThermostatDialCard, {
  name: "Thermostat dial card",
  description: "A thermostat as a dial: room temperature, target and setback markers, glow while heating",
});
