import { describe, expect, it } from 'vitest';
import { monthSummary } from '../../src/core/month';
import { parseSchedule } from '../../src/core/mate-trips';
import type { ChargeSession } from '../../src/core/charges';
import type { Trip } from '../../src/core/trips';

const at = (month: number, day: number) => new Date(2026, month, day, 12).getTime();
const trip = (start: number, distanceKm: number, kwhUsed: number | null) =>
  ({ start, distanceKm, kwhUsed }) as Trip;
const charge = (start: number, kwhAdded: number, cost: number | null) =>
  ({ start, kwhAdded, cost }) as ChargeSession;

describe('monthSummary', () => {
  const now = new Date(2026, 11, 7);
  const trips = [trip(at(11, 2), 100, 20), trip(at(11, 3), 50, null), trip(at(10, 30), 10, 3)];
  const charges = [charge(at(11, 1), 30, 6), charge(at(11, 4), 10, null)];

  it('adds up the calendar month, consumption over metered trips only', () => {
    expect(monthSummary(trips, charges, now, 0)).toEqual({
      km: 150,
      kwhCharged: 40,
      cost: 6,
      per100: 20,
    });
  });

  it('is null, not zero, for a month without data', () => {
    expect(monthSummary(trips, charges, now, 1)).toMatchObject({ km: 10, kwhCharged: null });
    expect(monthSummary([], [], now, 0)).toEqual({
      km: null,
      kwhCharged: null,
      cost: null,
      per100: null,
    });
  });
});

describe('parseSchedule', () => {
  const plan = (o: object) => parseSchedule(JSON.stringify(o));

  it('reads an enabled window, and a start-only plan', () => {
    expect(plan({ chargeEnable: 1, starttime: '23:00', endtime: '07:00' })).toEqual({
      start: '23:00',
      end: '07:00',
    });
    expect(plan({ chargeEnable: '1', starttime: '22:05' })).toEqual({ start: '22:05', end: '' });
  });

  it('is null when off, unset or not a time', () => {
    expect(plan({ chargeEnable: 0, starttime: '23:00', endtime: '07:00' })).toBeNull();
    expect(plan({ chargeEnable: 1, starttime: '00:00', endtime: '00:00' })).toBeNull();
    expect(plan({ chargeEnable: 1, starttime: '<b>' })).toBeNull();
    expect(plan({})).toBeNull();
  });
});
