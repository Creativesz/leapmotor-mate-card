import type { HomeAssistant } from '../types';
import cs from '../i18n/cs.json';
import de from '../i18n/de.json';
import en from '../i18n/en.json';
import es from '../i18n/es.json';
import fr from '../i18n/fr.json';
import hr from '../i18n/hr.json';
import it from '../i18n/it.json';
import nl from '../i18n/nl.json';
import pl from '../i18n/pl.json';
import pt from '../i18n/pt.json';

type Strings = Record<string, string>;

/** The languages Leapmotor Mate itself offers, each named in its own language. */
export const LANGUAGES: Record<string, { name: string; strings: Strings }> = {
  cs: { name: 'Čeština', strings: cs },
  de: { name: 'Deutsch', strings: de },
  en: { name: 'English', strings: en },
  es: { name: 'Español', strings: es },
  fr: { name: 'Français', strings: fr },
  hr: { name: 'Hrvatski', strings: hr },
  it: { name: 'Italiano', strings: it },
  nl: { name: 'Nederlands', strings: nl },
  pl: { name: 'Polski', strings: pl },
  pt: { name: 'Português', strings: pt },
};

/** `pt-BR` or `de-AT` use their base language; anything unknown falls back to English. */
function stringsFor(lang: string): Strings {
  return (LANGUAGES[lang.toLowerCase().split('-')[0]] ?? LANGUAGES.en).strings;
}

export function t(
  hass: HomeAssistant,
  key: string,
  vars?: Record<string, string | number>,
): string {
  const text =
    stringsFor(hass.locale?.language ?? hass.language ?? 'en')[key] ?? (en as Strings)[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (m, name: string) =>
    vars && name in vars ? String(vars[name]) : m,
  );
}

const cache = new WeakMap<HomeAssistant, Map<string, HomeAssistant>>();

/** hass as seen in another language (the card's `language` option); the same object per input. */
export function withLanguage(hass: HomeAssistant, lang?: string): HomeAssistant {
  if (!lang) return hass;
  let byLang = cache.get(hass);
  if (!byLang) cache.set(hass, (byLang = new Map()));
  let out = byLang.get(lang);
  if (!out) {
    out = { ...hass, language: lang, locale: { ...hass.locale, language: lang } };
    byLang.set(lang, out);
  }
  return out;
}
