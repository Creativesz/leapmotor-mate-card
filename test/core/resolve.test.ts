import { describe, expect, it } from 'vitest';
import { findMateDevices, isStale, num, resolveVehicle, str } from '../../src/core/resolve';
import { KEYS } from '../../src/core/keys';
import { fakeHass, OWNER_DEVICE_ID, OWNER_SLUG } from '../fixtures/hass';
import type { LmcConfig } from '../../src/types';

const config: LmcConfig = { type: 'custom:leapmotor-mate-card' };
const S = `sensor.${OWNER_SLUG}`;
const twoMates = [
  { id: OWNER_DEVICE_ID, name: 'Leapmotor Mate 123456', slug: OWNER_SLUG },
  { id: 'second', name: 'Leapmotor Mate 999', slug: 'leapmotor_mate_999' },
];

describe('fakeHass', () => {
  it('holds all 84 owner entities plus the add-on entity', () => {
    const mqtt = Object.values(fakeHass().entities).filter((e) => e.platform === 'mqtt');
    expect(mqtt).toHaveLength(84);
  });
});

describe('findMateDevices', () => {
  it('finds the owner car and ignores the Mate add-on device', () => {
    expect(findMateDevices(fakeHass())).toEqual([
      { id: OWNER_DEVICE_ID, name: 'Leapmotor Mate 123456' },
    ]);
  });

  it('prefers name_by_user', () => {
    const hass = fakeHass();
    hass.devices[OWNER_DEVICE_ID].name_by_user = 'My B05';
    expect(findMateDevices(hass)[0].name).toBe('My B05');
  });

  it('ignores a Leapmotor Vehicle device without mqtt entities', () => {
    const hass = fakeHass();
    for (const e of Object.values(hass.entities)) e.platform = 'other';
    expect(findMateDevices(hass)).toEqual([]);
  });
});

describe('resolveVehicle', () => {
  it('resolves the owner car', () => {
    const r = resolveVehicle(fakeHass(), config);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.deviceId).toBe(OWNER_DEVICE_ID);
    expect(r.name).toBe('Leapmotor Mate 123456');
    expect(r.entities.battery).toBe(`${S}_battery`);
    expect(r.entities.door_lock).toBe(`lock.${OWNER_SLUG}_door_lock`);
    expect(r.entities.location).toBe(`device_tracker.${OWNER_SLUG}_location`);
    expect(Object.keys(r.entities).sort()).toEqual(Object.keys(KEYS).sort());
  });

  it('keeps suffixes apart across domains and longer keys', () => {
    const r = resolveVehicle(fakeHass(), config);
    if (!r.ok) throw new Error('not ok');
    expect(r.entities.trunk).toBe(`binary_sensor.${OWNER_SLUG}_trunk`);
    expect(r.entities.ac_target).toBe(`${S}_ac_target`);
    expect(r.entities.ac_target_temperature).toBe(`number.${OWNER_SLUG}_ac_target_temperature`);
  });

  it('does not take a longer entity for a missing key', () => {
    const hass = fakeHass({
      states: { [`${S}_range`]: null, [`${S}_fuel_range`]: '120' },
    });
    hass.entities[`${S}_fuel_range`] = {
      entity_id: `${S}_fuel_range`,
      device_id: OWNER_DEVICE_ID,
      platform: 'mqtt',
    };
    const r = resolveVehicle(hass, config);
    if (!r.ok) throw new Error('not ok');
    expect(r.entities.range).toBeUndefined();
  });

  it('uses config.entities overrides', () => {
    const hass = fakeHass({ states: { [`${S}_battery`]: null, 'sensor.my_soc': '50' } });
    hass.entities['sensor.my_soc'] = {
      entity_id: 'sensor.my_soc',
      device_id: OWNER_DEVICE_ID,
      platform: 'mqtt',
    };
    const r = resolveVehicle(hass, { ...config, entities: { battery: 'sensor.my_soc' } });
    if (!r.ok) throw new Error('not ok');
    expect(r.entities.battery).toBe('sensor.my_soc');
    expect(r.entities.range).toBe(`${S}_range`);
  });

  it('asks to pick when there are two Mate cars', () => {
    expect(resolveVehicle(fakeHass({ mates: twoMates }), config)).toEqual({
      ok: false,
      reason: 'multiple_devices',
    });
  });

  it('uses config.device to pick one of several', () => {
    const r = resolveVehicle(fakeHass({ mates: twoMates }), { ...config, device: 'second' });
    if (!r.ok) throw new Error('not ok');
    expect(r.entities.battery).toBe('sensor.leapmotor_mate_999_battery');
  });

  it('reports no_device and device_not_found', () => {
    expect(resolveVehicle(fakeHass({ mates: [] }), config)).toEqual({
      ok: false,
      reason: 'no_device',
    });
    expect(resolveVehicle(fakeHass(), { ...config, device: 'nope' })).toEqual({
      ok: false,
      reason: 'device_not_found',
    });
  });

  it('leaves seat-heating keys undefined when the car has none', () => {
    const hass = fakeHass({
      states: {
        [`${S}_seat_heating_driver`]: null,
        [`button.${OWNER_SLUG}_driver_seat_heat_on`]: null,
      },
    });
    const r = resolveVehicle(hass, config);
    if (!r.ok) throw new Error('not ok');
    expect(r.entities.seat_heating_driver).toBeUndefined();
    expect(r.entities.driver_seat_heat_on).toBeUndefined();
    expect(r.entities.seat_heating_passenger).toBe(`${S}_seat_heating_passenger`);
  });
});

