import type { HomeAssistant, PresetStep, QuickActionId, StepState } from '../types';
import { t } from './i18n';
import type { ScriptStep } from './ha-script';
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
    case 'windows':
      return call(ents, step.open ? 'open_windows' : 'close_windows', 'button', 'press');
    case 'sunshade':
      return call(ents, step.open ? 'open_sunshade' : 'close_sunshade', 'button', 'press');
    case 'wait':
      return null;
  }
}

/** The most a wait step pauses, so a typo cannot leave windows open for hours. */
export const MAX_WAIT_MINUTES = 10;

export function quickActionCall(id: QuickActionId, ents: VehicleEntities): ServiceCall | null {
  return id === 'lock' || id === 'unlock'
    ? call(ents, 'door_lock', 'lock', id)
    : call(ents, id, 'button', 'press');
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Where the steps after a wait go: Home Assistant, through scriptRunner. */
export interface HandOff {
  run: (variables: Record<string, unknown>) => Promise<unknown>;
  name: string;
  /** The notification text if the car does not confirm this step. */
  failed: (step: PresetStep) => string;
}

/** The steps from a wait onward, as the helper script gets them. Steps the car lacks drop out. */
export function scriptSteps(steps: PresetStep[], ents: VehicleEntities, handOff: HandOff) {
  return steps.flatMap((step): ScriptStep[] => {
    if (step.type === 'wait')
      return [{ wait: Math.min(Math.max(step.value, 0), MAX_WAIT_MINUTES) }];
    const c = stepToCall(step, ents);
    if (!c) return [];
    const check = confirmOf(step, ents);
    return [
      {
        action: `${c.domain}.${c.service}`,
        target: c.target,
        data: c.data ?? {},
        ...(check && {
          check: { entity_id: check[0], state: check[1], failed: handOff.failed(step) },
        }),
      },
    ];
  });
}

/**
 * Runs the steps one by one. At the first wait that has something after it, the rest goes to the
 * helper script, so Home Assistant itself waits and finishes it (closing windows) even when the
 * dashboard is closed. If Home Assistant cannot take over, such a preset sends nothing at all.
 */
export async function runSteps(
  hass: HomeAssistant,
  steps: PresetStep[],
  ents: VehicleEntities,
  onUpdate: (states: StepState[], error?: { index: number; message: string }) => void,
  opts: {
    delayMs?: number;
    /** Live hass, so the check after windows and sunshade sees the car's new state. */
    getHass?: () => HomeAssistant;
    checkMs?: number;
    handOff?: HandOff;
  } = {},
): Promise<boolean> {
  const delayMs = opts.delayMs ?? 1500;
  const checkMs = opts.checkMs ?? CHECK_MS;
  const getHass = opts.getHass ?? (() => hass);
  const calls = steps.map((s) => stepToCall(s, ents));
  // A wait only matters when a step after it can run.
  const runs = steps.map((s, i) =>
    s.type === 'wait' ? calls.slice(i + 1).some(Boolean) : calls[i] !== null,
  );
  const states: StepState[] = runs.map((r) => (r ? 'pending' : 'skipped'));
  const fail = (index: number, message: string) => {
    states[index] = 'failed';
    for (let j = index + 1; j < states.length; j++) states[j] = 'skipped';
    onUpdate([...states], { index, message });
    return false;
  };
  const split = steps.findIndex((s, i) => s.type === 'wait' && runs[i]);
  if (split >= 0 && !opts.handOff) {
    states.fill('skipped');
    onUpdate([...states], { index: split, message: t(hass, 'step.needs_script') });
    return false;
  }
  onUpdate([...states]);
  let first = true;
  for (const [i, c] of calls.entries()) {
    if (!runs[i]) continue;
    if (!first) await sleep(delayMs);
    first = false;
    states[i] = 'running';
    onUpdate([...states]);
    try {
      if (i === split) {
        const handOff = opts.handOff!;
        await handOff.run({
          name: handOff.name,
          steps: scriptSteps(steps.slice(i), ents, handOff),
        });
        for (let j = i; j < states.length; j++) if (runs[j]) states[j] = 'handed';
        onUpdate([...states]);
        return true;
      }
      await hass.callService(c!.domain, c!.service, c!.data, c!.target);
      const check = confirmOf(steps[i], ents);
      if (check && !(await waitForState(getHass, check[0], check[1], checkMs)))
        return fail(i, t(hass, 'step.not_confirmed', { seconds: checkMs / 1000 }));
    } catch (e) {
      return fail(i, errorText(e));
    }
    states[i] = 'done';
    onUpdate([...states]);
  }
  return true;
}

/** How long a windows or sunshade step waits for the car to report the new position. */
const CHECK_MS = 90000;

/** The sensor and state that prove a windows or sunshade step worked, if the car has that sensor. */
function confirmOf(step: PresetStep, ents: VehicleEntities): [string, string] | null {
  if (step.type !== 'windows' && step.type !== 'sunshade') return null;
  const id = ents[step.type === 'windows' ? 'any_window' : 'sunshade'];
  return id ? [id, step.open ? 'on' : 'off'] : null;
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
