import { afterEach, describe, expect, it, vi } from 'vitest';
import '../../src/leapmotor-mate-card';
import type { HomeAssistant, LmcConfig } from '../../src/types';
import { resolveVehicle } from '../../src/core/resolve';
import { fakeHass } from '../fixtures/hass';
import { HOME_TO_WORK, at as tripAt } from '../fixtures/history/trips';
import { ONE_HOUR, at as chargeAt } from '../fixtures/history/charges';

const P = 'leapmotor_mate_123456';
const base: LmcConfig = { type: 'custom:leapmotor-mate-card' };
const IDS: Record<string, string> = {
  odometer: `sensor.${P}_odometer`,
  speed: `sensor.${P}_speed`,
  gear: `sensor.${P}_gear`,
  battery: `sensor.${P}_battery`,
  location: `device_tracker.${P}_location`,
  charging: `binary_sensor.${P}_charging`,
  charge_power: `sensor.${P}_charge_power`,
};

type Block = HTMLElement & { updateComplete: Promise<boolean>; hass: HomeAssistant };

/** history_during_period compact response for the owner's entity ids. */
function wsResponse(rows: [number, string, string][], at: (min: number) => number) {
  const out: Record<string, { s: string; lu: number }[]> = {};
  for (const [min, key, s] of [...rows].sort((a, b) => a[0] - b[0]))
    (out[IDS[key]] ??= []).push({ s, lu: at(min) / 1000 });
  return out;
}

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

const text = (el: Block) => el.shadowRoot!.textContent!.replace(/\s+/g, ' ');

/** Each fetch sends exactly one history request. */
const fetches = (hass: HomeAssistant) => vi.mocked(hass.callWS).mock.calls.length;

afterEach(() => {
  document.body.innerHTML = '';
});

