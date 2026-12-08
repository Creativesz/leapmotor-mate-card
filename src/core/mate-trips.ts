import type { HomeAssistant } from '../types';
import { mateIngressBase } from './mate-image';
import type { ChargeSession } from './charges';
import type { Trip } from './trips';

/** RFC 4180 rows: quoted fields may hold commas, quotes ("") and line breaks. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

const numOrNull = (v: string | undefined) => (v === undefined || v === '' ? null : Number(v));

/**
 * Trips as the Mate add-on records them (its `api/export/trips.csv`), newest first. `energy_kwh` is
 * what the car itself measured, so these figures match Mate and need no capacity estimate.
 */
export function parseMateTrips(csv: string): Trip[] {
  const [head, ...rows] = parseCsv(csv);
  if (!head?.includes('started_at')) return [];
  const col = (r: string[], k: string) => r[head.indexOf(k)];
  const trips: Trip[] = [];
  for (const r of rows) {
    const distanceKm = numOrNull(col(r, 'distance_km'));
    // Merged parts live on in the trip they were merged into.
    if (col(r, 'merged_into_id') || distanceKm === null || distanceKm < 0.3) continue;
    const start = Date.parse(col(r, 'started_at'));
    const end = Date.parse(col(r, 'ended_at'));
    if (!Number.isFinite(start)) continue;
    const s0 = numOrNull(col(r, 'start_soc'));
    const s1 = numOrNull(col(r, 'end_soc'));
    const kwh = numOrNull(col(r, 'energy_kwh'));
    const eff = numOrNull(col(r, 'efficiency_kwh_100km'));
    const per100 = eff ?? (kwh !== null ? (kwh / distanceKm) * 100 : null);
    trips.push({
      start,
      end: Number.isFinite(end) ? end : start,
      durationMin: numOrNull(col(r, 'duration_min')) ?? 0,
      distanceKm,
      socUsed: s0 !== null && s1 !== null ? s0 - s1 : null,
      kwhUsed: kwh,
      consumption: per100 !== null ? { value: per100, unit: 'kWh/100km' } : null,
      from: col(r, 'start_place') || null,
      to: col(r, 'end_place') || null,
      ongoing: !col(r, 'ended_at'),
      measured: true,
      id: col(r, 'id'),
    });
  }
  return trips.sort((a, b) => b.start - a.start);
}

/**
 * The kWh/100km Mate shows on a trip's page: the first one there, before the whole-trip figure.
 * Units are not translated, so this reads the same in every language Mate speaks; "22,6" works too.
 */
export function shownConsumption(html: string): number | null {
  const m = html.replace(/<[^>]+>/g, ' ').match(/(\d+(?:[.,]\d+)?)\s*kWh\s*\/\s*100\s*km/i);
  return m ? Number(m[1].replace(',', '.')) : null;
}

/**
 * Mate leaves out what the car used while parked during the trip, so its figure is at most the
 * whole-trip one; anything else on that page is not it and keeps the whole-trip figure.
 */
export function withShown(trip: Trip, shown: number | null): Trip {
  const whole = trip.consumption?.value;
  if (shown === null || whole === undefined || !(shown > 0) || shown > whole + 0.05) return trip;
  return { ...trip, consumption: { value: shown, unit: 'kWh/100km' } };
}

/**
 * Charges as the Mate add-on records them (`api/export/charges.csv`), newest first, including the
 * ones typed in by hand. Those carry only date and kWh, so the rest stays null.
 */
export function parseMateCharges(csv: string): ChargeSession[] {
  const [head, ...rows] = parseCsv(csv);
  if (!head?.includes('started_at')) return [];
  const col = (r: string[], k: string) => r[head.indexOf(k)];
  const charges: ChargeSession[] = [];
  for (const r of rows) {
    const start = Date.parse(col(r, 'started_at'));
    if (!Number.isFinite(start)) continue;
    const end = Date.parse(col(r, 'ended_at'));
    const kwh = numOrNull(col(r, 'energy_added_kwh'));
    const durationMin = numOrNull(col(r, 'duration_min')) ?? 0;
    charges.push({
      start,
      end: Number.isFinite(end) ? end : start,
      durationMin,
      socFrom: numOrNull(col(r, 'start_soc')),
      socTo: numOrNull(col(r, 'end_soc')),
      peakKw: numOrNull(col(r, 'max_power_kw')),
      avgKw: kwh !== null && durationMin > 0 ? kwh / (durationMin / 60) : null,
      kwhAdded: kwh,
      kwhFromSoc: null,
      place: col(r, 'place') || col(r, 'charge_type') || null,
      ongoing: false,
      measured: true,
      cost: numOrNull(col(r, 'cost')),
    });
  }
  return charges.sort((a, b) => b.start - a.start);
}

