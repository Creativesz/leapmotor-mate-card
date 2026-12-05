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
  // Toggle buttons: the button itself picks the open or close action.
  if (id === 'trunk' || id === 'windows' || id === 'sunshade') return null;
  return id === 'lock' || id === 'unlock'
    ? call(ents, 'door_lock', 'lock', id)
    : call(ents, id, 'button', 'press');
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The longest a step can stay on before Home Assistant switches it off again. */
export const MAX_STEP_MINUTES = 30;

/** The step that ends a timed one: heating off, windows closed, climate off. Null if it has no end. */
export function undoOf(step: PresetStep): PresetStep | null {
  switch (step.type) {
    case 'heat':
      return step.on ? { type: 'heat', target: step.target, on: false } : null;
    case 'recirculation':
      return step.on ? { type: 'recirculation', on: false } : null;
    case 'windows':
    case 'sunshade':
      return step.open ? { type: step.type, open: false } : null;
    case 'ac_mode':
      return step.mode === 'off' ? null : { type: 'ac_mode', mode: 'off' };
    default:
      return null;
  }
}

/** A step for later: the preset's own step after a wait, or the end of a timed step. */
export interface Later {
  at: number;
  step: PresetStep;
  /** The preset step it belongs to. */
  index: number;
}

/**
 * When each step runs, in minutes from the tap: steps before any wait run now (`now[i]`), the
 * rest and the ends of timed steps run later, in time order. Steps the car lacks drop out.
 */
export function timeline(steps: PresetStep[], ents: VehicleEntities) {
  const now: boolean[] = [];
  const later: Later[] = [];
  let t = 0;
  steps.forEach((step, index) => {
    now.push(false);
    if (step.type === 'wait')
      return void (t += Math.min(Math.max(step.value, 0), MAX_WAIT_MINUTES));
    if (!stepToCall(step, ents)) return;
    if (t === 0) now[index] = true;
    else later.push({ at: t, step, index });
    const undo = undoOf(step);
    const minutes = 'minutes' in step ? step.minutes : undefined;
    if (undo && minutes && stepToCall(undo, ents))
      later.push({ at: t + Math.min(minutes, MAX_STEP_MINUTES), step: undo, index });
  });
  later.sort((a, b) => a.at - b.at);
  return { now, later };
}

/** Where the later steps go: Home Assistant, through scriptRunner. */
export interface HandOff {
  run: (variables: Record<string, unknown>) => Promise<unknown>;
  name: string;
  /** The notification text if the car does not confirm this step. */
  failed: (step: PresetStep) => string;
}

/** The later steps as the helper script gets them: waits (10 min at most each) and actions. */
export function scriptSteps(later: Later[], ents: VehicleEntities, handOff: HandOff) {
  const out: ScriptStep[] = [];
  let t = 0;
  for (const { at, step } of later) {
    // The script caps each wait at 10 minutes, so longer gaps go in several.
    for (let gap = at - t; gap > 0; gap -= MAX_WAIT_MINUTES)
      out.push({ wait: Math.min(gap, MAX_WAIT_MINUTES) });
    t = at;
    const c = stepToCall(step, ents)!;
    const check = confirmOf(step, ents);
    out.push({
      action: `${c.domain}.${c.service}`,
      target: c.target,
      data: c.data ?? {},
      ...(check && {
        check: { entity_id: check[0], state: check[1], failed: handOff.failed(step) },
      }),
    });
  }
  return out;
}

/**
 * Runs the steps that happen now one by one, then hands the later ones (after a wait, and the
 * ends of timed steps) to Home Assistant, which waits and sends them even when the dashboard is
 * closed. If Home Assistant cannot take over, a preset with later steps sends nothing at all.
 * States: one per preset step; a step that only runs later shows 'handed' once that is arranged.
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
  const { now, later } = timeline(steps, ents);
  const laterOnly = new Set(later.filter((l) => !now[l.index]).map((l) => l.index));
  // A wait (older configs) shows as handed when something runs after it.
  const states: StepState[] = steps.map((s, i) =>
    now[i] || laterOnly.has(i) || (s.type === 'wait' && [...laterOnly].some((j) => j > i))
      ? 'pending'
      : 'skipped',
  );
  const fail = (index: number, message: string) => {
    states[index] = 'failed';
    for (let j = 0; j < states.length; j++) if (states[j] === 'pending') states[j] = 'skipped';
    onUpdate([...states], { index, message });
    return false;
  };
  if (later.length && !opts.handOff) {
    states.fill('skipped');
    onUpdate([...states], { index: later[0].index, message: t(hass, 'step.needs_script') });
    return false;
  }
  onUpdate([...states]);
  let first = true;
  for (const [i, step] of steps.entries()) {
    if (!now[i]) continue;
    if (!first) await sleep(delayMs);
    first = false;
    states[i] = 'running';
    onUpdate([...states]);
    const c = stepToCall(step, ents)!;
    try {
      await hass.callService(c.domain, c.service, c.data, c.target);
      const check = confirmOf(step, ents);
      if (check && !(await waitForState(getHass, check[0], check[1], checkMs)))
        return fail(i, t(hass, 'step.not_confirmed', { seconds: checkMs / 1000 }));
    } catch (e) {
      return fail(i, errorText(e));
    }
    states[i] = 'done';
    onUpdate([...states]);
  }
  if (!later.length) return true;
  const handOff = opts.handOff!;
  try {
    await handOff.run({ name: handOff.name, steps: scriptSteps(later, ents, handOff) });
  } catch (e) {
    return fail(later[0].index, errorText(e));
  }
  for (const [i, s] of states.entries()) if (s === 'pending') states[i] = 'handed';
  onUpdate([...states]);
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
