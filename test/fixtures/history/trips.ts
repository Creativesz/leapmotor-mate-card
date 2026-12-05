import type { Series } from '../../../src/core/history';
import type { VehicleEntities } from '../../../src/core/resolve';

const SLUG = 'leapmotor_mate_000000';
export const ENTS: VehicleEntities = {
  odometer: `sensor.${SLUG}_odometer`,
  speed: `sensor.${SLUG}_speed`,
  gear: `sensor.${SLUG}_gear`,
  battery: `sensor.${SLUG}_battery`,
  location: `device_tracker.${SLUG}_location`,
};

export const T0 = Date.UTC(2026, 11, 1, 7, 0);
export const at = (min: number) => T0 + min * 60_000;

type Key = 'odometer' | 'speed' | 'gear' | 'battery' | 'location';
type Row = [min: number, key: Key, value: string];

export function series(rows: Row[]): Series {
  const out: Series = {};
  for (const [min, key, v] of [...rows].sort((a, b) => a[0] - b[0])) {
    (out[ENTS[key]!] ??= []).push({ t: at(min), v });
  }
  return out;
}

const PARKED_HOME: Row[] = [
  [0, 'gear', 'P'],
  [0, 'speed', '0'],
  [0, 'odometer', '1000'],
  [0, 'battery', '80'],
  [0, 'location', 'home'],
];

// Home -> work, 12.4 km, battery 80 -> 76, minutes 10..31.
export const HOME_TO_WORK: Row[] = [
  ...PARKED_HOME,
  [10, 'gear', 'D'],
  [10, 'speed', '30'],
  [12, 'location', 'not_home'],
  [20, 'odometer', '1006'],
  [20, 'speed', '50'],
  [30, 'odometer', '1012.4'],
  [30, 'speed', '0'],
  [31, 'gear', 'P'],
  [31, 'battery', '76'],
  [60, 'battery', '76'],
];

// Drive 10..31 (5 km), park for `stopMin`, then drive another 5 km.
export const twoLegs = (stopMin: number): Row[] => {
  const s = 31 + stopMin;
  return [
    ...PARKED_HOME,
    [10, 'gear', 'D'],
    [10, 'speed', '40'],
    [30, 'odometer', '1005'],
    [30, 'speed', '0'],
    [31, 'gear', 'P'],
    [31, 'battery', '78'],
    [s, 'gear', 'D'],
    [s, 'speed', '40'],
    [s + 10, 'odometer', '1010'],
    [s + 10, 'speed', '0'],
    [s + 11, 'gear', 'P'],
    [s + 11, 'battery', '76'],
  ];
};

// Ferry crossing: speed reported, gear N, odometer never changes.
export const FERRY: Row[] = [
  ...PARKED_HOME,
  [10, 'gear', 'N'],
  [10, 'speed', '15'],
  [30, 'speed', '18'],
  [50, 'speed', '0'],
  [51, 'gear', 'P'],
];

// Parking-lot shuffle of 0.1 km.
export const SHUFFLE: Row[] = [
  ...PARKED_HOME,
  [10, 'gear', 'R'],
  [10, 'speed', '5'],
  [11, 'odometer', '1000.1'],
  [11, 'speed', '0'],
  [12, 'gear', 'P'],
];

// HOME_TO_WORK with a 10-minute data-link outage mid-drive.
export const WITH_OUTAGE: Row[] = [
  ...HOME_TO_WORK,
  [15, 'speed', 'unavailable'],
  [15, 'gear', 'unavailable'],
  [15, 'odometer', 'unavailable'],
  [15, 'battery', 'unknown'],
  [25, 'speed', '45'],
  [25, 'gear', 'D'],
];

// Drive still running when the series ends.
export const ONGOING: Row[] = [
  ...PARKED_HOME,
  [10, 'gear', 'D'],
  [10, 'speed', '30'],
  [20, 'odometer', '1008'],
  [20, 'battery', '78'],
];

export const ONLY_PARKED: Row[] = [...PARKED_HOME, [60, 'gear', 'P'], [60, 'speed', '0']];

// Cloud-polled odometer: the final reading lands after P; next drive at minute 120.
export const LATE_ODOMETER: Row[] = [
  ...PARKED_HOME,
  [10, 'gear', 'D'],
  [10, 'speed', '40'],
  [20, 'odometer', '1006'],
  [30, 'speed', '0'],
  [31, 'gear', 'P'],
  [31, 'battery', '76'],
  [31.5, 'odometer', '1012.4'],
  [120, 'gear', 'D'],
  [120, 'speed', '40'],
  [130, 'odometer', '1020'],
  [130, 'speed', '0'],
  [131, 'gear', 'P'],
];
