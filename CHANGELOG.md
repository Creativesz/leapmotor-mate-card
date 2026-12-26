# Changelog

## Unreleased

- **A clearer card editor.** Every section has an icon and a line that says what is set now, so you
  only open what you want to change. Everything about the car is under **Vehicle**, including its
  picture, paint colour and tyre pressures. Language, units and dates are under **Language and units**.
- **The styles are listed below each other**, each with a small colour sample and its own line.
- **What to show** starts with four closed panels. Open one to choose its parts; the number of trips
  and charges and the days of history are inside **History**.
- **The card asks before it changes the charge limit**, so a slider moved by accident sends nothing.
- **Better translations** in Czech, German, Spanish, French, Croatian, Italian, Polish and Portuguese:
  consistent words for presets and the sunshade, clearer Polish lock states and shorter labels.
- **Fixed: a preset asking for more or less than the car accepts stopped halfway.** Home Assistant
  refused the value, so the ready-made **Hot car** preset (16 °C, while Mate starts at 18) could
  leave the windows open. Temperature and fan speed now stay within the car's limits, and Hot car
  asks for 18 °C.
- **Fixed:** the temperature slider offered values Mate does not accept when the car reported one.
- **Fixed:** switching the climate off counted as done when the car's state dropped out.
- **Fixed:** switching the charging window off with only one time filled in ended in "did not
  confirm".

## v0.15.1

- **New README**, on GitHub and in the Marketplace: pictures of every style, the editor and the card on a
  phone, and a clearer order. The card itself did not change.

## v0.15.0

- **The Clean style now really looks like your theme.** Each part is drawn as one of the theme's own
  cards, with its background, frosted glass, corners, border and shadow, without a second panel
  around it. This also goes for the mini card. An own background or panel colour still works. The extra
  shadow under the car is gone here too, because the pictures have their own.
- **Biscayne Ocean Drive is calmer**, like the full Biscayne theme: smaller corners, softer colours, a
  quieter sky and sun, and panels that let a little more of the sky through.
- **New logo**, with the same car and battery ring.

## v0.14.0

- **New style: Biscayne Ocean Drive.** Glass panels over a Miami sky, with the sun behind the car:
  sunrise in light mode, sunset in dark mode. It matches the Biscayne theme for Home Assistant and
  also works without it. Choose it under **Appearance → Style**, also for the mini card.

## v0.13.0

- **New: Climate** block: set the target temperature and switch the climate on or off without a
  preset. Changing the temperature also switches the climate on. If you chose your own blocks,
  switch it on in the card editor under **What to show**.
- **New: set the charging window** from the card, under the charge limit.
- **Fixed: the charging window never showed.** The card read the plan in another format than Mate
  sends it.
- **Fixed:** the lock on the drawn car and a second try of seat heating could send a command while
  another was still under way.
- **Fixed:** the charge limit said "Sent" when the car had not confirmed it.
- **Fixed:** trips and charges now reload at once after you change the car, model or number of days.
- **Fixed:** the mini card now warns when the data is old.
- The card editor shows when a schedule change is not applied yet, and uses the card's language and
  units in what it writes.
- The card redraws only when something it shows changes. The confirm dialog keeps keyboard focus.

## v0.12.1

- **Fixed: a double shadow** under the Leapmotor car photo.

## v0.12.0

- **The card no longer talks to the Mate add-on directly**, only to the entities Mate creates. This
  means:
  - Trips and charges are worked out from Home Assistant's history. Charges added by hand in Mate,
    Mate's place names, charge costs and the **Per month** block are gone.
  - Seat heating is on (level 3) or off. It now always goes to the car the card shows.
- **Car picture**: Leapmotor's own side view of your model and paint, loaded from leapmotor.net.
  Open doors and the charge cable are no longer drawn on it. `image: drawing` gives the drawn car.
- **Nothing is written without asking**: the helper script and schedule automations are only
  created, changed or deleted when an administrator presses **Set up in Home Assistant…** in the
  card editor and confirms the list. **After updating, do this once** if you use schedules: it
  replaces the old automations.

