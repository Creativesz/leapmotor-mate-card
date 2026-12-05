import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  NEEDS_CONFIRM,
  quickActionCall,
  runSteps,
  scriptSteps,
  stepToCall,
  timeline,
  undoOf,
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

function setWindows(hass: HomeAssistant, open: boolean) {
  const id = `binary_sensor.${P}_any_window`;
  hass.states[id] = { ...hass.states[id], state: open ? 'on' : 'off' };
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

  it('windows that do not move fail the step and stop the rest', async () => {
    const hass = fakeHass();
    const call = vi.mocked(hass.callService);
    const updates: StepState[][] = [];
    let error: { index: number; message: string } | undefined;
    const steps: PresetStep[] = [
      { type: 'windows', open: true },
      { type: 'target_temp', value: 16 },
    ];
    const done = runSteps(hass, steps, entsOf(hass), (st, e) => (updates.push(st), (error = e)), {
      delayMs: 0,
      checkMs: 5000,
    });
    await vi.advanceTimersByTimeAsync(6000);
    expect(await done).toBe(false);
    expect(call).toHaveBeenCalledTimes(1);
    expect(updates[updates.length - 1]).toEqual(['failed', 'skipped']);
    expect(error).toEqual({ index: 0, message: expect.stringContaining('5 seconds') });
  });

  it('sunshade already in place passes the check at once', async () => {
    const hass = fakeHass();
    const done = runSteps(hass, [{ type: 'sunshade', open: false }], entsOf(hass), () => {});
    await vi.advanceTimersByTimeAsync(10);
    expect(await done).toBe(true);
  });

  it('hands everything from the wait onward to the helper script', async () => {
    const hass = fakeHass();
    const call = vi.mocked(hass.callService);
    call.mockImplementation(async () => {
      setTimeout(() => setWindows(hass, true), 300);
    });
    const updates: StepState[][] = [];
    const run = vi.fn().mockResolvedValue(undefined);
    const steps: PresetStep[] = [
      { type: 'windows', open: true },
      { type: 'wait', value: 2 },
      { type: 'windows', open: false },
    ];
    const done = runSteps(hass, steps, entsOf(hass), (s) => updates.push(s), {
      delayMs: 0,
      handOff: { run, name: 'Hot car', failed: () => 'not closed' },
    });
    await vi.advanceTimersByTimeAsync(1000);
    expect(await done).toBe(true);
    expect(call.mock.calls).toEqual([
      ['button', 'press', undefined, { entity_id: `button.${P}_open_windows` }],
    ]);
    expect(run.mock.calls).toEqual([
      [
        {
          name: 'Hot car',
          steps: [
            { wait: 2 },
            {
              action: 'button.press',
              target: { entity_id: `button.${P}_close_windows` },
              data: {},
              check: {
                entity_id: `binary_sensor.${P}_any_window`,
                state: 'off',
                failed: 'not closed',
              },
            },
          ],
        },
      ],
    ]);
    expect(updates[updates.length - 1]).toEqual(['done', 'handed', 'handed']);
  });

  it('without the helper script a preset with a wait sends nothing', async () => {
    const hass = fakeHass();
    let error: { index: number; message: string } | undefined;
    const steps: PresetStep[] = [
      { type: 'windows', open: true },
      { type: 'wait', value: 2 },
      { type: 'windows', open: false },
    ];
    const ok = await runSteps(hass, steps, entsOf(hass), (_s, e) => (error = e));
    expect(ok).toBe(false);
    expect(hass.callService).not.toHaveBeenCalled();
    expect(error?.index).toBe(2);
  });

  it('a step with a duration runs now and hands its undo to Home Assistant', async () => {
    const hass = fakeHass();
    const call = vi.mocked(hass.callService);
    const updates: StepState[][] = [];
    const run = vi.fn().mockResolvedValue(undefined);
    const steps: PresetStep[] = [
      { type: 'heat', target: 'driver_seat', on: true, minutes: 10 },
      { type: 'target_temp', value: 20 },
    ];
    const done = runSteps(hass, steps, entsOf(hass), (s) => updates.push(s), {
      delayMs: 0,
      handOff: { run, name: 'Seat', failed: () => '' },
    });
    await vi.advanceTimersByTimeAsync(1000);
    expect(await done).toBe(true);
    expect(call).toHaveBeenCalledTimes(2);
    const sent = run.mock.calls[0][0] as { steps: { wait?: number; action?: string }[] };
    // 10 minutes, then the heat-off switch call
    expect(sent.steps.map((x) => x.wait ?? x.action)).toEqual([10, 'button.press']);
    expect(updates[updates.length - 1]).toEqual(['done', 'done']);
  });

  it('timeline orders undos by time, chunks long gaps and caps a duration at 30 min', () => {
    const ents = entsOf(fakeHass());
    const steps: PresetStep[] = [
      { type: 'windows', open: true, minutes: 2 },
      { type: 'heat', target: 'driver_seat', on: true, minutes: 45 },
    ];
    const { now, later } = timeline(steps, ents);
    expect(now).toEqual([true, true]);
    expect(later.map((l) => [l.at, l.index])).toEqual([
      [2, 0],
      [30, 1],
    ]);
    const out = scriptSteps(later, ents, { run: vi.fn(), name: 'x', failed: () => '' });
    expect(out.map((x) => ('wait' in x ? x.wait : 'act'))).toEqual([2, 'act', 10, 10, 8, 'act']);
  });

  it('undoOf: on becomes off, open becomes close, settings have none', () => {
    expect(undoOf({ type: 'windows', open: true })).toEqual({ type: 'windows', open: false });
    expect(undoOf({ type: 'heat', target: 'steering', on: true })).toEqual({
      type: 'heat',
      target: 'steering',
      on: false,
    });
    expect(undoOf({ type: 'windows', open: false })).toBeNull();
    expect(undoOf({ type: 'target_temp', value: 20 })).toBeNull();
  });

  it('a wait with nothing to run after it is skipped and needs no script', async () => {
    const hass = fakeHass();
    const updates: StepState[][] = [];
    const ents = { ...entsOf(hass), close_windows: undefined };
    const steps: PresetStep[] = [
      { type: 'preheat_battery' },
      { type: 'wait', value: 2 },
      { type: 'windows', open: false },
    ];
    const ok = await runSteps(hass, steps, ents, (s) => updates.push(s));
    expect(ok).toBe(true);
    expect(updates[updates.length - 1]).toEqual(['done', 'skipped', 'skipped']);
  });

  it('scriptSteps caps a wait at 10 minutes and drops steps the car lacks', () => {
    const ents = { ...entsOf(fakeHass()), close_sunshade: undefined };
    const steps: PresetStep[] = [
      { type: 'wait', value: 60 },
      { type: 'sunshade', open: false },
      { type: 'target_temp', value: 20 },
    ];
    const out = scriptSteps(timeline(steps, ents).later, ents, {
      run: vi.fn(),
      name: 'x',
      failed: () => '',
    });
    expect(out).toEqual([
      { wait: 10 },
      {
        action: 'number.set_value',
        target: { entity_id: `number.${P}_ac_target_temperature` },
        data: { value: 20 },
      },
    ]);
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
