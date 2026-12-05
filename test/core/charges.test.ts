import { describe, expect, it } from 'vitest';
import { capacityFor } from '../../src/core/capacity';
import { detectCharges } from '../../src/core/charges';
import {
  ENTS,
  FLAP,
  NO_POWER,
  ONE_HOUR,
  ONGOING,
  TWO_SESSIONS,
  at,
  series,
} from '../fixtures/history/charges';

const B05 = capacityFor({ type: 'custom:leapmotor-mate-card', vehicle_model: 'b05-67' });

describe('detectCharges', () => {
  it('detects a one-hour 11 kW session', () => {
    const [c, ...rest] = detectCharges(series(ONE_HOUR), ENTS, { capacity: B05 });
    expect(rest).toEqual([]);
    expect(c.start).toBe(at(10));
    expect(c.end).toBe(at(70));
    expect(c.durationMin).toBe(60);
    expect(c.kwhAdded).toBeCloseTo(11);
    expect(c.avgKw).toBeCloseTo(11);
    expect(c.peakKw).toBe(11);
    expect(c.socFrom).toBe(50);
    expect(c.socTo).toBe(70);
    expect(c.kwhFromSoc).toBeCloseTo(0.2 * B05!.kwh);
    expect(c.place).toBe('home');
    expect(c.ongoing).toBe(false);
  });

  it('gives kwhFromSoc null without capacity', () => {
    const [c] = detectCharges(series(ONE_HOUR), ENTS, { capacity: null });
    expect(c.kwhFromSoc).toBeNull();
    expect(c.kwhAdded).toBeCloseTo(11);
  });

  it('merges a 1-minute off flap and ignores unavailable samples', () => {
    const charges = detectCharges(series(FLAP), ENTS, { capacity: B05 });
    expect(charges).toHaveLength(1);
    expect(charges[0].start).toBe(at(10));
    expect(charges[0].end).toBe(at(70));
  });

  it('splits sessions an hour apart, newest first', () => {
    const charges = detectCharges(series(TWO_SESSIONS), ENTS, { capacity: B05 });
    expect(charges.map((c) => c.start)).toEqual([at(130), at(10)]);
    expect(charges[0].kwhAdded).toBeCloseTo(3.5);
    expect(charges[0].place).toBe('Work');
    // Battery has no reading after 70, so the second session holds at 70.
    expect(charges[0].socFrom).toBe(70);
  });

  it('marks a session still on at series end as ongoing', () => {
    const [c] = detectCharges(series(ONGOING), ENTS, { capacity: B05 });
    expect(c.ongoing).toBe(true);
    expect(c.end).toBe(at(25));
    expect(c.socTo).toBe(55);
    expect(c.kwhAdded).toBeCloseTo(12.5);
    expect(c.place).toBeNull();
  });

  it('gives kwhAdded null without power samples', () => {
    const [c] = detectCharges(series(NO_POWER), ENTS, { capacity: B05 });
    expect(c.kwhAdded).toBeNull();
    expect(c.avgKw).toBeNull();
    expect(c.peakKw).toBeNull();
    expect(c.socTo).toBe(60);
  });

  it('returns [] for an empty series', () => {
    expect(detectCharges({}, ENTS, { capacity: B05 })).toEqual([]);
  });
});

describe('detectCharges power hold', () => {
  it('holds the last power value until the session ends', () => {
    const rows = series([
      [10, 'charging', 'on'],
      [10, 'charge_power', '11'],
      [70, 'charging', 'off'],
      [71, 'charge_power', '0'],
    ]);
    const [c] = detectCharges(rows, ENTS, { capacity: B05 });
    expect(c.kwhAdded).toBeCloseTo(11);
    expect(c.avgKw).toBeCloseTo(11);
  });

  it('gives kwhAdded null with a single real power sample', () => {
    const rows = series([
      [10, 'charging', 'on'],
      [30, 'charge_power', '11'],
      [70, 'charging', 'off'],
    ]);
    const [c] = detectCharges(rows, ENTS, { capacity: B05 });
    expect(c.kwhAdded).toBeNull();
    expect(c.peakKw).toBe(11);
  });
});
