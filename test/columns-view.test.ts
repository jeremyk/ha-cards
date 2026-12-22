import { afterEach, describe, expect, it } from "vitest";
import { ColumnsView } from "../src/views/columns/columns-view";
import { columnsFor, layoutFrom, stack } from "../src/views/columns/model";

const layout = layoutFrom(undefined);

describe("columnsFor", () => {
  it("adds a column only when each can be the minimum width", () => {
    expect(columnsFor(767, 6, layout).count).toBe(1);
    expect(columnsFor(768, 6, layout)).toMatchObject({ count: 2, width: 380 });
    expect(columnsFor(1155, 6, layout).count).toBe(2);
    expect(columnsFor(1156, 6, layout)).toMatchObject({ count: 3, width: 380 });
  });

  it("stops at the maximums and centres what's left", () => {
    expect(columnsFor(2516, 6, layout)).toEqual({ count: 3, width: 500, lefts: [500, 1008, 1516] });
  });

  it("uses the whole width of a phone narrower than the minimum", () => {
    expect(columnsFor(344, 6, layout)).toEqual({ count: 1, width: 344, lefts: [0] });
  });

  it("makes no more columns than cards", () => {
    expect(columnsFor(2000, 1, layout).count).toBe(1);
    expect(columnsFor(2000, 0, layout).count).toBe(1);
  });
});

describe("stack", () => {
  it("puts each card in the shortest column", () => {
    const { cards, height } = stack([150, 400, 300, 250], 3, 8);
    expect(cards.map((c) => c.column)).toEqual([0, 1, 2, 0]);
    expect(cards[3]!.top).toBe(158);
    expect(height).toBe(408);
  });

  it("keeps given columns and only restacks", () => {
    const { cards } = stack([900, 400, 300, 250], 3, 8, [0, 1, 2, 0]);
    expect(cards[3]).toEqual({ column: 0, top: 908 });
  });

  it("gives hidden cards no space", () => {
    expect(stack([0, 100, 0, 50], 1, 8)).toMatchObject({ cards: [{ top: 0 }, { top: 0 }, { top: 108 }, { top: 108 }], height: 158 });
    expect(stack([], 1, 8).height).toBe(0);
  });
});

describe("layoutFrom", () => {
  it("rejects unusable values and lets a wide minimum win", () => {
    expect(() => layoutFrom({ max_columns: 0 })).toThrow("max_columns");
    expect(() => layoutFrom({ min_column_width: "380px" as never })).toThrow("min_column_width");
    expect(layoutFrom({ min_column_width: 600 }).max_column_width).toBe(600);
  });
});

describe("columns-view", () => {
  afterEach(() => document.body.replaceChildren());

  it("keeps cards in order, and hands them to the built-in view while editing", async () => {
    if (!customElements.get("hui-masonry-view")) {
      customElements.define("hui-masonry-view", class extends HTMLElement {});
    }
    const view = new ColumnsView();
    view.setConfig({});
    const cards = [1, 2, 3].map(() => document.createElement("div"));
    view.cards = cards;
    view.lovelace = { editMode: false };
    document.body.append(view);
    await view.updateComplete;
    expect([...view.renderRoot.querySelectorAll(".cards > *")]).toEqual(cards);

    view.lovelace = { editMode: true };
    await view.updateComplete;
    const native = view.renderRoot.querySelector("hui-masonry-view") as unknown as ColumnsView;
    expect(native.cards).toBe(cards);
    native.append(...cards);

    view.lovelace = { editMode: false };
    await view.updateComplete;
    expect([...view.renderRoot.querySelectorAll(".cards > *")]).toEqual(cards);
  });
});
