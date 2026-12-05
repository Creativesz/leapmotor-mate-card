<img src="https://raw.githubusercontent.com/Creativesz/leapmotor-mate-card/main/docs/images/logo.png" alt="" width="96" align="right">

# Leapmotor Mate Card

A dashboard card for Leapmotor cars that are connected to Home Assistant through the
[Leapmotor Mate](https://github.com/ProtossBlaster/leapmotor-mate) add-on. It shows battery and range,
the car with its doors, windows and tyres, quick actions, climate presets, charging, recent trips
and the car's location, in one card.

> [!IMPORTANT]
> This card needs the Leapmotor Mate add-on: it reads the entities Mate creates and sends its
> commands through them. Without Mate the card has nothing to show.
>
> This is an independent project. It is not made by, affiliated with or endorsed by Leapmotor or
> the Leapmotor Mate project. It is an add-on to Mate, not a replacement: Mate does the work of
> talking to the car, and this card gives it a dashboard.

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
- The [Leapmotor Mate](https://github.com/ProtossBlaster/leapmotor-mate) add-on, installed and
  connected to your car. The card finds the car's entities by itself.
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
- **Climate presets**: buttons that send several climate settings in one tap. The card starts with
  three: **Winter morning** (22 °C, quick heat, heated driver seat and steering wheel), **Cool
  down** (19 °C, quick cool) and **Defrost** (defrost and heated mirrors). Drag them into another
  order, change their name, icon, colour and steps, remove them, or add your own. Steps your car
  does not have are skipped.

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
| `language`      | your profile language                                                          | `cs`, `de`, `en`, `es`, `fr`, `hr`, `it`, `nl`, `pl` or `pt`.                                                                                                                    |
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
| `presets`       | three defaults                                                                 | Climate presets, see below.                                                                                                                                                      |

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

Without a `presets` key the card shows the three defaults. `presets: []` shows none.

## On a phone

![The card stacked on a narrow screen](https://raw.githubusercontent.com/Creativesz/leapmotor-mate-card/main/docs/images/narrow.png)

## Languages

The same ten languages as Leapmotor Mate: Czech, Dutch, English, French, German, Croatian,
Italian, Polish, Portuguese and Spanish. The card follows the language of your Home Assistant
profile; to choose another, set **Language** in the editor, or `language: de` in YAML.

## License

MIT
