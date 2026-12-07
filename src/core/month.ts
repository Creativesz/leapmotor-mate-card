import type { ChargeSession } from './charges';
import type { Trip } from './trips';

export interface MonthSummary {
  km: number | null;
  kwhCharged: number | null;
  cost: number | null;
  /** kWh/100km over the trips that report their energy. */
  per100: number | null;
}

/** Null, not zero, when there is nothing to add up. */
const sum = (values: (number | null | undefined)[]) => {
  const known = values.filter((v): v is number => v !== null && v !== undefined);
  return known.length ? known.reduce((a, b) => a + b, 0) : null;
};

/** Totals of the calendar month `back` months before `now` (0 = this month). */
export function monthSummary(
  trips: Trip[],
  charges: ChargeSession[],
  now: Date,
  back: number,
): MonthSummary {
  const from = new Date(now.getFullYear(), now.getMonth() - back, 1).getTime();
  const to = new Date(now.getFullYear(), now.getMonth() - back + 1, 1).getTime();
  const within = <T extends { start: number }>(list: T[]) =>
    list.filter((x) => x.start >= from && x.start < to);
  const driven = within(trips);
  const charged = within(charges);
  const metered = driven.filter((t) => t.kwhUsed !== null);
  const meteredKm = sum(metered.map((t) => t.distanceKm));
  return {
    km: sum(driven.map((t) => t.distanceKm)),
    kwhCharged: sum(charged.map((c) => c.kwhAdded)),
    cost: sum(charged.map((c) => c.cost)),
    per100: meteredKm ? (sum(metered.map((t) => t.kwhUsed))! / meteredKm) * 100 : null,
  };
}
