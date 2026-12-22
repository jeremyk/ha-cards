import { LitElement, css, html, type PropertyValues } from "lit";
import { type ColumnsLayout, columnsFor, fillDown, layoutFrom, stack } from "./model";

/** What Home Assistant passes a custom view, as far as this one uses it. */
interface Lovelace {
  editMode?: boolean;
}

interface ViewConfig {
  layout?: Partial<ColumnsLayout>;
  [key: string]: unknown;
}

/** A built-in view, which takes the same properties as this one. */
type BuiltInView = ColumnsView & { setConfig(config: unknown): void };

/** After this long, cards keep their column when heights change, so opening a panel doesn't reshuffle the page. */
const SETTLE_MS = 3000;

/**
 * A dashboard view that fills columns top to bottom in card order, balanced by
 * the cards' real height, with a minimum column width. A view with
 * `sections:` stacks whole sections instead. Items stay in config order in the page and are only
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
    sections: { attribute: false },
    badges: { attribute: false },
    isStrategy: { attribute: false },
  };

  declare hass?: unknown;
  declare lovelace?: Lovelace;
  declare narrow?: boolean;
  declare index?: number;
  declare path?: unknown;
  declare cards?: HTMLElement[];
  declare sections?: HTMLElement[];
  declare badges?: HTMLElement[];
  declare isStrategy?: boolean;

  private config: ViewConfig = {};
  private layout: ColumnsLayout = layoutFrom(undefined);
  private resizes?: ResizeObserver;
  /** Column of each card, kept while the same cards show in the same number of columns. */
  private kept?: { key: string; columns: number[]; since: number };
  private touched = false;

  setConfig(config: ViewConfig): void {
    this.layout = layoutFrom(config?.layout);
    this.config = config ?? {};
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

  /** What gets stacked: the view's sections, or its cards when it has none. */
  private get items(): HTMLElement[] {
    return this.sections?.length ? this.sections : (this.cards ?? []);
  }

  /**
   * Editing is handed to the built-in view for sections or cards, so its controls
   * and Add buttons work as usual. The masonry view is part of Home Assistant's main
   * dashboard code; the sections view may need loading first.
   */
  private get editor(): string | undefined {
    if (!this.lovelace?.editMode || this.isStrategy) return undefined;
    const tag = Array.isArray(this.config.sections) ? "hui-sections-view" : "hui-masonry-view";
    if (customElements.get(tag)) return tag;
    if (tag === "hui-sections-view") this.loadSectionsEditor();
    return undefined;
  }

  private loading = false;

  /** Home Assistant loads its sections view when a view of that type is created, so create an empty one. */
  private loadSectionsEditor(): void {
    if (this.loading || !customElements.get("hui-view")) return;
    this.loading = true;
    const loader = document.createElement("hui-view");
    loader.hidden = true;
    Object.assign(loader, {
      hass: this.hass,
      index: 0,
      lovelace: { ...this.lovelace, editMode: false, config: { views: [{ type: "sections", sections: [] }] } },
    });
    this.renderRoot.append(loader);
    void customElements.whenDefined("hui-sections-view").then(() => {
      loader.remove();
      this.loading = false;
      this.requestUpdate();
    });
  }

  private built?: { tag: string; view: BuiltInView };

  private builtIn(tag: string): BuiltInView {
    if (this.built?.tag !== tag) {
      this.built = { tag, view: document.createElement(tag) as unknown as BuiltInView };
    }
    const { view } = this.built!;
    view.setConfig?.({ ...this.config, max_columns: this.layout.max_columns });
    Object.assign(view, {
      hass: this.hass,
      lovelace: this.lovelace,
      narrow: this.narrow,
      index: this.index,
      path: this.path,
      isStrategy: false,
      badges: this.badges ?? [],
      cards: this.cards ?? [],
      sections: this.sections ?? [],
    });
    return view;
  }

  protected override render() {
    const editor = this.editor;
    if (editor) {
      for (const item of this.items) for (const p of ["width", "left", "top"]) item.style.removeProperty(p);
      return html`${this.builtIn(editor)}`;
    }
    this.built = undefined;
    return html`
      <div class="badges" ?hidden=${!this.badges?.length}>${this.badges}</div>
      <div class="items" @pointerdown=${() => (this.touched = true)}>${this.items}</div>
    `;
  }

  protected override updated(changed: PropertyValues): void {
    for (const key of ["cards", "sections"] as const) {
      if (!changed.has(key)) continue;
      const before = changed.get(key) as HTMLElement[] | undefined;
      // The same items arrive again when one finishes loading
      if (this[key]?.some((item, i) => item !== before?.[i])) this.touched = false;
    }
    this.resizes?.disconnect();
    const box = this.box;
    if (!box) return;
    this.resizes?.observe(box);
    for (const item of this.items) this.resizes?.observe(item);
    this.place();
  }

  private get box(): HTMLElement | null {
    return this.renderRoot.querySelector<HTMLElement>(".items");
  }

  private place(): void {
    const box = this.box;
    if (!box?.clientWidth) return;
    const items = this.items;
    // A section holding only pop-ups is there but takes no space
    const shown = items.map((item) => !item.hidden && item.getBoundingClientRect().height > 0);
    const { count, width, lefts } = columnsFor(box.clientWidth, shown.filter(Boolean).length, this.layout);

    // Heights depend on the width, so set that before measuring
    for (const item of items) item.style.width = `${width}px`;
    const heights = items.map((item, i) => (shown[i] ? Math.ceil(item.getBoundingClientRect().height) : 0));

    const key = `${count}:${shown.join()}`;
    const same = this.kept?.key === key ? this.kept : undefined;
    const settled = same && (this.touched || Date.now() - same.since > SETTLE_MS);
    const columns = settled ? same.columns : fillDown(heights, count, this.layout.gap);
    this.kept = { key, columns, since: same?.since ?? Date.now() };

    const { tops, height } = stack(heights, columns, this.layout.gap);
    items.forEach((item, i) => {
      item.style.left = `${lefts[columns[i]!]}px`;
      item.style.top = `${tops[i]}px`;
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
    .items {
      position: relative;
      margin: 8px;
    }
    .items > * {
      position: absolute;
      box-sizing: border-box;
    }
    .items > *:not([hidden]) {
      display: block;
    }
  `;
}

if (!customElements.get("columns-view")) customElements.define("columns-view", ColumnsView);
