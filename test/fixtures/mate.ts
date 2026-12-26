/**
 * What the Mate add-on really publishes and accepts, copied from its source (v5.13.1, commit
 * b5d2d92): discovery in poller/mqtt.py `publish_discovery`, commands in poller/main.py
 * `_apply_charge_schedule` and `_handle_mqtt_command`.
 */

/** Discovery configs of the entities behind the climate block and the charging window. */
export const MATE_DISCOVERY = {
  ac_target_temperature: {
    component: 'number',
    config: {
      name: 'AC Target Temperature',
      state_topic: 'leapmotor/VIN/ac_target_temp',
      command_topic: 'leapmotor/VIN/climate_temp/set',
      min: 18,
      max: 32,
      step: 1,
      unit_of_measurement: '°C',
    },
  },
  climate: {
    component: 'binary_sensor',
    config: {
      name: 'Climate',
      state_topic: 'leapmotor/VIN/climate_on',
      payload_on: 'ON',
      payload_off: 'OFF',
    },
  },
  a_c_auto: {
    component: 'button',
    config: {
      name: 'A/C Auto',
      command_topic: 'leapmotor/VIN/command',
      payload_press: 'climate_auto',
    },
  },
  a_c_off: {
    component: 'button',
    config: {
      name: 'A/C Off',
      command_topic: 'leapmotor/VIN/command',
      payload_press: 'climate_off',
    },
  },
  charge_schedule_json: {
    component: 'text',
    config: {
      name: 'Charge Schedule (JSON)',
      state_topic: 'leapmotor/VIN/charge_schedule',
      command_topic: 'leapmotor/VIN/charge_schedule/set',
      mode: 'text',
      max: 255,
    },
  },
} as const;

/** Home Assistant's slugify, as far as these names need it. */
export const slugify = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');

export interface MatePlan {
  start: string;
  stop: string;
  soc: number;
  active: boolean;
  days: string;
}

/**
 * What Mate does with a value sent to `charge_schedule/set`: keys left out keep the car's value,
 * and the result comes back as compact JSON. Null when Mate ignores the command.
 */
export function mateChargeSchedule(value: string, car: MatePlan): string | null {
  const p = JSON.parse(value) as Partial<MatePlan>;
  const hhmm = (v: string | undefined, current: string) => {
    if (v === undefined) return current;
    const m = /^(\d+):(\d+)$/.exec(v.trim());
    if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
    return `${m[1].padStart(2, '0')}:${m[2].padStart(2, '0')}`;
  };
  const start = hhmm(p.start, car.start);
  const stop = hhmm(p.stop, car.stop);
  const soc = p.soc ?? car.soc;
  if (start === null || stop === null || soc < 50 || soc > 100) return null;
  return JSON.stringify({
    start,
    stop,
    soc,
    active: p.active ?? car.active,
    days: p.days ?? car.days,
  });
}