describe('lmc-trips', () => {
  it('shows one synthetic trip of 12.4 km with the estimate mark', async () => {
    const hass = fakeHass();
    hass.callWS = vi.fn().mockResolvedValue(wsResponse(HOME_TO_WORK, tripAt));
    const el = await mount('lmc-trips', hass, { vehicle_model: 'b10-67' });
    await vi.waitFor(() => expect(text(el)).toContain('12.4 km'));
    expect(el.shadowRoot!.querySelectorAll('.row')).toHaveLength(1);
    expect(text(el)).toContain('Home → Away');
    const mark = el.shadowRoot!.querySelector('.estimate')!;
    expect(mark.textContent).toContain('≈');
    expect(mark.getAttribute('title')).toBe('Estimated from battery capacity (67.1 kWh)');
    const asked = vi.mocked(hass.callWS).mock.calls.flatMap(([m]) => m.entity_ids as string[]);
    expect(asked).toEqual(
      expect.arrayContaining([IDS.odometer, IDS.speed, IDS.gear, IDS.battery, IDS.location]),
    );
  });

  it('without a known capacity the mark says it is from HA history', async () => {
    const hass = fakeHass();
    hass.callWS = vi.fn().mockResolvedValue(wsResponse(HOME_TO_WORK, tripAt));
    const el = await mount('lmc-trips', hass);
    await vi.waitFor(() => expect(el.shadowRoot!.querySelector('.estimate')).not.toBeNull());
    expect(el.shadowRoot!.querySelector('.estimate')!.getAttribute('title')).toBe(
      'Calculated from Home Assistant history',
    );
    expect(text(el)).toContain('%/100km');
  });

  it('formats date and time in the HA server time zone', async () => {
    const hass = fakeHass();
    hass.locale = { language: 'en-GB', time_zone: 'server' };
    hass.config = { time_zone: 'Asia/Tokyo' };
    hass.callWS = vi.fn().mockResolvedValue(wsResponse(HOME_TO_WORK, tripAt));
    const el = await mount('lmc-trips', hass);
    // Trip starts 07:10 UTC = 16:10 in Tokyo.
    await vi.waitFor(() => expect(text(el)).toContain('01/12/2026, 16:10'));
  });

  it('an empty result shows the empty text and no error', async () => {
    const hass = fakeHass();
    hass.callWS = vi.fn().mockResolvedValue({});
    const el = await mount('lmc-trips', hass);
    await vi.waitFor(() => expect(text(el)).toContain('No trips in this period'));
    expect(el.shadowRoot!.querySelector('.error')).toBeNull();
  });

  it('a fetch error shows an error line', async () => {
    const hass = fakeHass();
    hass.callWS = vi.fn().mockRejectedValue({ code: 'x', message: 'boom' });
    const el = await mount('lmc-trips', hass);
    await vi.waitFor(() => expect(el.shadowRoot!.querySelector('.error')).not.toBeNull());
  });

  it('refetches only on a state change within 5 minutes', async () => {
    const hass = fakeHass();
    hass.callWS = vi.fn().mockResolvedValue({});
    const el = await mount('lmc-trips', hass);
    await vi.waitFor(() => expect(text(el)).toContain('No trips'));
    expect(fetches(hass)).toBe(1);

    el.hass = { ...hass };
    await el.updateComplete;
    await new Promise((r) => setTimeout(r, 0));
    expect(fetches(hass)).toBe(1);

    const charging = fakeHass({ states: { [IDS.charging]: 'on' } });
    charging.callWS = hass.callWS;
    el.hass = charging;
    await el.updateComplete;
    await vi.waitFor(() => expect(fetches(hass)).toBe(2));
  });

  it('never fetches twice concurrently', async () => {
    const hass = fakeHass();
    hass.callWS = vi.fn().mockReturnValue(new Promise(() => {}));
    const el = await mount('lmc-trips', hass);
    const charging = fakeHass({ states: { [IDS.charging]: 'on' } });
    charging.callWS = hass.callWS;
    el.hass = charging;
    await el.updateComplete;
    expect(fetches(hass)).toBe(1);
  });

  async function reconnect(el: Block, hass: HomeAssistant) {
    el.remove();
    document.body.appendChild(el);
    // HA pushes a new hass object soon after reconnecting; that triggers the update.
    el.hass = { ...hass };
    await el.updateComplete;
    await new Promise((r) => setTimeout(r, 0));
  }

  it('keeps its result across a reconnect within 5 minutes', async () => {
    const hass = fakeHass();
    hass.callWS = vi.fn().mockResolvedValue({});
    const el = await mount('lmc-trips', hass);
    await vi.waitFor(() => expect(text(el)).toContain('No trips'));
    await reconnect(el, hass);
    expect(fetches(hass)).toBe(1);
    expect(text(el)).toContain('No trips');
  });

  it('refetches after reconnect when the fetch was in flight at disconnect', async () => {
    const hass = fakeHass();
    let answer!: (v: unknown) => void;
    hass.callWS = vi
      .fn()
      .mockReturnValueOnce(new Promise((r) => (answer = r)))
      .mockResolvedValue({});
    const el = await mount('lmc-trips', hass);
    // The Mate lookup is asked first, so the history request follows a few ticks later.
    await vi.waitFor(() => expect(fetches(hass)).toBe(1));
    await reconnect(el, hass);
    await vi.waitFor(() => expect(fetches(hass)).toBe(2));
    answer(wsResponse(HOME_TO_WORK, tripAt)); // late result of the dropped fetch is ignored
    await vi.waitFor(() => expect(text(el)).toContain('No trips'));
    expect(text(el)).not.toContain('12.4 km');
  });
});