## v0.11.0

- **Fixed: presets did not switch everything on.** Their commands went out 1.5 seconds apart, while
  the car takes one at a time and dropped the earlier ones. They are now 30 seconds apart, sent by
  Home Assistant after the first, so you can close the app. Existing schedules are updated when an
  administrator opens the dashboard.
- New block **Heating**: sliders for seat heating (off, 1, 2, 3) and the steering wheel (off, 2).
  Seat levels need the Mate add-on (administrators). If you set `blocks` yourself, switch it on under
  **What to show**.
- The preset editor has sliders, switches and buttons instead of dropdowns, so no names are cut off.
- **Drag the steps** of a preset to choose the order they are sent in.
- **Check and retry**: when the car does not report that heating, climate, windows or the sunshade
  changed, the command is sent once more, then reported in a notification (presets) or under the
  sliders. The helper script is updated when an administrator opens the dashboard.
- **Lockout**: after a command the other command buttons and sliders wait 30 seconds, or as long as
  a preset is sending.
- Tap a trip or charge for its **recap**; tap state, speed or gear for their history.

## v0.10.0

- **Charge costs**: each charge shows what it cost, as Mate has it.
- New block **Per month**: distance, kWh charged, cost and consumption of this month beside the
  previous one. On by default; needs the Mate add-on (administrators).
- **Charging plan**: under the charge limit, when the car is set to charge.
- Tap the battery percentage or the range for its history graph.
- **Units**: metric (km, °C, bar) or imperial (mi, °F, psi, mi/kWh). Left on automatic it follows
  Home Assistant.
- **Date and time**: choose the notation yourself, for example Dutch dates with an English Home
  Assistant. Left on automatic the card now also follows the date order and 12/24 hour clock of
  your profile.

## v0.9.1

- **Last charge** now comes from the Mate add-on when the card can reach it, so charges you added by
  hand in Mate show up too. A hand-added charge shows its date and kWh; battery level and power are
  left out when Mate has none. Without the add-on (or for users who are not an administrator) the
  card works charges out from the history, as before.
- **Active now** is centred, like the buttons around it.

## v0.9.0

- New block **Active now**: one row of chips with only what is switched on right now: climate with
  its target temperature, fan level, heated and ventilated seats with their level, heated steering
  wheel and heated mirrors. A tap on a chip switches it off. It is on by default; switch it off
  under **What to show**.
- A **charge limit slider** under the last charge: set the car's limit (50–100 %) by letting go of
  the slider. It shows the value you asked for until the car confirms.
- The README now explains step by step how to install the card with HACS as a custom repository or
  by hand, until it is accepted in the default HACS list.

## v0.8.0

- Recent trips now come from the Mate add-on when the card can reach it: the same trips, places
  and kWh/100km as Mate shows, from the energy the car itself measures instead of an estimate from
  the battery percentage. Without the add-on (or for users who are not an administrator) the card
  still works out trips from the history, as before.
- The logo in the README no longer has the heading line running through it.

## v0.7.1

- The windows button and the windows step in presets show a car door instead of a house window.

## v0.7.0

- Trunk, windows and sunshade are one button each, like the lock: it shows the state (orange when
  the trunk or windows are open) and a tap does the opposite.
- The model choice names the real versions with their battery, such as **B05 — Life Pro — 56.2
  kWh** or **C10 — Design ProMax AWD — 81.9 kWh**, taken from Leapmotor's Dutch configurator. The
  new B03 and the B10's 60.8 kWh battery are in the list too. Your current choice stays valid.
- All styles now have the same rounded corners as **App**.
- **Own colours** in the editor: choose the accent, background, panel and text colour yourself.
- The editor explains the styles, what the accent colour is used for and what **Animations** does
  (a moving shine over the battery while charging).

## v0.6.0

