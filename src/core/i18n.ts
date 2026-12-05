import type { HomeAssistant } from '../types';
import en from '../i18n/en.json';
import nl from '../i18n/nl.json';

type Strings = Record<string, string>;

export function t(
  hass: HomeAssistant,
  key: string,
  vars?: Record<string, string | number>,
): string {
  const lang = hass.locale?.language ?? hass.language ?? 'en';
  const strings: Strings = lang.toLowerCase().startsWith('nl') ? nl : en;
  const text = strings[key] ?? (en as Strings)[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (m, name: string) =>
    vars && name in vars ? String(vars[name]) : m,
  );
}
