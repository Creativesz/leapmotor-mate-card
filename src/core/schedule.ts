import type { HomeAssistant, Preset, Weekday } from '../types';
import { scriptSteps, timeline } from './commands';
import { SCRIPT_CONFIG, SCRIPT_ENTITY, SCRIPT_ID, needsScript } from './ha-script';
import { t } from './i18n';
import type { VehicleEntities } from './resolve';
import { stepName } from '../ui/blocks/presets';

/**
 * A preset with a schedule becomes a Home Assistant automation that runs it through the helper
 * script at that time. They and the script are only written from the card editor, after an
 * administrator has seen the list of changes and confirmed it.
 */
export const WEEKDAYS: Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const PREFIX = 'leapmotor_mate_card_';

/** How versions before 0.12 keyed a car; only to find the automations they left behind. */
function legacyKey(ents: VehicleEntities): string {
  let h = 5381;
  for (const c of Object.values(ents).sort().join()) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0;
  return h.toString(36);
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_');

/** Keyed by the device, so renaming or adding entities leaves the automations in place. */
export const automationId = (deviceId: string, presetId: string) =>
  `${PREFIX}${deviceId}_${slug(presetId)}`;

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
  const steps = scriptSteps(
    all,
    ents,
    {
      run: async () => undefined,
      name: preset.name,
      failed: (step) => t(hass, 'script.not_confirmed', { step: stepName(hass, step) }),
    },
    hass,
  );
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

export interface Change {
  action: 'create' | 'update' | 'delete';
  kind: 'automation' | 'script';
  id: string;
  name: string;
  config?: Record<string, unknown>;
}

const configUrl = (c: Pick<Change, 'kind' | 'id'>) => `config/${c.kind}/config/${c.id}`;

/** What it takes to bring Home Assistant in line with the presets. Only reads. */
export async function planSync(
  hass: HomeAssistant,
  presets: Preset[],
  ents: VehicleEntities,
  deviceId: string,
): Promise<Change[]> {
  const read = (c: Pick<Change, 'kind' | 'id'>) =>
    hass.callApi<Record<string, unknown>>('GET', configUrl(c)).catch(() => null);
  const changes: Change[] = [];
  if (needsScript(presets)) {
    const script = { kind: 'script' as const, id: SCRIPT_ID, name: SCRIPT_CONFIG.alias };
    if (!hass.states[SCRIPT_ENTITY])
      changes.push({ ...script, action: 'create', config: SCRIPT_CONFIG });
    else {
      // One made by hand (in YAML) cannot be read here, and is left alone.
      const cur = await read(script);
      if (cur && cur.description !== SCRIPT_CONFIG.description)
        changes.push({ ...script, action: 'update', config: SCRIPT_CONFIG });
    }
  }
  const want = new Set<string>();
  for (const p of presets) {
    const config = scheduleConfig(hass, p, ents);
    if (!config) continue;
    const a = { kind: 'automation' as const, id: automationId(deviceId, p.id), name: config.alias };
    want.add(a.id);
    const cur = await read(a);
    // Home Assistant adds the id to what it returns.
    if (!cur) changes.push({ ...a, action: 'create', config });
    else if (stable({ ...cur, id: undefined }) !== stable({ ...config, id: undefined }))
      changes.push({ ...a, action: 'update', config });
  }
  // shortcut: every schedule of this car that this card does not have is offered for removal; with
  // two cards for one car, use one of them for schedules.
  const mine = [`${PREFIX}${deviceId}_`, `${PREFIX}${legacyKey(ents)}_`];
  for (const s of Object.values(hass.states)) {
    const id = s.attributes.id;
    if (!s.entity_id.startsWith('automation.') || typeof id !== 'string') continue;
    if (mine.some((m) => id.startsWith(m)) && !want.has(id))
      changes.push({
        action: 'delete',
        kind: 'automation',
        id,
        name: String(s.attributes.friendly_name ?? id),
      });
  }
  return changes;
}

/** Writes exactly the changes that were shown. */
export async function applySync(hass: HomeAssistant, changes: Change[]): Promise<void> {
  for (const c of changes)
    await (c.action === 'delete'
      ? hass.callApi('DELETE', configUrl(c))
      : hass.callApi('POST', configUrl(c), c.config));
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
