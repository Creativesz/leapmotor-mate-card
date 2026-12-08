import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetInstall } from '../../src/core/ha-script';
import '../../src/leapmotor-mate-card';
import type { ConfirmDetail } from '../../src/ui/confirm-dialog';
import type { HomeAssistant, LmcConfig, Preset } from '../../src/types';
import { resolveVehicle } from '../../src/core/resolve';
import { fakeHass } from '../fixtures/hass';
import { resetMateImage } from '../../src/core/mate-image';

const P = 'leapmotor_mate_123456';
const base: LmcConfig = { type: 'custom:leapmotor-mate-card' };

type Block = HTMLElement & { updateComplete: Promise<boolean>; hass: HomeAssistant };

async function mount(tag: string, hass: HomeAssistant, config: Partial<LmcConfig> = {}) {
  const res = resolveVehicle(hass, base);
  if (!res.ok) throw new Error('no vehicle');
  const el = document.createElement(tag) as Block & Record<string, unknown>;
  el.hass = hass;
  el.ents = res.entities;
  el.config = { ...base, ...config };
  document.body.appendChild(el);
  await el.updateComplete;
  return el;
}

const root = (el: Block) => el.shadowRoot!;
const text = (el: Block) => root(el).textContent!.replace(/\s+/g, ' ');
const flush = () => new Promise((r) => setTimeout(r, 0));

