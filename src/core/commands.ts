import type { HomeAssistant, PresetStep, QuickActionId, StepState } from '../types';
import type { LogicalKey } from './keys';
import type { VehicleEntities } from './resolve';

export interface ServiceCall {
  domain: string;
  service: string;
  target: { entity_id: string };
  data?: Record<string, unknown>;
}

export const NEEDS_CONFIRM: ReadonlySet<QuickActionId> = new Set<QuickActionId>([
  'unlock',
  'open_trunk',
  'open_windows',
  'unlock_charge_cable',
]);

const AC_MODE_KEY = { auto: 'a_c_auto', off: 'a_c_off' } as const;

function call(
  ents: VehicleEntities,
  key: LogicalKey,
  domain: string,
  service: string,
  data?: Record<string, unknown>,
): ServiceCall | null {
  const entity_id = ents[key];
  if (!entity_id) return null;
  return { domain, service, target: { entity_id }, ...(data && { data }) };
}

export function stepToCall(step: PresetStep, ents: VehicleEntities): ServiceCall | null {
  switch (step.type) {
    case 'target_temp':
      return call(ents, 'ac_target_temperature', 'number', 'set_value', { value: step.value });
    case 'fan_level':
      return call(ents, 'fan_level', 'number', 'set_value', { value: step.value });
    case 'recirculation':
      return call(ents, 'air_recirculation', 'switch', step.on ? 'turn_on' : 'turn_off');
    case 'ac_mode':
      return call(
        ents,
        step.mode === 'auto' || step.mode === 'off' ? AC_MODE_KEY[step.mode] : step.mode,
        'button',
        'press',
      );
    case 'heat':
      return call(ents, `${step.target}_heat_${step.on ? 'on' : 'off'}`, 'button', 'press');
    case 'preheat_battery':
      return call(ents, 'preheat_battery', 'button', 'press');
  }
}

export function quickActionCall(id: QuickActionId, ents: VehicleEntities): ServiceCall | null {
  return id === 'lock' || id === 'unlock'
    ? call(ents, 'door_lock', 'lock', id)
    : call(ents, id, 'button', 'press');
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function runSteps(
  hass: HomeAssistant,
  steps: PresetStep[],
  ents: VehicleEntities,
  onUpdate: (states: StepState[], error?: { index: number; message: string }) => void,
  opts: { delayMs?: number } = {},
): Promise<boolean> {
  const delayMs = opts.delayMs ?? 1500;
  const calls = steps.map((s) => stepToCall(s, ents));
  const states: StepState[] = calls.map((c) => (c ? 'pending' : 'skipped'));
  onUpdate([...states]);
  let first = true;
  for (const [i, c] of calls.entries()) {
    if (!c) continue;
    if (!first) await sleep(delayMs);
    first = false;
    states[i] = 'running';
    onUpdate([...states]);
    try {
      await hass.callService(c.domain, c.service, c.data, c.target);
      states[i] = 'done';
      onUpdate([...states]);
    } catch (e) {
      states[i] = 'failed';
      for (let j = i + 1; j < states.length; j++) states[j] = 'skipped';
      onUpdate([...states], {
        index: i,
        message: errorText(e),
      });
      return false;
    }
  }
  return true;
}

export async function waitForState(
  getHass: () => HomeAssistant,
  entityId: string,
  expected: string,
  timeoutMs = 60000,
): Promise<boolean> {
  for (let waited = 0; ; waited += 500) {
    if (getHass().states[entityId]?.state === expected) return true;
    if (waited >= timeoutMs) return false;
    await sleep(500);
  }
}

// HA's websocket rejects with a plain {code, message} object, not an Error.
function errorText(e: unknown): string {
  const { message, code } = (e ?? {}) as { message?: unknown; code?: unknown };
  if (typeof message === 'string' && message) return message;
  if (typeof code === 'string' && code) return code;
  return e instanceof Object ? 'Unknown error' : String(e);
}
