import { describe, expect, it } from 'vitest';
import { t } from '../../src/core/i18n';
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
    expect(t(hassIn('de'), 'status.parked')).toBe('Parked');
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
    expect(t(hassIn('en'), 'location.away', { distance: 3 })).toBe('3 km from home');
  });

  it('en.json and nl.json have identical key sets', () => {
    expect(Object.keys(nl).sort()).toEqual(Object.keys(en).sort());
  });
});
