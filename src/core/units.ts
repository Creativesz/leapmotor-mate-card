import type { HomeAssistant, LmcConfig, Units } from '../types';
import { withLanguage } from './i18n';

export const MILES_PER_KM = 0.621371;
const PSI_PER_BAR = 14.5038;

/** Per target system: the units it replaces, with their replacement. */
const TO: Record<Units, Record<string, [string, (n: number) => number]>> = {
  imperial: {
    km: ['mi', (n) => n * MILES_PER_KM],
    'km/h': ['mph', (n) => n * MILES_PER_KM],
    '°C': ['°F', (n) => (n * 9) / 5 + 32],
    bar: ['psi', (n) => n * PSI_PER_BAR],
    kPa: ['psi', (n) => (n / 100) * PSI_PER_BAR],
  },
  metric: {
    mi: ['km', (n) => n / MILES_PER_KM],
    mph: ['km/h', (n) => n / MILES_PER_KM],
    '°F': ['°C', (n) => ((n - 32) * 5) / 9],
    psi: ['bar', (n) => n / PSI_PER_BAR],
  },
};

/** A value in the sensor's unit, in the units the card shows. Other units pass through. */
export function convert(hass: HomeAssistant, n: number, unit: string): [number, string] {
  const to = hass.lmc && TO[hass.lmc.units][unit];
  return to ? [to[1](n), to[0]] : [n, unit];
}

/** `tyre_range` is in bar, whatever unit the sensor reports. */
export const toBar = (n: number, unit: unknown) =>
  unit === 'psi' ? n / PSI_PER_BAR : unit === 'kPa' ? n / 100 : n;

/** Profile date order → a locale that writes dates that way. */
const ORDER: Record<string, string> = { DMY: 'en-GB', MDY: 'en-US', YMD: 'sv-SE' };

function validLocale(tag: string | undefined): string | undefined {
  try {
    return tag && Intl.DateTimeFormat.supportedLocalesOf(tag).length ? tag : undefined;
  } catch {
    return undefined; // not a locale tag at all: YAML typo
  }
}

const cache = new WeakMap<HomeAssistant, Map<string, HomeAssistant>>();

/** hass with the card's language, units and date notation; the same object per input. */
export function withOptions(
  hass: HomeAssistant,
  config: Pick<LmcConfig, 'language' | 'units' | 'date_format'>,
): HomeAssistant {
  const base = withLanguage(hass, config.language);
  const key = `${config.units}|${config.date_format}`;
  let byKey = cache.get(base);
  if (!byKey) cache.set(base, (byKey = new Map()));
  let out = byKey.get(key);
  if (!out) {
    const own = validLocale(config.date_format);
    const clock = hass.locale?.time_format;
    out = {
      ...base,
      lmc: {
        units:
          config.units === 'metric' || config.units === 'imperial'
            ? config.units
            : hass.config?.unit_system?.length === 'mi'
              ? 'imperial'
              : 'metric',
        dateLocale: own ?? ORDER[hass.locale?.date_format ?? ''],
        // A chosen notation brings its own clock; otherwise the profile's 12/24 hour choice.
        hour12: own ? undefined : clock === '12' ? true : clock === '24' ? false : undefined,
      },
    };
    byKey.set(key, out);
  }
  return out;
}

/** Imperial drivers read efficiency as miles per kWh. */
export function efficiency(hass: HomeAssistant, c: { value: number; unit: string }) {
  if (hass.lmc?.units !== 'imperial') return c;
  return c.unit === 'kWh/100km'
    ? { value: (100 * MILES_PER_KM) / c.value, unit: 'mi/kWh' }
    : { value: c.value / MILES_PER_KM, unit: '%/100mi' };
}
