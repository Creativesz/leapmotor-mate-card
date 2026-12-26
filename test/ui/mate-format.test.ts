import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../../src/leapmotor-mate-card';
import type { HomeAssistant, LmcConfig } from '../../src/types';
import { KEYS } from '../../src/core/keys';
import { resolveVehicle } from '../../src/core/resolve';
import { resetLock } from '../../src/core/lock';
import { runSteps } from '../../src/core/commands';
import { defaultPresets } from '../../src/core/presets';
import { scheduleConfig } from '../../src/core/schedule';
import { fakeHass } from '../fixtures/hass';
import { MATE_DISCOVERY, mateChargeSchedule, slugify, type MatePlan } from '../fixtures/mate';

const P = 'leapmotor_mate_123456';
const TEMP = `number.${P}_ac_target_temperature`;
const CLIMATE = `binary_sensor.${P}_climate`;
const PLAN = `text.${P}_charge_schedule_json`;
const config: LmcConfig = { type: 'custom:leapmotor-mate-card' };
const CAR: MatePlan = {
  start: '22:00',
  stop: '06:00',
  soc: 80,
  active: true,
  days: '1,1,1,1,1,0,0',
};

type El = HTMLElement & { updateComplete: Promise<boolean>; hass: HomeAssistant } & Record<
    string,
    unknown
  >;

/** The owner's car, with the limits Mate's discovery gives the temperature. */
function mateHass(states: Record<string, string> = {}): HomeAssistant {
  const hass = fakeHass({ states });
  const { min, max, step } = MATE_DISCOVERY.ac_target_temperature.config;
  Object.assign(hass.states[TEMP].attributes, { min, max, step, mode: 'auto' });
  return hass;
}

async function mount(tag: string, hass: HomeAssistant) {
  const res = resolveVehicle(hass, config);
  if (!res.ok) throw new Error('no vehicle');
  const el = document.createElement(tag) as El;
  Object.assign(el, { hass, ents: res.entities, config });
  document.body.appendChild(el);
  await el.updateComplete;
  return el;
}

/** Hands the element a new state, the way Home Assistant does. */
async function report(el: El, id: string, state: string) {
  const { hass } = el;
  el.hass = { ...hass, states: { ...hass.states, [id]: { ...hass.states[id], state } } };
  await el.updateComplete;
}

const $ = <T extends HTMLElement>(el: El, sel: string) => el.shadowRoot!.querySelector<T>(sel)!;
const note = (el: El) => $(el, '.note').textContent.trim();

async function type(el: El, sel: string, value: string) {
  const input = $<HTMLInputElement>(el, sel);
  input.value = value;
  input.dispatchEvent(new Event('input'));
  await el.updateComplete;
}

async function use(el: El, on: boolean) {
  const box = $<HTMLInputElement>(el, 'input.active');
  box.checked = on;
  box.dispatchEvent(new Event('change'));
  await el.updateComplete;
}

/** Saves the form and returns the value sent to Mate. */
async function save(el: El) {
  $(el, 'button.save').click();
  await el.updateComplete;
  const call = vi.mocked(el.hass.callService).mock.lastCall!;
  expect(call.slice(0, 2)).toEqual(['text', 'set_value']);
  expect(call[3]).toEqual({ entity_id: PLAN });
  return (call[2] as { value: string }).value;
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  resetLock();
  document.body.innerHTML = '';
});

describe('the entities Mate announces', () => {
  it.each(Object.entries(MATE_DISCOVERY))('%s', (key, { component, config }) => {
    expect(KEYS[key as keyof typeof MATE_DISCOVERY]).toEqual({
      domain: component,
      suffix: slugify(config.name),
    });
  });
});

describe('climate, with the states Mate publishes', () => {
  async function release(el: El, value: string) {
    await type(el, 'input', value);
    $(el, 'input').dispatchEvent(new Event('change'));
    await el.updateComplete;
  }

  it('waits until the car reports the temperature as a float', async () => {
    const el = await mount('lmc-climate', mateHass());
    await release(el, '22');
    expect(note(el)).toBe('Sending…');
    await report(el, TEMP, '19.0');
    expect(note(el)).toBe('Sending…');
    await report(el, TEMP, '22.0');
    expect(note(el)).toBe('');
  });

  it('offers only what Mate accepts when the car reports a target outside it', async () => {
    const el = await mount('lmc-climate', mateHass({ [TEMP]: '16.5' }));
    const input = $<HTMLInputElement>(el, 'input');
    expect([input.min, input.max, input.step]).toEqual(['18', '32', '1']);
    expect($(el, '.val').textContent).toBe('16.5 °C');
  });

  it('keeps on/off when the car reports no target', async () => {
    const el = await mount('lmc-climate', mateHass({ [TEMP]: 'unknown' }));
    expect($(el, 'input')).toBeNull();
    expect($(el, 'button.power')).not.toBeNull();
  });

  it.each([
    ['off', 'on'],
    ['on', 'off'],
  ])('switching from %s waits for %s', async (from, to) => {
    const el = await mount('lmc-climate', mateHass({ [CLIMATE]: from }));
    $(el, 'button.power').click();
    await el.updateComplete;
    expect(note(el)).toBe('Sending…');
    await report(el, CLIMATE, to);
    expect(note(el)).toBe('');
  });

  it('does not take a lost connection for switched off', async () => {
    const el = await mount('lmc-climate', mateHass({ [CLIMATE]: 'on' }));
    $(el, 'button.power').click();
    await report(el, CLIMATE, 'unavailable');
    expect(note(el)).toBe('Sending…');
  });
});

