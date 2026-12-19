/**
 * Collects quick successive changes per key (e.g. −/+ presses on a target) and
 * sends only the last value once presses stop. Shows the pending value meanwhile.
 */
export class PendingValues {
  private values = new Map<string, number>();
  private timers = new Map<string, ReturnType<typeof setTimeout>>();

  constructor(
    private readonly send: (key: string, value: number) => void,
    private readonly onChange: () => void,
    private readonly delayMs = 900,
  ) {}

  get(key: string): number | undefined {
    return this.values.get(key);
  }

  set(key: string, value: number): void {
    this.values.set(key, value);
    clearTimeout(this.timers.get(key));
    this.timers.set(
      key,
      setTimeout(() => {
        const latest = this.values.get(key);
        this.values.delete(key);
        this.timers.delete(key);
        if (latest !== undefined) this.send(key, latest);
        this.onChange();
      }, this.delayMs),
    );
    this.onChange();
  }

  /** Drop anything not yet sent (e.g. when the card is removed). */
  clear(): void {
    this.timers.forEach((t) => clearTimeout(t));
    this.timers.clear();
    this.values.clear();
  }
}
