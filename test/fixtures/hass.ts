import { vi } from 'vitest';
import type { HassEntity, HomeAssistant } from '../../src/types';

// Owner's Mate entities (object id suffix after the device slug) and their states on 2026-12-04.
const OWNER_STATES: Record<string, string> = {
  'binary_sensor.any_door': 'off',
  'binary_sensor.any_window': 'off',
  'binary_sensor.charging': 'off',
  'binary_sensor.climate': 'off',
  'binary_sensor.door_front_left': 'off',
  'binary_sensor.door_front_right': 'off',
  'binary_sensor.door_rear_left': 'off',
  'binary_sensor.door_rear_right': 'off',
  'binary_sensor.locked': 'off',
  'binary_sensor.plug_connected': 'off',
  'binary_sensor.ready': 'off',
  'binary_sensor.sunshade': 'off',
  'binary_sensor.trunk': 'off',
  'binary_sensor.v2l_active': 'off',
  'binary_sensor.window_front_left': 'off',
  'binary_sensor.window_front_right': 'off',
  'binary_sensor.window_rear_left': 'off',
  'binary_sensor.window_rear_right': 'off',
  'button.a_c_auto': 'unknown',
  'button.a_c_off': 'unknown',
  'button.close_sunshade': 'unknown',
  'button.close_trunk': 'unknown',
  'button.close_windows': 'unknown',
  'button.defrost': 'unknown',
  'button.driver_seat_heat_off': 'unknown',
  'button.driver_seat_heat_on': 'unknown',
  'button.find_car': 'unknown',
  'button.mirror_heat_off': 'unknown',
  'button.mirror_heat_on': 'unknown',
  'button.open_sunshade': 'unknown',
  'button.open_trunk': 'unknown',
  'button.open_windows': 'unknown',
  'button.passenger_seat_heat_off': 'unknown',
  'button.passenger_seat_heat_on': 'unknown',
  'button.preheat_battery': 'unknown',
  'button.quick_cool': 'unknown',
  'button.quick_heat': 'unknown',
  'button.quick_ventilation': 'unknown',
  'button.steering_heat_off': 'unknown',
  'button.steering_heat_on': 'unknown',
  'button.unlock_charge_cable': 'unknown',
  'device_tracker.location': 'home',
  'lock.door_lock': 'locked',
  'number.ac_target_temperature': '19.0',
  'number.charge_limit': '100',
  'number.fan_level': '2',
  'sensor.ac_target': '19.0',
  'sensor.battery': '87.6',
  'sensor.battery_temp': '12.0',
  'sensor.charge_current': '0.0',
  'sensor.charge_power': '0.0',
  'sensor.charge_time_remaining': '0',
  'sensor.charge_voltage': '426.5',
  'sensor.climate_mode': 'heat',
  'sensor.climate_power': 'unknown',
  'sensor.data_age': '1191',
  'sensor.data_link': 'no_new_data',
  'sensor.data_timestamp': '2026-12-04T17:02:09+00:00',
  'sensor.gear': 'P',
  'sensor.inside_temp': '14.5',
  'sensor.last_seen': '2026-12-04T17:22:01+00:00',
  'sensor.mirror_heating_left': '0',
  'sensor.mirror_heating_right': '0',
  'sensor.odometer': '238.0',
  'sensor.outside_temp': '7.3',
  'sensor.range': '332.0',
  'sensor.seat_heating_driver': '0',
  'sensor.seat_heating_passenger': '0',
  'sensor.seat_ventilation_driver': '0',
  'sensor.seat_ventilation_passenger': '0',
  'sensor.speed': '0.0',
  'sensor.state': 'parked',
  'sensor.steering_wheel_heat': '0',
  'sensor.sunshade_position': '0',
  'sensor.tyre_fl': '2.53',
  'sensor.tyre_fr': '2.61',
  'sensor.tyre_rl': '2.53',
  'sensor.tyre_rr': '2.47',
  'sensor.v2l_power': '0',
  'sensor.v2l_session_energy': '0.0',
  'switch.air_recirculation': 'on',
  'switch.door_lock_toggle': 'on',
  'switch.trunk': 'off',
  'text.charge_schedule_json': 'unknown',
};

