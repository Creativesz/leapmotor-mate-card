# Leapmotor Mate Card

A dashboard card for Leapmotor cars that are connected to Home Assistant through the
[Leapmotor Mate](https://github.com/ProtossBlaster/leapmotor-mate) add-on. It shows battery and range,
the car with its doors, windows and tyres, quick actions, your own climate presets, charging,
recent trips and the car's location, in one card.

![The card on a wide dashboard](https://raw.githubusercontent.com/Creativesz/leapmotor-mate-card/main/docs/images/wide.png)

<!-- ha-marketplace:exclude-start -->

## Installation

[![Open your Home Assistant instance and add this repository to the Marketplace.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=Creativesz&repository=leapmotor-mate-card&category=plugin)

Or by hand: download `leapmotor-mate-card.js` from the
[latest release](https://github.com/Creativesz/leapmotor-mate-card/releases/latest), put it in
`/config/www/`, and add `/local/leapmotor-mate-card.js` as a JavaScript module under
**Settings → Dashboards → ⋮ → Resources**.

<!-- ha-marketplace:exclude-end -->

## Requirements

- Home Assistant 2026.8 or newer.
- The Leapmotor Mate add-on with its MQTT entities. The card finds the car's entities by itself.
- For the picture of your own car, the Mate add-on must be running and you must be an
  administrator. Other users see a drawing of the car in the paint colour you choose.

## Adding the card

Edit a dashboard, choose **Add card** and pick **Leapmotor Mate Card**. Everything can be set in
the visual editor:

- **General**: the car, a name, and the model and battery version (used for the range at 100 %).
- **Appearance**: the style (Mate, Clean, Neon or App), the car picture, the paint colour, an
  accent colour and animations.
- **What to show**: switch parts on or off and drag them in the order you want. On a wide
  dashboard the parts sit side by side, on a narrow one they stack.
- **Quick actions**: choose the buttons under the car and their order.
- **Climate presets**: buttons that send several climate settings in one tap, such as a
  "Winter morning" that heats the cabin, the seats and the steering wheel.

![Charging, with a door and the trunk open](https://raw.githubusercontent.com/Creativesz/leapmotor-mate-card/main/docs/images/charging.png)

## YAML

The smallest configuration:

```yaml
type: custom:leapmotor-mate-card
```

All options:

| Option          | Default                                                                        | What it does                                                                                                                                                                     |
| --------------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `device`        | the first Mate car                                                             | The device id of the car.                                                                                                                                                        |
| `name`          | the device name                                                                | The name under the car.                                                                                                                                                          |
| `vehicle_model` | none                                                                           | Model and battery, e.g. `b05-67`, `b10-56`, `c10-82`, `t03-37`, or `custom` with `capacity_kwh`.                                                                                 |
| `style`         | `mate`                                                                         | `mate`, `clean`, `neon` or `app`.                                                                                                                                                |
| `image`         | the Mate picture                                                               | `drawing` for the drawn car, or a URL to your own picture.                                                                                                                       |
| `car_color`     | per model                                                                      | A paint colour id such as `galaxy-silver` or `starry-night-blue`, or a `#rrggbb` colour.                                                                                         |
| `colors.accent` | from the style                                                                 | The accent colour, as `#rrggbb`.                                                                                                                                                 |
| `animations`    | off                                                                            | Animates charging and open doors.                                                                                                                                                |
| `blocks`        | all but `v2l`                                                                  | The parts to show, in order: `header`, `status`, `car`, `quick_actions`, `presets`, `charges`, `v2l`, `trips`, `location`.                                                       |
| `quick_actions` | `lock`, `unlock`, `find_car`, `open_trunk`, `close_windows`, `preheat_battery` | Any of: `lock`, `unlock`, `find_car`, `open_trunk`, `close_trunk`, `open_windows`, `close_windows`, `preheat_battery`, `unlock_charge_cable`, `open_sunshade`, `close_sunshade`. |
| `trips_count`   | `5`                                                                            | How many recent trips to show.                                                                                                                                                   |
| `charges_count` | `3`                                                                            | How many charge sessions to show.                                                                                                                                                |
| `history_days`  | `7`                                                                            | How many days of history trips and charges are read from.                                                                                                                        |
| `tyre_range`    | `[2.2, 2.9]`                                                                   | Tyre pressures (bar) outside this range are marked.                                                                                                                              |
| `presets`       | none                                                                           | Climate presets, see below.                                                                                                                                                      |

A climate preset:

```yaml
presets:
  - id: winter
    name: Winter morning
    icon: mdi:snowflake-thermometer
    color: '#f59e0b'
    confirm: true
    steps:
      - type: target_temp
        value: 22
      - type: ac_mode
        mode: quick_heat
      - type: heat
        target: driver_seat
        on: true
      - type: heat
        target: steering
        on: true
```

Step types: `target_temp` (`value` 16–30), `fan_level` (`value` 1–7), `recirculation` (`on`),
`ac_mode` (`mode`: `auto`, `off`, `quick_heat`, `quick_cool`, `quick_ventilation`, `defrost`),
`heat` (`target`: `driver_seat`, `passenger_seat`, `steering`, `mirror`; `on`) and
`preheat_battery`. The editor only offers the steps your car supports.

## On a phone

![The card stacked on a narrow screen](https://raw.githubusercontent.com/Creativesz/leapmotor-mate-card/main/docs/images/narrow.png)

## Languages

English and Dutch, following the language set in your Home Assistant profile.

## License

MIT
