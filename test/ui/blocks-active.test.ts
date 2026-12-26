import { afterEach, describe, expect, it } from 'vitest';
import '../../src/leapmotor-mate-card';
import { activeItems } from '../../src/core/active';
import { resolveVehicle } from '../../src/core/resolve';
import { resetLock } from '../../src/core/lock';
import type { HomeAssistant, LmcConfig } from '../../src/types';
import type { ConfirmDetail } from '../../src/ui/confirm-dialog';
import { fakeHass } from '../fixtures/hass';

const P = 'leapmotor_mate_123456';
const base: LmcConfig = { type: 'custom:leapmotor-mate-card' };
type Block = HTMLElement & { updateComplete: Promise<boolean> };

async function mount(tag: string, hass: HomeAssistant) {
  const res = resolveVehicle(hass, base);
  if (!res.ok) throw new Error('no vehicle');
  const el = document.createElement(tag) as Block & Record<string, unknown>;
  el.hass = hass;
  el.ents = res.entities;
  el.config = base;
  document.body.appendChild(el);
  await el.updateComplete;
  return el;
}
const ents = (hass: HomeAssistant) => {
  const r = resolveVehicle(hass, base);
  if (!r.ok) throw new Error('no vehicle');
  return r.entities;
};

afterEach(() => {
  resetLock();
  document.body.innerHTML = '';
});

describe('activeItems', () => {
  it('lists nothing for a parked, switched-off car', () => {
    const hass = fakeHass();
    expect(activeItems(hass, ents(hass))).toEqual([]);
  });

  it('lists what is on, with the button that switches it off', () => {
    const hass = fakeHass({
      states: {
        [`binary_sensor.${P}_climate`]: 'on',
        [`sensor.${P}_seat_heating_driver`]: '2',
        [`sensor.${P}_seat_ventilation_passenger`]: '1',
        [`sensor.${P}_steering_wheel_heat`]: '1',
        [`sensor.${P}_mirror_heating_right`]: '1',
      },
    });
    const items = activeItems(hass, ents(hass));
    expect(items.map((i) => [i.id, i.value, i.off])).toEqual([
      ['climate', '19', 'a_c_off'],
      ['fan', '2', undefined],
      ['heat_driver', '2', 'driver_seat_heat_off'],
      ['vent_passenger', '1', undefined],
      ['steering', undefined, 'steering_heat_off'],
      ['mirror', undefined, 'mirror_heat_off'],
    ]);
  });

  it('ignores unknown and unavailable values', () => {
    const hass = fakeHass({
      states: {
        [`sensor.${P}_seat_heating_driver`]: 'unavailable',
        [`sensor.${P}_steering_wheel_heat`]: 'unknown',
      },
    });
    expect(activeItems(hass, ents(hass))).toEqual([]);
  });
});

describe('lmc-active', () => {
  it('says nothing is active when it is not', async () => {
    const el = await mount('lmc-active', fakeHass());
    expect(el.shadowRoot!.textContent).toContain('Nothing active');
  });

  it('a tap on a heating chip presses its off button, once', async () => {
    const hass = fakeHass({ states: { [`sensor.${P}_seat_heating_driver`]: '3' } });
    const el = await mount('lmc-active', hass);
    const chip = el.shadowRoot!.querySelector<HTMLButtonElement>('button.chip')!;
    expect(chip.textContent).toContain('Driver seat heating 3');
    chip.click();
    chip.click();
    await el.updateComplete;
    expect(hass.callService).toHaveBeenCalledTimes(1);
    expect(hass.callService).toHaveBeenCalledWith('button', 'press', undefined, {
      entity_id: `button.${P}_driver_seat_heat_off`,
    });
    expect(chip.classList.contains('waiting')).toBe(true);
  });
});

describe('lmc-charge-limit', () => {
  const slider = (el: Block) =>
    el.shadowRoot!.querySelector<HTMLInputElement>('input[type=range]')!;

  const release = (el: Block, value: string) => {
    slider(el).value = value;
    slider(el).dispatchEvent(new Event('input'));
    slider(el).dispatchEvent(new Event('change'));
  };
  /** Answers every question with `ok` and keeps the texts. */
  const answer = (el: Block, ok: boolean) => {
    const asked: string[] = [];
    el.addEventListener('lmc-confirm', (e) => {
      const { text, resolve } = (e as CustomEvent<ConfirmDetail>).detail;
      asked.push(text);
      resolve(ok);
    });
    return asked;
  };
  const settle = async (el: Block) => {
    await new Promise((r) => setTimeout(r, 0));
    await el.updateComplete;
  };

  it('asks before it sends a new limit, and keeps showing it until the car confirms', async () => {
    const hass = fakeHass();
    const el = await mount('lmc-charge-limit', hass);
    expect(slider(el).value).toBe('100');
    const asked = answer(el, true);
    release(el, '80');
    expect(hass.callService).not.toHaveBeenCalled();
    await settle(el);
    expect(asked).toEqual(['Change the charge limit from 100 % to 80 %?']);
    expect(hass.callService).toHaveBeenCalledTimes(1);
    expect(hass.callService).toHaveBeenCalledWith(
      'number',
      'set_value',
      { value: 80 },
      { entity_id: `number.${P}_charge_limit` },
    );
    expect(slider(el).value).toBe('80');
  });

  it('sends nothing and goes back when cancelled', async () => {
    const hass = fakeHass();
    const el = await mount('lmc-charge-limit', hass);
    answer(el, false);
    release(el, '80');
    await settle(el);
    expect(hass.callService).not.toHaveBeenCalled();
    expect(slider(el).value).toBe('100');
    expect(slider(el).disabled).toBe(false);
    expect(el.shadowRoot!.querySelector('.note')!.textContent!.trim()).toBe('');
  });

  it('goes back to a limit the car has not confirmed yet when a next one is cancelled', async () => {
    const hass = fakeHass();
    const el = await mount('lmc-charge-limit', hass);
    let ok = true;
    el.addEventListener('lmc-confirm', (e) => (e as CustomEvent<ConfirmDetail>).detail.resolve(ok));
    release(el, '80');
    await settle(el);
    resetLock();
    ok = false;
    release(el, '60');
    await settle(el);
    expect(hass.callService).toHaveBeenCalledTimes(1);
    expect(slider(el).value).toBe('80');
  });

  it('does not ask when the slider is put back where it was', async () => {
    const hass = fakeHass();
    const el = await mount('lmc-charge-limit', hass);
    const asked = answer(el, true);
    slider(el).value = '80';
    slider(el).dispatchEvent(new Event('input'));
    release(el, '100');
    await settle(el);
    expect(asked).toEqual([]);
    expect(hass.callService).not.toHaveBeenCalled();
  });

  it('renders nothing without a charge limit entity', async () => {
    const el = await mount(
      'lmc-charge-limit',
      fakeHass({ states: { [`number.${P}_charge_limit`]: null } }),
    );
    expect(el.shadowRoot!.querySelector('input')).toBeNull();
  });
});