function answerConfirm(el: Block, answer: boolean, before?: () => void) {
  const asked = vi.fn();
  el.addEventListener('lmc-confirm', (e) => {
    const d = (e as CustomEvent<ConfirmDetail>).detail;
    asked(d.text);
    before?.();
    d.resolve(answer);
  });
  return asked;
}

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('lmc-quick-actions', () => {
  const button = (el: Block, id: string) =>
    root(el).querySelector<HTMLButtonElement>(`button.action.${id}`);

  it('unlock calls nothing until the dialog resolves true', async () => {
    const hass = fakeHass();
    const el = await mount('lmc-quick-actions', hass);
    let resolve!: (ok: boolean) => void;
    el.addEventListener('lmc-confirm', (e) => {
      resolve = (e as CustomEvent<ConfirmDetail>).detail.resolve;
    });
    button(el, 'lock')!.click();
    await flush();
    expect(resolve).toBeDefined();
    expect(hass.callService).not.toHaveBeenCalled();
    hass.states[`lock.${P}_door_lock`].state = 'unlocked';
    resolve(true);
    await vi.waitFor(() =>
      expect(hass.callService).toHaveBeenCalledWith('lock', 'unlock', undefined, {
        entity_id: `lock.${P}_door_lock`,
      }),
    );
  });

  it('a cancelled dialog makes no service call', async () => {
    const hass = fakeHass();
    const el = await mount('lmc-quick-actions', hass);
    const asked = answerConfirm(el, false);
    button(el, 'lock')!.click();
    await vi.waitFor(() => expect(asked).toHaveBeenCalledWith('Unlock the car?'));
    await flush();
    expect(hass.callService).not.toHaveBeenCalled();
  });

  it('a double tap opens only one dialog', async () => {
    const el = await mount('lmc-quick-actions', fakeHass());
    const asked = vi.fn();
    el.addEventListener('lmc-confirm', asked);
    button(el, 'lock')!.click();
    button(el, 'lock')!.click();
    await flush();
    expect(asked).toHaveBeenCalledTimes(1);
  });

  it('find_car runs without confirmation', async () => {
    const hass = fakeHass();
    const el = await mount('lmc-quick-actions', hass);
    const asked = answerConfirm(el, true);
    button(el, 'find_car')!.click();
    await vi.waitFor(() =>
      expect(hass.callService).toHaveBeenCalledWith('button', 'press', undefined, {
        entity_id: `button.${P}_find_car`,
      }),
    );
    expect(asked).not.toHaveBeenCalled();
  });

  const line = (el: Block) => root(el).querySelector('.line')!.textContent!.trim();

  it('lock shows Sending… until the lock reports locked', async () => {
    const hass = fakeHass({ states: { [`lock.${P}_door_lock`]: 'unlocked' } });
    const el = await mount('lmc-quick-actions', hass);
    expect(line(el)).toBe('Ready for a new command');
    button(el, 'lock')!.click();
    await vi.waitFor(() => expect(line(el)).toBe('Sending…'));
    expect(button(el, 'lock')!.getAttribute('aria-label')).toBe(
      'Not locked. Tap to lock: Sending…',
    );
    hass.states[`lock.${P}_door_lock`].state = 'locked';
    await vi.waitFor(() => expect(line(el)).toBe('Sent'), { timeout: 2000 });
  });

  it('a failed command says Failed', async () => {
    const hass = fakeHass();
    hass.callService = vi.fn().mockRejectedValue(new Error('offline'));
    const el = await mount('lmc-quick-actions', hass);
    button(el, 'find_car')!.click();
    await vi.waitFor(() => expect(line(el)).toBe('Failed'));
  });

  it('one lock button: green when locked, orange and plain "Not locked" when not', async () => {
    const el = await mount('lmc-quick-actions', fakeHass());
    expect(root(el).querySelectorAll('button.action.lock')).toHaveLength(1);
    expect(button(el, 'unlock')).toBeNull();
    expect(button(el, 'lock')!.classList.contains('ok')).toBe(true);
    expect(button(el, 'lock')!.textContent).toContain('Locked');
    document.body.innerHTML = '';
    const open = await mount(
      'lmc-quick-actions',
      fakeHass({ states: { [`lock.${P}_door_lock`]: 'unlocked' } }),
      { quick_actions: ['unlock', 'lock', 'find_car'] },
    );
    expect(root(open).querySelectorAll('button.action.lock')).toHaveLength(1);
    expect(button(open, 'lock')!.classList.contains('warn')).toBe(true);
    expect(button(open, 'lock')!.textContent).toContain('Not locked');
    expect(button(open, 'lock')!.getAttribute('aria-label')).toBe('Not locked. Tap to lock');
  });

  it('trunk, windows and sunshade are one button each that does the opposite', async () => {
    const hass = fakeHass({
      states: {
        [`binary_sensor.${P}_any_window`]: 'on',
        [`binary_sensor.${P}_trunk`]: 'off',
      },
    });
    const el = await mount('lmc-quick-actions', hass, {
      quick_actions: ['open_windows', 'close_windows', 'open_trunk', 'sunshade'],
    });
    expect(root(el).querySelectorAll('button.action.windows')).toHaveLength(1);
    expect(button(el, 'windows')!.classList.contains('warn')).toBe(true);
    expect(button(el, 'windows')!.textContent).toContain('Windows open');
    expect(button(el, 'trunk')!.textContent).toContain('Trunk closed');
    expect(button(el, 'trunk')!.getAttribute('aria-label')).toBe('Trunk closed. Tap to open');
    button(el, 'windows')!.click();
    await vi.waitFor(() =>
      expect(hass.callService).toHaveBeenCalledWith('button', 'press', undefined, {
        entity_id: `button.${P}_close_windows`,
      }),
    );
  });

  it('Dutch ready line', async () => {
    const hass = fakeHass();
    hass.locale = { language: 'nl' };
    expect(line(await mount('lmc-quick-actions', hass))).toBe('Klaar voor een nieuw commando');
  });

  it('hides an action whose entity is missing, and ignores unknown ids', async () => {
    const hass = fakeHass({ states: { [`button.${P}_find_car`]: null } });
    const el = await mount('lmc-quick-actions', hass, {
      quick_actions: ['find_car', 'lock', 'battery' as never],
    });
    expect(button(el, 'find_car')).toBeNull();
    expect(button(el, 'battery')).toBeNull();
    expect(root(el).querySelectorAll('button.action')).toHaveLength(1);
  });

  it('renders the default actions as labelled buttons', async () => {
    const el = await mount('lmc-quick-actions', fakeHass());
    const buttons = root(el).querySelectorAll('button.action');
    expect(buttons).toHaveLength(5);
    for (const b of buttons) expect(b.getAttribute('aria-label')).toBeTruthy();
  });
});

