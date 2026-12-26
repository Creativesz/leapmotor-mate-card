<p align="center"><img src="https://raw.githubusercontent.com/Creativesz/leapmotor-mate-card/main/docs/images/logo.png" alt="" width="96"></p>

# Leapmotor Mate Card

[![Latest release](https://img.shields.io/github/v/release/Creativesz/leapmotor-mate-card)](https://github.com/Creativesz/leapmotor-mate-card/releases/latest)
[![License: MIT](https://img.shields.io/github/license/Creativesz/leapmotor-mate-card)](LICENSE)

A dashboard card for Leapmotor cars that are connected to Home Assistant through the
[Leapmotor Mate](https://github.com/ProtossBlaster/leapmotor-mate) add-on. It shows battery and range,
the car with its doors, windows and tyres, quick actions, climate presets, charging, recent trips
and the car's location, in one card. Works with the Leapmotor B03, B03X, B05, B10, C10 and T03,
including the Hybrid EV versions.

> [!IMPORTANT]
> This card needs the Leapmotor Mate add-on: it reads the entities Mate creates and sends its
> commands through them. Without Mate the card has nothing to show.
>
> This is an independent project. It is not made by, affiliated with or endorsed by Leapmotor or
> the Leapmotor Mate project. It is an add-on to Mate, not a replacement: Mate does the work of
> talking to the car, and this card gives it a dashboard.

<img src="https://raw.githubusercontent.com/Creativesz/leapmotor-mate-card/main/docs/images/wide.png" alt="The card on a wide dashboard" width="760">

<!-- ha-marketplace:exclude-start -->

## Installation

The card is in Home Assistant's Marketplace. If you cannot find it there, install it by hand. Both
give the same card.

### Option 1: search for it in the Marketplace (recommended)

1. Open the **Marketplace** in Home Assistant and search for **Leapmotor Mate Card**.
2. Choose **Download**.
3. Reload the browser page (Ctrl+F5, or pull down on the phone app) so the card is picked up. The
   resource is added by itself.

Home Assistant then shows an update when a new version is released.

### Option 2: by hand, without the Marketplace

1. Download `leapmotor-mate-card.js` from the
   [latest release](https://github.com/Creativesz/leapmotor-mate-card/releases/latest) (under
   **Assets**).
2. Copy it to the `www` folder of your Home Assistant configuration, so it ends up as
   `/config/www/leapmotor-mate-card.js`. With the **File editor** or **Samba share** add-on, or
   over SSH, that is the folder next to `configuration.yaml`. If `www` does not exist, create it
   and restart Home Assistant once.
3. Turn on **Advanced mode** (your profile, bottom left) so the Resources page shows.
4. Go to **Settings → Dashboards → ⋮ → Resources → Add resource**.
   - URL: `/local/leapmotor-mate-card.js`
   - Resource type: **JavaScript module**
5. Reload the browser page (Ctrl+F5). The card now appears in the card picker.

To update by hand, download the new file, replace the old one, and reload the page. If the old
version stays, add a number to the URL (`/local/leapmotor-mate-card.js?v=0.9.0`) in the resource.

If the card says it does not exist ("Custom element doesn't exist"), the resource is missing or
the file is in the wrong place: open `/local/leapmotor-mate-card.js` in your browser; it must
show the code, not a "not found" page.

<!-- ha-marketplace:exclude-end -->

## Requirements

- Home Assistant 2026.8 or newer.
- The [Leapmotor Mate](https://github.com/ProtossBlaster/leapmotor-mate) add-on, installed and
  connected to your car. The card finds the car's entities by itself.
- **MQTT switched on in Mate.** Mate shows the car in Home Assistant through MQTT, and the card
  only reads and controls those entities. In Mate open **Settings → MQTT**, enable it and enter your
  broker (host, port, user name and password), then use **Test connection**. Home Assistant needs
  the [MQTT integration](https://www.home-assistant.io/integrations/mqtt/) connected to the same
  broker, for example with the Mosquitto add-on. A device **Leapmotor Mate** then appears by
  itself. Without it the card says it found no car.
- The card does not call the Mate add-on itself: everything comes from the entities Mate creates.

## The car picture

With a model and a paint colour chosen, the card shows Leapmotor's own side view of that car,
loaded straight from leapmotor.net. The photos are © Leapmotor and are not part of this card. Your
browser contacts Leapmotor's website for it, so they see your IP address; choose **Drawing** (or
`image: drawing`) if you do not want that. Without a photo for your model and colour (most C10
colours, B10 Abyss Blue), or when Leapmotor moves it, you get the drawn car.

## Adding the card

Edit a dashboard, choose **Add card** and pick **Leapmotor Mate Card**. Everything can be set in
the visual editor:

- **General**: the car, a name, the units, how dates and times are written, and the model with its version and battery, such as **B05 — Design ProMax — 67.1 kWh** (used for the range at 100 %).
- **Appearance**: the style (Mate, Clean, Neon, App or Biscayne Ocean Drive). **Clean** takes over your Home Assistant theme: its colours, corners, borders, shadows and see-through or frosted cards, the car picture, the paint colour, **Own colours** (accent, background, panels and text) and **Animations**.
- **What to show**: switch parts on or off and drag them in the order you want. On a wide
  dashboard the parts sit side by side, on a narrow one they stack.
- **Active now**: one row of chips with only what is switched on at this moment: the climate with its target temperature and fan level, heated or ventilated seats (with their level), heated steering wheel and heated mirrors. A tap on a chip switches that one off. When nothing is on it says so.
- **Climate**: a slider for the target temperature and a button that switches the climate on or
  off, without a preset. Changing the temperature also switches the climate on.
- **Heating**: on/off sliders for the driver seat, passenger seat and steering wheel, sent with
  Mate's buttons for the chosen car. A seat goes on at level 3 and the wheel at level 2. After a
  change the sliders wait until the car answers.
- **Charge limit**: under the last charge, a slider for the car's charge limit (50–100 %). It is sent when you let go; the car confirms after a minute or so, and the slider shows the value you asked for until then.
- **Charging window**: under the charge limit, set the start and end time and switch scheduled
  charging on or off. The days and the charge limit the car already has are kept. Mate only reports
  the plan after it has been set here or by an automation, so a window you set in the car or in Mate
  does not show.
- Tap the battery percentage, range, state, speed or gear for its history, and a trip or charge for
  its recap.
- After a command all command buttons and sliders wait 30 seconds, or as long as a preset is
  sending, because the car takes one at a time. This is per phone or browser.
- **Quick actions**: choose the buttons under the car and their order.
- **Climate presets**: buttons that send several settings in one tap. The card starts with five:
  **Winter morning** (22 °C, quick heat, heated driver seat and steering wheel), **Cool down**
  (19 °C, quick cool), **Hot car** (windows open, 16 °C, fan at full, quick cool, and after two
  minutes the windows close again), **Defrost** (defrost and heated mirrors) and **All off**
  (climate and all heating off). Drag them into another order, change their name, icon, colour and
  steps, remove them, or add your own. A removed ready-made preset can be added back under
  **Add preset**. Steps your car does not have are skipped.
- Each step is one row: what it does and, for heating, windows, sunshade, recirculation and the
  climate mode, **How long**. "Driver seat heating on for 10 minutes" or "Open windows for 2
  minutes" is one step; Home Assistant switches it off or closes it again afterwards. Under the
  steps, **What happens** shows what runs right away and what runs after how many minutes.
- The car takes one command at a time, so the steps of a preset are sent 30 seconds apart: the
  first at once, the rest by Home Assistant. A preset of four steps takes a minute and a half.
- Heating in a preset goes on at level 3 (seats) or 2 (steering wheel). Drag the steps to choose
  the order they are sent in.
- Heating and climate steps the car does not confirm are sent once more and then reported in a
  Home Assistant notification; the preset carries on.
- After a windows or sunshade step the card waits up to 90 seconds for the car to report that the
  windows or sunshade actually moved. If it does not, the preset stops there and says so.
- What runs later is done by Home Assistant, so the windows also close when you close the app or
  the dashboard. See [Presets with a time limit](#presets-with-a-time-limit); normally there is
  nothing to set up.

<img src="https://raw.githubusercontent.com/Creativesz/leapmotor-mate-card/main/docs/images/charging.png" alt="Charging, with a low tyre" width="760">

## YAML

The smallest configuration:

```yaml
type: custom:leapmotor-mate-card
```

All options:

| Option          | Default                                                   | What it does                                                                                                                                                                                                                                                                                  |
| --------------- | --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `device`        | the first Mate car                                        | The device id of the car.                                                                                                                                                                                                                                                                     |
| `name`          | the device name                                           | The name under the car.                                                                                                                                                                                                                                                                       |
| `language`      | your profile language                                     | `cs`, `de`, `en`, `es`, `fr`, `hr`, `it`, `nl`, `pl` or `pt`.                                                                                                                                                                                                                                 |
| `units`         | as Home Assistant                                         | `metric` or `imperial`. Preset temperatures and `tyre_range` are still set in °C and bar.                                                                                                                                                                                                     |
| `date_format`   | your profile                                              | A locale for dates and times, e.g. `nl-NL`, `de-DE`, `en-GB`, `en-US` or `sv-SE` (2026-12-31).                                                                                                                                                                                                |
| `vehicle_model` | none                                                      | Model and battery, e.g. `b05-67`, `b10-56`, `c10-82`, `t03-37`, or `custom` with `capacity_kwh`.                                                                                                                                                                                              |
| `style`         | `mate`                                                    | `mate`, `clean`, `neon`, `app` or `ocean-drive`.                                                                                                                                                                                                                                              |
| `image`         | Leapmotor's photo                                         | `drawing` for the drawn car, or a URL to your own picture.                                                                                                                                                                                                                                    |
| `car_color`     | per model                                                 | A paint colour id such as `galaxy-silver` or `starry-night-blue`, or a `#rrggbb` colour.                                                                                                                                                                                                      |
| `colors`        | from the style                                            | Own colours as `#rrggbb`: `accent` (the highlight colour: lit buttons, links such as "All", the battery while charging, presets without their own colour), `background` (the card), `surface` (the panels), `text`; also `ok`, `warning`, `alert`, `radius` (px) and `glow: false`.           |
| `animations`    | off                                                       | A moving shine over the battery bar while charging. Never moves when the device asks for reduced motion.                                                                                                                                                                                      |
| `blocks`        | all but `v2l`                                             | The parts to show, in order: `header`, `status`, `car`, `active`, `climate`, `heating`, `quick_actions`, `presets`, `charges`, `v2l`, `trips`, `location`.                                                                                                                                    |
| `quick_actions` | `lock`, `find_car`, `trunk`, `windows`, `preheat_battery` | Any of: `lock`, `trunk`, `windows`, `sunshade` (each one button that shows the state and does the opposite: green locked, orange not locked or open), `find_car`, `preheat_battery`, `unlock_charge_cable`. Older ids such as `unlock`, `open_trunk` or `close_windows` mean the same button. |
| `trips_count`   | `5`                                                       | How many recent trips to show. The card works them out from the history.                                                                                                                                                                                                                      |
| `charges_count` | `3`                                                       | How many charge sessions to show.                                                                                                                                                                                                                                                             |
| `history_days`  | `7`                                                       | How many days of history trips and charges are read from. Home Assistant keeps 10 days by default (`recorder` → `purge_keep_days`).                                                                                                                                                           |
| `tyre_range`    | `[2.2, 2.9]`                                              | Tyre pressures (bar) outside this range are marked.                                                                                                                                                                                                                                           |
| `presets`       | five defaults                                             | Climate presets, see below.                                                                                                                                                                                                                                                                   |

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
`heat` (`target`: `driver_seat`, `passenger_seat`, `steering`, `mirror`; `on`),
`preheat_battery`, `windows` (`open`) and `sunshade` (`open`). Give a step that switches
something on or opens it `minutes` (at most 30) to have it switched off or closed again after that
time, for example `{ type: windows, open: true, minutes: 2 }`. Older configs may still use a
`wait` step (`value` in minutes, at most 10). The editor only offers the steps your car supports. Windows open to Mate's vent
position (20 %); Mate does not offer Home Assistant a way to choose another percentage.

Without a `presets` key the card shows the five defaults. `presets: []` shows none.

Add `schedule` to run a preset at a set time, for example
`schedule: { time: '07:30', days: [mon, tue, wed, thu, fri] }` (no `days`: every day). In the
editor this is **Schedule** under each preset. The card turns it into a Home Assistant automation
named "Leapmotor Mate card: <preset>", which runs the preset through the helper script, also when
no one has the dashboard open. Nothing is written by itself: an administrator opens the card editor,
chooses **Set up in Home Assistant…** under Presets, checks the list of what will be created,
overwritten and deleted, and confirms. Do that again after changing a schedule; the editor shows
when something is not applied yet. Use one card per
car for schedules: the list of a second card for the same car would offer to delete them.

## Presets with a time limit

Everything after a preset's first step, including the end of a step with a time limit, runs in Home
Assistant itself, not in your browser. Home Assistant waits and then sends it, so **Hot car** closes the windows after two
minutes even when you have closed the app. If the car does not confirm a windows or sunshade step, Home
Assistant sends it once more; if the car still does not confirm it, it stops and leaves a
notification in Home Assistant.

Normally there is nothing to set up:

- For an administrator, Home Assistant runs the steps straight away.
- For other users, Home Assistant needs a small helper script, `script.leapmotor_mate_card_steps`.
  An administrator adds it with **Set up in Home Assistant…** in the card editor. Until then, a preset with more than one step sends nothing for other users and says why, so
  windows never open without something to close them.

If Home Assistant restarts in the meantime, what was still to come does not run.

### If the card could not add the script

This only happens when your scripts are not stored in `scripts.yaml` (for example when you
removed `script: !include scripts.yaml` from `configuration.yaml`). The card editor then shows the
error under **Climate presets**. Add the script once by hand:

1. In Home Assistant, go to **Settings → Automations & scenes → Scripts** and choose **Create
   script → Create new script**.
2. Open the **⋮** menu at the top right and choose **Edit in YAML**.
3. Replace all text with the script below (or press **Copy script** in the card editor), and save.
4. Check that the script's entity ID is `script.leapmotor_mate_card_steps`.

<details>
<summary>The helper script</summary>

```yaml
alias: Leapmotor Mate card steps
description: Made by the Leapmotor Mate card. Runs the steps of a climate preset after a wait, so they also finish when the dashboard is closed. A step the car does not confirm is sent once more and then reported in a notification; for windows and sunshade it also stops there.
mode: parallel
icon: mdi:car-clock
fields:
  name:
    description: The preset name, used in a notification.
  steps:
    description: The steps, sent by the card.
sequence:
  - repeat:
      for_each: '{{ steps }}'
      sequence:
        - if: '{{ repeat.item.wait is defined }}'
          then:
            - delay: '{{ (([repeat.item.wait | float(0), 10] | min) * 60) | int }}'
          else:
            - if: '{{ not repeat.item.verify | default(false) }}'
              then:
                - action: '{{ repeat.item.action }}'
                  target: '{{ repeat.item.target }}'
                  data: '{{ repeat.item.data | default({}) }}'
            - if: '{{ repeat.item.check is defined }}'
              then:
                - wait_template: '{{ states(repeat.item.check.entity_id) in repeat.item.check.states }}'
                  timeout: 90
                - if: '{{ not wait.completed }}'
                  then:
                    - action: '{{ repeat.item.action }}'
                      target: '{{ repeat.item.target }}'
                      data: '{{ repeat.item.data | default({}) }}'
                    - wait_template: '{{ states(repeat.item.check.entity_id) in repeat.item.check.states }}'
                      timeout: 90
                    - if: '{{ not wait.completed }}'
                      then:
                        - action: persistent_notification.create
                          data:
                            title: '{{ name }}'
                            message: '{{ repeat.item.check.failed }}'
                            notification_id: leapmotor_mate_card_steps
                        - if: '{{ repeat.item.check.stop }}'
                          then:
                            - stop: The car did not confirm the step
                              error: true
```

</details>

## On a phone

<img src="https://raw.githubusercontent.com/Creativesz/leapmotor-mate-card/main/docs/images/narrow.png" alt="The card stacked on a narrow screen" width="280">

For a phone's home screen there is also **Leapmotor Mate Mini Card**: battery with a bar, range,
whether the car is parked, driving or charging, and the lock button, in one row. Tap the battery
for its history. When Mate's data is old it says so instead of the status.

```yaml
type: custom:leapmotor-mate-mini-card
# optional: device, name, style (mate, clean, neon, app, ocean-drive), language
```

## Languages

The same ten languages as Leapmotor Mate: Czech, Dutch, English, French, German, Croatian,
Italian, Polish, Portuguese and Spanish. The card follows the language of your Home Assistant
profile; to choose another, set **Language** in the editor, or `language: de` in YAML.

## License

MIT