- Run a climate preset at a set time: under **Schedule** in the preset, pick a time and the days,
  for example **Winter morning** at 07:30 on weekdays. Home Assistant runs it by itself, also when
  no one has the dashboard open. The card sets up the automation for you when an administrator
  opens the dashboard; the preset button shows the time.
- New **Leapmotor Mate Mini Card** for a phone's home screen: battery, range, status and the lock
  button in one row.
- Lock and unlock are one button now. It shows the car's state: green **Locked**, or orange **Not
  locked** so you see at a glance that the car is open. Tap it to do the opposite; unlocking still
  asks first.
- An open sunshade is no longer shown as a warning.
- **Last seen** no longer turns into a warning while the car is parked: a parked car can send
  nothing for many hours. Parked, the card only warns after a whole day without data; while
  driving or charging it still warns after 15 minutes.

## v0.5.0

- Give a step a time limit, in the same row: "Driver seat heating on for 10 minutes", "Open
  windows for 2 minutes". Home Assistant switches it off or closes it again afterwards, also when
  the dashboard is closed. No more separate open, wait and close steps; **Hot car** now uses this.
- The climate presets editor is easier to read: every step is one block with its icon, its
  settings side by side and a cross to remove it. Add a step with one tap on its button, and see
  under **What happens** what runs right away and what runs after how many minutes.
- Removed one of the ready-made presets, such as **All off**? Add it back under **Add preset**.
- A wait step from an older config keeps working.

## v0.4.0

- Two new climate presets: **All off** turns the climate and all heating off in one tap, and
  **Hot car** opens the windows, sets 16 °C with the fan at full and quick cool, and closes the
  windows again after two minutes. Like the others, you can change or remove them.
- Presets can now also open and close the windows and the sunshade, and wait a number of minutes
  (at most 10) between steps.
- After a windows or sunshade step the card checks that the car really reports the windows or
  sunshade open or closed. If the car does not confirm it within 90 seconds, the preset stops
  there and tells you, so it never carries on as if it worked.
- From a wait onward, a preset runs in Home Assistant itself, so **Hot car** closes the windows
  even when you have closed the app or the dashboard. If the car does not confirm a windows or
  sunshade step, Home Assistant sends it once more, and otherwise stops and leaves a notification.
  Nothing to install: for other users than administrators the card adds a small helper script to
  your scripts by itself, the first time an administrator opens the dashboard. Only if that is not
  possible does the card editor show how to add it by hand (also in the README).
- Windows open to Mate's vent position (20 %). Another percentage is not possible, because Mate
  does not offer Home Assistant a way to choose one.

## v0.3.0

- The card now speaks the same ten languages as Leapmotor Mate: Czech, Dutch, English, French,
  German, Croatian, Italian, Polish, Portuguese and Spanish. It follows the language of your Home
  Assistant profile, or pick one yourself under **Vehicle → Language** in the card editor.
- **What to show** in the card editor now follows the card's own layout: one group per panel
  (Battery and status, Car, History, Map), with that panel's parts inside it. Drag a group to move
  the whole panel, or drag a row to move it within its panel. Quick actions and climate presets
  now visibly stay with the car, instead of seeming to have their own place in the list.
- Each panel has its own switch, so you can turn off a whole panel at once. Switching it back on
  brings back its usual parts.
- "Charging" in that list is now called "Last charge and charging", so it is clear which part it
  is. Your existing settings keep working as they are.

## v0.2.0

- The card now comes with three climate presets: **Winter morning** (22 °C, quick heat, heated
  driver seat and steering wheel), **Cool down** (19 °C, quick cool) and **Defrost** (defrost and
  heated mirrors). In the card editor you can drag them into another order, change them, remove
  them or add your own. If you already set your own presets, nothing changes for you.
- The README and the card picker now say plainly that the card needs the Leapmotor Mate add-on,
  and that this project is independent: not made by or affiliated with Leapmotor or Leapmotor
  Mate.

## v0.1.0

- First release: battery and range, the car with doors, windows and tyres, quick actions, climate
  presets, charging, recent trips and location, with a visual editor.
