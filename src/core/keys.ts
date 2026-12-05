const SENSORS = [
  'battery',
  'range',
  'odometer',
  'speed',
  'gear',
  'state',
  'inside_temp',
  'outside_temp',
  'battery_temp',
  'ac_target',
  'climate_mode',
  'climate_power',
  'charge_power',
  'charge_current',
  'charge_voltage',
  'charge_time_remaining',
  'tyre_fl',
  'tyre_fr',
  'tyre_rl',
  'tyre_rr',
  'sunshade_position',
  'seat_heating_driver',
  'seat_heating_passenger',
  'seat_ventilation_driver',
  'seat_ventilation_passenger',
  'steering_wheel_heat',
  'mirror_heating_left',
  'mirror_heating_right',
  'v2l_power',
  'v2l_session_energy',
  'data_link',
  'data_age',
  'data_timestamp',
  'last_seen',
] as const;
const BINARY_SENSORS = [
  'charging',
  'plug_connected',
  'ready',
  'climate',
  'locked',
  'trunk',
  'sunshade',
  'v2l_active',
  'any_door',
  'any_window',
  'door_front_left',
  'door_front_right',
  'door_rear_left',
  'door_rear_right',
  'window_front_left',
  'window_front_right',
  'window_rear_left',
  'window_rear_right',
] as const;
const NUMBERS = ['ac_target_temperature', 'fan_level', 'charge_limit'] as const;
const BUTTONS = [
  'quick_heat',
  'quick_cool',
  'quick_ventilation',
  'defrost',
  'a_c_auto',
  'a_c_off',
  'driver_seat_heat_on',
  'driver_seat_heat_off',
  'passenger_seat_heat_on',
  'passenger_seat_heat_off',
  'steering_heat_on',
  'steering_heat_off',
  'mirror_heat_on',
  'mirror_heat_off',
  'preheat_battery',
  'find_car',
  'open_trunk',
  'close_trunk',
  'open_windows',
  'close_windows',
  'open_sunshade',
  'close_sunshade',
  'unlock_charge_cable',
] as const;

// switch door_lock_toggle and switch trunk are deliberately absent: the card never uses them.
export type LogicalKey =
  | (typeof SENSORS)[number]
  | (typeof BINARY_SENSORS)[number]
  | (typeof NUMBERS)[number]
  | (typeof BUTTONS)[number]
  | 'door_lock'
  | 'location'
  | 'air_recirculation'
  | 'charge_schedule_json';

type KeyDef = { domain: string; suffix: string };
const group = (domain: string, keys: readonly string[]) =>
  Object.fromEntries(keys.map((k) => [k, { domain, suffix: k }]));

export const KEYS = {
  ...group('sensor', SENSORS),
  ...group('binary_sensor', BINARY_SENSORS),
  ...group('number', NUMBERS),
  ...group('button', BUTTONS),
  door_lock: { domain: 'lock', suffix: 'door_lock' },
  location: { domain: 'device_tracker', suffix: 'location' },
  air_recirculation: { domain: 'switch', suffix: 'air_recirculation' },
  charge_schedule_json: { domain: 'text', suffix: 'charge_schedule_json' },
} as Record<LogicalKey, KeyDef>;
