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

/**
 * Zehnder HRV: fan level and status, boost/away controls, auto-boost triggers, unit health.
 * Sections for `hide`: buttons, toggles, triggers, unit. `compact: true` = hide toggles, triggers, unit.
 */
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
    return ["buttons", "toggles", "triggers", "unit"].filter((s) => this.shows(s)).length + 2;
  }

  protected override shows(section: string): boolean {
    if (this.config?.compact && ["toggles", "triggers", "unit"].includes(section)) return false;
    return super.shows(section);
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
        ${this.titleRow()}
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
        ${this.controls(v.boostActive, v.awayEnabled, v.autoEnabled)}
        ${!this.shows("triggers") ? nothing : boxRow(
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
        ${this.shows("unit") ? this.unitBlock(v.unit) : nothing}
      </ha-card>
    `;
  }

  /** Boost / End boost ("buttons") and the Away / Auto boost switches ("toggles"). */
  private controls(boostActive: boolean, awayEnabled: boolean, autoEnabled: boolean) {
    const c = this.config!;
    const items: TemplateResult[] = [];
    if (this.shows("buttons")) {
      items.push(
        actionButton({
          icon: "mdi:fan-plus",
          label: "Boost 30 min",
          onTap: () => this.callService("script", "turn_on", {
            entity_id: c.boost_script,
            variables: { reason: "dashboard" },
          }),
        }),
        actionButton({
          icon: "mdi:fan-minus",
          label: "End boost",
          disabled: !boostActive,
          onTap: () => this.callService("timer", "finish", { entity_id: c.boost_timer }),
        }),
      );
    }
    if (this.shows("toggles")) {
      items.push(
        toggleButton({
          title: "Away → Low",
          subtitle: "Everyone out",
          checked: awayEnabled,
          onTap: () => this.callService("automation", "toggle", { entity_id: c.away_automation }),
        }),
        toggleButton({
          title: "Auto boost",
          subtitle: "Air & humidity",
          checked: autoEnabled,
          onTap: () => this.callService("automation", "toggle", { entity_id: c.auto_automation }),
        }),
      );
    }
    return items.length ? html`<div class="button-grid">${items}</div>` : nothing;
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
