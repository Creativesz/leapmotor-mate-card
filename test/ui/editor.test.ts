import { afterEach, describe, expect, it, vi } from 'vitest';
import '../../src/leapmotor-mate-card';
import type { HomeAssistant, LmcConfig } from '../../src/types';
import { fakeHass } from '../fixtures/hass';

const P = 'leapmotor_mate_123456';
const base: LmcConfig = { type: 'custom:leapmotor-mate-card' };

type Editor = HTMLElement & {
  hass?: HomeAssistant;
  setConfig(c: LmcConfig): void;
  updateComplete: Promise<boolean>;
};
type Field = { name: string; schema?: Field[] };
type Form = HTMLElement & { data: Record<string, unknown>; schema: Field[] };
/** The fields of a schema, without the grids around them. */
const flat = (fields: Field[]): Field[] => fields.flatMap((f) => (f.schema ? flat(f.schema) : [f]));

async function mount(config: LmcConfig, hass = fakeHass()) {
  const el = document.createElement('leapmotor-mate-card-editor') as Editor;
  el.hass = hass;
  el.setConfig(config);
  document.body.appendChild(el);
  await el.updateComplete;
  const events: LmcConfig[] = [];
  el.addEventListener('config-changed', (e) => {
    const ev = e as CustomEvent<{ config: LmcConfig }>;
    expect(ev.bubbles && ev.composed).toBe(true);
    events.push(ev.detail.config);
  });
  return { el, events, last: () => events[events.length - 1] };
}

// The editor has a ha-form per section, all on the same data; this joins their fields.
const form = (el: Editor): Form => {
  const all = [...el.shadowRoot!.querySelectorAll('ha-form')] as Form[];
  return Object.assign(all[0], { schema: flat(all.flatMap((f) => f.schema)) });
};
async function formChange(el: Editor, patch: Record<string, unknown>) {
  const f = el.shadowRoot!.querySelector('ha-form') as Form;
  f.dispatchEvent(new CustomEvent('value-changed', { detail: { value: { ...f.data, ...patch } } }));
  await el.updateComplete;
}

const flushAll = () => new Promise((r) => setTimeout(r, 0));

afterEach(() => {
  document.body.innerHTML = '';
});

function slide(root: ParentNode, selector: string, value: number) {
  const input = root.querySelector<HTMLInputElement>(selector)!;
  input.value = String(value);
  input.dispatchEvent(new Event('input'));
}