const UNITS: Record<string, [string, string?]> = {
  battery: ['%', 'battery'],
  range: ['km', 'distance'],
  odometer: ['km', 'distance'],
  speed: ['km/h', 'speed'],
  inside_temp: ['°C', 'temperature'],
  outside_temp: ['°C', 'temperature'],
  battery_temp: ['°C', 'temperature'],
  ac_target: ['°C', 'temperature'],
  ac_target_temperature: ['°C', 'temperature'],
  tyre_fl: ['bar', 'pressure'],
  tyre_fr: ['bar', 'pressure'],
  tyre_rl: ['bar', 'pressure'],
  tyre_rr: ['bar', 'pressure'],
  charge_power: ['kW', 'power'],
  charge_current: ['A', 'current'],
  charge_voltage: ['V', 'voltage'],
  charge_time_remaining: ['min', 'duration'],
  data_age: ['s', 'duration'],
  charge_limit: ['%'],
};

export const OWNER_DEVICE_ID = '3240bb9aaaa3d5d8edb4ad5358edcab6';
export const OWNER_SLUG = 'leapmotor_mate_123456';

export interface FakeMate {
  id: string;
  name: string;
  slug: string;
}

export interface FakeHassOptions {
  /** Mate devices to create, each with the full owner entity set. Default: the owner's car. */
  mates?: FakeMate[];
  /** State per full entity id; `null` removes the entity. */
  states?: Record<string, string | null>;
}

const now = '2026-12-04T17:22:01+00:00';

function entity(entity_id: string, state: string, attributes: Record<string, unknown> = {}) {
  return { entity_id, state, attributes, last_changed: now, last_updated: now } as HassEntity;
}

export function fakeHass(opts: FakeHassOptions = {}): HomeAssistant {
  const mates = opts.mates ?? [
    { id: OWNER_DEVICE_ID, name: 'Leapmotor Mate 123456', slug: OWNER_SLUG },
  ];
  const states: HomeAssistant['states'] = {};
  const entities: HomeAssistant['entities'] = {};
  const devices: HomeAssistant['devices'] = {
    // Mate's add-on device: same brand name, but not a car.
    '6b34df62e6525d23fc85a3b05db1c183': {
      id: '6b34df62e6525d23fc85a3b05db1c183',
      name: 'LeapMotor Mate',
      manufacturer: 'LeapMotor Mate Add-ons',
      model: 'Home Assistant App',
    },
  };
  entities['update.leapmotor_mate_update'] = {
    entity_id: 'update.leapmotor_mate_update',
    device_id: '6b34df62e6525d23fc85a3b05db1c183',
    platform: 'hassio',
  };
  states['update.leapmotor_mate_update'] = entity('update.leapmotor_mate_update', 'off');

  for (const mate of mates) {
    devices[mate.id] = {
      id: mate.id,
      name: mate.name,
      manufacturer: 'Leapmotor',
      model: 'Vehicle',
    };
    for (const [key, state] of Object.entries(OWNER_STATES)) {
      const [domain, suffix] = key.split('.');
      const id = `${domain}.${mate.slug}_${suffix}`;
      const [unit, deviceClass] = UNITS[suffix] ?? [];
      const attrs: Record<string, unknown> = {};
      if (unit && (domain === 'sensor' || domain === 'number')) attrs.unit_of_measurement = unit;
      if (deviceClass && domain === 'sensor') attrs.device_class = deviceClass;
      if (suffix === 'locked') attrs.device_class = 'lock';
      if (domain === 'device_tracker')
        Object.assign(attrs, { latitude: 52.0, longitude: 4.5, source_type: 'gps' });
      states[id] = entity(id, state, attrs);
      entities[id] = { entity_id: id, device_id: mate.id, platform: 'mqtt' };
    }
  }

  for (const [id, state] of Object.entries(opts.states ?? {})) {
    if (state === null) {
      delete states[id];
      delete entities[id];
    } else {
      states[id] = entity(id, state, states[id]?.attributes);
    }
  }

  return {
    states,
    entities,
    devices,
    locale: { language: 'en' },
    language: 'en',
    themes: { darkMode: false },
    callService: vi.fn().mockResolvedValue(undefined),
    callApi: vi.fn().mockResolvedValue({}),
    callWS: vi.fn().mockResolvedValue(undefined),
  } as HomeAssistant;
}
