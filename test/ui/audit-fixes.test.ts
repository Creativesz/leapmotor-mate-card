import { afterEach, describe, expect, it, vi } from 'vitest';
import '../../src/leapmotor-mate-card';
import type { HomeAssistant, LmcConfig } from '../../src/types';
import { resolveVehicle } from '../../src/core/resolve';
import { lock, resetLock } from '../../src/core/lock';
import type { ConfirmDetail } from '../../src/ui/confirm-dialog';
import { fakeHass } from '../fixtures/hass';

const P = 'leapmotor_mate_123456';
const base: LmcConfig = { type: 'custom:leapmotor-mate-card' };

type El = HTMLElement & { updateComplete: Promise<boolean> } & Record<string, unknown>;

async function mount(tag: string, hass: HomeAssistant, config: Partial<LmcConfig> = {}) {
  const res = resolveVehicle(hass, base);
  if (!res.ok) throw new Error('no vehicle');
  const el = document.createElement(tag) as El;
  el.hass = hass;
  el.ents = res.entities;
  el.config = { ...base, ...config };
  document.body.appendChild(el);
  await el.updateComplete;
  return el;
}

/** The same hass with one state replaced, as Home Assistant hands it over after a change. */
function changed(hass: HomeAssistant, id: string, state: string): HomeAssistant {
  return { ...hass, states: { ...hass.states, [id]: { ...hass.states[id], state } } };
}

const $ = <T extends Element = HTMLElement>(el: El, sel: string) =>
  el.shadowRoot!.querySelector<T & Element>(sel) as unknown as T;
const text = (el: El) => el.shadowRoot!.textContent!.replace(/\s+/g, ' ');

afterEach(() => {
  vi.useRealTimers();
  resetLock();
  document.body.innerHTML = '';
});

describe('one lockout for every command', () => {
  it('holds the lock on the drawn car back', async () => {
    const hass = fakeHass({ states: { [`lock.${P}_door_lock`]: 'unlocked' } });
    const el = await mount('lmc-car', hass);
    lock();
    await el.updateComplete;
    $<HTMLButtonElement>(el, 'button.lock').click();
    expect(hass.callService).not.toHaveBeenCalled();
  });

  it('does not resend heating over a later command', async () => {
    vi.useFakeTimers();
    const hass = fakeHass();
    const el = await mount('lmc-heating', hass);
    const input = $<HTMLInputElement>(el, '.row.driver input');
    input.value = '1';
    input.dispatchEvent(new Event('change'));
    await vi.advanceTimersByTimeAsync(35_000);
    lock(); // something else is sent
    await vi.advanceTimersByTimeAsync(11_000);
    expect(hass.callService).toHaveBeenCalledTimes(1);
  });
});

describe('charge limit', () => {
  it('says so when the car never confirms', async () => {
    vi.useFakeTimers();
    const hass = fakeHass();
    const el = await mount('lmc-charge-limit', hass);
    el.addEventListener('lmc-confirm', (e) =>
      (e as CustomEvent<ConfirmDetail>).detail.resolve(true),
    );
    const input = $<HTMLInputElement>(el, 'input');
    input.value = '80';
    input.dispatchEvent(new Event('change'));
    await vi.advanceTimersByTimeAsync(91_000);
    await el.updateComplete;
    expect(text(el)).toContain('did not confirm');
    expect(text(el)).not.toContain('Sent');
  });
});

describe('history', () => {
  it('loads again when history_days changes', async () => {
    const hass = fakeHass();
    hass.callWS = vi.fn().mockResolvedValue({}) as HomeAssistant['callWS'];
    const el = await mount('lmc-trips', hass);
    expect(hass.callWS).toHaveBeenCalledTimes(1);
    await new Promise((r) => setTimeout(r, 0));
    el.config = { ...base, history_days: 3 };
    await el.updateComplete;
    expect(hass.callWS).toHaveBeenCalledTimes(2);
  });
});

describe('mini card', () => {
  it('warns when the data is old', async () => {
    const hass = fakeHass({ states: { [`sensor.${P}_data_link`]: 'unavailable' } });
    const el = document.createElement('leapmotor-mate-mini-card') as El & {
      setConfig: (c: object) => void;
    };
    el.setConfig({ type: 'custom:leapmotor-mate-mini-card' });
    el.hass = hass;
    document.body.appendChild(el);
    await el.updateComplete;
    expect(text(el)).toContain('outdated');
  });
});

