import { describe, expect, it } from 'vitest';
import { capacityFor } from '../../src/core/capacity';
import { detectTrips } from '../../src/core/trips';
import {
  ENTS,
  FERRY,
  HOME_TO_WORK,
  LATE_ODOMETER,
  ONGOING,
  ONLY_PARKED,
  SHUFFLE,
  WITH_OUTAGE,
  at,
  series,
  twoLegs,
} from '../fixtures/history/trips';

const B05 = capacityFor({ type: 'custom:leapmotor-mate-card', vehicle_model: 'b05-67' });

describe('detectTrips', () => {
  it('detects one home -> work trip with B05 capacity', () => {
    const trips = detectTrips(series(HOME_TO_WORK), ENTS, { capacity: B05 });
    expect(trips).toHaveLength(1);
    const t = trips[0];
    expect(t.start).toBe(at(10));
    expect(t.end).toBe(at(31));
    expect(t.durationMin).toBe(21);
    expect(t.distanceKm).toBeCloseTo(12.4);
    expect(t.socUsed).toBe(4);
    expect(t.kwhUsed).toBeCloseTo(2.684);
    expect(t.consumption?.unit).toBe('kWh/100km');
    expect(t.consumption?.value).toBeCloseTo((2.684 / 12.4) * 100);
    expect(t.from).toBe('home');
    expect(t.to).toBeNull();
    expect(t.ongoing).toBe(false);
  });

  it('falls back to %/100km without capacity', () => {
    const [t] = detectTrips(series(HOME_TO_WORK), ENTS, { capacity: null });
    expect(t.kwhUsed).toBeNull();
    expect(t.consumption?.unit).toBe('%/100km');
    expect(t.consumption?.value).toBeCloseTo((4 / 12.4) * 100);
  });

  it('merges a 3-minute stop into one trip', () => {
    const trips = detectTrips(series(twoLegs(3)), ENTS, { capacity: B05 });
    expect(trips).toHaveLength(1);
    expect(trips[0].distanceKm).toBeCloseTo(10);
    expect(trips[0].socUsed).toBe(4);
  });

  it('splits a 20-minute park into two trips, newest first', () => {
    const trips = detectTrips(series(twoLegs(20)), ENTS, { capacity: B05 });
    expect(trips).toHaveLength(2);
    expect(trips[0].start).toBe(at(51));
    expect(trips[1].start).toBe(at(10));
    expect(trips.map((t) => t.distanceKm)).toEqual([5, 5]);
    expect(trips.map((t) => t.socUsed)).toEqual([2, 2]);
  });

  it('gives no trip when the odometer does not move (ferry, 0.1 km shuffle)', () => {
    expect(detectTrips(series(FERRY), ENTS, { capacity: B05 })).toEqual([]);
    expect(detectTrips(series(SHUFFLE), ENTS, { capacity: B05 })).toEqual([]);
  });

  it('does not split a drive on unavailable samples', () => {
    const trips = detectTrips(series(WITH_OUTAGE), ENTS, { capacity: B05 });
    expect(trips).toHaveLength(1);
    expect(trips[0].distanceKm).toBeCloseTo(12.4);
    expect(trips[0].socUsed).toBe(4);
  });

  it('returns [] for an empty series and for a car that only stays parked', () => {
    expect(detectTrips({}, ENTS, { capacity: B05 })).toEqual([]);
    expect(detectTrips(series(ONLY_PARKED), ENTS, { capacity: B05 })).toEqual([]);
  });

  it('marks a drive still running at the end of the series as ongoing', () => {
    const [t, ...rest] = detectTrips(series(ONGOING), ENTS, { capacity: B05 });
    expect(rest).toEqual([]);
    expect(t.ongoing).toBe(true);
    expect(t.end).toBe(at(20));
    expect(t.distanceKm).toBeCloseTo(8);
    expect(t.socUsed).toBe(2);
  });
});

describe('detectTrips with a late odometer reading', () => {
  it('keeps the trip closed and credits the late kilometres to it', () => {
    const trips = detectTrips(series(LATE_ODOMETER), ENTS, { capacity: B05 });
    expect(trips).toHaveLength(2);
    expect(trips.map((t) => t.ongoing)).toEqual([false, false]);
    expect(trips[1].start).toBe(at(10));
    expect(trips[1].end).toBe(at(31));
    expect(trips[1].distanceKm).toBeCloseTo(12.4);
    expect(trips[0].start).toBe(at(120));
    expect(trips[0].distanceKm).toBeCloseTo(7.6);
  });
});
