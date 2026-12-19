import { html, nothing, type TemplateResult } from "lit";
import { BaseCard, registerCard } from "../../lib/base-card";
import {
  actionButton,
  boxRow,
  chip,
  header,
  stat,
  tappable,
  toggleButton,
} from "../../lib/components";
import { degrees, titleCase } from "../../lib/format";
import { baseStyles, componentStyles } from "../../lib/styles";
import { HRV_DEFAULTS, type HrvConfig } from "./config";
import { hrvView, type UnitStatus } from "./model";

const LEVEL_ICONS: Record<string, string> = {
  high: "mdi:fan-speed-3",
  medium: "mdi:fan-speed-2",
  low: "mdi:fan-speed-1",
};
const FILTER_TEXT = { ok: "Filter OK", soon: "Filter soon", bad: "Filter due" } as const;

/** Zehnder HRV: fan level and status, boost/away controls, auto-boost triggers, unit health. */
export class HrvStatusCard extends BaseCard<HrvConfig> {
  static override styles = [baseStyles, componentStyles];

  // Keeps the boost countdown moving between state changes.
  protected override tickMs = 30_000;

  protected defaultConfig() {
    return HRV_DEFAULTS;
  }

  static getStubConfig() {
    return {};
  }

  override getCardSize() {
    return this.config?.compact ? 2 : 6;
  }

  getGridOptions() {
    return { columns: 12, min_columns: 6 };
  }

  protected override render(): TemplateResult {
    const c = this.config!;
    const v = hrvView(this.reader(), c);
    const open = (entity: string) => () => this.moreInfo(entity);

    return html`
      <ha-card>
        ${header({
          icon: LEVEL_ICONS[v.running] ?? "mdi:fan-alert",
          tone: v.tone,
          title: titleCase(v.running),
          aside: `${v.supplyPct} / ${v.exhaustPct}%`,
          headline: v.headline,
          detail: v.detail,
          chip: v.everyoneAway ? chip("info", "Away") : chip("success", "Home"),
          onTap: open(c.climate),
        })}
        <div class="button-grid">
          ${actionButton({
            icon: "mdi:fan-plus",
            label: "Boost 30 min",
            onTap: () => this.callService("script", "turn_on", {
              entity_id: c.boost_script,
              variables: { reason: "dashboard" },
            }),
          })}
          ${actionButton({
            icon: "mdi:fan-minus",
            label: "End boost",
            disabled: !v.boostActive,
            onTap: () => this.callService("timer", "finish", { entity_id: c.boost_timer }),
          })}
          ${c.compact ? nothing : toggleButton({
            title: "Away → Low",
            subtitle: "Everyone out",
            checked: v.awayEnabled,
            onTap: () => this.callService("automation", "toggle", { entity_id: c.away_automation }),
          })}
          ${c.compact ? nothing : toggleButton({
            title: "Auto boost",
            subtitle: "Air & humidity",
            checked: v.autoEnabled,
            onTap: () => this.callService("automation", "toggle", { entity_id: c.auto_automation }),
          })}
        </div>
        ${c.compact ? nothing : boxRow(
          v.triggers.map((t) => ({
            label: t.label,
            value: t.value,
            hint: t.hint,
            active: t.active,
            compact: t.key === "manual",
            keep: t.key === "manual",
            onTap: open(t.entity),
          })),
          { paused: !v.autoEnabled },
        )}
        ${c.compact ? nothing : this.unitBlock(v.unit)}
      </ha-card>
    `;
  }

  private unitBlock(u: UnitStatus): TemplateResult {
    const c = this.config!;
    const open = (entity: string) => () => this.moreInfo(entity);
    const arrow = html`<span class="muted">→</span>`;
    const pct = (entity: string, value: number | null) =>
      value === null ? nothing : tappable(`(${value}%)`, open(entity), "muted");

    return html`
      <div class="info">
        <div class="info-row stats">
          ${stat(u.linkUp ? "ok" : "bad", u.linkUp ? "Link OK" : "Link down", open(c.link))}
          ${stat(u.filter, FILTER_TEXT[u.filter], open(c.filter_status))}
          ${u.frostProtection ? stat("soon", "Frost protection", open(c.frost_protection)) : nothing}
          ${u.error ? stat("bad", `Error: ${u.error}`, open(c.error_status)) : nothing}
        </div>
        <div class="info-grid">
          <div class="info-row">
            <span class="row-label">Fresh</span>
            ${tappable(degrees(u.temps.outdoor), open(c.t_outdoor))}${arrow}
            ${tappable(`supply ${degrees(u.temps.supply)}`, open(c.t_supply))}
            ${pct(c.recovery_supply, u.recovery.supply)}
          </div>
          <div class="info-side">
            ${u.recovery.overall === null ? nothing : `Recovery ${u.recovery.overall}%`}
          </div>
          <div class="info-row">
            <span class="row-label">Return</span>
            ${tappable(degrees(u.temps.ret), open(c.t_return))}${arrow}
            ${tappable(`exhaust ${degrees(u.temps.exhaust)}`, open(c.t_exhaust))}
            ${pct(c.recovery_exhaust, u.recovery.exhaust)}
          </div>
          <div class="info-side">
            ${tappable(`Bypass ${u.bypassOpen ? "open" : "closed"}`, open(c.bypass_open))}
          </div>
        </div>
      </div>
    `;
  }
}

registerCard("hrv-status-card", HrvStatusCard, {
  name: "HRV status card",
  description: "Zehnder HRV status, boost and away controls",
});
