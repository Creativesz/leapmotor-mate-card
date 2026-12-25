export type StyleName = 'mate' | 'clean' | 'neon' | 'app' | 'ocean-drive';
export type BlockName =
  | 'header'
  | 'status'
  | 'car'
  | 'location'
  | 'presets'
  | 'quick_actions'
  | 'active'
  | 'climate'
  | 'heating'
  | 'trips'
  | 'charges'
  | 'v2l';
export type Units = 'metric' | 'imperial';
export interface LmcColors {
  accent?: string;
  background?: string;
  surface?: string;
  text?: string;
  ok?: string;
  warning?: string;
  alert?: string;
  radius?: number;
  glow?: boolean;
}
/** `minutes`: switch it off (or close it) again after that long; Home Assistant does that. */
type Timed = { minutes?: number };
export type PresetStep =
  | { type: 'target_temp'; value: number }
  | { type: 'fan_level'; value: number }
  | ({ type: 'recirculation'; on: boolean } & Timed)
  | ({
      type: 'ac_mode';
      mode: 'auto' | 'off' | 'quick_heat' | 'quick_cool' | 'quick_ventilation' | 'defrost';
    } & Timed)
  | ({
      type: 'heat';
      target: 'driver_seat' | 'passenger_seat' | 'steering' | 'mirror';
      on: boolean;
    } & Timed)
  | { type: 'preheat_battery' }
  | ({ type: 'windows'; open: boolean } & Timed)
  | ({ type: 'sunshade'; open: boolean } & Timed)
  /** Pause, in minutes (at most 10), before the next step. Older configs; the editor offers durations instead. */
  | { type: 'wait'; value: number };
export type Weekday = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';
export interface Preset {
  id: string;
  name: string;
  icon?: string;
  color?: string;
  confirm?: boolean;
  steps: PresetStep[];
  /** Run by Home Assistant at this time ("HH:MM"), on these days (none or all: every day). */
  schedule?: { time: string; days?: Weekday[] };
}
export type QuickActionId =
  | 'lock'
  | 'trunk'
  | 'windows'
  | 'sunshade'
  | 'unlock'
  | 'find_car'
  | 'open_trunk'
  | 'close_trunk'
  | 'open_windows'
  | 'close_windows'
  | 'preheat_battery'
  | 'unlock_charge_cable'
  | 'open_sunshade'
  | 'close_sunshade';
export type StepState = 'pending' | 'running' | 'done' | 'failed' | 'skipped' | 'handed';
export interface LmcConfig {
  type: 'custom:leapmotor-mate-card';
  device?: string;
  name?: string;
  style?: StyleName;
  colors?: LmcColors;
  blocks?: BlockName[];
  entities?: Record<string, string>;
  vehicle_model?: string;
  capacity_kwh?: number;
  history_days?: number;
  trips_count?: number;
  charges_count?: number;
  tyre_range?: [number, number];
  /** Empty: follow Home Assistant's unit system. */
  units?: Units;
  /** Locale for dates and times, e.g. `nl-NL`. Empty: as in the user's profile. */
  date_format?: string;
  presets?: Preset[];
  quick_actions?: QuickActionId[];
  animations?: boolean;
  /** Paint colour: an id from CAR_COLORS or a custom `#rrggbb`. */
  car_color?: string;
  /** Car picture URL, e.g. /local/b05.png; the drawn diagram shows when unset. */
  image?: string;
  /** A language code from LANGUAGES; unset follows the Home Assistant profile. */
  language?: string;
}

// Minimal local subset of Home Assistant's frontend `hass` object.
export interface HassEntity {
  entity_id: string;
  state: string;
  attributes: Record<string, unknown>;
  last_changed: string;
  last_updated: string;
}
export interface HomeAssistant {
  states: Record<string, HassEntity>;
  entities: Record<
    string,
    { entity_id: string; device_id?: string | null; platform: string; hidden?: boolean }
  >;
  devices: Record<
    string,
    {
      id: string;
      name: string | null;
      name_by_user?: string | null;
      manufacturer: string | null;
      model: string | null;
    }
  >;
  locale: { language: string; time_zone?: string; time_format?: string; date_format?: string };
  config?: { time_zone: string; currency?: string; unit_system?: { length: string } };
  /** Added by the card from its own options (core/units). */
  lmc?: { units: Units; dateLocale?: string; hour12?: boolean };
  language: string;
  themes: { darkMode: boolean };
  callService(
    domain: string,
    service: string,
    data?: Record<string, unknown>,
    target?: Record<string, unknown>,
  ): Promise<unknown>;
  callWS<T>(msg: Record<string, unknown>): Promise<T>;
  callApi<T>(method: string, path: string, data?: Record<string, unknown>): Promise<T>;
  user?: { is_admin: boolean };
}

declare global {
  interface Window {
    customCards?: { type: string; name: string; description?: string; preview?: boolean }[];
    loadCardHelpers?: () => Promise<{
      createCardElement(config: Record<string, unknown>): HTMLElement & { hass?: HomeAssistant };
    }>;
  }
}
