<p align="center">
  <img src="docs/images/banner.webp" alt="Leapmotor Mate Card: your car, on your Home Assistant dashboard" width="100%">
</p>

<!-- ha-marketplace:exclude-start -->

<p align="center">
  <a href="https://github.com/Joeyschrama/leapmotor-mate-card/releases/latest"><img src="https://img.shields.io/github/v/release/Joeyschrama/leapmotor-mate-card?style=for-the-badge&label=release&labelColor=111a2b&color=16a34a" alt="Latest release"></a>
  <a href="https://www.home-assistant.io"><img src="https://img.shields.io/badge/Home_Assistant-2026.8+-0f766e?style=for-the-badge&labelColor=111a2b" alt="Home Assistant 2026.8 or newer"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-2563eb?style=for-the-badge&labelColor=111a2b" alt="MIT license"></a>
</p>

<p align="center">
  <a href="https://my.home-assistant.io/redirect/marketplace_repository/?owner=Joeyschrama&repository=leapmotor-mate-card&category=plugin"><img src="https://my.home-assistant.io/badges/marketplace_repository.svg" alt="Open Leapmotor Mate Card in the Marketplace of your Home Assistant"></a>
</p>

<!-- ha-marketplace:exclude-end -->

See your Leapmotor at a glance and control it with a tap: battery and range, doors, windows and tyres, climate,
charging, recent trips and where it is parked, **all in one card**. It works with the **B03, B03X, B05, B10, C10 and
T03**, including the Hybrid EV versions, and speaks [ten languages](#languages).

> [!IMPORTANT]
> This card needs the [Leapmotor Mate](https://github.com/ProtossBlaster/leapmotor-mate) add-on. Mate talks to the car,
> and this card gives it a dashboard. Without Mate the card has nothing to show.

<p align="center">
  <img src="docs/images/themes.webp" alt="The card in the Clean style, changing along with eight Home Assistant themes" width="100%">
</p>

<p align="center"><sub>One card, eight themes. The <b>Clean</b> style takes over the theme you use. Car photo © Leapmotor.</sub></p>

## Pick your style

Five styles, and your own colours on top. Where a style has two versions, dark is on the left and light on the right.

<table>
  <tr>
    <td width="50%" align="center"><a href="docs/images/style-mate.webp"><img src="docs/images/style-mate.webp" alt="Mate style"></a><br><b>Mate</b><br>Navy and green, always dark. The default</td>
    <td width="50%" align="center"><a href="docs/images/style-clean.webp"><img src="docs/images/style-clean.webp" alt="Clean style, dark and light"></a><br><b>Clean</b><br>Takes over your Home Assistant theme</td>
  </tr>
  <tr>
    <td width="50%" align="center"><a href="docs/images/style-neon.webp"><img src="docs/images/style-neon.webp" alt="Neon style, dark and light"></a><br><b>Neon</b><br>Bright accents and a soft glow</td>
    <td width="50%" align="center"><a href="docs/images/style-app.webp"><img src="docs/images/style-app.webp" alt="App style, dark and light"></a><br><b>App</b><br>Calm and blue, like a phone app</td>
  </tr>
  <tr>
    <td width="50%" align="center"><a href="docs/images/style-ocean-drive.webp"><img src="docs/images/style-ocean-drive.webp" alt="Biscayne Ocean Drive style, dark and light"></a><br><b>Biscayne Ocean Drive</b><br>Miami at sunrise and after sunset</td>
    <td width="50%" align="center"><a href="docs/images/style-own-colours.webp"><img src="docs/images/style-own-colours.webp" alt="Your own colours, an orange example"></a><br><b>Your own colours</b><br>Start from a style and choose the rest</td>
  </tr>
</table>

## What you get

<p align="center">
  <img src="docs/images/close-ups.webp" alt="Close-ups: an open window and unlocked doors in orange, the climate controls, and a charge in progress" width="100%">
</p>

- **Everything at a glance.** Battery, range, temperatures, tyres and locks. What needs your attention turns orange.
- **Climate from your sofa.** Set the temperature and switch on the heated seats and steering wheel before you leave.
- **One tap for a cold morning.** [Climate presets](#climate-presets) send several settings at once, also on a schedule.
- **Charging under control.** Follow the charge, set the limit and choose the hours in which the car may charge.
- **Your trips and charges.** Distance, duration, consumption and energy, worked out from your own history.
- **Quick actions.** Lock, find the car, open the trunk or the windows, and preheat the battery.
- **Your own car.** Choose the model and the paint colour and the card shows it.

<p align="center">
  <img src="docs/images/phones.webp" alt="The card in four styles on a phone, and the mini card on a home dashboard" width="100%">
</p>

On a wide dashboard the parts sit side by side, on a phone they stack. The last phone shows the
[mini card](#mini-card).

<!-- ha-marketplace:exclude-start -->

## Install

[![Open Leapmotor Mate Card in the Marketplace of your Home Assistant](https://my.home-assistant.io/badges/marketplace_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=Joeyschrama&repository=leapmotor-mate-card&category=plugin)

1. Use the button above, or open the **Marketplace** in Home Assistant and search for **Leapmotor Mate Card**.
2. Choose **Download**.
3. Reload the browser page (Ctrl+F5, or pull down in the phone app). The resource is added by itself.

Home Assistant shows an update when a new version is released.

<details>
<summary><b>Install by hand, without the Marketplace</b></summary>

1. Download `leapmotor-mate-card.js` from the [latest release](https://github.com/Joeyschrama/leapmotor-mate-card/releases/latest), under **Assets**.
2. Copy it to the `www` folder of your Home Assistant configuration, so it ends up as
   `/config/www/leapmotor-mate-card.js`. With the **File editor** or **Samba share** add-on, or over SSH, that is the
   folder next to `configuration.yaml`. If `www` does not exist, create it and restart Home Assistant once.
3. Turn on **Advanced mode** (your profile, bottom left) so the Resources page shows.
4. Go to **Settings → Dashboards → ⋮ → Resources → Add resource**.
   - URL: `/local/leapmotor-mate-card.js`
   - Resource type: **JavaScript module**
5. Reload the browser page (Ctrl+F5). The card now appears in the card picker.

To update by hand, download the new file, replace the old one and reload the page. If the old version stays, add a
number to the URL in the resource, such as `/local/leapmotor-mate-card.js?v=2`.

</details>

<details>
<summary><b>"Custom element doesn't exist"?</b></summary>

The resource is missing or the file is in the wrong place. Open `/local/leapmotor-mate-card.js` in your browser: it must
show the code, not a "not found" page.

</details>

<!-- ha-marketplace:exclude-end -->

## Set it up

You need Home Assistant 2026.8 or newer, and the
[Leapmotor Mate](https://github.com/ProtossBlaster/leapmotor-mate) add-on connected to your car.

1. **Switch on MQTT in Mate.** Open **Settings → MQTT** in Mate, enable it, enter your broker (host, port, user name and
   password) and use **Test connection**.
2. **Connect Home Assistant to the same broker** with the
   [MQTT integration](https://www.home-assistant.io/integrations/mqtt/), for example with the Mosquitto add-on. A device
   called **Leapmotor Mate** then appears by itself.
3. **Add the card.** Edit a dashboard, choose **Add card** and pick **Leapmotor Mate Card**. It finds your car by itself.

<details>
<summary><b>The card says it found no car?</b></summary>

The card only reads and controls the entities that Mate creates through MQTT. It does not call the add-on itself. Check
that MQTT is switched on in Mate, that **Test connection** works, and that the **Leapmotor Mate** device exists under
**Settings → Devices & services → MQTT**.

</details>

## Make it yours

Everything can be set in the visual editor, without YAML.

<p align="center">
  <img src="docs/images/editor.webp" alt="The editor: choosing what to show, the steps of a preset, and an overview of what happens when" width="100%">
</p>

| In the editor          | What you set                                                                                                                                               |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Vehicle**            | The car, its name, the model with its battery (used for the range at 100 %), the car picture, the paint colour and the tyre pressures that count as normal |
| **Appearance**         | The style, **Own colours** and **Animations**                                                                                                              |
| **What to show**       | Which parts you see and in what order. Open a panel to choose its parts. Under **History** also how many trips, charges and days of history                |
| **Quick actions**      | The buttons under the car and their order                                                                                                                  |
| **Climate presets**    | The presets, their steps and their schedule                                                                                                                |
| **Language and units** | The language, the units and how dates and times are written                                                                                                |

<details>
<summary><b>What each part of the card does</b></summary>

- **Battery and status.** Tap the battery percentage, range, state, speed or gear for its history.
- **Active now.** One row of chips with only what is switched on at this moment: the climate with its target temperature
  and fan level, heated or ventilated seats with their level, the heated steering wheel and heated mirrors. Tap a chip to
  switch that one off.
- **Climate.** A slider for the target temperature and a button that switches the climate on or off. Changing the
  temperature also switches the climate on.
- **Heating.** Sliders for the driver seat, passenger seat and steering wheel. A seat goes on at level 3 and the wheel at
  level 2. After a change the sliders wait until the car answers.
- **Charge limit.** A slider from 50 to 100 %. When you let go, the card asks whether to send the new limit. The car confirms
  after a minute or so, and the slider shows the value you asked for until then.
- **Charging window.** Set the start and end time and switch scheduled charging on or off. The days and the charge limit
  the car already has are kept. Mate only reports the plan after it has been set here or by an automation, so a window
  you set in the car or in Mate does not show.
- **Charges and trips.** Tap one for its recap.
- **V2L.** The power your car delivers to other devices. Off by default.
- **Map.** Where the car is.

After a command, all buttons and sliders wait 30 seconds, or as long as a preset is sending, because the car takes one
command at a time. This is per phone or browser.

</details>

<details>
<summary><b>About the car picture</b></summary>

With a model and a paint colour chosen, the card shows Leapmotor's own side view of that car, loaded straight from
leapmotor.net. The photos are © Leapmotor and are not part of this card. Your browser contacts Leapmotor's website for
it, so they see your IP address. Choose **Drawing** (or `image: drawing`) if you do not want that. Without a photo for
your model and colour (most C10 colours, B10 Abyss Blue), or when Leapmotor moves it, you get the drawn car.

</details>

## Climate presets

A preset sends several settings in one tap. The card starts with five:

| Preset             | What it does                                                                            |
| ------------------ | --------------------------------------------------------------------------------------- |
| **Winter morning** | 22 °C, quick heat, heated driver seat and steering wheel                                |
| **Cool down**      | 19 °C, quick cool                                                                       |
| **Hot car**        | Windows open, 16 °C, fan at full, quick cool. After two minutes the windows close again |
| **Defrost**        | Defrost and heated mirrors                                                              |
| **All off**        | Climate and all heating off                                                             |

Change their order, name, icon, colour and steps, remove them, or add your own. Give heating, windows, sunshade,
recirculation or the climate mode a time under **How long**, such as "Open windows for 2 minutes", and Home Assistant
switches it off or closes it again. **What happens** shows what runs right away and what runs later.

<details>
<summary><b>How the steps are sent</b></summary>

- The car takes one command at a time, so the steps are sent 30 seconds apart: the first at once, the rest by Home
  Assistant. A preset of four steps takes a minute and a half. Drag the steps to choose the order.
- Steps your car does not have are skipped.
- Heating goes on at level 3 (seats) or 2 (steering wheel).
- Heating and climate steps the car does not confirm are sent once more and then reported in a Home Assistant
  notification. The preset carries on.
- After a windows or sunshade step, the car has up to 90 seconds to report that they actually moved. If it does not, the
  step is sent once more. If the car still does not confirm it, the preset stops there and a notification says so.
- A removed ready-made preset can be added back under **Add preset**.

</details>

<details>
<summary><b>Run a preset on a schedule</b></summary>

Switch on **Schedule** under a preset, or add it in YAML:

```yaml
schedule: { time: '07:30', days: [mon, tue, wed, thu, fri] } # without days: every day
```

The card turns it into a Home Assistant automation named "Leapmotor Mate card: <preset>", which also runs when no one has
the dashboard open. Nothing is written by itself: an administrator opens the card editor, chooses **Set up in Home
Assistant…** under **Climate presets**, checks the list of what will be created, overwritten and deleted, and confirms.
Do that again after changing a schedule. The editor shows when something is not applied yet.

Use one card per car for schedules: the list of a second card for the same car would offer to delete them.

</details>

### Presets with a time limit

Everything after a preset's first step runs in Home Assistant itself, not in your browser. So **Hot car** also closes the
windows when you have closed the app. Normally there is nothing to set up for an administrator. If Home Assistant restarts
in the meantime, what was still to come does not run.

<details>
<summary><b>For other users than an administrator</b></summary>

Home Assistant needs a small helper script for them, `script.leapmotor_mate_card_steps`. An administrator adds it with
**Set up in Home Assistant…** in the card editor. Until then, a preset with more than one step sends nothing for other
users and says why, so windows never open without something to close them.

</details>

<details>
<summary><b>If the card could not add the helper script</b></summary>

This only happens when your scripts are not stored in `scripts.yaml`, for example when you removed
`script: !include scripts.yaml` from `configuration.yaml`. The card editor then shows the error under **Climate
presets**. Add the script once by hand:

1. In Home Assistant, go to **Settings → Automations & scenes → Scripts** and choose **Create script → Create new
   script**.
2. Open the **⋮** menu at the top right and choose **Edit in YAML**.
3. Replace all text with the script below (or press **Copy script** in the card editor), and save.
4. Check that the script's entity ID is `script.leapmotor_mate_card_steps`.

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

## Mini card

For a phone's home screen there is also **Leapmotor Mate Mini Card**: battery, range, whether the car is parked, driving
or charging, and the lock button, in one row. Tap the battery for its history. When Mate's data is old it says so instead
of the status.

```yaml
type: custom:leapmotor-mate-mini-card
# optional: device, name, style (mate, clean, neon, app, ocean-drive), language
```

## YAML

The editor writes this for you. The smallest configuration is:

```yaml
type: custom:leapmotor-mate-card
```

<details>
<summary><b>All options</b></summary>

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

</details>

<details>
<summary><b>Write a climate preset in YAML</b></summary>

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

| Step              | Settings                                                                            |
| ----------------- | ----------------------------------------------------------------------------------- |
| `target_temp`     | `value`: 16 to 30                                                                   |
| `fan_level`       | `value`: 1 to 7                                                                     |
| `ac_mode`         | `mode`: `auto`, `off`, `quick_heat`, `quick_cool`, `quick_ventilation` or `defrost` |
| `heat`            | `target`: `driver_seat`, `passenger_seat`, `steering` or `mirror`; `on`             |
| `recirculation`   | `on`                                                                                |
| `windows`         | `open`                                                                              |
| `sunshade`        | `open`                                                                              |
| `preheat_battery` | none                                                                                |

Give a step that switches something on or opens it `minutes` (at most 30) to have it switched off or closed again after
that time, for example `{ type: windows, open: true, minutes: 2 }`. Windows open to Mate's vent position (20 %); Mate does
not offer Home Assistant a way to choose another percentage. The editor only offers the steps your car supports.

Without a `presets` key the card shows the five defaults. `presets: []` shows none. Older configurations may still use a
`wait` step (`value` in minutes, at most 10).

</details>

## Languages

Czech, Dutch, English, French, German, Croatian, Italian, Polish, Portuguese and Spanish, the same ten as Leapmotor Mate.
The card follows the language of your Home Assistant profile. To choose another, set **Language** in the editor, or
`language: de` in YAML.

## Questions and ideas

Something looks wrong, or your car is missing something? [Open an issue](https://github.com/Joeyschrama/leapmotor-mate-card/issues) with
your model and a screenshot.

If the card earned a place on your dashboard, a star helps other owners find it.

## Good to know

This is an independent project. It is not made by, affiliated with or endorsed by Leapmotor or the Leapmotor Mate project.
The car in the pictures above is Leapmotor's own photo, © Leapmotor. The pictures use made-up data.

The themes in the animation are the Home Assistant default, [Biscayne](https://github.com/Joeyschrama/biscayne) and
[Catppuccin](https://github.com/catppuccin/home-assistant).

Leapmotor Mate Card is available under the [MIT license](LICENSE).