describe('card redraws', () => {
  it('only when something it shows changes', async () => {
    const hass = fakeHass();
    const el = document.createElement('leapmotor-mate-card') as El & {
      setConfig: (c: LmcConfig) => void;
    };
    el.setConfig(base);
    el.hass = hass;
    document.body.appendChild(el);
    await el.updateComplete;
    const header = () => $<El>(el, 'lmc-header');
    const first = header().hass;

    el.hass = changed(hass, 'update.leapmotor_mate_update', 'on');
    await el.updateComplete;
    expect(header().hass).toBe(first);

    el.hass = changed(hass, `sensor.${P}_battery`, '42');
    await el.updateComplete;
    expect(header().hass).not.toBe(first);
  });
});

describe('charge window', () => {
  const id = `text.${P}_charge_schedule_json`;
  // As Mate echoes it after a write.
  const plan = '{"start":"23:00","stop":"07:00","soc":90,"active":true,"days":"1,1,1,1,1,1,1"}';

  it('shows the plan Mate reports', async () => {
    const el = await mount('lmc-charge-window', fakeHass({ states: { [id]: plan } }));
    expect(text(el)).toContain('23:00 – 07:00');
  });

  it('writes start, end and on/off, and leaves the rest to Mate', async () => {
    const hass = fakeHass({ states: { [id]: plan } });
    const el = await mount('lmc-charge-window', hass);
    const start = $<HTMLInputElement>(el, 'input.start');
    start.value = '22:30';
    start.dispatchEvent(new Event('input'));
    await el.updateComplete;
    $<HTMLButtonElement>(el, 'button.save').click();
    expect(hass.callService).toHaveBeenCalledWith(
      'text',
      'set_value',
      { value: '{"start":"22:30","stop":"07:00","active":true}' },
      { entity_id: id },
    );
  });
});

describe('climate', () => {
  it('sets the temperature once, on release', async () => {
    const hass = fakeHass();
    const el = await mount('lmc-climate', hass);
    const input = $<HTMLInputElement>(el, 'input');
    input.value = '22';
    input.dispatchEvent(new Event('input'));
    expect(hass.callService).not.toHaveBeenCalled();
    input.dispatchEvent(new Event('change'));
    expect(hass.callService).toHaveBeenCalledWith(
      'number',
      'set_value',
      { value: 22 },
      { entity_id: `number.${P}_ac_target_temperature` },
    );
  });

  it.each([
    ['off', 'a_c_auto'],
    ['on', 'a_c_off'],
  ])('with the climate %s the button presses %s', async (state, button) => {
    const hass = fakeHass({ states: { [`binary_sensor.${P}_climate`]: state } });
    const el = await mount('lmc-climate', hass);
    $<HTMLButtonElement>(el, 'button.power').click();
    expect(hass.callService).toHaveBeenCalledWith('button', 'press', undefined, {
      entity_id: `button.${P}_${button}`,
    });
  });
});

describe('card editor', () => {
  it('shows what is not applied yet, in the card language, without writing', async () => {
    vi.useFakeTimers();
    const hass = { ...fakeHass(), user: { is_admin: true } } as HomeAssistant;
    hass.callApi = vi.fn().mockRejectedValue({}) as HomeAssistant['callApi'];
    const el = document.createElement('leapmotor-mate-card-editor') as El & {
      setConfig: (c: LmcConfig) => void;
    };
    el.setConfig({
      ...base,
      language: 'nl',
      presets: [
        {
          id: 'a',
          name: 'A',
          schedule: { time: '07:30' },
          steps: [{ type: 'ac_mode', mode: 'auto' }],
        },
      ],
    });
    el.hass = hass;
    document.body.appendChild(el);
    await vi.advanceTimersByTimeAsync(900);
    await el.updateComplete;
    expect(text(el)).toContain('Nog niet toegepast');
    expect(hass.callApi).not.toHaveBeenCalledWith('POST', expect.anything(), expect.anything());
  });
});