describe('lmc-presets', () => {
  const warm: Preset = {
    id: 'warm',
    name: 'Warm up',
    steps: [
      { type: 'target_temp', value: 21 },
      { type: 'fan_level', value: 3 },
    ],
  };
  const tap = (el: Block) => root(el).querySelector<HTMLButtonElement>('button.preset')!.click();

  it('shows the default presets until configured; an empty list shows none', async () => {
    const el = await mount('lmc-presets', fakeHass());
    expect([...root(el).querySelectorAll('button')].map((b) => b.textContent!.trim())).toEqual([
      'Winter morning',
      'Cool down',
      'Hot car',
      'Defrost',
      'All off',
    ]);
    const none = await mount('lmc-presets', fakeHass(), { presets: [] });
    expect(root(none).querySelector('button')).toBeNull();
  });

  it('a failing hand-over shows the step it was for and the error', async () => {
    const hass = fakeHass();
    hass.callService = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce({ code: 'x', message: 'Car offline' });
    hass.states['script.leapmotor_mate_card_steps'] = {
      entity_id: 'script.leapmotor_mate_card_steps',
      state: 'off',
      attributes: {},
    } as (typeof hass.states)[string];
    const el = await mount('lmc-presets', hass, { presets: [warm] });
    tap(el);
    await vi.waitFor(() => expect(root(el).querySelector('.step.failed')).not.toBeNull());
    const failed = root(el).querySelector('.step.failed')!.textContent!;
    expect(failed).toContain('Fan level 3');
    expect(failed).toContain('Car offline');
  });

  it('closes the progress list 5 s after success', async () => {
    vi.useFakeTimers();
    const hass = fakeHass();
    const el = await mount('lmc-presets', hass, {
      presets: [{ ...warm, steps: warm.steps.slice(0, 1) }],
    });
    tap(el);
    await vi.advanceTimersByTimeAsync(10);
    expect(root(el).querySelectorAll('.step.done')).toHaveLength(1);
    expect(text(el)).toContain('Temperature 21 °C');
    await vi.advanceTimersByTimeAsync(4_000);
    expect(root(el).querySelector('.progress')).not.toBeNull();
    await vi.advanceTimersByTimeAsync(1_500);
    expect(root(el).querySelector('.progress')).toBeNull();
  });

  it('asks first when preset.confirm and does nothing when cancelled', async () => {
    const hass = fakeHass();
    const el = await mount('lmc-presets', hass, { presets: [{ ...warm, confirm: true }] });
    const asked = answerConfirm(el, false);
    tap(el);
    await vi.waitFor(() => expect(asked).toHaveBeenCalled());
    await flush();
    expect(hass.callService).not.toHaveBeenCalled();
    expect(root(el).querySelector('.progress')).toBeNull();
  });

  it('all steps skipped shows unavailable and stays open', async () => {
    vi.useFakeTimers();
    const hass = fakeHass({
      states: { [`number.${P}_ac_target_temperature`]: null, [`number.${P}_fan_level`]: null },
    });
    const el = await mount('lmc-presets', hass, { presets: [warm] });
    tap(el);
    await vi.waitFor(() => expect(root(el).querySelectorAll('.step.skipped')).toHaveLength(2));
    expect(text(el)).toContain('Not available on this car');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(root(el).querySelector('.progress')).not.toBeNull();
    expect(hass.callService).not.toHaveBeenCalled();
  });

  const later: Preset = {
    id: 'later',
    name: 'Later',
    steps: [
      { type: 'target_temp', value: 21 },
      { type: 'wait', value: 2 },
      { type: 'fan_level', value: 3 },
    ],
  };

  it('a wait hands the rest to the helper script', async () => {
    vi.useFakeTimers();
    const hass = fakeHass({ states: { 'script.leapmotor_mate_card_steps': 'off' } });
    const el = await mount('lmc-presets', hass, { presets: [later] });
    tap(el);
    await vi.advanceTimersByTimeAsync(2_000);
    const call = vi.mocked(hass.callService).mock.calls[1];
    expect(call[0]).toBe('script');
    expect(call[3]).toEqual({ entity_id: 'script.leapmotor_mate_card_steps' });
    expect(root(el).querySelectorAll('.step.handed')).toHaveLength(2);
    expect(root(el).querySelector('.step.handed [aria-label]')!.getAttribute('aria-label')).toBe(
      'Running in Home Assistant',
    );
  });

  it('without the helper script a preset with a wait sends nothing and says why', async () => {
    vi.useFakeTimers();
    const hass = fakeHass();
    const el = await mount('lmc-presets', hass, { presets: [later] });
    tap(el);
    await vi.advanceTimersByTimeAsync(100);
    expect(hass.callService).not.toHaveBeenCalled();
    expect(text(el)).toContain('as soon as an administrator opens this dashboard');
    expect(text(el)).not.toContain('Not available on this car');
  });

  it('an admin without the script: Home Assistant runs the rest directly, and the card sets the script up', async () => {
    vi.useFakeTimers();
    resetInstall();
    const hass = { ...fakeHass(), user: { is_admin: true } } as HomeAssistant;
    // execute_script only answers when the whole sequence is done.
    hass.callWS = vi.fn(() => new Promise(() => {})) as HomeAssistant['callWS'];
    const el = await mount('lmc-presets', hass, { presets: [later] });
    expect(hass.callApi).toHaveBeenCalledWith(
      'POST',
      'config/script/config/leapmotor_mate_card_steps',
      expect.anything(),
    );
    tap(el);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(hass.callWS).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'execute_script', variables: expect.anything() }),
    );
    expect(root(el).querySelectorAll('.step.handed')).toHaveLength(2);
    resetInstall();
  });
});

