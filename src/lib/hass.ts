// Minimal Home Assistant types: only what the cards use. HA passes far more.

export interface HassEntity {
  entity_id: string;
  state: string;
  attributes: Record<string, unknown>;
  last_changed: string;
  last_updated: string;
}

export interface HomeAssistant {
  states: Record<string, HassEntity | undefined>;
  callService(domain: string, service: string, data?: Record<string, unknown>): Promise<unknown>;
  /** WebSocket command, e.g. recorder statistics. */
  callWS?<T = unknown>(msg: Record<string, unknown>): Promise<T>;
  themes?: { darkMode?: boolean };
  /** The WebSocket connection, for subscriptions such as forecasts. */
  connection?: {
    subscribeMessage<T>(callback: (message: T) => void, message: Record<string, unknown>): Promise<() => Promise<void>>;
  };
}

export interface CardConfig {
  type: string;
  /** Sections to leave out, e.g. `hide: [triggers, unit]`. Each card lists its sections. */
  hide?: string[];
  /** Small title in the card's top-left corner, with an optional icon. */
  title?: string;
  title_icon?: string;
}

const UNAVAILABLE = new Set(["unknown", "unavailable", ""]);

/**
 * Read-only view of entity states at one moment. Card models take one of these
 * instead of `hass`, so they are plain functions that tests can feed fixtures.
 * Every getter tolerates missing or unavailable entities.
 */
export class StateReader {
  constructor(
    private readonly states: HomeAssistant["states"],
    readonly now: number = Date.now(),
  ) {}

  get(entityId: string | undefined): HassEntity | undefined {
    return entityId ? this.states[entityId] : undefined;
  }

  /** The raw state, or undefined when missing/unknown/unavailable. */
  state(entityId: string | undefined): string | undefined {
    const s = this.get(entityId)?.state;
    return s === undefined || UNAVAILABLE.has(s) ? undefined : s;
  }

  is(entityId: string | undefined, value: string): boolean {
    return this.get(entityId)?.state === value;
  }

  isOn(entityId: string | undefined): boolean {
    return this.is(entityId, "on");
  }

  /** The state as a finite number, or null. */
  num(entityId: string | undefined): number | null {
    const v = parseFloat(this.state(entityId) ?? "");
    return Number.isFinite(v) ? v : null;
  }

  attr<T = unknown>(entityId: string | undefined, key: string): T | undefined {
    return this.get(entityId)?.attributes[key] as T | undefined;
  }

  /** A numeric attribute, or null. */
  numAttr(entityId: string | undefined, key: string): number | null {
    const raw = this.attr(entityId, key);
    if (raw === null || raw === undefined || raw === "") return null;
    const v = Number(raw);
    return Number.isFinite(v) ? v : null;
  }

  /** Minutes since the entity's state last changed (0 if unknown). */
  minutesSinceChange(entityId: string | undefined): number {
    const changed = this.get(entityId)?.last_changed;
    return changed ? this.minutesSince(changed) : 0;
  }

  minutesSince(iso: string): number {
    return (this.now - new Date(iso).getTime()) / 60000;
  }

  /** Whole minutes until an ISO time, never negative. */
  minutesUntil(iso: string): number {
    return Math.max(0, Math.ceil((new Date(iso).getTime() - this.now) / 60000));
  }
}

const ENTITY_ID = /^[a-z_]+\.[a-z0-9_]+$/;

/** Every entity id mentioned anywhere in a card config, including nested lists and objects. */
export function entityIdsIn(config: unknown): string[] {
  const ids = new Set<string>();
  const visit = (value: unknown): void => {
    if (typeof value === "string") {
      if (ENTITY_ID.test(value)) ids.add(value);
    } else if (Array.isArray(value)) {
      value.forEach(visit);
    } else if (value && typeof value === "object") {
      Object.values(value).forEach(visit);
    }
  };
  visit(config);
  return [...ids];
}