describe('charging window, with the plan Mate echoes', () => {
  /** Mate's answer to what the card sent. */
  const echo = async (el: El, value: string) => {
    const answer = mateChargeSchedule(value, CAR);
    expect(answer).not.toBeNull();
    await report(el, PLAN, answer!);
  };

  it('a new window keeps the limit and days, and is confirmed by the echo', async () => {
    const el = await mount('lmc-charge-window', mateHass());
    await type(el, 'input.start', '23:30');
    await type(el, 'input.stop', '07:15');
    const value = await save(el);
    expect(note(el)).toBe('Sending…');
    expect(mateChargeSchedule(value, CAR)).toBe(
      '{"start":"23:30","stop":"07:15","soc":80,"active":true,"days":"1,1,1,1,1,0,0"}',
    );
    await echo(el, value);
    expect(note(el)).toBe('');
    expect($(el, '.plan').textContent).toContain('23:30 – 07:15');
  });

  it('switching off without times keeps the window the car has', async () => {
    const el = await mount('lmc-charge-window', mateHass());
    await use(el, false);
    const value = await save(el);
    expect(value).toBe('{"active":false}');
    await echo(el, value);
    expect(note(el)).toBe('');
    expect($<HTMLInputElement>(el, 'input.start').value).toBe('22:00');
  });

  it('switching off with only one time filled in is confirmed too', async () => {
    const el = await mount('lmc-charge-window', mateHass());
    await type(el, 'input.start', '23:30');
    await use(el, false);
    const value = await save(el);
    expect(value).toBe('{"active":false}');
    await echo(el, value);
    expect(note(el)).toBe('');
  });

  it('says so when Mate ignores the plan and echoes nothing', async () => {
    const el = await mount('lmc-charge-window', mateHass());
    await use(el, false);
    await save(el);
    await vi.advanceTimersByTimeAsync(91_000);
    await el.updateComplete;
    expect(note(el)).toContain('did not confirm');
  });
});

describe('presets stay inside the numbers Mate announces', () => {
  const FAN = `number.${P}_fan_level`;
  const steps = [
    { type: 'target_temp', value: 16 },
    { type: 'fan_level', value: 7 },
  ] as const;

  /** A car whose fan stops at 5, as Mate announces it through the number's max. */
  function car() {
    const hass = mateHass();
    Object.assign(hass.states[FAN].attributes, { min: 1, max: 5, step: 1 });
    const res = resolveVehicle(hass, config);
    if (!res.ok) throw new Error('no vehicle');
    return { hass, ents: res.entities };
  }

  it('clamps what is sent now and what the script sends later', async () => {
    const { hass, ents } = car();
    const run = vi.fn().mockResolvedValue(undefined);
    await runSteps(hass, [...steps], ents, () => {}, {
      handOff: { run, name: 'x', failed: () => '' },
    });
    expect(vi.mocked(hass.callService).mock.calls[0][2]).toEqual({ value: 18 });
    expect(run.mock.calls[0][0].steps.at(-1)).toMatchObject({ data: { value: 5 } });
  });

  it('clamps what a schedule writes', () => {
    const { hass, ents } = car();
    const preset = { id: 'p', name: 'p', steps: [...steps], schedule: { time: '07:00' } };
    const written = JSON.stringify(scheduleConfig(hass, preset, ents));
    expect(written).toContain('"value":18');
    expect(written).toContain('"value":5');
  });

  it('the ready-made presets ask for a temperature Mate takes', () => {
    const { min, max } = MATE_DISCOVERY.ac_target_temperature.config;
    const temps = defaultPresets(fakeHass()).flatMap((p) =>
      p.steps.flatMap((s) => (s.type === 'target_temp' ? [s.value] : [])),
    );
    expect(temps.filter((t) => t < min || t > max)).toEqual([]);
  });
});
