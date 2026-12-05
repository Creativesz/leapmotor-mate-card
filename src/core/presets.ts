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
    id: 'defrost',
    key: 'preset.defrost',
    icon: 'mdi:car-defrost-front',
    color: '#a78bfa',
    steps: [
      { type: 'ac_mode', mode: 'defrost' },
      { type: 'heat', target: 'mirror', on: true },
    ],
  },
];

/** The configured presets, or the defaults in the user's language when none are set. */
export function presetsOf(hass: HomeAssistant, config?: LmcConfig): Preset[] {
  return (
    config?.presets ?? DEFAULTS.map(({ key, ...p }) => ({ ...p, name: t(hass, key) }) as Preset)
  );
}
