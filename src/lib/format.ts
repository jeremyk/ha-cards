export const titleCase = (s: string | undefined): string =>
  s ? s.charAt(0).toUpperCase() + s.slice(1) : "";

/** A reading with fixed decimals, or an en dash when missing. */
export const reading = (v: number | null, digits = 0): string =>
  v === null ? "–" : v.toFixed(digits);

/** A threshold or setting: whole numbers without decimals, others to one place. */
export const setting = (v: number): string =>
  Number.isInteger(v) ? String(v) : v.toFixed(1);

export const degrees = (v: number | null): string =>
  v === null ? "–" : `${Math.round(v)}°`;

export const clockTime = (date: Date): string =>
  date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

/** A duration in minutes, short: 12m, 3h, 2d. */
export const shortDuration = (minutes: number): string => {
  if (minutes < 60) return `${Math.max(1, Math.round(minutes))}m`;
  if (minutes < 24 * 60) return `${Math.round(minutes / 60)}h`;
  return `${Math.round(minutes / (24 * 60))}d`;
};
