import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  automationId,
  requestSync,
  resetSync,
  scheduleConfig,
  scheduleText,
} from '../../src/core/schedule';
import { resolveVehicle, type VehicleEntities } from '../../src/core/resolve';
import type { HomeAssistant, Preset } from '../../src/types';
import { fakeHass } from '../fixtures/hass';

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

beforeEach(() => {
  vi.useFakeTimers();
  resetSync();
});
afterEach(() => vi.useRealTimers());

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

  it('an admin writes the automation once, after a pause; others write nothing', async () => {
    const hass = admin();
    const ents = entsOf(hass);
    vi.mocked(hass.callApi).mockRejectedValueOnce(new Error('404'));
    const done = vi.fn();
    requestSync(hass, [morning], ents, done);
    requestSync(hass, [morning], ents);
    await vi.advanceTimersByTimeAsync(2000);
    const id = automationId(ents, 'winter_morning');
    expect(hass.callApi).toHaveBeenCalledWith(
      'POST',
      `config/automation/config/${id}`,
      expect.anything(),
    );
    expect(done).toHaveBeenCalledWith(undefined);
    const user = fakeHass();
    resetSync();
    requestSync(user, [morning], ents);
    await vi.advanceTimersByTimeAsync(2000);
    expect(user.callApi).not.toHaveBeenCalled();
  });

  it('a removed schedule deletes its automation; nothing scheduled and none there: no calls', async () => {
    const hass = admin();
    const ents = entsOf(hass);
    const id = automationId(ents, 'winter_morning');
    hass.states['automation.winter'] = {
      entity_id: 'automation.winter',
      state: 'on',
      attributes: { id },
      last_changed: '',
      last_updated: '',
    } as HomeAssistant['states'][string];
    requestSync(hass, [{ ...morning, schedule: undefined }], ents);
    await vi.advanceTimersByTimeAsync(2000);
    expect(hass.callApi).toHaveBeenCalledWith('DELETE', `config/automation/config/${id}`);
    const clean = admin();
    resetSync();
    requestSync(clean, [{ ...morning, schedule: undefined }], entsOf(clean));
    await vi.advanceTimersByTimeAsync(2000);
    expect(clean.callApi).not.toHaveBeenCalled();
  });

  it('a failed write is reported', async () => {
    const hass = admin();
    vi.mocked(hass.callApi)
      .mockResolvedValueOnce(null)
      .mockRejectedValueOnce(new Error('not allowed'));
    const done = vi.fn();
    requestSync(hass, [morning], entsOf(hass), done);
    await vi.advanceTimersByTimeAsync(2000);
    expect(done).toHaveBeenCalledWith('not allowed');
  });
});
