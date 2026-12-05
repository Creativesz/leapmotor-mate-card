import type { Series } from '../../../src/core/history';
import type { VehicleEntities } from '../../../src/core/resolve';

const SLUG = 'leapmotor_mate_000000';
export const ENTS: VehicleEntities = {
  charging: `binary_sensor.${SLUG}_charging`,
  charge_power: `sensor.${SLUG}_charge_power`,
  battery: `sensor.${SLUG}_battery`,
  location: `device_tracker.${SLUG}_location`,
};

export const T0 = Date.UTC(2026, 11, 1, 18, 0);
export const at = (min: number) => T0 + min * 60_000;

type Key = 'charging' | 'charge_power' | 'battery' | 'location';
type Row = [min: number, key: Key, value: string];

export function series(rows: Row[]): Series {
  const out: Series = {};
  for (const [min, key, v] of [...rows].sort((a, b) => a[0] - b[0])) {
    (out[ENTS[key]!] ??= []).push({ t: at(min), v });
  }
  return out;
}

// One hour at 11 kW at home, battery 50 -> 70, minutes 10..70.
export const ONE_HOUR: Row[] = [
  [0, 'charging', 'off'],
  [0, 'battery', '50'],
  [0, 'location', 'home'],
  [10, 'charging', 'on'],
  [10, 'charge_power', '11'],
  [40, 'charge_power', '11'],
  [40, 'battery', '60'],
  [70, 'charge_power', '11'],
  [70, 'battery', '70'],
  [70, 'charging', 'off'],
  [71, 'charge_power', '0'],
];

// ONE_HOUR with a 1-minute off flap and an unavailable sample mid-session.
export const FLAP: Row[] = [
  ...ONE_HOUR,
  [30, 'charging', 'off'],
  [31, 'charging', 'on'],
  [50, 'charging', 'unavailable'],
  [55, 'charging', 'on'],
];

// Two sessions an hour apart, the second at a zone.
export const TWO_SESSIONS: Row[] = [
  ...ONE_HOUR,
  [100, 'location', 'Work'],
  [130, 'charging', 'on'],
  [130, 'charge_power', '7'],
  [160, 'charge_power', '7'],
  [160, 'charging', 'off'],
];

// Still charging at series end.
export const ONGOING: Row[] = [
  [0, 'battery', '40'],
  [0, 'location', 'not_home'],
  [10, 'charging', 'on'],
  [10, 'charge_power', '50'],
  [25, 'charge_power', '50'],
  [25, 'battery', '55'],
];

// Charging without any charge_power reading.
export const NO_POWER: Row[] = [
  [0, 'battery', '50'],
  [10, 'charging', 'on'],
  [70, 'battery', '60'],
  [70, 'charging', 'off'],
];
