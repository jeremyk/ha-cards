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

/**
 * Split the cards, in order, into columns of similar height: down the first
 * column, then the next. Picks the split with the smallest sum of squared column
 * heights, leaving any spare columns empty on the right. Cards with no height
 * (hidden) take no space or gap.
 */
export function fillDown(heights: number[], count: number, gap: number): number[] {
  const n = heights.length;
  // best[i]: cheapest way to place cards i and up in the columns handled so far
  let best = new Array<number>(n + 1).fill(Infinity);
  best[n] = 0;
  const ends: number[][] = [];
  for (let column = count - 1; column >= 0; column--) {
    const next = [...best];
    const end = Array.from({ length: n + 1 }, (_, i) => i);
    for (let from = 0; from < n; from++) {
      let height = 0;
      for (let to = from + 1; to <= n; to++) {
        if (heights[to - 1]! > 0) height += heights[to - 1]! + gap;
        const cost = height ** 2 + best[to]!;
        // On a tie, fill this column rather than leave it empty
        if (cost < next[from]! || (cost === next[from] && end[from] === from)) {
          next[from] = cost;
          end[from] = to;
        }
      }
    }
    best = next;
    ends[column] = end;
  }
  const columns: number[] = [];
  for (let column = 0; column < count; column++) {
    const to = ends[column]![columns.length]!;
    while (columns.length < to) columns.push(column);
  }
  return columns;
}

/** Stack each card under the previous one in its column. */
export function stack(heights: number[], columns: number[], gap: number): { tops: number[]; height: number } {
  const ends: number[] = [];
  const tops = heights.map((height, i) => {
    const column = columns[i]!;
    const top = ends[column] ?? 0;
    if (height > 0) ends[column] = top + height + gap;
    return top;
  });
  return { tops, height: Math.max(0, ...Array.from(ends, (end) => (end ?? 0) - gap)) };
}
