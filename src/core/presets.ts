import type { HomeAssistant, LmcConfig, Preset } from '../types';
import { t } from './i18n';

/** Shown until the user edits the presets; steps a car lacks are skipped when run. */
const DEFAULTS: (Omit<Preset, 'name'> & { key: string })[] = [
  {
    id: 'winter_morning',
    key: 'preset.winter_morning',
    icon: 'mdi:snowflake-thermometer',
    color: '#f59e0b',
    steps: [
      { type: 'target_temp', value: 22 },
      { type: 'ac_mode', mode: 'quick_heat' },
      { type: 'heat', target: 'driver_seat', on: true },
      { type: 'heat', target: 'steering', on: true },
    ],
  },
  {
    id: 'cool_down',
    key: 'preset.cool_down',
    icon: 'mdi:snowflake',
    color: '#38bdf8',
    steps: [
      { type: 'target_temp', value: 19 },
      { type: 'ac_mode', mode: 'quick_cool' },
    ],
  },
  {
    // Let the hot air out for two minutes while cooling; Home Assistant closes the windows.
    id: 'hot_car',
    key: 'preset.hot_car',
    icon: 'mdi:weather-sunny-alert',
    color: '#f43f5e',
    confirm: true,
    steps: [
      { type: 'windows', open: true, minutes: 2 },
      { type: 'target_temp', value: 16 },
      { type: 'fan_level', value: 7 },
      { type: 'ac_mode', mode: 'quick_cool' },
    ],
  },
  {
    id: 'defrost',
    key: 'preset.defrost',
    icon: 'mdi:car-defrost-front',
    color: '#a78bfa',
    steps: [
      { type: 'ac_mode', mode: 'defrost' },
      { type: 'heat', target: 'mirror', on: true },
    ],
  },
  {
    id: 'all_off',
    key: 'preset.all_off',
    icon: 'mdi:power',
    color: '#94a3b8',
    steps: [
      { type: 'ac_mode', mode: 'off' },
      { type: 'heat', target: 'driver_seat', on: false },
      { type: 'heat', target: 'passenger_seat', on: false },
      { type: 'heat', target: 'steering', on: false },
      { type: 'heat', target: 'mirror', on: false },
    ],
  },
];

/** The ready-made presets in the user's language; the editor offers them to add back. */
export const defaultPresets = (hass: HomeAssistant): Preset[] =>
  DEFAULTS.map(({ key, ...p }) => ({ ...p, name: t(hass, key) }) as Preset);

/** The configured presets, or the defaults when none are set. */
export function presetsOf(hass: HomeAssistant, config?: LmcConfig): Preset[] {
  return config?.presets ?? defaultPresets(hass);
}