describe('lmc-charges', () => {
  it('shows one session with kWh added and battery range', async () => {
    const hass = fakeHass();
    hass.callWS = vi.fn().mockResolvedValue(wsResponse(ONE_HOUR, chargeAt));
    const el = await mount('lmc-charges', hass);
    await vi.waitFor(() => expect(text(el)).toContain('11.0 kWh'));
    expect(text(el)).toContain('50 → 70 %');
    expect(text(el)).toContain('Home');
    expect(el.shadowRoot!.querySelector('.estimate')).not.toBeNull();
  });

  it('an empty result shows the empty text', async () => {
    const hass = fakeHass();
    hass.callWS = vi.fn().mockResolvedValue({});
    const el = await mount('lmc-charges', hass);
    await vi.waitFor(() => expect(text(el)).toContain('No charges recorded yet'));
    document.body.innerHTML = '';
    hass.locale = { language: 'nl' };
    const nl = await mount('lmc-charges', hass);
    await vi.waitFor(() => expect(text(nl)).toContain('Nog geen laadbeurten vastgelegd'));
  });

  it('the All link opens more-info of the charging entity', async () => {
    const hass = fakeHass();
    hass.callWS = vi.fn().mockResolvedValue({});
    const el = await mount('lmc-charges', hass);
    const spy = vi.fn();
    el.addEventListener('hass-more-info', (e) => spy((e as CustomEvent).detail));
    el.shadowRoot!.querySelector<HTMLButtonElement>('button.all')!.click();
    expect(spy).toHaveBeenCalledWith({ entityId: IDS.charging });
    expect(el.shadowRoot!.querySelector('button.all')!.textContent).not.toContain('→');
  });

  it('while charging, live power, time to full and limit lead the panel', async () => {
    const P = 'leapmotor_mate_123456';
    const hass = fakeHass({
      states: {
        [IDS.charging]: 'on',
        [`sensor.${P}_charge_power`]: '7.2',
        [`sensor.${P}_charge_time_remaining`]: '95',
        [`number.${P}_charge_limit`]: '90',
        [`sensor.${P}_data_link`]: 'fresh',
        [`sensor.${P}_data_age`]: '10',
      },
    });
    hass.callWS = vi.fn().mockResolvedValue({});
    const live = (el: Block) => el.shadowRoot!.querySelector('.live');
    const el = await mount('lmc-charges', hass);
    expect(live(el)!.querySelector('.line')!.textContent!.trim()).toBe(
      'Charging at 7.2 kW, full in 1 hr 35 min',
    );
    expect(el.shadowRoot!.querySelector<HTMLElement>('lmc-charge-limit')).not.toBeNull();
    document.body.innerHTML = '';
    hass.locale = { language: 'nl' };
    expect(
      live(await mount('lmc-charges', hass))!
        .querySelector('.line')!
        .textContent!.trim(),
    ).toBe('Laden met 7,2 kW, vol over 1 uur 35 min');
    document.body.innerHTML = '';
    // Stale data may no longer be charging.
    hass.states[`sensor.${P}_data_link`].state = 'no_new_data';
    expect(live(await mount('lmc-charges', hass))).toBeNull();
  });

  it('V2L line with power and energy while active; inactive and hidden states', async () => {
    const P = 'leapmotor_mate_123456';
    const hass = fakeHass({
      states: {
        [`binary_sensor.${P}_v2l_active`]: 'on',
        [`sensor.${P}_v2l_power`]: '1650',
        [`sensor.${P}_v2l_session_energy`]: '340',
      },
    });
    hass.callWS = vi.fn().mockResolvedValue({});
    const el = await mount('lmc-v2l', hass);
    const v2l = el.shadowRoot!.querySelector('.v2l')!;
    expect(v2l.textContent).toContain('V2L');
    expect(v2l.textContent).toContain('1,650 W');
    expect(v2l.textContent).toContain('340 Wh');
    document.body.innerHTML = '';
    hass.states[`binary_sensor.${P}_v2l_active`].state = 'off';
    const off = (await mount('lmc-v2l', hass)).shadowRoot!.querySelector('.v2l')!;
    expect(off.textContent).toContain('Inactive');
    expect(off.textContent).not.toContain('W');
    document.body.innerHTML = '';
    const none = fakeHass({
      states: {
        [`binary_sensor.${P}_v2l_active`]: null,
        [`sensor.${P}_v2l_power`]: null,
        [`sensor.${P}_v2l_session_energy`]: null,
      },
    });
    none.callWS = vi.fn().mockResolvedValue({});
    expect((await mount('lmc-v2l', none)).shadowRoot!.querySelector('.v2l')).toBeNull();
  });
});

describe('recap', () => {
  it('a tap on a trip opens and closes its details', async () => {
    const hass = fakeHass();
    hass.callWS = vi.fn().mockResolvedValue(wsResponse(HOME_TO_WORK, tripAt));
    const el = await mount('lmc-trips', hass);
    await vi.waitFor(() => expect(el.shadowRoot!.querySelector('.toggle')).not.toBeNull());
    const toggle = () => el.shadowRoot!.querySelector<HTMLButtonElement>('.toggle')!;
    toggle().click();
    await el.updateComplete;
    expect(toggle().getAttribute('aria-expanded')).toBe('true');
    expect(el.shadowRoot!.querySelector('.recap')!.textContent).toContain('Average speed');
    toggle().click();
    await el.updateComplete;
    expect(el.shadowRoot!.querySelector('.recap')).toBeNull();
  });
});
