import { html, nothing, type TemplateResult } from "lit";

// Small template helpers shared by all cards. Styles live in componentStyles.

export type Tone = "success" | "warning" | "info" | "danger" | "neutral";
export type Level = "ok" | "soon" | "bad";

type Tap = () => void;

/** Round icon badge, title with a small aside, status line, optional chip. */
export function header(opts: {
  icon: string;
  tone: Tone;
  title: string;
  aside?: string;
  headline: string;
  detail?: string;
  chip?: TemplateResult;
  /** Tapping the badge or title (e.g. to open the main entity). */
  onTap?: Tap;
}): TemplateResult {
  return html`
    <div class="header" style="--tone: var(--tone-${opts.tone})">
      <div class="badge ${opts.onTap ? "tap" : ""}" @click=${opts.onTap}><ha-icon .icon=${opts.icon}></ha-icon></div>
      <div class="header-text ${opts.onTap ? "tap" : ""}" @click=${opts.onTap}>
        <div class="title">
          ${opts.title}${opts.aside ? html`<span class="aside">${opts.aside}</span>` : nothing}
        </div>
        <div class="status-line">
          <b>${opts.headline}</b>${opts.detail ? ` · ${opts.detail}` : nothing}
        </div>
      </div>
      ${opts.chip ?? nothing}
    </div>
  `;
}

export function chip(tone: Tone, text: string): TemplateResult {
  return html`<span class="chip" style="--chip-tone: var(--tone-${tone})">${text}</span>`;
}

export function actionButton(opts: {
  icon: string;
  label: string;
  onTap: Tap;
  disabled?: boolean;
}): TemplateResult {
  return html`
    <button class="button" ?disabled=${opts.disabled} @click=${opts.onTap}>
      <ha-icon .icon=${opts.icon}></ha-icon>${opts.label}
    </button>
  `;
}

export function toggleButton(opts: {
  title: string;
  subtitle?: string;
  checked: boolean;
  onTap: Tap;
  /** Span both columns of the button grid. */
  wide?: boolean;
  /** Greyed out and shown off, e.g. while its entity is offline. */
  disabled?: boolean;
}): TemplateResult {
  const on = opts.checked && !opts.disabled;
  return html`
    <button
      class="button toggle ${opts.wide ? "wide" : ""}"
      role="switch"
      aria-checked=${on ? "true" : "false"}
      ?disabled=${opts.disabled}
      @click=${opts.onTap}
    >
      <span>${opts.title}${opts.subtitle ? html`<br /><small>${opts.subtitle}</small>` : nothing}</span>
      <span class="switch ${on ? "on" : ""}"></span>
    </button>
  `;
}

export interface BoxData {
  label?: string;
  value: string;
  hint?: string;
  active: boolean;
  /** Smaller single-line box (no label/hint). */
  compact?: boolean;
  /** Stay at full opacity when the row is paused. */
  keep?: boolean;
  /** Highlight color when active (default: warning yellow). */
  tone?: Tone;
  /** The label is the main text (a name), with no value line unless one is given. */
  named?: boolean;
  onTap?: Tap;
}

/** A row of equal boxes; active ones get a faint highlight. Fewer than `minColumns` boxes keep their size. */
export function boxRow(boxes: BoxData[], opts: { paused?: boolean; minColumns?: number } = {}): TemplateResult {
  const columns = Math.max(boxes.length, opts.minColumns ?? 3);
  return html`
    <div class="box-row ${opts.paused ? "paused" : ""}" style="--boxes: ${columns}">
      ${boxes.map(
        (b) => html`
          <div
            class="box ${b.active ? "active" : ""} ${b.compact ? "compact" : ""} ${b.keep ? "keep" : ""} ${b.named ? "named" : ""}"
            style=${b.tone ? `--box-tone: var(--tone-${b.tone})` : ""}
            @click=${b.onTap}
          >
            ${b.label ? html`<span class="label">${b.label}</span>` : nothing}
            ${b.value ? html`<span class="value">${b.value}</span>` : nothing}
            ${b.hint ? html`<span class="hint">${b.hint}</span>` : nothing}
          </div>
        `,
      )}
    </div>
  `;
}

