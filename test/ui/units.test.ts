import { afterEach, describe, expect, it } from 'vitest';
import '../../src/leapmotor-mate-card';
import { resolveVehicle } from '../../src/core/resolve';
import { convert, toBar, withOptions } from '../../src/core/units';
import { dateTimeText, fmt } from '../../src/ui/blocks/format';
import type { HomeAssistant, LmcConfig } from '../../src/types';
import { fakeHass } from '../fixtures/hass';

const P = 'leapmotor_mate_123456';
const base: LmcConfig = { type: 'custom:leapmotor-mate-card' };
const AT = new Date(2026, 11, 7, 14, 30).getTime();

afterEach(() => {
  document.body.innerHTML = '';
});

describe('units', () => {
  it('converts between metric and imperial, and leaves other units alone', () => {
    const imperial = withOptions(fakeHass(), { units: 'imperial' });
    expect(convert(imperial, 100, 'km')[0]).toBeCloseTo(62.14, 1);
    expect(convert(imperial, 20, '°C')).toEqual([68, '°F']);
    expect(convert(imperial, 7.2, 'kW')).toEqual([7.2, 'kW']);
    expect(fmt(imperial, `sensor.${P}_tyre_fl`, 2)).toMatch(/^\d+ psi$/);
    expect(toBar(36.26, 'psi')).toBeCloseTo(2.5, 2);
  });

  it('follows Home Assistant when not set', () => {
    const hass = fakeHass();
    hass.config = { time_zone: 'UTC', unit_system: { length: 'mi' } };
    expect(withOptions(hass, {}).lmc!.units).toBe('imperial');
    expect(withOptions(fakeHass(), {}).lmc!.units).toBe('metric');
  });

  it('the status list shows miles and °F', async () => {
    const hass = withOptions(fakeHass(), { units: 'imperial' });
    const res = resolveVehicle(hass, base);
    if (!res.ok) throw new Error('no vehicle');
    const el = document.createElement('lmc-status') as HTMLElement & Record<string, unknown>;
    Object.assign(el, { hass, ents: res.entities, config: base });
    document.body.appendChild(el);
    await el.updateComplete;
    const text = el.shadowRoot!.textContent!;
    expect(text).toContain(' mi');
    expect(text).toContain('°F');
    expect(text).not.toContain('°C');
  });
});

describe('date notation', () => {
  const text = (hass: HomeAssistant, date_format?: string) =>
    dateTimeText(withOptions(hass, { date_format }), AT);

  it('writes Dutch dates for an English profile', () => {
    expect(text(fakeHass(), 'nl-NL')).toBe('07-12-2026, 14:30');
  });

  it('follows the profile date order and clock', () => {
    const hass = fakeHass();
    hass.locale = { language: 'en', date_format: 'DMY', time_format: '24' };
    expect(text(hass)).toBe('07/12/2026, 14:30');
  });

  it('ignores a locale that does not exist', () => {
    expect(text(fakeHass(), 'not a locale!')).toBe(text(fakeHass()));
  });
});
