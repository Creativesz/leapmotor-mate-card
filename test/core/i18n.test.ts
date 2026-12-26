import { describe, expect, it } from 'vitest';
import { LANGUAGES, t, withLanguage } from '../../src/core/i18n';
import en from '../../src/i18n/en.json';
import nl from '../../src/i18n/nl.json';
import { fakeHass } from '../fixtures/hass';
import type { HomeAssistant } from '../../src/types';

function hassIn(language: string): HomeAssistant {
  const hass = fakeHass();
  hass.locale = { language };
  return hass;
}

describe('t', () => {
  it('returns Dutch for nl-NL', () => {
    expect(t(hassIn('nl-NL'), 'status.parked')).toBe('Geparkeerd');
  });

  it('returns English for an unsupported language', () => {
    expect(t(hassIn('ja'), 'status.parked')).toBe('Parked');
  });

  it('returns the key for an unknown key', () => {
    expect(t(hassIn('nl'), 'nope.missing')).toBe('nope.missing');
  });

  it('falls back to hass.language when locale is missing', () => {
    const hass = { ...fakeHass(), language: 'nl' } as Partial<HomeAssistant>;
    delete hass.locale;
    expect(t(hass as HomeAssistant, 'status.parked')).toBe('Geparkeerd');
  });

  it('interpolates {name} placeholders', () => {
    expect(t(hassIn('en'), 'error.no_device', { name: 'X' })).toContain('Leapmotor');
    expect(t(hassIn('en'), 'location.away', { distance: '3 km' })).toBe('3 km from home');
  });

  it('en.json and nl.json have identical key sets', () => {
    expect(Object.keys(nl).sort()).toEqual(Object.keys(en).sort());
  });

  it('offers the ten languages Leapmotor Mate has', () => {
    expect(Object.keys(LANGUAGES).sort()).toEqual([
      'cs',
      'de',
      'en',
      'es',
      'fr',
      'hr',
      'it',
      'nl',
      'pl',
      'pt',
    ]);
  });

  it.each(Object.keys(LANGUAGES))(
    '%s has every key, no extra keys, and the same placeholders',
    (l) => {
      const strings = LANGUAGES[l].strings;
      expect(Object.keys(strings).sort()).toEqual(Object.keys(en).sort());
      const vars = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
      for (const [k, v] of Object.entries(en as Record<string, string>)) {
        expect(vars(strings[k]), `${l} ${k}`).toEqual(vars(v));
        expect(strings[k].trim(), `${l} ${k}`).not.toBe('');
      }
    },
  );

  it('uses the base language for regional codes', () => {
    expect(t(hassIn('de-AT'), 'status.parked')).toBe('Geparkt');
    expect(t(hassIn('pt-BR'), 'status.parked')).toBe('Estacionado');
    expect(t(hassIn('fr'), 'qa.lock')).toBe('Verrouiller / déverrouiller');
  });

  it('withLanguage overrides the profile language and returns the same object each time', () => {
    const hass = hassIn('en');
    const fr = withLanguage(hass, 'fr');
    expect(t(fr, 'status.parked')).toBe('Stationné');
    expect(fr.locale.language).toBe('fr');
    expect(withLanguage(hass, 'fr')).toBe(fr);
    expect(withLanguage(hass, undefined)).toBe(hass);
    expect(fr.states).toBe(hass.states);
  });
});