/** − value + control, e.g. a target temperature. */
export function stepper(opts: {
  value: string;
  label?: string;
  onDown: Tap;
  onUp: Tap;
  disabled?: boolean;
  pending?: boolean;
}): TemplateResult {
  return html`
    <div class="stepper ${opts.pending ? "pending" : ""}">
      <button class="step" aria-label="Lower" ?disabled=${opts.disabled} @click=${opts.onDown}>−</button>
      <span class="step-value">
        ${opts.label ? html`<small>${opts.label}</small>` : nothing}${opts.value}
      </span>
      <button class="step" aria-label="Raise" ?disabled=${opts.disabled} @click=${opts.onUp}>+</button>
    </div>
  `;
}

/** Label + text rows, each opening its entity. */
export function textLines(lines: Array<{ label: string; text: string; onTap: Tap }>): TemplateResult {
  return html`${lines.map(
    (l) => html`
      <div class="info-row line tap" @click=${l.onTap}>
        <span class="row-label">${l.label}</span><span class="line-text">${l.text}</span>
      </div>
    `,
  )}`;
}

/** A row of pill buttons with one selected, e.g. a mode or fan speed. */
export function segmented(opts: {
  label?: string;
  options: Array<{ label: string; active: boolean; onTap: Tap }>;
  /** Greyed out with nothing selected, e.g. while the device is offline. */
  disabled?: boolean;
}): TemplateResult {
  return html`
    <div class="segmented">
      ${opts.label ? html`<span class="row-label">${opts.label}</span>` : nothing}
      <div class="segments" style="--segments: ${opts.options.length}">
        ${opts.options.map(
          (o) => html`<button
            class="segment ${o.active && !opts.disabled ? "on" : ""}"
            aria-pressed=${o.active && !opts.disabled ? "true" : "false"}
            ?disabled=${opts.disabled}
            @click=${o.onTap}
          >
            ${o.label}
          </button>`,
        )}
      </div>
    </div>
  `;
}

/** Text that opens something when tapped. */
export function tappable(text: string, onTap: Tap, cls = ""): TemplateResult {
  return html`<span class="tap ${cls}" @click=${onTap}>${text}</span>`;
}

/** Colored dot followed by tappable text. */
export function stat(level: Level, text: string, onTap: Tap): TemplateResult {
  return html`<span class="stat"><span class="dot ${level}"></span>${tappable(text, onTap)}</span>`;
}

/**
 * One row of a list card: round icon badge in the row's tone, name and a short
 * status line, then whatever goes on the right (a reading, a switch, a button).
 */
export function listRow(opts: {
  icon: string;
  tone: Tone;
  name: string;
  detail?: string;
  onTap?: Tap;
  trailing?: unknown;
}): TemplateResult {
  return html`
    <div class="list-row" style="--tone: var(--tone-${opts.tone})">
      <div class="list-badge tap" @click=${opts.onTap}><ha-icon .icon=${opts.icon}></ha-icon></div>
      <div class="list-text" @click=${opts.onTap}>
        <div class="list-name">${opts.name}</div>
        ${opts.detail ? html`<div class="list-detail">${opts.detail}</div>` : nothing}
      </div>
      ${opts.trailing ?? nothing}
    </div>
  `;
}

/** A bare on/off switch for the end of a row; `disabled` greys it out and shows it off. */
export function rowSwitch(opts: { checked: boolean; label: string; onTap: Tap; disabled?: boolean }): TemplateResult {
  const on = opts.checked && !opts.disabled;
  return html`
    <button
      class="row-switch"
      role="switch"
      aria-label=${opts.label}
      aria-checked=${on ? "true" : "false"}
      ?disabled=${opts.disabled}
      @click=${opts.onTap}
    >
      <span class="switch ${on ? "on" : ""}"></span>
    </button>
  `;
}

/** A small rounded text button for the end of a row; `armed` marks a tap waiting to be confirmed. */
export function pillButton(opts: { label: string; onTap: Tap; armed?: boolean; disabled?: boolean }): TemplateResult {
  return html`<button class="pill ${opts.armed ? "armed" : ""}" ?disabled=${opts.disabled} @click=${opts.onTap}>${opts.label}</button>`;
}
