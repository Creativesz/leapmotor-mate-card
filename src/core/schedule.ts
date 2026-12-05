import type { HomeAssistant, Preset, Weekday } from '../types';
import { scriptSteps, timeline } from './commands';
import { SCRIPT_ENTITY } from './ha-script';
import { t } from './i18n';
import type { VehicleEntities } from './resolve';
import { stepName } from '../ui/blocks/presets';

/**
 * A preset with a schedule becomes a Home Assistant automation that runs it through the helper
 * script at that time. Only an administrator can write automations, so the card syncs them when
 * an administrator opens the dashboard or the editor.
 */
export const WEEKDAYS: Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const PREFIX = 'leapmotor_mate_card_';

/** Short, stable key per car, so two cars with the same preset ids get their own automations. */
function carKey(ents: VehicleEntities): string {
  let h = 5381;
  for (const c of Object.values(ents).sort().join()) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0;
  return h.toString(36);
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_');

export const automationId = (ents: VehicleEntities, presetId: string) =>
  `${PREFIX}${carKey(ents)}_${slug(presetId)}`;

/** "HH:MM" from what the time selector gives ("HH:MM:SS"). */
export const hhmm = (time: string) => time.slice(0, 5);

/** The automation for a scheduled preset, or null without a schedule or anything to send. */
export function scheduleConfig(hass: HomeAssistant, preset: Preset, ents: VehicleEntities) {
  const s = preset.schedule;
  if (!s?.time) return null;
  const { now, later } = timeline(preset.steps, ents);
  const all = [
    ...preset.steps.flatMap((step, index) => (now[index] ? [{ at: 0, step, index }] : [])),
    ...later,
  ];
  if (!all.length) return null;
  const steps = scriptSteps(all, ents, {
    run: async () => undefined,
    name: preset.name,
    failed: (step) => t(hass, 'script.not_confirmed', { step: stepName(hass, step) }),
  });
  const days = s.days?.length && s.days.length < 7 ? s.days : undefined;
  return {
    alias: `Leapmotor Mate card: ${preset.name}`,
    description:
      'Made by the Leapmotor Mate card. Change or remove the schedule of this preset in the card editor.',
    mode: 'single',
    triggers: [{ trigger: 'time', at: `${hhmm(s.time)}:00` }],
    conditions: days ? [{ condition: 'time', weekday: days }] : [],
    actions: [
      {
        action: 'script.turn_on',
        target: { entity_id: SCRIPT_ENTITY },
        data: { variables: { name: preset.name, steps } },
      },
    ],
  };
}

/** JSON with sorted keys, so what Home Assistant returns compares with what we send. */
const stable = (v: unknown): string =>
  Array.isArray(v)
    ? `[${v.map(stable).join()}]`
    : v && typeof v === 'object'
      ? `{${Object.keys(v)
          .sort()
          .map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`)
          .join()}}`
      : JSON.stringify(v);

async function sync(hass: HomeAssistant, presets: Preset[], ents: VehicleEntities) {
  const car = `${PREFIX}${carKey(ents)}_`;
  const want = new Map<string, Record<string, unknown>>();
  for (const p of presets) {
    const c = scheduleConfig(hass, p, ents);
    if (c) want.set(automationId(ents, p.id), c);
  }
  for (const [id, c] of want) {
    const cur = await hass
      .callApi<Record<string, unknown>>('GET', `config/automation/config/${id}`)
      .catch(() => null);
    // Home Assistant adds the id to what it returns.
    if (!cur || stable({ ...cur, id: undefined }) !== stable({ ...c, id: undefined }))
      await hass.callApi('POST', `config/automation/config/${id}`, c);
  }
  // shortcut: removes this car's schedules that this card does not have; two cards for one car
  // with different schedules would undo each other. Use one card per car for schedules.
  for (const s of Object.values(hass.states)) {
    const id = s.attributes.id;
    if (s.entity_id.startsWith('automation.') && typeof id === 'string' && id.startsWith(car))
      if (!want.has(id)) await hass.callApi('DELETE', `config/automation/config/${id}`);
  }
}

let last = '';
let timer: ReturnType<typeof setTimeout> | undefined;
const waiting = new Set<(error?: string) => void>();

/**
 * Bring the automations in line with the presets, 1.5 s after the last change (so typing a name
 * does not write on every key). Only for an administrator. onDone gets the error text, if any;
 * after an error it tries again only once the presets change.
 */
export function requestSync(
  hass: HomeAssistant,
  presets: Preset[],
  ents: VehicleEntities,
  onDone?: (error?: string) => void,
) {
  if (!hass.user?.is_admin) return;
  const key = stable({ car: carKey(ents), p: presets.filter((p) => p.schedule?.time) });
  if (key === last) return;
  if (onDone) waiting.add(onDone);
  const mine = `${PREFIX}${carKey(ents)}_`;
  const existing = Object.values(hass.states).some(
    (s) => s.entity_id.startsWith('automation.') && String(s.attributes.id ?? '').startsWith(mine),
  );
  // Nothing scheduled and nothing to remove: no need to talk to Home Assistant.
  if (!existing && !presets.some((p) => p.schedule?.time)) {
    last = key;
    return;
  }
  clearTimeout(timer);
  timer = setTimeout(() => {
    last = key;
    const done = (error?: string) => {
      for (const cb of waiting) cb(error);
      waiting.clear();
    };
    sync(hass, presets, ents).then(
      () => done(),
      (e: unknown) => done(String((e as { message?: string })?.message ?? e)),
    );
  }, 1500);
}

/** For tests: forget what was synced. */
export function resetSync() {
  last = '';
  clearTimeout(timer);
  waiting.clear();
}

/** "07:30 · Mon, Tue" style text in the user's language; "Every day" for all or no days. */
export function scheduleText(hass: HomeAssistant, preset: Preset): string {
  const s = preset.schedule;
  if (!s?.time) return '';
  const lang = hass.locale?.language ?? hass.language ?? 'en';
  const days =
    !s.days?.length || s.days.length === 7
      ? t(hass, 'schedule.every_day')
      : s.days.map((d) => dayName(lang, d)).join(', ');
  return t(hass, 'schedule.text', { time: hhmm(s.time), days });
}

/** Short weekday name; 2024-01-01 was a Monday. */
export function dayName(lang: string, d: Weekday): string {
  const date = new Date(Date.UTC(2024, 0, 1 + WEEKDAYS.indexOf(d), 12));
  return new Intl.DateTimeFormat(lang, { weekday: 'short', timeZone: 'UTC' }).format(date);
}