async function mateGet(hass: HomeAssistant) {
  const base = await mateIngressBase(hass);
  if (!base) return null;
  return async (path: string) => {
    const r = await fetch(`${base}${path}`, { credentials: 'same-origin' });
    if (!r.ok) throw new Error(String(r.status));
    return r.text();
  };
}

/**
 * Sets a front seat's heating (0–3) through Mate, whose Home Assistant buttons only know off and 3.
 * shortcut: goes to the car selected in Mate; pass the car along once someone has two.
 */
export async function setMateSeat(
  hass: HomeAssistant,
  position: 'driver' | 'copilot',
  level: number,
): Promise<void> {
  const base = await mateIngressBase(hass);
  if (!base) throw new Error('no Mate');
  const r = await fetch(`${base}api/seat/heat/${position}`, {
    method: 'POST',
    credentials: 'same-origin',
    body: new URLSearchParams({ level: String(level) }),
  });
  // Mate also answers 200 when the car or cloud refuses; only success has the tick.
  if (!r.ok || !(await r.text()).includes('✓')) throw new Error('refused');
}

/** Mate's own charges, or null when the add-on cannot be reached. */
export async function fetchMateCharges(hass: HomeAssistant): Promise<ChargeSession[] | null> {
  const get = await mateGet(hass);
  if (!get) return null;
  try {
    return parseMateCharges(await get('api/export/charges.csv'));
  } catch {
    return null;
  }
}

/**
 * Mate's own trips, or null when the add-on cannot be reached (then the card detects trips itself).
 * `first` trips also get Mate's parked energy taken off, as Mate shows them.
 */
export async function fetchMateTrips(hass: HomeAssistant, first: number): Promise<Trip[] | null> {
  const get = await mateGet(hass);
  if (!get) return null;
  try {
    const trips = parseMateTrips(await get('api/export/trips.csv'));
    // shortcut: Mate's parked-free figure is only on its trip page, not in the export; read it there
    // per shown trip, and keep the whole-trip figure when that page changes.
    const shown = await Promise.all(
      trips.slice(0, first).map((t) =>
        get(`trips/${t.id}`).then(
          (h) => withShown(t, shownConsumption(h)),
          () => t,
        ),
      ),
    );
    return [...shown, ...trips.slice(first)];
  } catch {
    return null;
  }
}

export interface ChargeWindow {
  start: string;
  /** Empty on cars that only take a start time (T03). */
  end: string;
}

/** The car's charging plan as Mate returns it, or null when none is switched on. */
export function parseSchedule(json: string): ChargeWindow | null {
  const s = JSON.parse(json) as Record<string, unknown>;
  const clock = (v: unknown) => (typeof v === 'string' && /^\d{1,2}:\d{2}$/.test(v) ? v : '');
  const start = clock(s.starttime);
  const end = clock(s.endtime);
  // Start equal to end (00:00 – 00:00) is the cloud's "nothing set".
  return Number(s.chargeEnable) && start && start !== end ? { start, end } : null;
}

/** Mate reads the plan from the Leapmotor cloud, so ask no more often than it does itself. */
const SCHEDULE_MS = 30 * 60_000;
let schedule: { at: number; value: Promise<ChargeWindow | null> } | undefined;

export function fetchMateSchedule(hass: HomeAssistant): Promise<ChargeWindow | null> {
  if (!schedule || Date.now() - schedule.at >= SCHEDULE_MS)
    schedule = {
      at: Date.now(),
      value: mateGet(hass)
        .then(async (get) => (get ? parseSchedule(await get('api/charge-schedule')) : null))
        .catch(() => null),
    };
  return schedule.value;
}