describe('value helpers', () => {
  it('num() returns null for non-numeric states', () => {
    for (const s of ['unavailable', 'unknown', '', 'abc']) {
      expect(num(fakeHass({ states: { [`${S}_battery`]: s } }), `${S}_battery`)).toBeNull();
    }
    expect(num(fakeHass(), `${S}_battery`)).toBe(87.6);
    expect(num(fakeHass(), undefined)).toBeNull();
    expect(num(fakeHass(), 'sensor.missing')).toBeNull();
  });

  it('str() returns the state or null', () => {
    expect(str(fakeHass(), `${S}_gear`)).toBe('P');
    expect(str(fakeHass({ states: { [`${S}_gear`]: 'unavailable' } }), `${S}_gear`)).toBeNull();
    expect(str(fakeHass(), undefined)).toBeNull();
  });

  it('isStale follows data_link and data_age', () => {
    const ents = { data_link: `${S}_data_link`, data_age: `${S}_data_age` };
    expect(isStale(fakeHass(), ents)).toBe(true);
    const fresh = (age: string) =>
      fakeHass({ states: { [`${S}_data_link`]: 'fresh', [`${S}_data_age`]: age } });
    expect(isStale(fresh('30'), ents)).toBe(false);
    expect(isStale(fresh('901'), ents)).toBe(true);
  });

  it('isStale: parked, no new data is normal; only a day without data warns', () => {
    const ents = { data_link: `${S}_data_link`, data_age: `${S}_data_age`, state: `${S}_state` };
    const parked = (age: string, link = 'no_new_data') =>
      fakeHass({
        states: { [`${S}_data_link`]: link, [`${S}_data_age`]: age, [`${S}_state`]: 'parked' },
      });
    expect(isStale(parked('36000'), ents)).toBe(false);
    expect(isStale(parked('86401'), ents)).toBe(true);
    expect(isStale(parked('30', 'unavailable'), ents)).toBe(true);
  });

  it('isStale without a data_link entity uses data_age alone', () => {
    const ents = { data_age: `${S}_data_age` };
    const aged = (age: string) => fakeHass({ states: { [`${S}_data_age`]: age } });
    expect(isStale(aged('30'), ents)).toBe(false);
    expect(isStale(aged('901'), ents)).toBe(true);
  });
});
