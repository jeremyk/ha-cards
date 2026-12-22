/** The view's `layout:` settings, all in px except max_columns. */
export interface ColumnsLayout {
  /** A column is added only when every column can be at least this wide. */
  min_column_width: number;
  max_column_width: number;
  max_columns: number;
  gap: number;
}

export const DEFAULT_LAYOUT: ColumnsLayout = {
  min_column_width: 380,
  max_column_width: 500,
  max_columns: 3,
  gap: 8,
};

/** Fill in defaults and reject values that can't make a layout. */
export function layoutFrom(config: Partial<ColumnsLayout> | undefined): ColumnsLayout {
  const layout = { ...DEFAULT_LAYOUT, ...config };
  const least = { min_column_width: 1, max_column_width: 1, max_columns: 1, gap: 0 };
  for (const key of Object.keys(least) as Array<keyof ColumnsLayout>) {
    const value = layout[key];
    if (typeof value !== "number" || !(value >= least[key])) {
      throw new Error(`layout.${key} must be a number, ${least[key]} or more`);
    }
  }
  layout.max_columns = Math.floor(layout.max_columns);
  // A wider minimum wins over the default maximum
  layout.max_column_width = Math.max(layout.max_column_width, layout.min_column_width);
  return layout;
}

export interface Columns {
  count: number;
  width: number;
  /** Left edge of each column; the set is centred in the view. */
  lefts: number[];
}

/** How many columns fit, and where. Never more columns than cards to put in them. */
export function columnsFor(available: number, cards: number, layout: ColumnsLayout): Columns {
  const { min_column_width: min, max_column_width: max, gap } = layout;
  const fit = Math.floor((available + gap) / (min + gap));
  const count = Math.max(1, Math.min(fit, layout.max_columns, cards));
  const width = Math.min(max, Math.floor((available - gap * (count - 1)) / count));
  const start = Math.max(0, Math.floor((available - (width * count + gap * (count - 1))) / 2));
  return { count, width, lefts: Array.from({ length: count }, (_, i) => start + i * (width + gap)) };
}

export interface Placement {
  column: number;
  top: number;
}

/**
 * Stack cards in order, each in the column that is shortest so far (the leftmost
 * on a tie). Pass `keep` to leave cards in the columns they already have and only
 * restack them. Cards with no height (hidden) take no space or gap.
 */
export function stack(
  heights: number[],
  count: number,
  gap: number,
  keep?: number[],
): { cards: Placement[]; height: number } {
  const ends = new Array<number>(count).fill(0);
  const cards = heights.map((height, i) => {
    const column = keep?.[i] ?? ends.indexOf(Math.min(...ends));
    const top = ends[column]!;
    if (height > 0) ends[column] = top + height + gap;
    return { column, top };
  });
  return { cards, height: Math.max(0, Math.max(...ends) - gap) };
}
