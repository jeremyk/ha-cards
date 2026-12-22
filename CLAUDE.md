# ha-cards — working notes

Custom Lovelace cards for Jeremy's Home Assistant, one bundle (`dist/ha-cards.js`).

## Conventions

- **Logic in Home Assistant, display in the card.** Thresholds are helpers, derived
  values are template/statistics sensors, behaviour is automations. A card reads them;
  it doesn't duplicate rules. If a card needs a number HA doesn't have, add a sensor.
- **Model / view split.** Each card's `model.ts` is a pure function of a `StateReader`
  and the config, returning plain data. The Lit view only lays it out. Put new logic in
  the model and cover it with tests in `test/`.
- **Tolerate missing entities.** Use `StateReader` getters (they return `undefined`/`null`
  for missing, unknown or unavailable) and show `–` rather than throwing.
- **Shared pieces first.** Reuse `src/lib/components.ts` and `styles.ts`; add a new
  helper there when a second card would want it. Use theme CSS variables, not fixed colors.
- **No HA internals** beyond `ha-card` and `ha-icon` (e.g. no `ha-switch`; there is a
  CSS switch in the shared styles). One exception: `columns-view` hands edit mode to
  `hui-masonry-view` or `hui-sections-view`, and shows its normal layout without them.
- Entity ids and defaults live in each card's `config.ts`; every key is overridable in YAML.
- Keep text short and plain; Jeremy mostly views dashboards on his phone (~360px wide).

## Checks

`npm run check` (typecheck, Vitest, build) must pass before committing. Releases: push a
`v*` tag; the workflow builds and attaches `ha-cards.js` for HACS.

## Git

Never attribute Claude in commits, pull requests or their descriptions (no
Co-Authored-By, session links or "Generated with" lines).
