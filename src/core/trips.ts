import type { Series } from './history';
import type { VehicleEntities } from './resolve';

export interface Trip {
  start: number;
  end: number;
  durationMin: number;
  distanceKm: number;
  socUsed: number | null;
  kwhUsed: number | null;
  consumption: { value: number; unit: 'kWh/100km' | '%/100km' } | null;
  from: string | null;
  to: string | null;
  ongoing: boolean;
  /** Energy measured by the car (from the Mate add-on), not estimated from the battery %. */
  measured?: boolean;
  /** Mate's trip id. */
  id?: string;
}

export interface TripOptions {
  capacity: { kwh: number; estimate: boolean } | null;
  mergeGapMin?: number;
  minDistanceKm?: number;
}

export type Sample = Series[string][number];
const INVALID = new Set(['unknown', 'unavailable', '']);
export const valid = (s: Sample) => !INVALID.has(s.v);
const num = (v: string | undefined) => (v === undefined ? null : Number(v));

// Latest valid sample at (or, with strict, before) t.
export function sampleAt(
  samples: Sample[] | undefined,
  t: number,
  strict = false,
): Sample | undefined {
  let found: Sample | undefined;
  for (const s of samples ?? []) {
    if (s.t > t || (strict && s.t === t)) break;
    if (valid(s)) found = s;
  }
  return found;
}

export function detectTrips(series: Series, ents: VehicleEntities, opts: TripOptions): Trip[] {
  const gapMs = (opts.mergeGapMin ?? 5) * 60_000;
  const minKm = opts.minDistanceKm ?? 0.3;
  const get = (k: 'odometer' | 'speed' | 'gear' | 'battery' | 'location') => {
    const id = ents[k];
    return id ? series[id] : undefined;
  };
  // Only numeric samples count for numeric keys.
  const numeric = (k: 'odometer' | 'speed' | 'battery') =>
    get(k)?.filter((s) => valid(s) && Number.isFinite(Number(s.v)));
  const odo = numeric('odometer');
  const battery = numeric('battery');
  const tracker = get('location');

  // Only odometer, speed and gear decide moving; unknown/unavailable samples never reach here.
  const tag = (k: string, list: Sample[] | undefined) => (list ?? []).map((s) => ({ k, ...s }));
  const events = [
    ...tag('odometer', odo),
    ...tag('speed', numeric('speed')),
    ...tag('gear', get('gear')?.filter(valid)),
  ].sort((a, b) => a.t - b.t);

  const raw: { start: number; lastMove: number; stopAt: number | null }[] = [];
  let cur: (typeof raw)[number] | null = null;
  let speed: number | null = null;
  let gear: string | null = null;
  let odometer: number | null = null;
  for (const e of events) {
    let odoUp = false;
    if (e.k === 'speed') speed = Number(e.v);
    else if (e.k === 'gear') gear = e.v;
    else if (e.k === 'odometer') {
      // A step after P is a late (cloud-polled) reading, not movement.
      odoUp = gear !== 'P' && odometer !== null && Number(e.v) > odometer;
      odometer = Number(e.v);
    }
    // In P a stale speed or odometer reading means nothing: the car is parked.
    const moving = odoUp || (gear !== 'P' && ((speed ?? 0) > 0 || gear === 'D' || gear === 'R'));
    if (moving) {
      if (cur && cur.stopAt !== null && e.t - cur.stopAt >= gapMs) {
        raw.push(cur);
        cur = null;
      }
      if (cur) {
        cur.lastMove = e.t;
        cur.stopAt = null;
      } else cur = { start: e.t, lastMove: e.t, stopAt: null };
    } else if (cur && cur.stopAt === null && (gear === 'P' || speed === 0)) cur.stopAt = e.t;
  }
  if (cur) raw.push(cur);

  const place = (t: number) => {
    const v = sampleAt(tracker, t)?.v;
    return v && v !== 'not_home' ? v : null;
  };

  const trips: Trip[] = [];
  for (const [i, r] of raw.entries()) {
    const ongoing = r.stopAt === null;
    const end = r.stopAt ?? r.lastMove;
    // Baseline before the first moving sample, so an odometer step that opens the trip counts.
    const o0 = num((sampleAt(odo, r.start, true) ?? sampleAt(odo, r.start))?.v);
    // Late odometer readings after the stop still belong to this trip, up to the next one.
    const o1 = num(sampleAt(odo, raw[i + 1]?.start ?? Infinity, true)?.v);
    if (o0 === null || o1 === null || o1 - o0 < minKm) continue;
    const distanceKm = o1 - o0;
    const b0 = num(sampleAt(battery, r.start)?.v);
    const b1 = num(sampleAt(battery, end)?.v);
    const socUsed = b0 !== null && b1 !== null ? b0 - b1 : null;
    const kwhUsed = socUsed !== null && opts.capacity ? (socUsed / 100) * opts.capacity.kwh : null;
    const consumption =
      socUsed === null
        ? null
        : kwhUsed !== null
          ? { value: (kwhUsed / distanceKm) * 100, unit: 'kWh/100km' as const }
          : { value: (socUsed / distanceKm) * 100, unit: '%/100km' as const };
    trips.push({
      start: r.start,
      end,
      durationMin: (end - r.start) / 60_000,
      distanceKm,
      socUsed,
      kwhUsed,
      consumption,
      from: place(r.start),
      to: place(end),
      ongoing,
    });
  }
  return trips.reverse();
}
