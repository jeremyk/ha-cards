import type { TemplateResult } from "lit";
import { listRow, pillButton, rowSwitch } from "./components";
import { toggleService } from "./extras";
import type { RowControl, RowView } from "./rows";

/** How long a first tap on a confirm button waits for the second. */
const CONFIRM_MS = 4000;

interface Host {
  callService(domain: string, service: string, data: Record<string, unknown>): void;
  moreInfo(entity: string): void;
  requestUpdate(): void;
}

/**
 * Renders RowViews as list rows with their switch or button, and keeps the
 * "tap again to confirm" state for buttons that ask first.
 */
export class RowControls {
  /** The button waiting for its confirming tap, by entity. */
  private armed: string | null = null;
  private timer?: ReturnType<typeof setTimeout>;

  constructor(private readonly host: Host) {}

  row(v: RowView): TemplateResult {
    return listRow({ icon: v.icon, tone: v.tone, name: v.name, detail: v.detail, onTap: () => this.host.moreInfo(v.entity), trailing: this.control(v) });
  }

  dispose(): void {
    clearTimeout(this.timer);
    this.armed = null;
  }

  private control(v: RowView): TemplateResult | null {
    const c = v.control;
    if (!c) return null;
    if (c.kind === "switch") return rowSwitch({ checked: c.on, label: v.name, disabled: c.disabled, onTap: () => this.toggle(c) });
    const armed = this.armed === c.entity && !c.disabled;
    return pillButton({ label: armed ? `${c.label}?` : c.label, armed, disabled: c.disabled, onTap: () => this.press(c) });
  }

  private toggle(c: Extract<RowControl, { kind: "switch" }>): void {
    if (c.disabled) return;
    if (c.entities.length === 1) {
      const [entity] = c.entities;
      this.host.callService(...toggleService(entity), { entity_id: entity });
    } else {
      // Several together: all off if any is on, otherwise all on
      this.host.callService("homeassistant", c.on ? "turn_off" : "turn_on", { entity_id: c.entities });
    }
  }

  private press(c: Extract<RowControl, { kind: "button" }>): void {
    if (c.disabled) return;
    clearTimeout(this.timer);
    if (c.confirm && this.armed !== c.entity) {
      this.armed = c.entity;
      this.timer = setTimeout(() => {
        this.armed = null;
        this.host.requestUpdate();
      }, CONFIRM_MS);
    } else {
      this.armed = null;
      this.host.callService(c.domain, c.service, { entity_id: c.entity });
    }
    this.host.requestUpdate();
  }
}
