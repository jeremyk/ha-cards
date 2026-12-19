# ha-cards

Custom Home Assistant dashboard cards, built on a small shared library so each
new card is mostly layout and entity names.

| Card | What it shows |
|---|---|
| `custom:hrv-status-card` | Zehnder HRV fan level and status, boost/away/auto-boost controls, auto-boost triggers, unit health and heat recovery |
| `custom:radiant-zone-card` | A heating zone: room temperature, target stepper, heating status, plus optional boxes, toggles and text lines |

## Install

**HACS (recommended):** HACS → ⋮ → Custom repositories → add
`https://github.com/jeremyk/ha-cards` as type **Dashboard**, then install
**HA Cards**. HACS adds the resource and offers updates for new releases.

**Manual:** download `ha-cards.js` from the latest
[release](https://github.com/jeremyk/ha-cards/releases), put it in
`/config/www/`, and add `/local/ha-cards.js` as a dashboard resource
(type: JavaScript module).

## HRV status card

```yaml
type: custom:hrv-status-card
```

Every entity has a default (see [`src/cards/hrv/config.ts`](src/cards/hrv/config.ts));
override any of them in the card YAML, for example:

```yaml
type: custom:hrv-status-card
people: [person.jeremy, person.grace]
co2: sensor.living_room_co2
```

`compact: true` shows just the status line and Boost / End boost, for a phone
home screen.

The card expects the Home Assistant side to do the thinking: boost logic lives
in automations, thresholds in number helpers, and derived values (heat
recovery, boost type) in template/statistics sensors. The card reads and
displays them.

Tapping any value opens its entity; tapping a trigger box opens the helper
that sets its threshold.

## Radiant zone card

Only `climate` is required. `room`, `demand` and `heating` (a binary sensor that's
on while heat actually flows, e.g. a pump) refine the header; `boxes`, `toggles`
and `lines` add any other entities:

```yaml
type: custom:radiant-zone-card
climate: climate.master_bedroom_thermostat
room: sensor.master_bedroom_room_average
demand: sensor.master_bedroom_thermostat_pi_heating_demand
toggles:
  - entity: input_boolean.master_bedroom_floor_warm
    name: Floor warm
    subtitle: 9:30–11 pm, 6–7:30 am
boxes:
  - entity: input_number.master_bedroom_floor_warm_max
    label: Warm max
lines:
  - entity: input_text.some_status
    label: Plan
```

Quick −/+ presses on the target are collected and sent as one change. Tapping the
temperature opens the thermostat; tapping any box or line opens its entity.

## Development

```sh
npm install
npm run check      # typecheck + tests + build
npm run dev        # rebuild dist/ha-cards.js on change
```

- `src/lib/` — shared pieces: `BaseCard` (config defaults, re-render only when
  a watched entity changes, clock tick, service calls, more-info), `StateReader`
  (safe reads of states/attributes), template helpers (`header`, `boxRow`,
  `toggleButton`, `stat`, …) and shared styles.
- `src/cards/<name>/` — one folder per card: `config.ts` (entities + defaults),
  `model.ts` (pure function from states to what the card shows),
  `<name>.ts` (Lit view).
- `test/` — model tests against fixture states, plus render tests in happy-dom.

### Adding a card

1. Create `src/cards/<name>/` with `config.ts`, `model.ts` and the view.
2. Import it from `src/index.ts`.
3. Add model tests with fixture states.

### Releasing

Push a tag: `git tag v0.2.0 && git push origin v0.2.0`. The release workflow
builds `ha-cards.js` with that version and attaches it to a GitHub release,
which HACS picks up.
