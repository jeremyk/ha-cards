import { css } from "lit";

/**
 * Shared look. Colors come from the HA theme where it defines them, so cards
 * follow light/dark mode. Tones: success, warning, info, danger, neutral.
 */
export const baseStyles = css`
  :host {
    --tone-success: var(--success-color, #43a047);
    --tone-warning: var(--warning-color, #ffa600);
    --tone-info: var(--info-color, #039be5);
    --tone-danger: var(--error-color, #db4437);
    --tone-neutral: var(--secondary-text-color);
    --subtle-bg: var(--secondary-background-color);
    --faint-line: color-mix(in srgb, var(--divider-color) 60%, transparent);
  }
  ha-card {
    padding: 16px;
  }
  .card-title {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: -2px 0 10px;
    font-size: 13px;
    font-weight: 500;
    letter-spacing: 0.02em;
    color: var(--secondary-text-color);
    --mdc-icon-size: 16px;
  }
  .card-title-aside {
    margin-left: auto;
    font-weight: 400;
    letter-spacing: 0;
  }
  .muted {
    color: var(--secondary-text-color);
  }
  .tap {
    cursor: pointer;
  }
  .divider {
    border-top: 1px solid var(--divider-color);
  }
`;

export const componentStyles = css`
  /* Header: round icon badge, title + status line, chip on the right */
  .header {
    display: flex;
    align-items: center;
    gap: 14px;
  }
  .badge {
    width: 48px;
    height: 48px;
    border-radius: 50%;
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--tone);
    background: color-mix(in srgb, var(--tone) 18%, transparent);
  }
  .header-text {
    flex: 1;
    min-width: 0;
  }
  .title {
    font-size: 22px;
    font-weight: 500;
    line-height: 1.2;
  }
  .title .aside {
    font-size: 13px;
    font-weight: 400;
    color: var(--secondary-text-color);
    margin-left: 8px;
  }
  .status-line {
    color: var(--secondary-text-color);
    font-size: 14px;
  }
  .status-line b {
    color: var(--primary-text-color);
    font-weight: 500;
  }

  /* Chip */
  .chip {
    align-self: flex-start;
    font-size: 12px;
    padding: 3px 10px;
    border-radius: 8px;
    color: var(--chip-tone, var(--secondary-text-color));
    background: color-mix(in srgb, var(--chip-tone, var(--secondary-text-color)) 15%, transparent);
  }

  /* Buttons and toggles in a two-column grid */
  .button-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
    margin-top: 14px;
  }
  .button {
    all: unset;
    box-sizing: border-box;
    cursor: pointer;
    padding: 10px 12px;
    border-radius: 12px;
    border: 1px solid var(--divider-color);
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 14px;
  }
  .button:hover {
    background: var(--subtle-bg);
  }
  .button:focus-visible {
    outline: 2px solid var(--primary-color);
  }
  .button[disabled] {
    opacity: 0.45;
    cursor: default;
  }
  .toggle {
    justify-content: space-between;
    line-height: 1.25;
  }
  .toggle small {
    color: var(--secondary-text-color);
    font-size: 12px;
  }
  /* Own switch visual, so nothing depends on HA's internal ha-switch element */
  .switch {
    flex: none;
    width: 34px;
    height: 20px;
    border-radius: 10px;
    background: var(--disabled-color, #bdbdbd);
    position: relative;
    transition: background 0.15s;
  }
  .switch::after {
    content: "";
    position: absolute;
    top: 2px;
    left: 2px;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: #fff;
    transition: transform 0.15s;
  }
  .switch.on {
    background: var(--switch-checked-color, var(--primary-color));
  }
  .switch.on::after {
    transform: translateX(14px);
  }

  /* List rows (listRow, rowSwitch, pillButton) */
  .list-row {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 0;
  }
  .list-row + .list-row {
    border-top: 1px solid var(--faint-line);
  }
  .list-badge {
    width: 34px;
    height: 34px;
    border-radius: 50%;
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--tone);
    background: color-mix(in srgb, var(--tone) 18%, transparent);
    --mdc-icon-size: 20px;
  }
  .list-text {
    flex: 1;
    min-width: 0;
    cursor: pointer;
  }
  .list-name {
    font-size: 15px;
    font-weight: 500;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .list-detail {
    font-size: 12.5px;
    color: var(--secondary-text-color);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .row-switch {
    all: unset;
    display: flex;
    align-items: center;
    flex: none;
    cursor: pointer;
    padding: 8px 0 8px 8px;
  }
  .row-switch:focus-visible .switch {
    outline: 2px solid var(--primary-color);
    outline-offset: 2px;
  }
  .pill {
    all: unset;
    box-sizing: border-box;
    flex: none;
    cursor: pointer;
    min-width: 64px;
    text-align: center;
    font-size: 13px;
    padding: 6px 14px;
    border-radius: 16px;
    border: 1px solid var(--divider-color);
  }
  .pill:hover {
    background: var(--subtle-bg);
  }
  .pill:focus-visible {
    outline: 2px solid var(--primary-color);
  }
  .pill.armed {
    border-color: var(--tone-warning);
    background: color-mix(in srgb, var(--tone-warning) 20%, transparent);
  }

  /* Row of equal metric boxes */
  .box-row {
    display: grid;
    grid-template-columns: repeat(var(--boxes, 5), minmax(0, 1fr));
    gap: 6px;
    margin-top: 12px;
  }
  .box {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 6px 2px;
    border-radius: 10px;
    background: var(--subtle-bg);
    text-align: center;
    cursor: pointer;
  }
  .box .label {
    font-size: 11px;
    color: var(--secondary-text-color);
  }
  .box .value {
    font-size: 15px;
    font-weight: 500;
    line-height: 1.3;
  }
  .box.compact .value {
    font-size: 13px;
  }
  .box .hint {
    font-size: 10.5px;
    color: var(--secondary-text-color);
    white-space: nowrap;
  }
  .box.named {
    min-height: 44px;
  }
  .box.named .label {
    font-size: 13px;
    font-weight: 500;
    color: var(--primary-text-color);
  }
  .box.active {
    background: color-mix(in srgb, var(--box-tone, var(--tone-warning)) 22%, transparent);
  }
  .group-label {
    font-size: 11px;
    color: var(--secondary-text-color);
    margin: 10px 0 -6px 2px;
  }
  .group-label:first-of-type {
    margin-top: 0;
  }
  .box-row.paused .box:not(.keep) {
    opacity: 0.45;
  }

  /* Status dots */
  .stat {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    flex: none;
  }
  .dot.ok {
    background: var(--tone-success);
  }
  .dot.soon {
    background: var(--tone-warning);
  }
  .dot.bad {
    background: var(--tone-danger);
  }

  /* Compact info block: a row of stats, then a grid with a faint divider column */
  .info {
    margin-top: 12px;
    padding-top: 10px;
    border-top: 1px solid var(--divider-color);
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 13px;
  }
  .info-row {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
    padding: 2px 0;
  }
  .info-row.stats {
    gap: 18px;
    padding-bottom: 4px;
  }
  .info-grid {
    display: grid;
    grid-template-columns: 1fr auto;
    column-gap: 12px;
  }
  .info-side {
    display: flex;
    align-items: center;
    padding: 2px 0 2px 12px;
    border-left: 1px solid var(--faint-line);
  }
  .row-label {
    color: var(--secondary-text-color);
    width: 46px;
    flex: none;
  }
  .info-row.line {
    flex-wrap: nowrap;
  }
  .line-text {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* − value + stepper */
  .stepper {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    align-self: center;
  }
  .step {
    all: unset;
    cursor: pointer;
    width: 32px;
    height: 32px;
    border-radius: 50%;
    border: 1px solid var(--divider-color);
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 18px;
    line-height: 1;
  }
  .step:hover {
    background: var(--subtle-bg);
  }
  .step[disabled] {
    opacity: 0.35;
    cursor: default;
  }
  .step-value {
    min-width: 44px;
    text-align: center;
    font-size: 15px;
    font-weight: 500;
    display: flex;
    flex-direction: column;
    line-height: 1.15;
  }
  .step-value small {
    font-size: 10.5px;
    font-weight: 400;
    color: var(--secondary-text-color);
  }
  .stepper.pending .step-value {
    color: var(--primary-color);
  }

  /* Pill button rows (mode, fan speed) */
  .segmented {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-top: 10px;
    font-size: 13px;
  }
  .segments {
    flex: 1;
    display: grid;
    grid-template-columns: repeat(var(--segments, 4), minmax(0, 1fr));
    gap: 4px;
  }
  .segment {
    all: unset;
    cursor: pointer;
    box-sizing: border-box;
    padding: 6px 2px;
    border-radius: 8px;
    border: 1px solid var(--divider-color);
    text-align: center;
    font-size: 12px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .segment:hover {
    background: var(--subtle-bg);
  }
  .segment.on {
    border-color: transparent;
    color: var(--text-primary-color, #fff);
    background: var(--primary-color);
  }

  /* Controls for something offline: greyed out, no hover */
  .segment[disabled],
  .row-switch[disabled],
  .pill[disabled] {
    opacity: 0.45;
    cursor: default;
  }
  .button[disabled]:hover,
  .segment[disabled]:hover,
  .pill[disabled]:hover {
    background: none;
  }

  /* Single toggle spanning both columns */
  .button-grid .wide {
    grid-column: 1 / -1;
  }
`;
