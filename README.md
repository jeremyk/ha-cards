# ha-cards

Custom Home Assistant dashboard cards, built on a small shared library so each
new card is mostly layout and entity names.

| Card | What it shows |
|---|---|
| `custom:hrv-status-card` | Zehnder HRV fan level and status, boost/away/auto-boost controls, auto-boost triggers, unit health and heat recovery |
| `custom:climate-zone-card` | One climate zone (radiant thermostat or mini split): room temperature, target stepper, status, plus optional boxes, toggles and text lines. `radiant-zone-card` is the same card under its original name |
| `custom:climate-zones-card` | Several zones in one card, one row each: name and status, room temperature, target −/+ |
| `custom:thermostat-dial-card` | One thermostat as a display-only dial: room temperature in the middle, target and setback (aim) markers, a glowing heat band while heating; target −/+ in the bottom of the arc |
| `custom:presence-card` | Who's home and which rooms are occupied, with how long |
| `custom:hot-water-card` | Hot water recirculation: what the pump is doing and why, on/off and schedule switches, readings, setpoints |
| `custom:house-controls-card` | Things around the house, one row each: status, how long, and a switch or Open/Close button |
| `custom:space-card` | A place and what runs in it (garage, van, the house's power): big readings, a one-line verdict, device rows, power bars, settings, energy table |
| `custom:home-weather-card` | Condensed weather: now, your own reading beside it, a one-line outlook (rain, snow mix, wind), NWS alerts, and Days / Rain / Radar panels |
| `custom:attention-card` | What needs attention, one line each (leak, door open, boost running), or "All clear", with an optional row of summary tiles on top (alarm, lights, locks, people) |
| `custom:alarm-card` | The house alarm: one big status (Off, Arming, Partial, Full, Entry delay, Triggered), a doors chip, an Off / Partial / Full control that disables modes that can't be turned on yet, and a row per entry point with its door and lock state |

Every card takes an optional small `title:` (with `title_icon:`) in its top-left
corner, and `hide:` with a list of its sections, so the same card can be
full on one dashboard and slim on another:

| Card | Sections |
|---|---|
| hrv-status-card | `buttons`, `toggles`, `triggers`, `unit` (`compact: true` = hide toggles, triggers, unit) |
| climate-zone-card | `modes`, `fans`, `toggles`, `boxes`, `lines` |
| climate-zones-card | `outdoor` |
| thermostat-dial-card | `modes`, `lines` |
| hot-water-card | `toggle`, `schedule`, `readings`, `setpoints` |
| presence-card | `people`, `rooms` |
| space-card | `readings`, `verdict`, `bars`, `rows`, `settings`, `energy` |
| alarm-card | `doors`, `modes`, `last`, `entries` |

When something a card controls goes offline (unavailable or unknown in Home
Assistant), its row or header says **Offline** in grey and its controls stay
where they are, greyed out and disabled, until it comes back. The HRV card is the
exception: its boosts fall back to the Shelly, so its controls keep working.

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

## Climate zone card

Only `climate` is required. `room`, `demand` and `heating` (a binary sensor that's
on while heat actually flows, e.g. a pump) refine the header; `boxes`, `toggles`
and `lines` add any other entities:

```yaml
type: custom:climate-zone-card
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

Mini splits work too: when a unit doesn't report what it's doing, the status
shows its mode and fan (`Heat · fan medium`). `hvac_modes` and `fan_modes` add
rows of buttons (a list, or `true` for everything the unit offers):

```yaml
hvac_modes: [off, heat, cool, fan_only, dry]
fan_modes: true
```

## Climate zones card

```yaml
type: custom:climate-zones-card
outdoor: weather.forecast_home   # sensor or weather entity, optional
zones:
  - name: First floor
    climate: climate.first_floor
    room: sensor.first_floor_room_average
    heating: binary_sensor.first_floor_pump_on
  - name: Garage
    climate: climate.garage_mini_split
    icon: mdi:garage
```

Each zone takes the same `climate`, `room`, `demand`, `heating` and `icon` keys
as the single-zone card. Off zones show no stepper; tapping a row opens the
thermostat.

## Thermostat dial card

```yaml
type: custom:thermostat-dial-card
climate: climate.first_floor
room: sensor.first_floor_room_average
heating: binary_sensor.first_floor_pump_on
aim: sensor.first_floor_room_aim         # optional: the target the controller really uses
reason: sensor.first_floor_heat_reason   # optional: e.g. "away −2.6°F" in the dial centre
dial_min: 62                             # temperatures at the dial's ends (default 62–78)
dial_max: 78
lines:
  - entity: input_text.first_floor_direct_plan
    label: Plan
```

The dial only shows readings. The room temperature is the big number and a tick on the arc.
The room tick is white, like the room number. The target is a bar that stays inside the track, in the status colour (orange heating, green idle, blue cooling), as is the target number between − and +. While heat is flowing, the room-to-target stretch is an orange
band and the dial glows. When `aim` differs from the target (a setback, Power Save), it gets
its own bar, the gap is shaded, "aiming 69.4°" shows under the status, and the heat
band runs only up to the aim; the `reason` shows under that. While set back, the aim bar takes the
status colour (it is what the heat works toward) and the normal target turns blue. The dial's end temperatures sit
in the rounded ends of the arc, the target is set with − / + in the open bottom of the arc,
and the `title` sits in the top-left corner beside the arc. Tapping the dial opens the thermostat. It takes the zone card's other keys too (`demand`, `icon`,
`hvac_modes`, `lines`).

## Hot water card

```yaml
type: custom:hot-water-card
hide: [schedule, readings, setpoints]   # e.g. for a phone home screen
```

The Shelly script decides when the pump runs; the card explains it from the
same readings: Recirculating, Ready (return above the start point), Holding
(Navien flow shows a tap open) or Starting. `idle_draw_gpm` and `run_draw_gpm`
mirror the script's draw thresholds and only affect the status text.

## House controls card

One row per thing: an icon colored by state, the name, a short status line with
how long it's been that way, and a control on the right. Row types:

- **switch** (default): any on/off entity. `reading` adds a value while it's on,
  e.g. a statistics sensor averaging the plug's power.
- **cover** (picked automatically for `cover.*`): Open / Close, and Stop while
  moving if the cover supports it. `confirm` (default true) wants a second tap,
  shown as "Open?", within 4 seconds.
- **hot-water**: the hot water card as one row (state and return temperature,
  on/off). Takes any hot-water-card key.
- **status**: something that runs on its own, e.g. a dehumidifier. `active` is
  the on-while-running sensor, `online` an optional connectivity sensor, and
  `readings` adds values to the status ("Idle · 3 W", "Off · tank 0%").
- **climate**: a thermostat's state and target ("Heat to 62.5°") plus `readings`.

A switch row can also take `entities:` to switch several together (all off if
any is on); give them a `name` to group the status ("Side lights on · shop off").
`subtitle:` replaces the "On · 3h" text and `tone:` sets the on color.

```yaml
type: custom:house-controls-card
title: House
title_icon: mdi:home
rows:
  - type: hot-water
  - name: Espresso
    entity: switch.espresso_lever
    icon: mdi:coffee
    reading: sensor.espresso_power_15_min
    reading_label: avg
  - name: Garage door
    entity: cover.garage_door
```

## Space card

A place and what runs in it. Every section is optional; they show in this
order: title row (with `aside` on the right), `readings` (up to three, big),
`verdict`, `bars`, `rows` (the house-controls row types), `settings` (−/+,
folded until tapped unless `settings_open: true`) and `energy`.

```yaml
type: custom:space-card
title: Garage
aside: { entity: sensor.outside_dew_point, label: Outside dew point }
readings:
  - { entity: sensor.garage_humidity, label: Humidity }
  - { entity: sensor.garage_temperature, label: Temperature }
verdict:                    # {diff} is the gap in the reading's unit
  value: sensor.garage_grain_depression
  against: 0                # an entity or a number
  above: { text: Drier than outside by {diff}, tone: success }
  below: { text: Wetter than outside by {diff}, tone: warning }
rows:
  - type: status
    name: Dehumidifier
    entity: sensor.dehumidifier_power
    active: binary_sensor.dehumidifier_running
    readings: [{ entity: sensor.dehumidifier_power }]
  - { type: climate, name: Mini split, entity: climate.garage_mini_split }
settings:
  - { entity: input_number.heat_on_below, label: Heat below }
energy:
  columns: [Today, Month]
  rows:
    - name: Mini split
      values: [sensor.mini_split_energy_today, sensor.mini_split_energy_this_month]
```

`bars` ranks power use, largest first, and folds the rest into "N more" (tap
to unfold); `other` adds a dimmed remainder such as unmonitored power:

```yaml
bars:
  show: 8
  items:
    - { entity: sensor.fridge_power, name: Fridge }
  other: { entity: sensor.balance_power, name: Unmonitored }
```

An energy value can also be a rolling total from Home Assistant's long-term
statistics, which are kept indefinitely (state history isn't), e.g. the last 30
days of a meter: `{ entity: sensor.heater_energy_total, days: 30 }`. Add
`minus: sensor.other_meter` to subtract a second meter over the same window,
e.g. a plug-metered load from the circuit it's on.

A hero reading with `show_unit: false` drops its unit ("31.4" over "kWh today").

## Home weather card

The weather entity's conditions, your own outdoor sensor beside them, a line
about the next 24 hours ("Dry until about 8 am, then rain · .96″ · wind to
24 mph"), any NWS alerts, and tabs for the next days and the next `hours` (a chart of
temperature lines over rain bars) and a radar map: NOAA's 1 km radar for the
last hour over a dark map, centred on the home zone, `radar_miles` to each
edge (pinch or −/+ to zoom). Forecasts
come from the entity's own forecast subscription.

```yaml
type: custom:home-weather-card
entity: weather.forecast_home
local: { entity: sensor.outside_temperature, label: "4606" }
alerts: sensor.nws_alerts        # NWS Alerts integration (optional)
radar_miles: 30                  # default
hours: 8                         # default
days: 6                          # default
wind_warn: 20                    # mention wind at or above this (default 20)
```

## Attention card

One line per item that's true right now, most urgent first, with how long it's
been (or a timer's time left) on the right. "All clear" when nothing is.

```yaml
type: custom:attention-card
items:
  - name: Leak
    tone: alert             # alert, warning (default) or info
    entities:               # the ones that match are named in the line
      - { entity: binary_sensor.kitchen_sink_leak, name: Kitchen sink }
  - name: Garage door open
    entity: cover.garage_door
    state: [open, opening, closing]   # default "on"; or state_not, above, below
  - name: HRV boost
    tone: info
    entity: sensor.hrv_boost_type
    state_not: none
    detail_entity: input_text.hrv_boost_reason
    timer: timer.hrv_boost
summary:                    # optional tiles above the list, one sensor each
  - name: Lights
    entity: sensor.rooms_with_lights_on
    icon: mdi:lightbulb-group
    text: { "0": "Off", "1": "1 room" }   # text for exact states
    format: "{state} rooms"               # text for any other state
    tone: warning                         # tones: { state: tone } for exceptions
    tones: { "0": neutral }
  - name: Security
    entity: sensor.alarm_status
    icons: { off: mdi:shield-off-outline }
    navigate: /phone-home/security        # tap opens a view; otherwise the sensor's details
```

Keep the logic in Home Assistant: each tile shows one sensor's state (for example a
template sensor counting rooms with a light on), so the card only maps states to words.

## Alarm card

```yaml
type: custom:alarm-card
```

Home Assistant runs the alarm; the card shows it and switches the mode. It reads:

- `mode`: the input_select (Off / Partial / Full) the buttons set
- `status`: a template sensor whose state is `off`, `arming`, `partial`, `full`,
  `entry_delay` or `triggered`
- `exit_timer` / `entry_timer`: timers counted down under the status
- `last_event`: an input_text with the last trigger
- each mode's `ready`: a binary sensor that's on while the mode can be turned on.
  While it's off the button is disabled and `blocked_text` explains why
  (`{open}` names the open doors). A missing ready sensor never blocks a mode.
- `entry_points`: a row per way in, each with a `name`, a `door` (open/close sensor
  or cover), an optional `lock`, and `kind: garage` for garage icons. A row shows
  open/closed, the lock state and how long since the door moved, with a Lock button
  while unlocked. The same list feeds the doors chip ("Kitchen door open",
  or "Front door unknown" in grey while its sensor is offline).

An offline lock reads **Offline** with its Lock button disabled. If the mode is
offline the buttons are disabled but the alarm's status still shows; if the status
sensor is offline the card says **Offline**.

Defaults are in [`src/cards/alarm/config.ts`](src/cards/alarm/config.ts).

## Presence card

```yaml
type: custom:presence-card
people: [person.jeremy, person.grace]
rooms:
  - name: Loft
    entity: binary_sensor.loft_occupancy   # a group helper can combine several sensors
layout: lines        # or boxes
columns: auto        # or a number; auto fits columns at least min_column_width wide
min_column_width: 140
```

A filled green dot is someone home, a filled blue dot an occupied room; away and
clear are a hollow grey dot with a greyed name. People show where and how long
(`Home · 3h`); occupied rooms show how long (`14m`).

## Columns view

A layout for a whole dashboard view rather than a card. Cards run in
config order down the first column, then the next, split so the columns are as even
as possible by real height. A column is added only when every column can be at least
`min_column_width` wide. On a phone
it's one column in config order.

```yaml
type: custom:columns-view
layout:                    # all optional; these are the defaults
  min_column_width: 380
  max_column_width: 500    # extra width is left at the sides
  max_columns: 3
  gap: 8
cards:
  - type: custom:attention-card
```

A view can have `sections:` instead of `cards:`. Each section stays together, with
its own 12-column grid inside, so an existing sections view only needs its `type`
changed and any `max_columns` moved under `layout:`. A section's `column_span` and
`background` are ignored here.

A few seconds after loading, or once you touch a card, cards keep their column when
heights change, so opening a panel only pushes down what's below it. Editing the
dashboard uses Home Assistant's own layout for cards or sections, so positions
differ while you edit.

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
- `src/views/<name>/` — dashboard layouts, with the same model / view split.
- `test/` — model tests against fixture states, plus render tests in happy-dom.

### Adding a card

1. Create `src/cards/<name>/` with `config.ts`, `model.ts` and the view.
2. Import it from `src/index.ts`.
3. Add model tests with fixture states.

### Releasing

Push a tag: `git tag v0.2.0 && git push origin v0.2.0`. The release workflow
builds `ha-cards.js` with that version and attaches it to a GitHub release,
which HACS picks up.

## Alarm keypad (`custom:alarm-keypad-card`)

For a wall tablet in front of a code-protected `alarm_control_panel` (Home Assistant checks the code).
While the alarm is off it is one big **Turn on alarm** button (disabled, with the open doors named,
while `ready` is off). While it is on: the status, the code as dots, a 3 × 4 keypad and a big
**Turn off** button under it, with a countdown while it's turning on (`exit_timer`) or after a
door opens (`entry_timer`). With `arm_service: alarm_arm_away`, Partial (armed_home) looks like Off: the
same big button turns on Full, and Partial can't be turned off here. If the panel still isn't disarmed a moment after Turn off, the card
says "Wrong code".

```yaml
type: custom:alarm-keypad-card
entity: alarm_control_panel.house_alarm   # defaults shown
ready: binary_sensor.alarm_full_ready
arm_service: alarm_arm_away
arm_text: Turn on alarm
exit_timer: timer.alarm_exit_delay
entry_timer: timer.alarm_entry_delay
min_digits: 4
max_digits: 8
```