describe('lmc-heating', () => {
  const heat = { [`sensor.${P}_seat_heating_driver`]: '0' };
  const slider = (el: Block, row: string) =>
    root(el).querySelector<HTMLInputElement>(`.row.${row} input`)!;
  const slide = (el: Block, row: string, value: number) => {
    const input = slider(el, row);
    input.value = String(value);
    input.dispatchEvent(new Event('change'));
  };

  it('without Mate the sliders are on/off and press the car buttons', async () => {
    resetMateImage();
    const hass = fakeHass({ states: heat });
    const el = await mount('lmc-heating', hass);
    expect(slider(el, 'driver').max).toBe('1');
    slide(el, 'steering', 1);
    await flush();
    expect(hass.callService).toHaveBeenCalledWith('button', 'press', undefined, {
      entity_id: `button.${P}_steering_heat_on`,
    });
    // One command at a time: everything waits for the car.
    expect(slider(el, 'driver').disabled).toBe(true);
    expect(root(el).querySelector('.row.steering .val')!.textContent).toBe('2');
  });

  it('with Mate a seat takes a level, sent through the add-on', async () => {
    resetMateImage();
    const hass = fakeHass({ states: heat });
    hass.callWS = vi.fn(async (m: { endpoint?: string }) => {
      if (m.endpoint === '/addons')
        return { addons: [{ slug: 'x_leapmotor_mate', state: 'started' }] };
      if (m.endpoint?.endsWith('/info')) return { ingress_url: '/ing/', state: 'started' };
      return { session: 's' };
    }) as unknown as typeof hass.callWS;
    const post = vi.fn().mockResolvedValue({ ok: true, text: async () => '<span>✓ lvl 2</span>' });
    vi.stubGlobal('fetch', post);
    const el = await mount('lmc-heating', hass);
    await vi.waitFor(() => expect(slider(el, 'driver').max).toBe('3'));
    slide(el, 'driver', 2);
    await vi.waitFor(() => expect(post).toHaveBeenCalled());
    const [url, init] = post.mock.calls[0] as [string, { method: string; body: URLSearchParams }];
    expect(url).toBe('/ing/api/seat/heat/driver');
    expect(init.method).toBe('POST');
    expect(init.body.get('level')).toBe('2');
    expect(hass.callService).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
    resetMateImage();
  });
});
