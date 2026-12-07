import type { HomeAssistant } from '../types';
import { num, str, type VehicleEntities } from './resolve';
import type { LogicalKey } from './keys';

/** One thing the car has switched on right now. */
export interface ActiveItem {
  id: string;
  icon: string;
  /** Translation key and its `{state}` / `{level}` / `{temp}` value. */
  label: string;
  value?: string;
  /** Unit of `value`, when it has one. */
  unit?: string;
  /** The button that switches it off; absent when the car has no such button. */
  off?: LogicalKey;
  /** Entity that opens on tap when there is no off button. */
  entity?: string;
}

/** Level of a seat, wheel or mirror heater; 0 when off or unknown. */
const level = (hass: HomeAssistant, id?: string) => Math.max(0, num(hass, id) ?? 0);

/** What is on right now: climate, fan, seat heating and ventilation, wheel and mirror heating. */
export function activeItems(hass: HomeAssistant, ents: VehicleEntities): ActiveItem[] {
  const items: ActiveItem[] = [];
  if (str(hass, ents.climate) === 'on') {
    const temp = num(hass, ents.ac_target);
    items.push({
      id: 'climate',
      icon: 'mdi:air-conditioner',
      label: temp === null ? 'active.climate_plain' : 'active.climate',
      value: temp === null ? undefined : String(temp),
      unit: String(hass.states[ents.ac_target ?? '']?.attributes.unit_of_measurement ?? '°C'),
      off: 'a_c_off',
      entity: ents.climate,
    });
    const fan = num(hass, ents.fan_level);
    if (fan !== null && fan > 0)
      items.push({
        id: 'fan',
        icon: 'mdi:fan',
        label: 'active.fan',
        value: String(fan),
        entity: ents.fan_level,
      });
  }
  for (const seat of ['driver', 'passenger'] as const) {
    const heat = level(hass, ents[`seat_heating_${seat}`]);
    if (heat > 0)
      items.push({
        id: `heat_${seat}`,
        icon: 'mdi:car-seat-heater',
        label: `step.heat.${seat}_seat`,
        value: String(heat),
        off: `${seat}_seat_heat_off`,
        entity: ents[`seat_heating_${seat}`],
      });
    const vent = level(hass, ents[`seat_ventilation_${seat}`]);
    if (vent > 0)
      items.push({
        id: `vent_${seat}`,
        icon: 'mdi:car-seat-cooler',
        label: `active.vent_${seat}`,
        value: String(vent),
        entity: ents[`seat_ventilation_${seat}`],
      });
  }
  if (level(hass, ents.steering_wheel_heat) > 0)
    items.push({
      id: 'steering',
      icon: 'mdi:steering',
      label: 'step.heat.steering',
      off: 'steering_heat_off',
      entity: ents.steering_wheel_heat,
    });
  if (level(hass, ents.mirror_heating_left) > 0 || level(hass, ents.mirror_heating_right) > 0)
    items.push({
      id: 'mirror',
      icon: 'mdi:car-side',
      label: 'step.heat.mirror',
      off: 'mirror_heat_off',
      entity: ents.mirror_heating_left ?? ents.mirror_heating_right,
    });
  return items;
}

/** Whether the car has anything the block could show. */
export const hasActiveSources = (ents: VehicleEntities): boolean =>
  !!(
    ents.climate ??
    ents.seat_heating_driver ??
    ents.seat_heating_passenger ??
    ents.seat_ventilation_driver ??
    ents.seat_ventilation_passenger ??
    ents.steering_wheel_heat ??
    ents.mirror_heating_left ??
    ents.mirror_heating_right
  );
