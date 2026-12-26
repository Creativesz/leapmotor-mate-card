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

/** A value for a number entity: Home Assistant refuses one outside the entity's own limits. */
function setNumber(
  ents: VehicleEntities,
  key: 'ac_target_temperature' | 'fan_level',
  value: number,
  hass?: HomeAssistant,
): ServiceCall | null {
  const a = hass?.states[ents[key] ?? '']?.attributes;
  if (typeof a?.min === 'number') value = Math.max(value, a.min);
  if (typeof a?.max === 'number') value = Math.min(value, a.max);
  return call(ents, key, 'number', 'set_value', { value });
}

/** `hass` gives the car's limits for numbers; without it the value goes as configured. */
export function stepToCall(
  step: PresetStep,
  ents: VehicleEntities,
  hass?: HomeAssistant,
): ServiceCall | null {
  switch (step.type) {
    case 'target_temp':
      return setNumber(ents, 'ac_target_temperature', step.value, hass);
    case 'fan_level':
      return setNumber(ents, 'fan_level', step.value, hass);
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

/** The car takes one command at a time: sent closer together, it drops the earlier ones. */
export const GAP_MINUTES = 0.5;

/**
 * When each command runs, in minutes from the tap, at least GAP_MINUTES apart: the first runs now
 * (`now[i]`), the rest and the ends of timed steps later, in time order. Steps the car lacks drop out.
 * shortcut: two presets run within a couple of minutes of each other still interleave; queue them
 * in the helper script if that bites.
 */
export function timeline(steps: PresetStep[], ents: VehicleEntities) {
  const all: Later[] = [];
  let t = 0;
  steps.forEach((step, index) => {
    if (step.type === 'wait')
      return void (t += Math.min(Math.max(step.value, 0), MAX_WAIT_MINUTES));
    if (!stepToCall(step, ents)) return;
    all.push({ at: t, step, index });
    const undo = undoOf(step);
    const minutes = 'minutes' in step ? step.minutes : undefined;
    if (undo && minutes && stepToCall(undo, ents))
      all.push({ at: t + Math.min(minutes, MAX_STEP_MINUTES), step: undo, index });
  });
  all.sort((a, b) => a.at - b.at);
  let free = 0;
  for (const e of all) {
    e.at = Math.max(e.at, free);
    free = e.at + GAP_MINUTES;
  }
  const now = steps.map(() => false);
  for (const e of all) if (e.at === 0) now[e.index] = true;
  return { now, later: all.filter((e) => e.at > 0) };
}

/** How long a tapped preset keeps sending commands back to back; the lockout lasts that long. */
export function burstMs(steps: PresetStep[], ents: VehicleEntities): number {
  let end = 0;
  for (const { at } of timeline(steps, ents).later) if (at - end <= GAP_MINUTES) end = at;
  return (end + GAP_MINUTES) * 60000;
}

/** Where the later steps go: Home Assistant, through scriptRunner. */
export interface HandOff {
  run: (variables: Record<string, unknown>) => Promise<unknown>;
  name: string;
  /** The notification text if the car does not confirm this step. */
  failed: (step: PresetStep) => string;
}

/** The later steps as the helper script gets them: waits (10 min at most each) and actions. */
export function scriptSteps(
  later: Later[],
  ents: VehicleEntities,
  handOff: HandOff,
  hass?: HomeAssistant,
) {
  const out: ScriptStep[] = [];
  let t = 0;
  for (const { at, step } of later) {
    // The script caps each wait at 10 minutes, so longer gaps go in several.
    for (let gap = at - t; gap > 0; gap -= MAX_WAIT_MINUTES)
      out.push({ wait: Math.min(gap, MAX_WAIT_MINUTES) });
    t = at;
    const c = stepToCall(step, ents, hass)!;
    const check = confirmOf(step, ents);
    out.push({
      action: `${c.domain}.${c.service}`,
      target: c.target,
      data: c.data ?? {},
      ...(check && { check: { ...check, failed: handOff.failed(step) } }),
    });
  }
  return out;
}

/**
 * Sends the first command, then hands the later ones to Home Assistant, which waits and sends them
 * even when the dashboard is closed. If Home Assistant cannot take over, a preset with later steps sends nothing at all.
 * States: one per preset step; a step that only runs later shows 'handed' once that is arranged.
 */
export async function runSteps(
  hass: HomeAssistant,
  steps: PresetStep[],
  ents: VehicleEntities,
  onUpdate: (states: StepState[], error?: { index: number; message: string }) => void,
  opts: {
    /** Live hass, so the check after windows and sunshade sees the car's new state. */
    getHass?: () => HomeAssistant;
    checkMs?: number;
    handOff?: HandOff;
  } = {},
): Promise<boolean> {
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
  for (const [i, step] of steps.entries()) {
    if (!now[i]) continue;
    states[i] = 'running';
    onUpdate([...states]);
    const c = stepToCall(step, ents, hass)!;
    try {
      await hass.callService(c.domain, c.service, c.data, c.target);
      const check = confirmOf(step, ents);
      // Only windows and sunshade stop the preset here; Home Assistant checks the rest.
      if (check?.stop && !(await waitForState(getHass, check.entity_id, check.state, checkMs)))
        return fail(i, t(hass, 'step.not_confirmed', { seconds: checkMs / 1000 }));
    } catch (e) {
      return fail(i, errorText(e));
    }
    states[i] = 'done';
    onUpdate([...states]);
  }
  const handOff = opts.handOff;
  // The command just sent is checked by Home Assistant too, which sends it again if need be.
  const verify = handOff
    ? scriptSteps(
        steps.flatMap((step, index) => (now[index] ? [{ at: 0, step, index }] : [])),
        ents,
        handOff,
        hass,
      ).flatMap((s) => ('check' in s && s.check && !s.check.stop ? [{ ...s, verify: true }] : []))
    : [];
  if (!handOff || (!later.length && !verify.length)) return true;
  try {
    await handOff.run({
      name: handOff.name,
      steps: [...verify, ...scriptSteps(later, ents, handOff, hass)],
    });
  } catch (e) {
    return fail(later[0]?.index ?? now.indexOf(true), errorText(e));
  }
  for (const [i, s] of states.entries()) if (s === 'pending') states[i] = 'handed';
  onUpdate([...states]);
  return true;
}

/** How long a windows or sunshade step waits for the car to report the new position. */
const CHECK_MS = 90000;

const HEAT_SENSOR = {
  driver_seat: 'seat_heating_driver',
  passenger_seat: 'seat_heating_passenger',
  steering: 'steering_wheel_heat',
  mirror: 'mirror_heating_left',
} as const;

/**
 * The sensor states that prove a step worked, if the car has that sensor. A windows or sunshade
 * step that stays unconfirmed stops the preset; the others only report it.
 */
function confirmOf(step: PresetStep, ents: VehicleEntities) {
  let key: LogicalKey;
  let states: string[];
  let stop = false;
  if (step.type === 'windows' || step.type === 'sunshade') {
    key = step.type === 'windows' ? 'any_window' : 'sunshade';
    states = [step.open ? 'on' : 'off'];
    stop = true;
  } else if (step.type === 'heat') {
    key = HEAT_SENSOR[step.target];
    states = step.on ? ['1', '2', '3'] : ['0'];
  } else if (step.type === 'ac_mode') {
    key = 'climate';
    states = [step.mode === 'off' ? 'off' : 'on'];
  } else return null;
  const entity_id = ents[key];
  // `state` is what a helper script from before v0.11 reads.
  return entity_id ? { entity_id, state: states[0], states, stop } : null;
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