describe('leapmotor-mate-card-editor', () => {
  it('is the card config element', async () => {
    const Card = customElements.get('leapmotor-mate-card') as unknown as {
      getConfigElement(): HTMLElement;
    };
    expect(Card.getConfigElement().tagName.toLowerCase()).toBe('leapmotor-mate-card-editor');
  });

  const picker = async (el: Editor) => {
    const p = el.shadowRoot!.querySelector('lmc-style-picker') as Editor;
    await p.updateComplete;
    return p.shadowRoot!;
  };

  it('choosing a style fires config-changed with it and keeps other keys', async () => {
    const { el, last } = await mount({ ...base, name: 'Mine', trips_count: 3 });
    (await picker(el)).querySelector<HTMLInputElement>('[data-style="neon"] input')!.click();
    expect(last()).toEqual({ ...base, name: 'Mine', trips_count: 3, style: 'neon' });
  });

  it('lists every style with its own line, mate first and chosen by default', async () => {
    const { el, events } = await mount(base);
    const root = await picker(el);
    const options = [...root.querySelectorAll<HTMLElement>('.option')];
    expect(options.map((o) => o.dataset.style)).toEqual([
      'mate',
      'clean',
      'neon',
      'app',
      'ocean-drive',
    ]);
    expect(options[1].querySelector('.desc')!.textContent).toBe(
      'Follows your Home Assistant theme',
    );
    expect(options[0].querySelector('input')!.checked).toBe(true);
    await formChange(el, { name: 'Car' });
    expect(events[0].style).toBeUndefined();
  });

  it('car picture: the Leapmotor photo by default, drawing, or an own URL', async () => {
    const { el, last } = await mount(base);
    expect(form(el).data.image_mode).toBe('photo');
    expect(form(el).schema.some((x) => x.name === 'image_url')).toBe(false);
    await formChange(el, { image_mode: 'drawing' });
    expect(last().image).toBe('drawing');
    el.setConfig(last());
    await el.updateComplete;
    await formChange(el, { image_mode: 'url' });
    el.setConfig(last());
    await el.updateComplete;
    expect(form(el).schema.some((x) => x.name === 'image_url')).toBe(true);
    await formChange(el, { image_url: '/local/b05.png' });
    expect(last().image).toBe('/local/b05.png');
    await formChange(el, { image_mode: 'photo' });
    expect(last()).not.toHaveProperty('image');
  });

  it('keeps keys the editor does not know', async () => {
    const cfg = { ...base, entities: { range: 'sensor.x' }, extra: 1 } as LmcConfig;
    const { el, last } = await mount(cfg);
    await formChange(el, { name: 'Car' });
    expect(last()).toEqual({ ...cfg, name: 'Car' });
  });

  it('colour fields convert rgb to hex and back, and clearing removes colors', async () => {
    const { el, last } = await mount({ ...base, colors: { radius: 8 } });
    await formChange(el, { color_accent: [255, 0, 0] });
    expect(last().colors).toEqual({ radius: 8, accent: '#ff0000' });
    el.setConfig(last());
    await el.updateComplete;
    expect(form(el).data.color_accent).toEqual([255, 0, 0]);
    await formChange(el, { color_accent: undefined });
    expect(last()).toEqual({ ...base, colors: { radius: 8 } });
    expect(form(el).schema.map((x) => x.name)).not.toContain('color_background');
  });

  it('shows capacity_kwh only for custom and drops it when leaving custom', async () => {
    const { el, last } = await mount({ ...base, vehicle_model: 'custom', capacity_kwh: 60 });
    expect(form(el).schema.map((s) => s.name)).toContain('capacity_kwh');
    await formChange(el, { vehicle_model: 'b05-56' });
    expect(last()).toEqual({ ...base, vehicle_model: 'b05-56' });
    expect(form(el).schema.map((s) => s.name)).not.toContain('capacity_kwh');
  });

  type Options = { selector: { select: { options: { value: string; label: string }[] } } };
  const carColorOptions = (el: Editor) =>
    (form(el).schema.find((s) => s.name === 'car_color') as unknown as Options).selector.select
      .options;

  it('car colour offers the paint colours of the selected model plus Custom', async () => {
    const { el } = await mount({ ...base, vehicle_model: 'b05-67' });
    const labels = carColorOptions(el).map((o) => o.label);
    expect(labels).toEqual(expect.arrayContaining(['Lightning Yellow', 'Galaxy Silver']));
    expect(labels).not.toContain('Sunstone Orange');
    expect(labels[labels.length - 1]).toBe('Custom');
    expect(form(el).schema.map((s) => s.name)).not.toContain('car_color_custom');
  });

  it('picking a paint colour stores its id; Custom stores a hex and shows the picker', async () => {
    const { el, last } = await mount({ ...base, vehicle_model: 'b05-67' });
    await formChange(el, { car_color: 'lightning-yellow' });
    expect(last().car_color).toBe('lightning-yellow');
    el.setConfig(last());
    await el.updateComplete;
    await formChange(el, { car_color: 'custom' });
    expect(last().car_color).toBe('#e6c42e');
    el.setConfig(last());
    await el.updateComplete;
    expect(form(el).data.car_color).toBe('custom');
    expect(form(el).data.car_color_custom).toEqual([0xe6, 0xc4, 0x2e]);
    await formChange(el, { car_color_custom: [1, 2, 3] });
    expect(last().car_color).toBe('#010203');
    await formChange(el, { car_color: undefined });
    expect('car_color' in last()).toBe(false);
  });

  it('labels the car colour in Dutch', async () => {
    const hass = fakeHass();
    hass.locale = { language: 'nl' };
    const { el } = await mount(base, hass);
    const f = form(el) as Form & { computeLabel(s: { name: string }): string };
    expect(f.computeLabel({ name: 'car_color' })).toBe('Autokleur');
    expect(carColorOptions(el).slice(-1)[0].label).toBe('Aangepast');
  });

  it('stores tyre_range as [min, max]', async () => {
    const { el, last } = await mount(base);
    await formChange(el, { tyre_min: 2.3, tyre_max: 2.8 });
    expect(last().tyre_range).toEqual([2.3, 2.8]);
  });

  // Toggle lists and the presets editor render their rows inside lmc-sortable.
  async function rows(el: Editor, host: string) {
    await el.updateComplete;
    const owner = el.shadowRoot!.querySelector(host) as Editor;
    await owner.updateComplete;
    const sortable = owner.shadowRoot!.querySelector('lmc-sortable') as Editor;
    await sortable.updateComplete;
    return { owner: owner.shadowRoot!, sortable, root: sortable.shadowRoot! };
  }
  /** The step cards live in their own sortable list inside the preset. */
  async function steps(root: ShadowRoot) {
    const list = root.querySelector('lmc-sortable.steps') as Editor;
    await list.updateComplete;
    return list.shadowRoot!;
  }
  function flip(root: ShadowRoot, id: string, on: boolean) {
    const sw = root.querySelector(`[data-id="${id}"] ha-switch`) as HTMLInputElement;
    sw.checked = on;
    sw.dispatchEvent(new Event('change'));
  }
  const move = (sortable: HTMLElement, from: number, to: number) =>
    sortable.dispatchEvent(new CustomEvent('lmc-move', { detail: { from, to } }));
  /** The blocks editor: its panel groups, and the rows of one panel. */
  async function groups(el: Editor) {
    const outer = await rows(el, 'lmc-blocks-editor');
    const panel = async (p: string) => {
      const list = outer.root.querySelector(`[data-panel="${p}"] lmc-toggle-list`) as Editor;
      await list.updateComplete;
      const sortable = list.shadowRoot!.querySelector('lmc-sortable') as Editor;
      await sortable.updateComplete;
      return { sortable, root: sortable.shadowRoot! };
    };
    const order = () =>
      [...outer.root.querySelectorAll('[data-panel]')].map((g) => g.getAttribute('data-panel'));
    return { ...outer, panel, order };
  }
  const formEvent = (f: Element, value: Record<string, unknown>) =>
    f.dispatchEvent(new CustomEvent('value-changed', { detail: { value } }));

  it('never mutates the config passed to setConfig', async () => {
    const cfg: LmcConfig = {
      ...base,
      colors: { accent: '#00ff00' },
      blocks: ['header', 'status', 'location', 'trips'],
      presets: [{ id: 'a', name: 'A', steps: [{ type: 'fan_level', value: 2 }] }],
    };
    const snapshot = structuredClone(cfg);
    const { el, events } = await mount(cfg);
    await formChange(el, { color_accent: [1, 2, 3], animations: true });
    move((await groups(el)).sortable, 1, 0);
    (await rows(el, 'lmc-presets-editor')).root.querySelector<HTMLElement>('.add-step')!.click();
    expect(events).toHaveLength(3);
    expect(cfg).toEqual(snapshot);
    expect(new Set(events).size).toBe(3);
  });

  it('groups blocks by panel: dragging a panel moves all its blocks', async () => {
    const { el, last } = await mount({ ...base, blocks: ['header', 'location', 'trips'] });
    const g = await groups(el);
    expect(g.order()).toEqual(['battery', 'location', 'history', 'car']);
    move(g.sortable, 2, 1);
    expect(last().blocks).toEqual(['header', 'trips', 'location']);
  });

  it('quick actions and presets stay with the car when the car panel moves to the top', async () => {
    const { el, last } = await mount(base);
    const g = await groups(el);
    move(g.sortable, 1, 0);
    expect(last().blocks).toEqual([
      'car',
      'active',
      'climate',
      'heating',
      'quick_actions',
      'presets',
      'header',
      'status',
      'charges',
      'trips',
      'location',
    ]);
  });

  it('dragging a row moves it within its panel', async () => {
    const { el, last } = await mount(base);
    const { sortable, root } = await (await groups(el)).panel('history');
    expect([...root.querySelectorAll('[data-id]')].map((r) => r.getAttribute('data-id'))).toEqual([
      'charges',
      'trips',
      'v2l',
    ]);
    move(sortable, 1, 0);
    expect(last().blocks).toEqual([
      'header',
      'status',
      'car',
      'active',
      'climate',
      'heating',
      'quick_actions',
      'presets',
      'trips',
      'charges',
      'location',
    ]);
  });

  it('a panel switch turns a whole panel off, and back on with its usual blocks', async () => {
    const { el, last } = await mount(base);
    let g = await groups(el);
    const sw = (p: string) =>
      g.root.querySelector(`[data-panel="${p}"] .title ha-switch`) as HTMLInputElement;
    sw('history').checked = false;
    sw('history').dispatchEvent(new Event('change'));
    expect(last().blocks).toEqual([
      'header',
      'status',
      'car',
      'active',
      'climate',
      'heating',
      'quick_actions',
      'presets',
      'location',
    ]);
    el.setConfig(last());
    g = await groups(el);
    // The switched-off panel keeps its place.
    expect(g.order()).toEqual(['battery', 'car', 'history', 'location']);
    expect(sw('history').checked).toBe(false);
    sw('history').checked = true;
    sw('history').dispatchEvent(new Event('change'));
    expect(last().blocks).toEqual(
      base.blocks ?? [
        'header',
        'status',
        'car',
        'active',
        'climate',
        'heating',
        'quick_actions',
        'presets',
        'charges',
        'trips',
        'location',
      ],
    );
  });

  it('language: a manual choice is stored and translates the editor; automatic removes it', async () => {
    const { el, last } = await mount(base);
    const f = () => el.shadowRoot!.querySelector('ha-form') as Form;
    expect(f().data.language).toBe('auto');
    await formChange(el, { language: 'de' });
    expect(last().language).toBe('de');
    el.setConfig(last());
    await el.updateComplete;
    expect(
      el.shadowRoot!.querySelector('[data-section="content"]')!.getAttribute('header') ??
        (el.shadowRoot!.querySelector('[data-section="content"]') as unknown as { header: string })
          .header,
    ).toBe('Was angezeigt wird');
    await formChange(el, { language: 'auto' });
    expect(last()).not.toHaveProperty('language');
  });

  it('a block switch removes and adds the block; V2L starts off', async () => {
    const { el, last } = await mount(base);
    let { root } = await (await groups(el)).panel('history');
    expect((root.querySelector('[data-id="v2l"] ha-switch') as HTMLInputElement).checked).toBe(
      false,
    );
    flip(root, 'trips', false);
    expect(last().blocks).toEqual([
      'header',
      'status',
      'car',
      'active',
      'climate',
      'heating',
      'quick_actions',
      'presets',
      'charges',
      'location',
    ]);
    el.setConfig(last());
    ({ root } = await (await groups(el)).panel('history'));
    flip(root, 'trips', true);
    expect(last().blocks).toContain('trips');
  });

  it('quick actions: switches toggle, dragging orders, rows show the button icon', async () => {
    const { el, last } = await mount(base);
    const { sortable, root } = await rows(el, 'lmc-toggle-list.qa');
    expect(root.querySelector('[data-id="find_car"] ha-icon')!.getAttribute('icon')).toBe(
      'mdi:bullhorn',
    );
    flip(root, 'find_car', false);
    expect(last().quick_actions).toEqual(['lock', 'trunk', 'windows', 'preheat_battery']);
    el.setConfig(last());
    // Find car stays in place while off; dragging trunk to the top makes it the first button.
    move(sortable, 2, 0);
    expect(last().quick_actions!.slice(0, 2)).toEqual(['trunk', 'lock']);
  });

  it('starts from the default presets; removing one keeps the rest, removing all keeps none', async () => {
    const { el, last } = await mount(base);
    let { root } = await rows(el, 'lmc-presets-editor');
    expect([...root.querySelectorAll('.name')].map((n) => n.textContent)).toEqual([
      'Winter morning',
      'Cool down',
      'Hot car',
      'Defrost',
      'All off',
    ]);
    root.querySelector<HTMLElement>('.remove')!.click();
    expect(last().presets!.map((p) => p.id)).toEqual([
      'cool_down',
      'hot_car',
      'defrost',
      'all_off',
    ]);
    for (let i = 0; i < 4; i++) {
      el.setConfig(last());
      ({ root } = await rows(el, 'lmc-presets-editor'));
      root.querySelector<HTMLElement>('.remove')!.click();
    }
    expect(last().presets).toEqual([]);
  });

  it('writes nothing until the admin asks, reads the list and confirms', async () => {
    const hass = { ...fakeHass(), user: { is_admin: true } } as HomeAssistant;
    hass.callApi = vi.fn(async (method: string) => {
      if (method === 'GET') throw new Error('404');
      throw new Error('scripts.yaml missing');
    }) as unknown as HomeAssistant['callApi'];
    const { el } = await mount(base, hass);
    await flushAll();
    expect(hass.callApi).not.toHaveBeenCalled();
    const q = (sel: string) => el.shadowRoot!.querySelector<HTMLElement>(sel);
    q('.sync .check')!.click();
    await flushAll();
    await el.updateComplete;
    expect(q('.sync ul')!.textContent).toContain('Create: Leapmotor Mate card steps');
    expect(vi.mocked(hass.callApi).mock.calls.every(([m]) => m === 'GET')).toBe(true);
    // A refused write shows the steps to add the script by hand.
    q('.sync .apply')!.click();
    await flushAll();
    await el.updateComplete;
    expect(q('.script')!.textContent).toContain('scripts.yaml missing');
    expect(q('.script')!.querySelectorAll('li')).toHaveLength(4);
  });

  it('no set-up button for a non-admin or when nothing needs Home Assistant', async () => {
    const admin = { ...fakeHass(), user: { is_admin: true } } as HomeAssistant;
    const { el } = await mount({ ...base, presets: [] }, admin);
    expect(el.shadowRoot!.querySelector('.sync')).toBeNull();
    const user = { ...fakeHass(), user: { is_admin: false } } as HomeAssistant;
    const { el: el2 } = await mount(base, user);
    expect(el2.shadowRoot!.querySelector('.sync')).toBeNull();
    expect(user.callApi).not.toHaveBeenCalled();
  });

  it('adding a preset gives it a colour and a target_temp step', async () => {
    const { el, last } = await mount({ ...base, presets: [] });
    const { owner } = await rows(el, 'lmc-presets-editor');
    let { root } = await rows(el, 'lmc-presets-editor');
    owner.querySelector<HTMLElement>('.add-preset')!.click();
    expect(last().presets).toHaveLength(1);
    expect(last().presets![0]).toMatchObject({ name: 'New preset', steps: [] });
    expect(last().presets![0].color).toMatch(/^#[0-9a-f]{6}$/);
    expect(last().presets![0].id).toMatch(/^p/);
    el.setConfig(last());
    ({ root } = await rows(el, 'lmc-presets-editor'));
    root.querySelector<HTMLElement>('.add-step[data-type="target_temp"]')!.click();
    expect(last().presets![0].steps[0]).toEqual({ type: 'target_temp', value: 21 });
    el.setConfig(last());
    ({ root } = await rows(el, 'lmc-presets-editor'));
    slide(await steps(root), '.step .value input', 19.5);
    expect(last().presets![0].steps[0]).toEqual({ type: 'target_temp', value: 19.5 });
  });

  it('preset details: colour stored as #rrggbb, cleared colour removes the key', async () => {
    const cfg: LmcConfig = { ...base, presets: [{ id: 'a', name: 'A', steps: [] }] };
    const snapshot = structuredClone(cfg);
    const { el, last } = await mount(cfg);
    const { root } = await rows(el, 'lmc-presets-editor');
    const details = root.querySelector('ha-form.details') as Form;
    expect(details.data.color).toBeUndefined();
    formEvent(details, { ...details.data, color: [255, 136, 0], confirm: true });
    expect(last().presets![0]).toMatchObject({ color: '#ff8800', confirm: true });
    formEvent(details, { ...details.data, color: undefined });
    expect('color' in last().presets![0]).toBe(false);
    expect(cfg).toEqual(snapshot);
  });

  it('a step gets a duration in the same row; off or closed drops it', async () => {
    const cfg: LmcConfig = {
      ...base,
      presets: [{ id: 'a', name: 'A', steps: [{ type: 'heat', target: 'driver_seat', on: true }] }],
    };
    const { el, last } = await mount(cfg);
    let { root } = await rows(el, 'lmc-presets-editor');
    expect((await steps(root)).querySelector<HTMLInputElement>('.switch input')!.checked).toBe(
      true,
    );
    expect((await steps(root)).querySelector('.slider.minutes .val')!.textContent).toBe(
      'No time limit',
    );
    // 0 = no limit, then 1, 2, 3, 5, 10 minutes.
    slide(await steps(root), '.slider.minutes input', 5);
    expect(last().presets![0].steps[0]).toEqual({
      type: 'heat',
      target: 'driver_seat',
      on: true,
      minutes: 10,
    });
    el.setConfig(last());
    ({ root } = await rows(el, 'lmc-presets-editor'));
    const sw = (await steps(root)).querySelector<HTMLInputElement>('.switch input')!;
    sw.checked = false;
    sw.dispatchEvent(new Event('change'));
    expect(last().presets![0].steps[0]).toEqual({ type: 'heat', target: 'driver_seat', on: false });
  });

  it('shows what happens when, and removes a step with its cross', async () => {
    const cfg: LmcConfig = {
      ...base,
      presets: [
        {
          id: 'a',
          name: 'A',
          steps: [
            { type: 'windows', open: true, minutes: 2 },
            { type: 'target_temp', value: 16 },
          ],
        },
      ],
    };
    const { el, last } = await mount(cfg);
    const { root } = await rows(el, 'lmc-presets-editor');
    const plan = root.querySelector('.plan')!.textContent!.replace(/\s+/g, ' ');
    expect(plan).toContain('Right away');
    expect(plan).toContain('After 2 min');
    expect(plan).toContain('Close windows');
    (await steps(root)).querySelector<HTMLElement>('.remove-step')!.click();
    expect(last().presets![0].steps).toEqual([{ type: 'target_temp', value: 16 }]);
  });

  it('a schedule: switch on gives weekdays at 07:30, day buttons toggle', async () => {
    const cfg: LmcConfig = {
      ...base,
      presets: [{ id: 'a', name: 'A', steps: [{ type: 'target_temp', value: 20 }] }],
    };
    const { el, last } = await mount(cfg);
    let { root } = await rows(el, 'lmc-presets-editor');
    const form = root.querySelector('ha-form.schedule-form') as Form;
    formEvent(form, { ...form.data, scheduled: true });
    expect(last().presets![0].schedule).toEqual({
      time: '07:30',
      days: ['mon', 'tue', 'wed', 'thu', 'fri'],
    });
    el.setConfig(last());
    ({ root } = await rows(el, 'lmc-presets-editor'));
    root.querySelector<HTMLElement>('.day[data-day="sat"]')!.click();
    expect(last().presets![0].schedule!.days).toEqual(['mon', 'tue', 'wed', 'thu', 'fri', 'sat']);
    expect(root.querySelector('.schedule .hint')!.textContent).toContain('at 07:30');
    const sf = root.querySelector('ha-form.schedule-form') as Form;
    formEvent(sf, { ...sf.data, scheduled: false });
    expect('schedule' in last().presets![0]).toBe(false);
  });

  it('dragging a step changes the order the commands are sent in', async () => {
    const cfg: LmcConfig = {
      ...base,
      presets: [
        {
          id: 'a',
          name: 'A',
          steps: [{ type: 'preheat_battery' }, { type: 'target_temp', value: 20 }],
        },
      ],
    };
    const { el, last } = await mount(cfg);
    const { root } = await rows(el, 'lmc-presets-editor');
    root
      .querySelector('lmc-sortable.steps')!
      .dispatchEvent(new CustomEvent('lmc-move', { detail: { from: 1, to: 0 } }));
    expect(last().presets![0].steps.map((s) => s.type)).toEqual(['target_temp', 'preheat_battery']);
  });

  it('ready-made presets that are gone can be added back', async () => {
    const { el, last } = await mount({ ...base, presets: [] });
    const { owner } = await rows(el, 'lmc-presets-editor');
    const ids = [...owner.querySelectorAll<HTMLElement>('.add-default')].map((b) => b.dataset.id);
    expect(ids).toEqual(['winter_morning', 'cool_down', 'hot_car', 'defrost', 'all_off']);
    owner.querySelector<HTMLElement>('.add-default[data-id="all_off"]')!.click();
    expect(last().presets!.map((p) => p.id)).toEqual(['all_off']);
  });

  type Sel = { name: string; selector: { select: { options: { value: string }[] } } };
  const options = (f: Form, name: string) =>
    (f.schema as unknown as Sel[])
      .find((x) => x.name === name)!
      .selector.select.options.map((o) => o.value);
  const addable = (root: ParentNode) =>
    [...root.querySelectorAll<HTMLElement>('.add-step')].map((b) => b.dataset.type);

  it('steps only offer what the car supports', async () => {
    const hass = fakeHass({
      states: {
        [`button.${P}_passenger_seat_heat_on`]: null,
        [`button.${P}_preheat_battery`]: null,
      },
    });
    const cfg: LmcConfig = {
      ...base,
      presets: [{ id: 'a', name: 'A', steps: [{ type: 'heat', target: 'driver_seat', on: true }] }],
    };
    const { el } = await mount(cfg, hass);
    const { root } = await rows(el, 'lmc-presets-editor');
    const targets = [...(await steps(root)).querySelectorAll<HTMLElement>('.target .choice')].map(
      (b) => b.dataset.value,
    );
    expect(targets).toContain('driver_seat');
    expect(targets).not.toContain('passenger_seat');
    expect(addable(root)).toContain('heat');
    expect(addable(root)).not.toContain('preheat_battery');
  });

  it('allows every step type when no car resolves', async () => {
    const hass = fakeHass({ mates: [] });
    const cfg: LmcConfig = {
      ...base,
      presets: [{ id: 'a', name: 'A', steps: [{ type: 'preheat_battery' }] }],
    };
    const { el } = await mount(cfg, hass);
    const { root } = await rows(el, 'lmc-presets-editor');
    expect(addable(root)).toHaveLength(8);
  });

  it('model and version: picking a model selects its first battery', async () => {
    const { el, last } = await mount(base);
    expect(form(el).schema.map((x) => x.name)).not.toContain('vehicle_model');
    await formChange(el, { model_family: 'b05' });
    expect(last().vehicle_model).toBe('b05-56');
    el.setConfig(last());
    await el.updateComplete;
    expect(form(el).data.model_family).toBe('b05');
    expect(options(form(el), 'vehicle_model')).toEqual(['b05-56', 'b05-67', 'b05-67-design']);
    await formChange(el, { vehicle_model: 'b05-67' });
    expect(last().vehicle_model).toBe('b05-67');
    await formChange(el, { model_family: 'custom' });
    expect(last().vehicle_model).toBe('custom');
  });

  it('own colours sit behind a switch that starts from the style colours', async () => {
    const { el, last } = await mount({ ...base, style: 'mate' });
    expect(JSON.stringify(form(el).schema)).not.toContain('color_accent');
    await formChange(el, { colors_custom: true });
    expect(last().colors).toEqual({
      accent: '#22c55e',
      background: '#111a2b',
      surface: '#1b2638',
      text: '#f8fafc',
    });
    el.setConfig(last());
    await el.updateComplete;
    expect(JSON.stringify(form(el).schema)).toContain('color_background');
    await formChange(el, { colors_custom: false });
    expect(last()).not.toHaveProperty('colors');
  });

  const section = (el: Editor, key: string) =>
    el.shadowRoot!.querySelector(`[data-section="${key}"]`) as HTMLElement & {
      secondary?: string;
      expanded?: boolean;
    };

  it('each closed section says what is set', async () => {
    const { el } = await mount({
      ...base,
      name: 'B05',
      vehicle_model: 'b05-67',
      car_color: 'lightning-yellow',
      blocks: ['header', 'trips'],
      units: 'metric',
    });
    expect(section(el, 'general').secondary).toBe('B05 · B05 Life ProMax · Lightning Yellow');
    expect(section(el, 'appearance').secondary).toBe('Mate');
    expect(section(el, 'content').secondary).toBe('Battery and status, History');
    expect(section(el, 'regional').secondary).toBe('English · Metric (km, °C, bar)');
    expect(section(el, 'general').expanded).toBe(false);
  });

  it('opens on the car until a model is chosen', async () => {
    const { el } = await mount(base);
    expect(section(el, 'general').expanded).toBe(true);
    await formChange(el, { model_family: 'b05' });
    expect(section(el, 'general').expanded).toBe(true);
  });

  it('a panel shows its blocks only when opened', async () => {
    const { el } = await mount(base);
    const { root } = await groups(el);
    const group = () => root.querySelector('[data-panel="battery"]')!;
    const inside = () => group().querySelector('.inside') as HTMLElement;
    expect(inside().hidden).toBe(true);
    expect(group().querySelector('.summary')!.textContent).toBe('Battery and range, Status list');
    group().querySelector<HTMLElement>('.toggle')!.click();
    await groups(el);
    expect(inside().hidden).toBe(false);
    // The map is a single block, so its panel has only the switch.
    expect(root.querySelector('[data-panel="location"] .toggle')).toBeNull();
  });

  it('asks for the number of trips and charges only for lists that are on', async () => {
    const names = async (blocks: LmcConfig['blocks']) => {
      const { el } = await mount({ ...base, blocks });
      const { root } = await groups(el);
      const f = root.querySelector('[data-panel="history"] ha-form') as Form | null;
      return f ? flat(f.schema).map((x) => x.name) : [];
    };
    expect(await names(['trips'])).toEqual(['trips_count', 'history_days']);
    expect(await names(['charges', 'trips'])).toEqual([
      'trips_count',
      'charges_count',
      'history_days',
    ]);
    expect(await names(['header', 'v2l'])).toEqual([]);
  });

  it('number fields show the defaults without writing them', async () => {
    const { el, events } = await mount(base);
    expect(form(el).data).toMatchObject({ trips_count: 5, charges_count: 3, history_days: 7 });
    await formChange(el, { name: 'Car' });
    expect(events[0]).toEqual({ ...base, name: 'Car' });
  });

  it('labels form fields in Dutch', async () => {
    const hass = fakeHass();
    hass.locale = { language: 'nl' };
    const { el } = await mount(base, hass);
    const f = form(el) as Form & { computeLabel(s: { name: string }): string };
    expect(f.computeLabel({ name: 'history_days' })).toBe('Geschiedenis (dagen)');
  });
});

describe('lmc-sortable', () => {
  it('arrow keys on a handle move its row, not past the ends', async () => {
    const el = document.createElement('lmc-sortable') as HTMLElement & {
      items: string[];
      updateComplete: Promise<boolean>;
    };
    el.items = ['a', 'b', 'c'];
    document.body.appendChild(el);
    await el.updateComplete;
    const moves: unknown[] = [];
    el.addEventListener('lmc-move', (e) => moves.push((e as CustomEvent).detail));
    const handles = el.shadowRoot!.querySelectorAll('.handle');
    const key = (i: number, k: string) =>
      handles[i].dispatchEvent(new KeyboardEvent('keydown', { key: k }));
    key(1, 'ArrowUp');
    key(0, 'ArrowUp');
    key(2, 'ArrowDown');
    key(1, 'ArrowDown');
    expect(moves).toEqual([
      { from: 1, to: 0 },
      { from: 1, to: 2 },
    ]);
  });
});
