import type { HomeAssistant, LmcConfig } from '../types';
import { KEYS, type LogicalKey } from './keys';

export type VehicleEntities = Partial<Record<LogicalKey, string>>;
export type ResolveResult =
  | { ok: true; deviceId: string; name: string; entities: VehicleEntities }
  | { ok: false; reason: 'no_device' | 'multiple_devices' | 'device_not_found' };

const STALE_AFTER_S = 900;
/** Parked, the car can send nothing for 10+ hours; only a whole day without data is worth a warning. */
const PARKED_STALE_AFTER_S = 86400;

export function findMateDevices(hass: HomeAssistant): { id: string; name: string }[] {
  const ents = Object.values(hass.entities);
  return Object.values(hass.devices)
    .filter(
      (d) =>
        d.manufacturer === 'Leapmotor' &&
        d.model === 'Vehicle' &&
        ents.some((e) => e.device_id === d.id && e.platform === 'mqtt'),
    )
    .map((d) => ({ id: d.id, name: d.name_by_user ?? d.name ?? d.id }));
}

export function resolveVehicle(hass: HomeAssistant, config: LmcConfig): ResolveResult {
  const mates = findMateDevices(hass);
  if (!config.device && mates.length === 0) return { ok: false, reason: 'no_device' };
  if (!config.device && mates.length > 1) return { ok: false, reason: 'multiple_devices' };
  const device = config.device ? mates.find((d) => d.id === config.device) : mates[0];
  if (!device) return { ok: false, reason: 'device_not_found' };

  const ids = Object.values(hass.entities)
    .filter((e) => e.device_id === device.id)
    .map((e) => e.entity_id);

  // Device slug = the prefix most keys agree on; exact match on it stops `range` from
  // grabbing `fuel_range`, and one renamed entity does not throw off the rest.
  const votes = new Map<string, number>();
  for (const { domain, suffix } of Object.values(KEYS)) {
    for (const id of ids) {
      if (id.startsWith(`${domain}.`) && id.endsWith(`_${suffix}`)) {
        const slug = id.slice(domain.length + 1, -suffix.length);
        votes.set(slug, (votes.get(slug) ?? 0) + 1);
      }
    }
  }
  const slug = [...votes].sort((a, b) => b[1] - a[1])[0]?.[0];

  const entities: VehicleEntities = {};
  const idSet = new Set(ids);
  for (const [key, { domain, suffix }] of Object.entries(KEYS) as [
    LogicalKey,
    (typeof KEYS)[LogicalKey],
  ][]) {
    const id = `${domain}.${slug}${suffix}`;
    if (slug !== undefined && idSet.has(id)) entities[key] = id;
  }
  for (const [key, id] of Object.entries(config.entities ?? {})) {
    if (key in KEYS && id) entities[key as LogicalKey] = id;
  }
  return { ok: true, deviceId: device.id, name: device.name, entities };
}

export function str(hass: HomeAssistant, id?: string): string | null {
  const s = id ? hass.states[id]?.state : undefined;
  return s === undefined || s === 'unavailable' || s === 'unknown' ? null : s;
}

export function num(hass: HomeAssistant, id?: string): number | null {
  const s = str(hass, id);
  if (s === null || s.trim() === '') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export function isStale(hass: HomeAssistant, ents: VehicleEntities): boolean {
  const age = num(hass, ents.data_age);
  const link = ents.data_link ? str(hass, ents.data_link) : 'fresh';
  // Mate itself unreachable.
  if (link === null) return true;
  const parked = ents.state ? str(hass, ents.state) === 'parked' : str(hass, ents.gear) === 'P';
  // While charging the live view needs fresh data, so charging does not count as parked.
  if (parked && str(hass, ents.charging) !== 'on')
    return age !== null && age > PARKED_STALE_AFTER_S;
  return link !== 'fresh' || (age !== null && age > STALE_AFTER_S);
}
