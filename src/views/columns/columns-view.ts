import { LitElement, css, html, type PropertyValues } from "lit";
import { type ColumnsLayout, columnsFor, fillDown, layoutFrom, stack } from "./model";

/** What Home Assistant passes a custom view, as far as this one uses it. */
interface Lovelace {
  editMode?: boolean;
}

/** After this long, cards keep their column when heights change, so opening a panel doesn't reshuffle the page. */
const SETTLE_MS = 3000;

/**
 * A dashboard view that fills columns top to bottom in card order, balanced by
 * the cards' real height, with a minimum column width. Cards stay in config order in the page and are only
 * positioned, never moved between columns, so they don't reload on a resize.
 */
export class ColumnsView extends LitElement {
  static override properties = {
    hass: { attribute: false },
    lovelace: { attribute: false },
    narrow: { type: Boolean },
    index: { type: Number },
    path: { attribute: false },
    cards: { attribute: false },
    badges: { attribute: false },
    isStrategy: { attribute: false },
  };

  declare hass?: unknown;
  declare lovelace?: Lovelace;
  declare narrow?: boolean;
  declare index?: number;
  declare path?: unknown;
  declare cards?: HTMLElement[];
  declare badges?: HTMLElement[];
  declare isStrategy?: boolean;

  private layout: ColumnsLayout = layoutFrom(undefined);
  private resizes?: ResizeObserver;
  /** Column of each card, kept while the same cards show in the same number of columns. */
  private kept?: { key: string; columns: number[]; since: number };
  private touched = false;

  setConfig(config: { layout?: Partial<ColumnsLayout> }): void {
    this.layout = layoutFrom(config?.layout);
    this.kept = undefined;
    this.requestUpdate();
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.resizes = new ResizeObserver(() => this.place());
    this.requestUpdate();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.resizes?.disconnect();
    this.resizes = undefined;
  }

  protected override shouldUpdate(changed: PropertyValues): boolean {
    // Home Assistant gives each card its own hass; the layout doesn't depend on it
    return !(changed.size === 1 && changed.has("hass"));
  }

  /**
   * Editing is handed to the built-in masonry view, so its card controls and Add
   * button work as usual. It is part of Home Assistant's main dashboard code.
   */
  private get editing(): boolean {
    return !!this.lovelace?.editMode && !this.isStrategy && !!customElements.get("hui-masonry-view");
  }

  protected override render() {
    if (this.editing) {
      return html`<hui-masonry-view
        .hass=${this.hass}
        .lovelace=${this.lovelace}
        .narrow=${this.narrow}
        .index=${this.index}
        .path=${this.path}
        .isStrategy=${false}
        .badges=${this.badges ?? []}
        .cards=${this.cards ?? []}
      ></hui-masonry-view>`;
    }
    return html`
      <div class="badges" ?hidden=${!this.badges?.length}>${this.badges}</div>
      <div class="cards" @pointerdown=${() => (this.touched = true)}>${this.cards}</div>
    `;
  }

  protected override updated(changed: PropertyValues): void {
    if (changed.has("cards")) {
      const before = changed.get("cards") as HTMLElement[] | undefined;
      // The same cards arrive again when one finishes loading
      if (this.cards?.some((card, i) => card !== before?.[i])) this.touched = false;
    }
    this.resizes?.disconnect();
    const box = this.box;
    if (!box) return;
    this.resizes?.observe(box);
    for (const card of this.cards ?? []) this.resizes?.observe(card);
    this.place();
  }

  private get box(): HTMLElement | null {
    return this.renderRoot.querySelector<HTMLElement>(".cards");
  }

  private place(): void {
    const box = this.box;
    if (!box?.clientWidth) return;
    const cards = this.cards ?? [];
    const shown = cards.map((card) => !card.hidden);
    const { count, width, lefts } = columnsFor(box.clientWidth, shown.filter(Boolean).length, this.layout);

    // Heights depend on the width, so set that before measuring
    for (const card of cards) card.style.width = `${width}px`;
    const heights = cards.map((card, i) => (shown[i] ? Math.ceil(card.getBoundingClientRect().height) : 0));

    const key = `${count}:${shown.join()}`;
    const same = this.kept?.key === key ? this.kept : undefined;
    const settled = same && (this.touched || Date.now() - same.since > SETTLE_MS);
    const columns = settled ? same.columns : fillDown(heights, count, this.layout.gap);
    this.kept = { key, columns, since: same?.since ?? Date.now() };

    const { tops, height } = stack(heights, columns, this.layout.gap);
    cards.forEach((card, i) => {
      card.style.left = `${lefts[columns[i]!]}px`;
      card.style.top = `${tops[i]}px`;
    });
    box.style.height = `${height}px`;
  }

  static override styles = css`
    :host {
      display: block;
    }
    .badges {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 8px;
      padding: 8px 8px 0;
    }
    .badges[hidden] {
      display: none;
    }
    .cards {
      position: relative;
      margin: 8px;
    }
    .cards > * {
      position: absolute;
      box-sizing: border-box;
    }
    .cards > *:not([hidden]) {
      display: block;
    }
  `;
}

if (!customElements.get("columns-view")) customElements.define("columns-view", ColumnsView);
