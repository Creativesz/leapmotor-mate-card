import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  NEEDS_CONFIRM,
  quickActionCall,
  runSteps,
  stepToCall,
  waitForState,
} from '../../src/core/commands';
import { resolveVehicle, type VehicleEntities } from '../../src/core/resolve';
import type { HomeAssistant, PresetStep, StepState } from '../../src/types';
import { fakeHass } from '../fixtures/hass';

const P = 'leapmotor_mate_123456';
const WINTER: PresetStep[] = [
  { type: 'target_temp', value: 21 },
  { type: 'fan_level', value: 3 },
  { type: 'heat', target: 'driver_seat', on: true },
  { type: 'heat', target: 'steering', on: true },
];

function entsOf(hass: HomeAssistant): VehicleEntities {
  const r = resolveVehicle(hass, { type: 'custom:leapmotor-mate-card' });
  if (!r.ok) throw new Error(r.reason);
  return r.entities;
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('runSteps', () => {
  it('runs the Winter morning preset in order, 1500 ms apart', async () => {
    const hass = fakeHass();
    const call = vi.mocked(hass.callService);
    const updates: StepState[][] = [];
    const done = runSteps(hass, WINTER, entsOf(hass), (s) => updates.push(s));

    await vi.advanceTimersByTimeAsync(0);
    expect(call).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1499);
    expect(call).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(call).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(3000);
    expect(await done).toBe(true);

    expect(call.mock.calls).toEqual([
      ['number', 'set_value', { value: 21 }, { entity_id: `number.${P}_ac_target_temperature` }],
      ['number', 'set_value', { value: 3 }, { entity_id: `number.${P}_fan_level` }],
      ['button', 'press', undefined, { entity_id: `button.${P}_driver_seat_heat_on` }],
      ['button', 'press', undefined, { entity_id: `button.${P}_steering_heat_on` }],
    ]);
    expect(updates[updates.length - 1]).toEqual(['done', 'done', 'done', 'done']);
  });

  it('stops at a rejected call: failed, rest skipped, returns false', async () => {
    const hass = fakeHass();
    const call = vi.mocked(hass.callService);
    call.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('boom'));
    const onUpdate = vi.fn();
    const done = runSteps(hass, WINTER, entsOf(hass), onUpdate);
    await vi.advanceTimersByTimeAsync(10000);

    expect(await done).toBe(false);
    expect(call).toHaveBeenCalledTimes(2);
    expect(onUpdate).toHaveBeenLastCalledWith(['done', 'failed', 'skipped', 'skipped'], {
      index: 1,
      message: 'boom',
    });
  });

  it('reports the message of a plain HA websocket error object', async () => {
    const hass = fakeHass();
    vi.mocked(hass.callService).mockRejectedValueOnce({ code: 'x', message: 'boom' });
    const onUpdate = vi.fn();
    const done = runSteps(hass, WINTER, entsOf(hass), onUpdate);
    await vi.advanceTimersByTimeAsync(10000);

    expect(await done).toBe(false);
    expect(onUpdate).toHaveBeenLastCalledWith(['failed', 'skipped', 'skipped', 'skipped'], {
      index: 0,
      message: 'boom',
    });
  });

  it.each([
    [{ code: 'not_found', message: '' }, 'not_found'],
    [{ code: '', message: '' }, 'Unknown error'],
  ])('falls back from an empty message: %j', async (err, message) => {
    const hass = fakeHass();
    vi.mocked(hass.callService).mockRejectedValueOnce(err);
    const onUpdate = vi.fn();
    const done = runSteps(hass, WINTER, entsOf(hass), onUpdate);
    await vi.advanceTimersByTimeAsync(10000);

    expect(await done).toBe(false);
    expect(onUpdate).toHaveBeenLastCalledWith(['failed', 'skipped', 'skipped', 'skipped'], {
      index: 0,
      message,
    });
  });

  it('skips a step whose entity is missing and runs the others', async () => {
    const hass = fakeHass({ states: { [`button.${P}_passenger_seat_heat_on`]: null } });
    const call = vi.mocked(hass.callService);
    const updates: StepState[][] = [];
    const steps: PresetStep[] = [
      { type: 'target_temp', value: 21 },
      { type: 'heat', target: 'passenger_seat', on: true },
      { type: 'recirculation', on: false },
    ];
    const done = runSteps(hass, steps, entsOf(hass), (s) => updates.push(s));
    await vi.advanceTimersByTimeAsync(10000);

    expect(await done).toBe(true);
    expect(updates[0]).toEqual(['pending', 'skipped', 'pending']);
    expect(updates[updates.length - 1]).toEqual(['done', 'skipped', 'done']);
    expect(call).toHaveBeenCalledTimes(2);
    expect(call).toHaveBeenLastCalledWith('switch', 'turn_off', undefined, {
      entity_id: `switch.${P}_air_recirculation`,
    });
  });
});

describe('stepToCall', () => {
  const ents = entsOf(fakeHass());
  it('maps heat off and ac modes', () => {
    expect(stepToCall({ type: 'heat', target: 'mirror', on: false }, ents)?.target).toEqual({
      entity_id: `button.${P}_mirror_heat_off`,
    });
    expect(stepToCall({ type: 'ac_mode', mode: 'auto' }, ents)?.target.entity_id).toBe(
      `button.${P}_a_c_auto`,
    );
    expect(stepToCall({ type: 'ac_mode', mode: 'off' }, {})).toBeNull();
  });
});

describe('quick actions', () => {
  const ents = entsOf(fakeHass());
  it('NEEDS_CONFIRM holds exactly the four ids', () => {
    expect([...NEEDS_CONFIRM].sort()).toEqual(
      ['open_trunk', 'open_windows', 'unlock', 'unlock_charge_cable'].sort(),
    );
  });
  it('unlock uses lock.unlock, others button.press', () => {
    expect(quickActionCall('unlock', ents)).toEqual({
      domain: 'lock',
      service: 'unlock',
      target: { entity_id: `lock.${P}_door_lock` },
    });
    expect(quickActionCall('find_car', ents)?.service).toBe('press');
    expect(quickActionCall('lock', {})).toBeNull();
  });
});

describe('waitForState', () => {
  it('resolves true when the state matches, false on timeout', async () => {
    const hass = fakeHass();
    const id = `lock.${P}_door_lock`;
    const hit = waitForState(() => hass, id, 'unlocked', 5000);
    const miss = waitForState(() => hass, id, 'open', 5000);
    await vi.advanceTimersByTimeAsync(1000);
    hass.states[id] = { ...hass.states[id], state: 'unlocked' };
    await vi.advanceTimersByTimeAsync(500);
    expect(await hit).toBe(true);
    await vi.advanceTimersByTimeAsync(5000);
    expect(await miss).toBe(false);
  });
});
