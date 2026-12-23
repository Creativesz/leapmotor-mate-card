import { describe, expect, it, vi } from 'vitest';
import { parseSchedule } from '../../src/ui/blocks/charge-window';
import {
  applySync,
  automationId,
  planSync,
  scheduleConfig,
  scheduleText,
} from '../../src/core/schedule';
import { resolveVehicle, type VehicleEntities } from '../../src/core/resolve';
import type { HomeAssistant, Preset } from '../../src/types';
import { fakeHass } from '../fixtures/hass';
import { SCRIPT_CONFIG } from '../../src/core/ha-script';

const entsOf = (hass: HomeAssistant): VehicleEntities => {
  const r = resolveVehicle(hass, { type: 'custom:leapmotor-mate-card' });
  if (!r.ok) throw new Error('no car');
  return r.entities;
};
const morning: Preset = {
  id: 'winter_morning',
  name: 'Winter morning',
  steps: [
    { type: 'target_temp', value: 22 },
    { type: 'heat', target: 'driver_seat', on: true, minutes: 10 },
  ],
  schedule: { time: '07:30', days: ['mon', 'tue', 'wed', 'thu', 'fri'] },
};
const admin = () => ({ ...fakeHass(), user: { is_admin: true } }) as HomeAssistant;

const there = (hass: HomeAssistant, id: string) => {
  hass.states[`automation.${id}`] = {
    entity_id: `automation.${id}`,
    state: 'on',
    attributes: { id, friendly_name: id },
    last_changed: '',
    last_updated: '',
  } as HomeAssistant['states'][string];
};
const writes = (hass: HomeAssistant) =>
  vi.mocked(hass.callApi).mock.calls.filter(([method]) => method !== 'GET');

describe('scheduled presets', () => {
  it('a schedule becomes an automation that runs every step through the helper script', () => {
    const hass = fakeHass();
    const c = scheduleConfig(hass, morning, entsOf(hass))!;
    expect(c.triggers).toEqual([{ trigger: 'time', at: '07:30:00' }]);
    expect(c.conditions).toEqual([
      { condition: 'time', weekday: ['mon', 'tue', 'wed', 'thu', 'fri'] },
    ]);
    const { steps } = c.actions[0].data.variables as {
      steps: { wait?: number; action?: string }[];
    };
    // Temperature now, heat on half a minute later, heat off 10 min after the start.
    expect(steps.map((s) => s.wait ?? s.action)).toEqual([
      'number.set_value',
      0.5,
      'button.press',
      9.5,
      'button.press',
    ]);
    expect(c.actions[0].target).toEqual({ entity_id: 'script.leapmotor_mate_card_steps' });
  });

  it('every day: no weekday condition; no schedule: no automation', () => {
    const hass = fakeHass();
    const ents = entsOf(hass);
    expect(
      scheduleConfig(hass, { ...morning, schedule: { time: '06:00' } }, ents)!.conditions,
    ).toEqual([]);
    expect(scheduleConfig(hass, { ...morning, schedule: undefined }, ents)).toBeNull();
  });

  it('says when it runs, in the user language', () => {
    const hass = fakeHass();
    expect(
      scheduleText(hass, { ...morning, schedule: { time: '07:30', days: ['mon', 'fri'] } }),
    ).toBe('Mon, Fri at 07:30');
    hass.locale = { language: 'nl' };
    expect(scheduleText(hass, { ...morning, schedule: { time: '07:30' } })).toBe(
      'Elke dag om 07:30',
    );
  });

  it('planning only reads; applying writes exactly what was listed', async () => {
    const hass = admin();
    vi.mocked(hass.callApi).mockRejectedValue(new Error('404'));
    const changes = await planSync(hass, [morning], entsOf(hass), 'dev1');
    expect(changes.map((c) => [c.action, c.id])).toEqual([
      ['create', 'leapmotor_mate_card_steps'],
      ['create', automationId('dev1', 'winter_morning')],
    ]);
    expect(writes(hass)).toHaveLength(0);
    vi.mocked(hass.callApi).mockResolvedValue(undefined);
    await applySync(hass, changes);
    expect(writes(hass).map(([method, url]) => [method, url])).toEqual([
      ['POST', 'config/script/config/leapmotor_mate_card_steps'],
      ['POST', 'config/automation/config/leapmotor_mate_card_dev1_winter_morning'],
    ]);
  });

  it("offers to delete this car's leftover automations, not another car's", async () => {
    const hass = admin();
    there(hass, 'leapmotor_mate_card_dev1_gone');
    there(hass, 'leapmotor_mate_card_dev2_keep');
    const changes = await planSync(hass, [], entsOf(hass), 'dev1');
    expect(changes).toEqual([
      expect.objectContaining({ action: 'delete', id: 'leapmotor_mate_card_dev1_gone' }),
    ]);
  });

  it('nothing to change: an empty list', async () => {
    const hass = admin();
    const ents = entsOf(hass);
    hass.states['script.leapmotor_mate_card_steps'] = {
      entity_id: 'script.leapmotor_mate_card_steps',
      state: 'off',
      attributes: {},
    } as HomeAssistant['states'][string];
    const config = scheduleConfig(hass, morning, ents);
    vi.mocked(hass.callApi).mockImplementation(async (_m, url) =>
      url.startsWith('config/script') ? { description: SCRIPT_CONFIG.description } : config,
    );
    expect(await planSync(hass, [morning], ents, 'dev1')).toEqual([]);
  });
});

describe('parseSchedule', () => {
  it('reads the plan the way Mate echoes it', () => {
    const json = (o: object) => JSON.stringify(o);
    // Mate echoes a write as {start, stop, soc, active, days}.
    expect(parseSchedule(json({ start: '23:00', stop: '06:00', active: true }))).toEqual({
      start: '23:00',
      end: '06:00',
      active: true,
    });
    expect(parseSchedule(json({ start: '23:00', stop: '06:00', active: false }))?.active).toBe(
      false,
    );
    expect(parseSchedule(json({ soc: 90 }))).toBeNull();
    expect(parseSchedule('not json')).toBeNull();
    expect(parseSchedule(null)).toBeNull();
  });
});
