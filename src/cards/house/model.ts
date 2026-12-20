import type { StateReader } from "../../lib/hass";
import { rowView, type RowConfig, type RowView } from "../../lib/rows";

export type { RowControl } from "../../lib/rows";
export type HouseRowView = RowView;

export const houseRows = (r: StateReader, rows: RowConfig[]): RowView[] => rows.map((row) => rowView(r, row));
