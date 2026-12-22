import { LitElement, html, nothing, type PropertyValues } from "lit";
import { type CardConfig, type HomeAssistant, StateReader, entityIdsIn } from "./hass";

/**
 * Base for every card: config merging over defaults, re-rendering only when a
 * watched entity changes, an optional clock tick for countdowns, and helpers
 * for service calls and the more-info dialog.
 */
export abstract class BaseCard<C extends CardConfig> extends LitElement {
  static override properties = {
    hass: { attribute: false },
    config: { state: true },
  };

  declare hass?: HomeAssistant;
  declare protected config?: C;

  /** Re-render this often (ms) even without state changes; 0 = never. */
  protected tickMs = 0;
  private tickTimer?: ReturnType<typeof setInterval>;
  private watched: string[] = [];

  /** Values used for any key the dashboard config leaves out. */
  protected abstract defaultConfig(): Omit<C, "type">;

  setConfig(config: Partial<C> & CardConfig): void {
    if (!config) throw new Error("Invalid configuration");
    const merged = { ...this.defaultConfig(), ...config } as C;
    this.watched = entityIdsIn(merged);
    this.config = merged;
  }

  getCardSize(): number {
    return 4;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    if (this.tickMs > 0) this.tickTimer = setInterval(() => this.requestUpdate(), this.tickMs);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearInterval(this.tickTimer);
  }

  /** Skip renders when HA pushes a new hass object but none of our entities changed. */
  protected override shouldUpdate(changed: PropertyValues): boolean {
    if (!this.config || !this.hass) return false;
    if (changed.has("config") || !changed.has("hass")) return true;
    const previous = changed.get("hass") as HomeAssistant | undefined;
    if (!previous) return true;
    return this.watched.some((id) => previous.states[id] !== this.hass!.states[id]);
  }

  /** Whether a named section should render (not listed in the config's `hide`). */
  protected shows(section: string): boolean {
    return !this.config?.hide?.includes(section);
  }

  /** The optional small title row, with anything passed in shown on its right. Rendered first inside ha-card. */
  protected titleRow(aside?: unknown) {
    const t = this.config?.title;
    if (!t) return nothing;
    return html`<div class="card-title">
      ${this.config?.title_icon ? html`<ha-icon .icon=${this.config.title_icon}></ha-icon>` : nothing}${t}
      ${aside ? html`<span class="card-title-aside">${aside}</span>` : nothing}
    </div>`;
  }

  protected reader(): StateReader {
    return new StateReader(this.hass?.states ?? {});
  }

  protected callService(domain: string, service: string, data?: Record<string, unknown>): void {
    void this.hass?.callService(domain, service, data);
  }

  /** Go to another dashboard view, e.g. "/phone-home/security". */
  protected navigate(path: string): void {
    history.pushState(null, "", path);
    window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
  }

  /** Open Home Assistant's details dialog for an entity. */
  protected moreInfo(entityId: string | undefined): void {
    if (!entityId) return;
    this.dispatchEvent(
      new CustomEvent("hass-more-info", { detail: { entityId }, bubbles: true, composed: true }),
    );
  }
}

interface CardMeta {
  name: string;
  description: string;
}

declare global {
  interface Window {
    customCards?: Array<{ type: string } & CardMeta>;
  }
}

/** Define a card element once (safe if the bundle is loaded twice) and list it in the card picker. */
export function registerCard(tag: string, element: CustomElementConstructor, meta: CardMeta): void {
  if (customElements.get(tag)) return;
  customElements.define(tag, element);
  window.customCards = window.customCards ?? [];
  window.customCards.push({ type: tag, ...meta });
}
