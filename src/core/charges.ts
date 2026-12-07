import type { Series } from './history';
import type { VehicleEntities } from './resolve';
import { sampleAt, valid, type Sample, type TripOptions } from './trips';

export interface ChargeSession {
  start: number;
  end: number;
  durationMin: number;
  socFrom: number | null;
  socTo: number | null;
  peakKw: number | null;
  avgKw: number | null;
  kwhAdded: number | null;
  kwhFromSoc: number | null;
  place: string | null;
  ongoing: boolean;
  /** From the Mate add-on: recorded values, no capacity estimate. */
  measured?: boolean;
  /** As Mate has it; in Home Assistant's currency. */
  cost?: number | null;
}

export interface ChargeOptions {
  capacity: TripOptions['capacity'];
  mergeGapMin?: number;
}

export function detectCharges(
  series: Series,
  ents: VehicleEntities,
  opts: ChargeOptions,
): ChargeSession[] {
  const gapMs = (opts.mergeGapMin ?? 2) * 60_000;
  const get = (k: 'charging' | 'charge_power' | 'battery' | 'location') => {
    const id = ents[k];
    return id ? series[id] : undefined;
  };
  const numeric = (k: 'charge_power' | 'battery') =>
    get(k)?.filter((s) => valid(s) && Number.isFinite(Number(s.v))) ?? [];
  const power = numeric('charge_power');
  const battery = numeric('battery');
  const tracker = get('location');
  // unknown/unavailable neither start, end nor split a session.
  const charging = get('charging')?.filter(valid) ?? [];

  const raw: { start: number; offAt: number | null }[] = [];
  let cur: (typeof raw)[number] | null = null;
  for (const s of charging) {
    if (s.v === 'on') {
      if (cur && cur.offAt !== null && s.t - cur.offAt >= gapMs) {
        raw.push(cur);
        cur = null;
      }
      if (cur) cur.offAt = null;
      else cur = { start: s.t, offAt: null };
    } else if (cur && cur.offAt === null) cur.offAt = s.t;
  }
  if (cur) raw.push(cur);

  // Only the newest session can be ongoing: it ends at the series' last sample (pure, no clock).
  const lastAfter = (t: number) =>
    Math.max(t, ...[charging, power, battery].map((l) => l[l.length - 1]?.t ?? t));

  return raw
    .map((r): ChargeSession => {
      const ongoing = r.offAt === null;
      const end = r.offAt ?? lastAfter(r.start);
      const soc = (t: number) => {
        const v = sampleAt(battery, t)?.v;
        return v === undefined ? null : Number(v);
      };
      const socFrom = soc(r.start);
      const socTo = soc(end);

      const inside: Sample[] = power.filter((s) => s.t >= r.start && s.t <= end);
      const kws = inside.map((s) => Number(s.v));
      const before = sampleAt(power, r.start, true);
      // A reading just before start still holds at start.
      if (before && (inside[0]?.t ?? Infinity) > r.start)
        inside.unshift({ t: r.start, v: before.v });
      let kwhAdded: number | null = null;
      // Minimum counts real samples: carry-in, in-session, and the first one after end
      // (it proves the last reading held); the interpolated end point does not count.
      const after = power.some((s) => s.t > end) ? 1 : 0;
      if (inside.length + after >= 2 && inside.length > 0) {
        // HA records changes only: the last reading holds until the session ends.
        const last = inside[inside.length - 1];
        if (last.t < end) inside.push({ t: end, v: last.v });
        kwhAdded = 0;
        for (let i = 1; i < inside.length; i++) {
          const a = inside[i - 1];
          const b = inside[i];
          kwhAdded += ((Number(a.v) + Number(b.v)) / 2) * ((b.t - a.t) / 3_600_000);
        }
      }
      const hours = (end - r.start) / 3_600_000;
      const v = sampleAt(tracker, r.start)?.v;
      return {
        start: r.start,
        end,
        durationMin: (end - r.start) / 60_000,
        socFrom,
        socTo,
        peakKw: kws.length ? Math.max(...kws) : null,
        avgKw: kwhAdded !== null && hours > 0 ? kwhAdded / hours : null,
        kwhAdded,
        kwhFromSoc:
          opts.capacity && socFrom !== null && socTo !== null
            ? ((socTo - socFrom) / 100) * opts.capacity.kwh
            : null,
        place: v && v !== 'not_home' ? v : null,
        ongoing,
      };
    })
    .reverse();
}
