import { afterEach, describe, expect, it } from "vitest";
import { ColumnsView } from "../src/views/columns/columns-view";
import { columnsFor, fillDown, layoutFrom, stack } from "../src/views/columns/model";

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

describe("fillDown", () => {
  // The Home tab: status, weather, House, Heat, HRV, mini splits
  const home = [103, 283, 264, 209, 227, 260];

  it("runs down each column in order, evenly split", () => {
    expect(fillDown(home, 3, 8)).toEqual([0, 0, 1, 1, 2, 2]);
    expect(fillDown(home, 2, 8)).toEqual([0, 0, 0, 1, 1, 1]);
    expect(fillDown(home, 1, 8)).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it("uses the other columns when one card is very tall", () => {
    expect(fillDown([900, 100, 100], 3, 8)).toEqual([0, 1, 2]);
  });

  it("leaves a spare column empty on the right, not the left", () => {
    // The Outside tab: two sections and one that holds only pop-ups
    expect(fillDown([276, 346, 0], 3, 16).slice(0, 2)).toEqual([0, 1]);
  });

  it("gives every card a column, hidden ones included", () => {
    expect(fillDown([0, 100, 0, 100, 0], 2, 8)).toHaveLength(5);
    expect(fillDown([0, 0], 1, 8)).toEqual([0, 0]);
    expect(fillDown([], 1, 8)).toEqual([]);
  });
});

describe("stack", () => {
  it("puts each card under the one before it in its column", () => {
    expect(stack([150, 400, 300], [0, 0, 1], 8)).toEqual({ tops: [0, 158, 0], height: 558 });
  });

  it("measures the page when a column is empty", () => {
    expect(stack([276, 346], [1, 2], 16).height).toBe(346);
  });

  it("gives hidden cards no space", () => {
    expect(stack([0, 100, 0, 50], [0, 0, 0, 0], 8)).toEqual({ tops: [0, 0, 108, 108], height: 158 });
    expect(stack([], [], 8).height).toBe(0);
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

  it("stacks whole sections, and loads the built-in sections editor when it's needed", async () => {
    if (!customElements.get("hui-view")) customElements.define("hui-view", class extends HTMLElement {});
    const view = new ColumnsView();
    view.setConfig({ sections: [{}, {}], layout: { max_columns: 2 } });
    const sections = [1, 2].map(() => document.createElement("div"));
    view.cards = [];
    view.sections = sections;
    view.lovelace = { editMode: false };
    document.body.append(view);
    await view.updateComplete;
    expect([...view.renderRoot.querySelectorAll(".items > *")]).toEqual(sections);
    sections[0]!.style.width = "380px";

    // Not loaded yet: keep showing the sections and ask Home Assistant to load it
    view.lovelace = { editMode: true };
    await view.updateComplete;
    expect(view.renderRoot.querySelector("hui-view")).not.toBeNull();
    expect(view.renderRoot.querySelectorAll(".items > *")).toHaveLength(2);

    const configs: unknown[] = [];
    customElements.define(
      "hui-sections-view",
      class extends HTMLElement {
        setConfig(config: unknown) {
          configs.push(config);
        }
      },
    );
    await customElements.whenDefined("hui-sections-view");
    await new Promise((done) => setTimeout(done));
    await view.updateComplete;
    const editor = view.renderRoot.querySelector("hui-sections-view") as unknown as ColumnsView;
    expect(editor.sections).toBe(sections);
    expect(configs[0]).toMatchObject({ max_columns: 2 });
    expect(sections[0]!.style.width).toBe("");
    expect(view.renderRoot.querySelector("hui-view")).toBeNull();
  });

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
    expect([...view.renderRoot.querySelectorAll(".items > *")]).toEqual(cards);

    view.lovelace = { editMode: true };
    await view.updateComplete;
    const native = view.renderRoot.querySelector("hui-masonry-view") as unknown as ColumnsView;
    expect(native.cards).toBe(cards);
    native.append(...cards);

    view.lovelace = { editMode: false };
    await view.updateComplete;
    expect([...view.renderRoot.querySelectorAll(".items > *")]).toEqual(cards);
  });
});
