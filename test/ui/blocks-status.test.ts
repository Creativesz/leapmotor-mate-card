import { afterEach, describe, expect, it, vi } from 'vitest';
import '../../src/leapmotor-mate-card';
import type { ConfirmDetail } from '../../src/ui/confirm-dialog';
import type { HomeAssistant, LmcConfig } from '../../src/types';
import { resolveVehicle } from '../../src/core/resolve';
import { fakeHass } from '../fixtures/hass';
import { rangeAtFull } from '../../src/ui/blocks/header';

const P = 'leapmotor_mate_123456';
const base: LmcConfig = { type: 'custom:leapmotor-mate-card' };

type Block = HTMLElement & { updateComplete: Promise<boolean>; hass: HomeAssistant };

async function mount(
  tag: string,
  hass: HomeAssistant = fakeHass(),
  config: Partial<LmcConfig> = {},
) {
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

afterEach(() => {
  document.body.innerHTML = '';
});

describe('lmc-header', () => {
  it('rounds the battery figure to 88% for 87.6', async () => {
    const el = await mount('lmc-header');
    expect(el.shadowRoot!.querySelector('.battery')!.textContent).toContain('88%');
  });

  it('battery figure aria-label announces the percentage', async () => {
    const el = await mount('lmc-header');
    expect(el.shadowRoot!.querySelector('.battery')!.getAttribute('aria-label')).toBe(
      'Battery: 88%',
    );
    const hass = fakeHass({ states: { [`sensor.${P}_battery`]: 'unavailable' } });
    document.body.innerHTML = '';
    const off = await mount('lmc-header', hass);
    expect(off.shadowRoot!.querySelector('.battery')!.getAttribute('aria-label')).toBe(
      'Battery: –',
    );
  });

  it('unavailable battery shows –, never NaN', async () => {
    const hass = fakeHass({ states: { [`sensor.${P}_battery`]: 'unavailable' } });
    const el = await mount('lmc-header', hass);
    expect(el.shadowRoot!.querySelector('.battery')!.textContent).toContain('–');
    expect(text(el)).not.toMatch(/NaN|undefined|null/);
  });

  it('range at 100 % is range / battery × 100, rounded', async () => {
    expect(rangeAtFull(332, 87.6)).toBe(379);
    expect(rangeAtFull(100, 50)).toBe(200);
    expect(rangeAtFull(332, null)).toBeNull();
    expect(rangeAtFull(null, 80)).toBeNull();
    expect(rangeAtFull(10, 4.9)).toBeNull();
    const el = await mount('lmc-header');
    expect(el.shadowRoot!.querySelector('.full')!.textContent!.replace(/\s+/g, ' ')).toContain(
      'Estimated at 100%: 379 km',
    );
  });

  it('hides the 100 % estimate below 5 % or without a battery value', async () => {
    for (const battery of ['4', 'unavailable']) {
      document.body.innerHTML = '';
      const hass = fakeHass({ states: { [`sensor.${P}_battery`]: battery } });
      expect((await mount('lmc-header', hass)).shadowRoot!.querySelector('.full')).toBeNull();
    }
  });

  it('state, speed and gear tiles', async () => {
    const el = await mount('lmc-header');
    expect(el.shadowRoot!.querySelector('.tile .status')!.textContent).toBe('Parked');
    expect(el.shadowRoot!.querySelector('.tile.speed')!.textContent).toContain('0km/h');
    expect(el.shadowRoot!.querySelector('.tile.gear')!.textContent).toContain('P');
    document.body.innerHTML = '';
    const hass = fakeHass({ states: { [`sensor.${P}_speed`]: null } });
    expect((await mount('lmc-header', hass)).shadowRoot!.querySelector('.tile.speed')).toBeNull();
  });

  it('gauge warns below 20 %, alerts below 10 % and marks a charge limit', async () => {
    const gauge = async (battery: string, limit = '100') => {
      document.body.innerHTML = '';
      const hass = fakeHass({
        states: { [`sensor.${P}_battery`]: battery, [`number.${P}_charge_limit`]: limit },
      });
      return (await mount('lmc-header', hass)).shadowRoot!.querySelector('.gauge')!;
    };
    expect((await gauge('15')).className).toContain('low');
    expect((await gauge('8')).className).toContain('alert');
    expect((await gauge('50')).className).not.toMatch(/low|alert/);
    expect((await gauge('50')).querySelector('.limit')).toBeNull();
    const limited = await gauge('50', '80');
    expect((limited.querySelector('.limit') as HTMLElement).style.left).toBe('80%');
    expect((limited.querySelector('.fill') as HTMLElement).style.width).toBe('50%');
  });

  it('charging: gauge in the charging colour', async () => {
    const hass = fakeHass({ states: { [`binary_sensor.${P}_charging`]: 'on' } });
    expect(
      (await mount('lmc-header', hass)).shadowRoot!.querySelector('.gauge.charging'),
    ).not.toBeNull();
  });

  it('charging wins: Charging / Laden', async () => {
    const hass = fakeHass({
      states: { [`binary_sensor.${P}_charging`]: 'on', [`sensor.${P}_gear`]: 'D' },
    });
    expect(text(await mount('lmc-header', hass))).toContain('Charging');
    document.body.innerHTML = '';
    hass.locale = { language: 'nl' };
    expect(text(await mount('lmc-header', hass))).toContain('Laden');
  });

  it('gear D gives Driving, default is Parked', async () => {
    const hass = fakeHass({ states: { [`sensor.${P}_gear`]: 'D' } });
    expect(text(await mount('lmc-header', hass))).toContain('Driving');
    document.body.innerHTML = '';
    expect(text(await mount('lmc-header'))).toContain('Parked');
  });
});

describe('lmc-status (list)', () => {
  const q = (el: Block, sel: string) => el.shadowRoot!.querySelector(sel);
  const ago = (s: number) => new Date(Date.now() - s * 1000).toISOString();

  it('unavailable data shows the stale warning on the last-seen row', async () => {
    const hass = fakeHass({
      states: { [`sensor.${P}_battery`]: 'unavailable', [`sensor.${P}_data_link`]: 'unavailable' },
    });
    const el = await mount('lmc-status', hass);
    expect(q(el, '.row.seen.stale')).not.toBeNull();
    expect(text(el)).not.toMatch(/NaN|undefined|null/);
  });

  it('parked for hours without new data: no warning', async () => {
    const hass = fakeHass({ states: { [`sensor.${P}_data_age`]: '40000' } });
    const el = await mount('lmc-status', hass);
    expect(q(el, '.stale')).toBeNull();
  });

  it('no stale warning with fresh data', async () => {
    const hass = fakeHass({
      states: { [`sensor.${P}_data_link`]: 'fresh', [`sensor.${P}_data_age`]: '10' },
    });
    const el = await mount('lmc-status', hass);
    expect(q(el, '.stale')).toBeNull();
    expect(q(el, '.row.link')!.textContent).toContain('Good');
  });

  it("shows the age of the car's data, not of Mate's last poll", async () => {
    const hass = fakeHass({
      states: {
        [`sensor.${P}_data_timestamp`]: ago(90 * 60),
        [`sensor.${P}_last_seen`]: ago(26),
      },
    });
    const el = await mount('lmc-status', hass);
    expect(q(el, '.row.seen')!.textContent).toContain('1 hour ago');
    expect(text(el)).not.toMatch(/second/);
    document.body.innerHTML = '';
    hass.locale = { language: 'nl' };
    const nl = await mount('lmc-status', hass);
    expect(q(nl, '.row.seen')!.textContent).toContain('Laatst gezien');
    expect(q(nl, '.row.seen')!.textContent).toContain('1 uur geleden');
  });

  it('falls back to last_seen without a usable data_timestamp', async () => {
    for (const ts of [null, 'unknown', 'not a date']) {
      const hass = fakeHass({
        states: { [`sensor.${P}_data_timestamp`]: ts, [`sensor.${P}_last_seen`]: ago(5 * 60) },
      });
      const el = await mount('lmc-status', hass);
      expect(q(el, '.row.seen')!.textContent).toContain('5 minutes ago');
      document.body.innerHTML = '';
    }
  });

  it('stale data: one warning row with the stale explanation, no second timestamp', async () => {
    // Driving: no new data for 3 hours is worth a warning.
    const hass = fakeHass({
      states: { [`sensor.${P}_data_timestamp`]: ago(3 * 3600), [`sensor.${P}_state`]: 'driving' },
    });
    const el = await mount('lmc-status', hass);
    const stale = q(el, '.stale')!;
    expect(stale.textContent).toContain('3 hours ago');
    expect(stale.getAttribute('title')).toBe('Data may be outdated');
    expect(stale.getAttribute('aria-label')).toContain('Data may be outdated');
    expect(text(el).match(/ago/g)).toHaveLength(1);
  });

  it('owner rows: odometer, temperature pairs, security, ready', async () => {
    const el = await mount('lmc-status');
    expect(q(el, '.row.odometer')!.textContent).toContain('238 km');
    expect(q(el, '.row.inside.half')!.textContent).toContain('14.5 °C');
    expect(q(el, '.row.outside.half')!.textContent).toContain('7.3 °C');
    expect(q(el, '.row.ac.half')!.textContent).toContain('19 °C');
    expect(q(el, '.row.battery-temp.half')!.textContent).toContain('12 °C');
    expect(q(el, '.row.security')!.textContent).toContain('Locked');
    expect(q(el, '.row.security')!.classList.contains('ok')).toBe(true);
    expect(q(el, '.row.ready')!.textContent).toContain('Not ready');
  });

  it('unlocked shows warning on the security row', async () => {
    const hass = fakeHass({ states: { [`lock.${P}_door_lock`]: 'unlocked' } });
    const row = q(await mount('lmc-status', hass), '.row.security')!;
    expect(row.textContent).toContain('Unlocked');
    expect(row.classList.contains('warning')).toBe(true);
  });

  it('does not render a row whose entity is missing', async () => {
    const hass = fakeHass({
      states: {
        [`sensor.${P}_odometer`]: null,
        [`sensor.${P}_battery_temp`]: null,
        [`binary_sensor.${P}_ready`]: null,
        [`sensor.${P}_data_link`]: null,
      },
    });
    const el = await mount('lmc-status', hass);
    expect(q(el, '.row.odometer')).toBeNull();
    expect(q(el, '.row.battery-temp')).toBeNull();
    expect(q(el, '.row.ready')).toBeNull();
    expect(q(el, '.row.link')).toBeNull();
    expect(q(el, '.row.inside')).not.toBeNull();
  });

  it('formats numbers in the user locale', async () => {
    const hass = fakeHass();
    hass.locale = { language: 'nl' };
    const el = await mount('lmc-status', hass);
    expect(q(el, '.row.inside')!.textContent).toContain('14,5 °C');
    (q(el, '.row.tyres') as HTMLButtonElement).click();
    await el.updateComplete;
    expect(q(el, '.tyre.rr')!.getAttribute('aria-label')).toContain('2,47 bar');
    expect(q(el, '.tyre.rr')!.textContent).toContain('2,47');
  });

  it('unavailable values render – and never NaN', async () => {
    const hass = fakeHass({ states: { [`sensor.${P}_inside_temp`]: 'unavailable' } });
    const el = await mount('lmc-status', hass);
    expect(q(el, '.row.inside')!.textContent).toContain('–');
    expect(text(el)).not.toMatch(/NaN|undefined|null/);
  });

  it('tyre pressure: Normal for the owner values, expands to the four tyres', async () => {
    const el = await mount('lmc-status');
    const row = q(el, '.row.tyres') as HTMLButtonElement;
    expect(row.textContent).toContain('Normal');
    expect(row.getAttribute('aria-expanded')).toBe('false');
    expect(q(el, '.tyre-grid')).toBeNull();
    row.click();
    await el.updateComplete;
    expect(row.getAttribute('aria-expanded')).toBe('true');
    expect(el.shadowRoot!.querySelectorAll('.tyre-grid .tyre')).toHaveLength(4);
    expect(q(el, '.tyre.warning')).toBeNull();
    row.click();
    await el.updateComplete;
    expect(q(el, '.tyre-grid')).toBeNull();
  });

  it('tyre pressure: Check and a warning tyre when one is outside tyre_range', async () => {
    const hass = fakeHass({ states: { [`sensor.${P}_tyre_rr`]: '2.1' } });
    const el = await mount('lmc-status', hass, { tyre_range: [2.2, 2.9] });
    const row = q(el, '.row.tyres') as HTMLButtonElement;
    expect(row.textContent).toContain('Check');
    expect(row.classList.contains('warning')).toBe(true);
    row.click();
    await el.updateComplete;
    const tyre = q(el, '.tyre.rr')!;
    expect(tyre.classList.contains('warning')).toBe(true);
    expect(tyre.getAttribute('aria-label')).toBe(
      'Rear right tyre: 2.10 bar, outside the set range',
    );
    expect(q(el, '.tyre.fl')!.classList.contains('warning')).toBe(false);
  });

  it('every control is a button with an aria-label', async () => {
    const el = await mount('lmc-status');
    const buttons = el.shadowRoot!.querySelectorAll('.row');
    expect(buttons.length).toBeGreaterThan(8);
    for (const b of buttons) {
      expect(b.localName).toBe('button');
      expect(b.getAttribute('aria-label')).toBeTruthy();
    }
  });

  it('tapping a row or an expanded tyre fires hass-more-info', async () => {
    const el = await mount('lmc-status');
    const spy = vi.fn();
    el.addEventListener('hass-more-info', (e) => spy((e as CustomEvent).detail));
    (q(el, '.row.inside') as HTMLButtonElement).click();
    expect(spy).toHaveBeenCalledWith({ entityId: `sensor.${P}_inside_temp` });
    (q(el, '.row.tyres') as HTMLButtonElement).click();
    await el.updateComplete;
    expect(spy).toHaveBeenCalledTimes(1);
    (q(el, '.tyre.fr') as HTMLButtonElement).click();
    expect(spy).toHaveBeenCalledWith({ entityId: `sensor.${P}_tyre_fr` });
  });
});

describe('lmc-car', () => {
  const q = (el: Block, sel: string) => el.shadowRoot!.querySelector(sel);

  it('warns when a tyre is outside tyre_range', async () => {
    const hass = fakeHass({ states: { [`sensor.${P}_tyre_rr`]: '2.1' } });
    const el = await mount('lmc-car', hass, { tyre_range: [2.2, 2.9] });
    const tyre = q(el, '.tyre.rr')!;
    expect(tyre.classList.contains('warning')).toBe(true);
    expect(tyre.textContent).toContain('2.10');
    expect(tyre.getAttribute('aria-label')).toBe(
      'Rear right tyre: 2.10 bar, outside the set range',
    );
    expect(q(el, '.tyre.fl')!.classList.contains('warning')).toBe(false);
  });

  it('no tyre warning for the owner values', async () => {
    const el = await mount('lmc-car');
    expect(el.shadowRoot!.querySelectorAll('.tyre')).toHaveLength(4);
    expect(q(el, '.tyre.warning')).toBeNull();
  });

  it('does not render a tyre whose entity is missing, – when unknown', async () => {
    const hass = fakeHass({
      states: { [`sensor.${P}_tyre_fl`]: null, [`sensor.${P}_tyre_fr`]: 'unknown' },
    });
    const el = await mount('lmc-car', hass);
    expect(q(el, '.tyre.fl')).toBeNull();
    expect(q(el, '.tyre.fr')!.textContent).toContain('–');
    expect(text(el)).not.toMatch(/NaN|undefined|null/);
  });

  it('tyre labels use the user locale', async () => {
    const hass = fakeHass();
    hass.locale = { language: 'nl' };
    const el = await mount('lmc-car', hass);
    expect(q(el, '.tyre.rr')!.getAttribute('aria-label')).toContain('2,47 bar');
  });

  it('every control is a button with an aria-label or text', async () => {
    const el = await mount('lmc-car');
    const buttons = el.shadowRoot!.querySelectorAll('.tyre, .lock, .chip');
    expect(buttons.length).toBe(7);
    for (const b of buttons) {
      expect(b.localName).toBe('button');
      expect(b.getAttribute('aria-label') || b.textContent!.trim()).toBeTruthy();
    }
  });

  it('chips: windows closed and doors locked, in the ok colour', async () => {
    const el = await mount('lmc-car');
    expect(q(el, '.chip.windows')!.textContent).toContain('Windows closed');
    expect(q(el, '.chip.doors')!.textContent).toContain('Doors locked');
    expect(q(el, '.chip.warning')).toBeNull();
    expect(q(el, '.chip.trunk')).toBeNull();
    document.body.innerHTML = '';
    const unlocked = await mount(
      'lmc-car',
      fakeHass({ states: { [`lock.${P}_door_lock`]: 'unlocked' } }),
    );
    expect(q(unlocked, '.chip.doors.warning')!.textContent).toContain('Doors unlocked');
  });

  it('an open door lights up on the diagram and is named on its chip', async () => {
    const hass = fakeHass({
      states: {
        [`binary_sensor.${P}_any_door`]: 'on',
        [`binary_sensor.${P}_door_front_left`]: 'on',
      },
    });
    const el = await mount('lmc-car', hass);
    expect(q(el, '.door.fl')!.classList.contains('open')).toBe(true);
    expect(q(el, '.door.fr')!.classList.contains('open')).toBe(false);
    const chip = q(el, '.chip.doors')!;
    expect(chip.textContent).toContain('Front left door open');
    expect(chip.classList.contains('warning')).toBe(true);
    document.body.innerHTML = '';
    const two = fakeHass({
      states: {
        [`binary_sensor.${P}_door_front_left`]: 'on',
        [`binary_sensor.${P}_door_rear_right`]: 'on',
      },
    });
    expect(q(await mount('lmc-car', two), '.chip.doors')!.textContent).toContain('Doors open');
  });

  it('trunk, windows and sunshade light up when open', async () => {
    const hass = fakeHass({
      states: {
        [`binary_sensor.${P}_trunk`]: 'on',
        [`binary_sensor.${P}_window_rear_right`]: 'on',
        [`binary_sensor.${P}_any_window`]: 'on',
        [`sensor.${P}_sunshade_position`]: '40',
      },
    });
    const el = await mount('lmc-car', hass);
    expect(q(el, 'svg .trunk')!.classList.contains('open')).toBe(true);
    expect(q(el, '.window.rr')!.classList.contains('open')).toBe(true);
    expect(q(el, '.window.fl')!.classList.contains('open')).toBe(false);
    expect(q(el, '.roof')!.classList.contains('open')).toBe(true);
    expect(q(el, '.chip.trunk.warning')!.textContent).toContain('Trunk open');
    expect(q(el, '.chip.windows.warning')!.textContent).toContain('Window open');
    expect(q(el, '.chip.sunshade:not(.warning)')!.textContent).toContain('Sunshade open');
  });

  it('chips in Dutch', async () => {
    const hass = fakeHass({ states: { [`binary_sensor.${P}_door_rear_left`]: 'on' } });
    hass.locale = { language: 'nl' };
    const el = await mount('lmc-car', hass);
    expect(q(el, '.chip.windows')!.textContent).toContain('Ramen dicht');
    expect(q(el, '.chip.doors')!.textContent).toContain('Portier linksachter open');
  });

  it('paints the car body in car_color', async () => {
    const el = await mount('lmc-car', fakeHass(), { car_color: 'galaxy-silver' });
    expect((q(el, '.car') as HTMLElement).style.getPropertyValue('--lmc-car')).toBe('#b8bcc0');
    document.body.innerHTML = '';
    const custom = await mount('lmc-car', fakeHass(), { car_color: '#123456' });
    expect((q(custom, '.car') as HTMLElement).style.getPropertyValue('--lmc-car')).toBe('#123456');
    document.body.innerHTML = '';
    const unset = await mount('lmc-car');
    expect((q(unset, '.car') as HTMLElement).style.getPropertyValue('--lmc-car')).toBe('');
  });

  it('image config shows the picture with the car name as alt text, instead of the diagram', async () => {
    const el = await mount('lmc-car', fakeHass(), { image: '/local/b05.png', name: 'My B05' });
    const img = q(el, 'img')!;
    expect(img.getAttribute('src')).toBe('/local/b05.png');
    expect(img.getAttribute('alt')).toBe('My B05');
    expect(q(el, '.car')).toBeNull();
    expect(q(el, '.chip.doors')).not.toBeNull();
    document.body.innerHTML = '';
    const plain = await mount('lmc-car');
    expect(q(plain, 'img')).toBeNull();
    expect(q(plain, '.car svg')).not.toBeNull();
  });

  it('shows the status word under the car', async () => {
    const el = await mount('lmc-car');
    expect(q(el, '.state')!.textContent).toBe('Parked');
  });

  describe('lock tile', () => {
    async function tapLock(answer: boolean) {
      const hass = fakeHass();
      const el = await mount('lmc-car', hass);
      const asked = vi.fn();
      el.addEventListener('lmc-confirm', (e) => {
        const d = (e as CustomEvent<ConfirmDetail>).detail;
        asked(d.text);
        // HA flips the lock state after the call; set it before resolving so waitForState ends.
        if (answer) hass.states[`lock.${P}_door_lock`].state = 'unlocked';
        d.resolve(answer);
      });
      (el.shadowRoot!.querySelector('button.lock') as HTMLButtonElement).click();
      return { hass, el, asked };
    }

    it('unlocks only after confirmation', async () => {
      const { hass, asked } = await tapLock(true);
      expect(asked).toHaveBeenCalled();
      await vi.waitFor(() =>
        expect(hass.callService).toHaveBeenCalledWith('lock', 'unlock', undefined, {
          entity_id: `lock.${P}_door_lock`,
        }),
      );
    });

    it('does not unlock when cancelled', async () => {
      const { hass, asked } = await tapLock(false);
      await vi.waitFor(() => expect(asked).toHaveBeenCalled());
      await new Promise((r) => setTimeout(r, 0));
      expect(hass.callService).not.toHaveBeenCalled();
    });

    it('locks without confirmation when unlocked', async () => {
      const hass = fakeHass({ states: { [`lock.${P}_door_lock`]: 'unlocked' } });
      const el = await mount('lmc-car', hass);
      const asked = vi.fn();
      el.addEventListener('lmc-confirm', asked);
      (el.shadowRoot!.querySelector('button.lock') as HTMLButtonElement).click();
      await vi.waitFor(() =>
        expect(hass.callService).toHaveBeenCalledWith('lock', 'lock', undefined, {
          entity_id: `lock.${P}_door_lock`,
        }),
      );
      expect(asked).not.toHaveBeenCalled();
      expect(el.shadowRoot!.querySelector('button.lock')!.classList.contains('pending')).toBe(true);
    });
  });
});

describe('lmc-location', () => {
  const tracker = `device_tracker.${P}_location`;

  function withZoneHome(hass: HomeAssistant) {
    hass.states['zone.home'] = {
      entity_id: 'zone.home',
      state: '0',
      attributes: { latitude: 52.0, longitude: 4.5, friendly_name: 'Home' },
      last_changed: '',
      last_updated: '',
    };
    return hass;
  }

  it('home shows Home', async () => {
    expect(text(await mount('lmc-location', withZoneHome(fakeHass())))).toContain('Home');
  });

  it('not_home shows the distance from home', async () => {
    const hass = withZoneHome(fakeHass({ states: { [tracker]: 'not_home' } }));
    // 0.1 degree of latitude north of home ≈ 11.1 km.
    hass.states[tracker].attributes = { latitude: 52.1, longitude: 4.5 };
    expect(text(await mount('lmc-location', hass))).toContain('11.1 km from home');
  });

  it('not_home distance uses the user locale', async () => {
    const hass = withZoneHome(fakeHass({ states: { [tracker]: 'not_home' } }));
    hass.states[tracker].attributes = { latitude: 52.1, longitude: 4.5 };
    hass.locale = { language: 'nl' };
    expect(text(await mount('lmc-location', hass))).toContain('11,1 km van huis');
  });

  it('not_home without coordinates shows Away', async () => {
    const hass = fakeHass({ states: { [tracker]: 'not_home' } });
    hass.states[tracker].attributes = {};
    expect(text(await mount('lmc-location', hass))).toContain('Away');
  });

  it('another zone shows its name', async () => {
    const hass = fakeHass({ states: { [tracker]: 'Work' } });
    expect(text(await mount('lmc-location', hass))).toContain('Work');
  });

  it('renders nothing without a tracker', async () => {
    const el = await mount('lmc-location', fakeHass({ states: { [tracker]: null } }));
    expect(text(el).trim()).toBe('');
  });

  it('the map marker takes the car colour, else the style accent', async () => {
    const createCardElement = vi.fn().mockReturnValue(document.createElement('div'));
    window.loadCardHelpers = vi.fn().mockResolvedValue({ createCardElement });
    const marker = () => createCardElement.mock.lastCall![0].entities[0];
    try {
      await mount('lmc-location', fakeHass(), { car_color: 'galaxy-silver' });
      await vi.waitFor(() => expect(createCardElement).toHaveBeenCalled());
      expect(marker()).toEqual({ entity: tracker, label_mode: 'icon', color: '#b8bcc0' });
      const wrap = () =>
        document.querySelector('lmc-location')!.shadowRoot!.querySelector<HTMLElement>('.map');
      await vi.waitFor(() => expect(wrap()).not.toBeNull());
      expect(wrap()!.style.getPropertyValue('--ha-marker-color').trim()).toBe('#b8bcc0');
      document.body.innerHTML = '';
      await mount('lmc-location', fakeHass(), { style: 'app' });
      await vi.waitFor(() => expect(createCardElement).toHaveBeenCalledTimes(2));
      expect(marker().color).toBe('#2f6bff');
      document.body.innerHTML = '';
      await mount('lmc-location', fakeHass(), { style: 'app', colors: { accent: '#00ff00' } });
      await vi.waitFor(() => expect(createCardElement).toHaveBeenCalledTimes(3));
      expect(marker().color).toBe('#00ff00');
    } finally {
      delete window.loadCardHelpers;
    }
  });

  it('clean style hands the map the theme colour name', async () => {
    const createCardElement = vi.fn().mockReturnValue(document.createElement('div'));
    window.loadCardHelpers = vi.fn().mockResolvedValue({ createCardElement });
    try {
      await mount('lmc-location', fakeHass(), { style: 'clean' });
      await vi.waitFor(() => expect(createCardElement).toHaveBeenCalled());
      expect(createCardElement.mock.lastCall![0].entities[0].color).toBe('primary');
    } finally {
      delete window.loadCardHelpers;
    }
  });

  it('rebuilds the map when the marker colour changes', async () => {
    const createCardElement = vi.fn(() => document.createElement('div'));
    window.loadCardHelpers = vi.fn().mockResolvedValue({ createCardElement });
    try {
      const el = await mount('lmc-location');
      await vi.waitFor(() => expect(createCardElement).toHaveBeenCalledTimes(1));
      (el as unknown as { config: LmcConfig }).config = { ...base, car_color: '#123456' };
      await vi.waitFor(() => expect(createCardElement).toHaveBeenCalledTimes(2));
    } finally {
      delete window.loadCardHelpers;
    }
  });

  it('creates the map card once and passes hass on updates', async () => {
    const map = document.createElement('div') as HTMLElement & { hass?: HomeAssistant };
    const createCardElement = vi.fn().mockReturnValue(map);
    window.loadCardHelpers = vi.fn().mockResolvedValue({ createCardElement });
    try {
      const el = await mount('lmc-location');
      await vi.waitFor(() => expect(el.shadowRoot!.contains(map)).toBe(true));
      expect(map.parentElement!.style.getPropertyValue('--ha-marker-color').trim()).toBe('#22c55e');
      expect(createCardElement).toHaveBeenCalledWith({
        type: 'map',
        entities: [{ entity: tracker, label_mode: 'icon', color: '#22c55e' }],
        aspect_ratio: '16:7',
        theme_mode: 'auto',
        hours_to_show: 0,
        default_zoom: 14,
      });
      const next = fakeHass();
      el.hass = next;
      await el.updateComplete;
      expect(map.hass).toBe(next);
      expect(createCardElement).toHaveBeenCalledTimes(1);
    } finally {
      delete window.loadCardHelpers;
    }
  });
});
