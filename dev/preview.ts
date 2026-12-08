import * as mdi from '@mdi/js';
// Visual preview: the card with a self-contained fake hass. Not part of the library build.
import '../src/leapmotor-mate-card';
import { KEYS } from '../src/core/keys';
import { DEFAULT_BLOCKS } from '../src/ui/card';
import { resolveVehicle } from '../src/core/resolve';
import { defaultPresets } from '../src/core/presets';
import '../src/ui/editor/presets-editor';
import type { HassEntity, HomeAssistant, LmcConfig } from '../src/types';

const SLUG = 'leapmotor_mate_123456_';
const DEVICE = 'preview-car';
const minAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

const OWNER: Record<string, string> = {
  battery: '87.6',
  range: '332',
  door_lock: 'locked',
  location: 'home',
  tyre_fl: '2.53',
  tyre_fr: '2.61',
  tyre_rl: '2.53',
  tyre_rr: '2.47',
  inside_temp: '14.5',
  outside_temp: '7.0',
  sunshade_position: '0',
  gear: 'P',
  speed: '0',
  state: 'parked',
  charging: 'off',
  charge_power: '0',
  charge_limit: '90',
  data_link: 'fresh',
  data_age: '30',
  odometer: '238',
  ac_target: '19',
  battery_temp: '12',
  ready: 'off',
  v2l_active: 'off',
  v2l_power: '0',
  v2l_session_energy: '0',
};
const UNITS: Record<string, string> = {
  battery: '%',
  range: 'km',
  tyre_fl: 'bar',
  tyre_fr: 'bar',
  tyre_rl: 'bar',
  tyre_rr: 'bar',
  inside_temp: '°C',
  outside_temp: '°C',
  sunshade_position: '%',
  charge_power: 'kW',
  charge_time_remaining: 'min',
  charge_limit: '%',
  odometer: 'km',
  speed: 'km/h',
  ac_target: '°C',
  battery_temp: '°C',
  v2l_power: 'W',
  v2l_session_energy: 'Wh',
};
const id = (key: string) => {
  const k = KEYS[key as keyof typeof KEYS];
  return `${k.domain}.${SLUG}${k.suffix}`;
};

/** Two trips two days ago and one charge yesterday, as history_during_period rows. */
function history(entityIds: string[]) {
  const t0 = Date.now() / 1000 - 2 * 86400;
  const rows: [number, string, string][] = [
    [0, 'gear', 'P'],
    [0, 'speed', '0'],
    [0, 'odometer', '1000'],
    [0, 'battery', '80'],
    [0, 'location', 'home'],
    [0, 'charging', 'off'],
    [0, 'charge_power', '0'],
    [10, 'gear', 'D'],
    [10, 'speed', '30'],
    [12, 'location', 'not_home'],
    [30, 'odometer', '1012.4'],
    [33, 'speed', '0'],
    [34, 'gear', 'P'],
    [34, 'battery', '77'],
    [560, 'gear', 'D'],
    [560, 'speed', '40'],
    [580, 'location', 'home'],
    [585, 'odometer', '1024.8'],
    [586, 'speed', '0'],
    [587, 'gear', 'P'],
    [587, 'battery', '74'],
    [1500, 'charging', 'on'],
    [1500, 'charge_power', '11'],
    [1530, 'battery', '82'],
    [1560, 'battery', '90'],
    [1560, 'charge_power', '11'],
    [1561, 'charging', 'off'],
    [1562, 'charge_power', '0'],
  ];
  const out: Record<string, { s: string; lu: number }[]> = {};
  for (const [min, key, s] of rows) {
    const eid = id(key);
    if (entityIds.includes(eid)) (out[eid] ??= []).push({ s, lu: t0 + min * 60 });
  }
  return out;
}

/** README screenshots show what the Mate add-on provides: a stand-in with made-up figures. */
const MATE = new URLSearchParams(location.search).has('shot');
const daysAgo = (days: number, hour: number) => {
  const d = new Date(Date.now() - days * 86400_000);
  d.setHours(hour, 10, 0, 0);
  return d.toISOString();
};
const MATE_FILES: Record<string, () => string> = {
  'api/export/trips.csv': () =>
    [
      'id,started_at,ended_at,distance_km,start_soc,end_soc,duration_min,efficiency_kwh_100km,energy_kwh,merged_into_id,start_place,end_place',
      `3,${daysAgo(1, 17)},${daysAgo(1, 18)},34.2,82,73,41,17.2,5.9,,Work,Home`,
      `2,${daysAgo(1, 8)},${daysAgo(1, 9)},34.6,91,82,38,18.1,6.3,,Home,Work`,
      `1,${daysAgo(35, 10)},${daysAgo(35, 12)},182.4,90,41,121,18.9,34.5,,Home,Coast`,
    ].join('\n'),
  'api/export/charges.csv': () =>
    [
      'id,started_at,ended_at,energy_added_kwh,duration_min,max_power_kw,start_soc,end_soc,charge_type,cost,place',
      `2,${daysAgo(0, 1)},${daysAgo(0, 3)},11.2,62,11,74,90,AC,2.91,Home`,
      `1,${daysAgo(34, 22)},${daysAgo(34, 23)},38.5,34,92,30,88,DC,22.72,Fast charger`,
    ].join('\n'),
  'api/charge-schedule': () =>
    JSON.stringify({ chargeEnable: 1, starttime: '23:00', endtime: '07:00' }),
};
if (MATE)
  window.fetch = async (url) =>
    new Response(MATE_FILES[String(url).replace('/mate/', '')]?.() ?? '');

function supervisor(endpoint: string) {
  if (endpoint === '/addons') return { addons: [{ slug: 'x_leapmotor_mate' }] };
  if (endpoint === '/ingress/session') return { session: 'preview' };
  return { ingress_url: '/mate/', state: 'started' };
}

function fakeHass(states: Record<string, string>, dark: boolean, language = 'en'): HomeAssistant {
  const all: Record<string, string> = {
    ...OWNER,
    data_timestamp: minAgo(90),
    last_seen: minAgo(0.4),
    ...states,
  };
  const hass = { states: {}, entities: {}, devices: {} } as unknown as HomeAssistant;
  hass.devices[DEVICE] = {
    id: DEVICE,
    name: 'Leapmotor Mate 123456',
    manufacturer: 'Leapmotor',
    model: 'Vehicle',
  };
  for (const key of Object.keys(KEYS)) {
    const eid = id(key);
    const state = all[key] ?? (eid.startsWith('binary_sensor.') ? 'off' : 'unknown');
    const unit = UNITS[key];
    hass.states[eid] = {
      entity_id: eid,
      state,
      attributes: unit ? { unit_of_measurement: unit } : {},
      last_changed: '',
      last_updated: '',
    } as HassEntity;
    hass.entities[eid] = { entity_id: eid, device_id: DEVICE, platform: 'mqtt' };
  }
  return Object.assign(hass, {
    locale: { language },
    language,
    themes: { darkMode: dark },
    callService: async (...args: unknown[]) => console.info('callService', ...args),
    callWS: async (msg: Record<string, unknown>) =>
      msg.type === 'supervisor/api'
        ? MATE
          ? supervisor(String(msg.endpoint))
          : {}
        : history(msg.entity_ids as string[]),
    config: { currency: 'EUR', time_zone: 'UTC' },
  });
}

const variants: {
  caption: string;
  page: string;
  dark: boolean;
  config?: Partial<LmcConfig>;
  states?: Record<string, string>;
  language?: string;
}[] = [
  {
    caption: 'Mate (default style), with the B05 picture Mate serves',
    page: 'mate',
    dark: true,
    config: {
      image: '/dev/b05.png' /* not in git: the picture your own Mate serves */,
      name: 'B05',
    },
    states: { climate: 'on', fan_level: '3', seat_heating_driver: '2', steering_wheel_heat: '1' },
  },
  {
    caption: 'Mate with the drawing',
    page: 'mate',
    dark: true,
    config: { image: 'drawing', name: 'B05' },
  },
  {
    caption: 'Mate: charging, low tyre, unlocked, V2L on',
    page: 'mate',
    dark: true,
    config: {
      animations: true,
      image: '/dev/b05.png' /* not in git: the picture your own Mate serves */,
      name: 'B05',
    },
    states: {
      charging: 'on',
      charge_power: '7.2',
      charge_time_remaining: '80',
      battery: '54',
      range: '205',
      tyre_rr: '2.1',
      door_lock: 'unlocked',
      state: 'charging',
      v2l_active: 'on',
      v2l_power: '1200',
      v2l_session_energy: '340',
      ready: 'on',
    },
  },
  {
    caption: 'Mate, Dutch, stale data, low battery',
    page: 'mate',
    dark: true,
    language: 'nl',
    states: { battery: '14', range: '52', data_link: 'no_new_data', data_age: '5400' },
  },
  {
    caption: 'Clean, synthwave-like dark theme',
    page: 'synthwave',
    dark: true,
    config: { style: 'clean' },
  },
  {
    caption: 'Clean, HA default light, Galaxy Silver',
    page: 'ha-light',
    dark: false,
    config: { style: 'clean', car_color: 'galaxy-silver', vehicle_model: 'b05-67' },
  },
  {
    caption: 'Neon dark, Lightning Yellow',
    page: 'dark',
    dark: true,
    config: { style: 'neon', car_color: 'lightning-yellow' },
  },
  {
    caption: 'App light, Starry Night Blue',
    page: 'light',
    dark: false,
    config: { style: 'app', car_color: 'starry-night-blue' },
  },
  {
    caption: 'App dark, Metallic Black, Dutch',
    page: 'dark',
    dark: true,
    language: 'nl',
    config: { style: 'app', car_color: 'metallic-black' },
  },
];

const params = new URLSearchParams(location.search);
// &w=360|500|760|1130: the widths the layout is reviewed at.
const width = params.get('w') ?? '500';
// ?v=2 shows only the third variant, for close review.
const only = params.get('v');
const main = document.getElementById('cards')!;
for (const [i, v] of variants.entries()) {
  if (params.has('editor') || params.has('mini') || (only !== null && String(i) !== only)) continue;
  const fig = document.createElement('figure');
  fig.className = v.page;
  fig.innerHTML = `<figcaption>${v.caption}</figcaption>`;
  const card = document.createElement('leapmotor-mate-card') as HTMLElement & {
    setConfig(c: LmcConfig): void;
    hass?: HomeAssistant;
  };
  card.style.display = 'block';
  card.style.width = `${width}px`;
  // &shot=1: README screenshots, without the map stand-in and the caption.
  const shot = params.has('shot');
  if (shot) {
    fig.querySelector('figcaption')!.remove();
    document.body.style.padding = '0';
    document.body.style.background = 'transparent';
    fig.style.borderRadius = '0';
    // The page height for a screenshot of exactly this figure (read with chrome --dump-dom).
    setTimeout(
      () => (document.body.dataset.h = String(Math.ceil(fig.getBoundingClientRect().bottom + 16))),
      1500,
    );
  }
  card.setConfig({
    type: 'custom:leapmotor-mate-card',
    ...(shot ? { blocks: DEFAULT_BLOCKS.filter((b) => b !== 'location') } : {}),
    ...v.config,
    // &lang=de: check how a translation fits.
    ...(params.get('lang') ? { language: params.get('lang')! } : {}),
  });
  card.hass = fakeHass(v.states ?? {}, v.dark, v.language);
  fig.append(card);
  main.append(fig);
}

// ha-icon only exists inside HA: draw the same Material Design icon from @mdi/js.
if (!customElements.get('ha-icon'))
  customElements.define(
    'ha-icon',
    class extends HTMLElement {
      static observedAttributes = ['icon'];
      set icon(v: string) {
        this.setAttribute('icon', v);
      }
      connectedCallback() {
        // Lit set .icon before this element was defined: move that own property onto the setter.
        if (Object.prototype.hasOwnProperty.call(this, 'icon')) {
          const v = (this as unknown as { icon: string }).icon;
          delete (this as unknown as { icon?: string }).icon;
          this.icon = v;
        }
        this.attributeChangedCallback();
      }
      attributeChangedCallback() {
        // Not while Lit clones a template: a child added then shifts the nodes Lit counts.
        if (!this.isConnected) return;
        const name = (this.getAttribute('icon') ?? '').replace(/^mdi:/, '');
        const key = 'mdi' + name.replace(/(^|-)(\w)/g, (_, __, c: string) => c.toUpperCase());
        const path = (mdi as Record<string, string>)[key] ?? '';
        this.style.cssText =
          'display:inline-flex;width:var(--mdc-icon-size,24px);height:var(--mdc-icon-size,24px)';
        this.innerHTML = `<svg viewBox="0 0 24 24" width="100%" height="100%"><path fill="currentColor" d="${path}"/></svg>`;
      }
    },
  );

// The real map card only exists inside HA: a flat stand-in with the same 16:7 shape.
window.loadCardHelpers ??= async () => ({
  createCardElement: () => {
    const el = document.createElement('div');
    el.style.cssText =
      'aspect-ratio:16/7;background:repeating-linear-gradient(45deg,#2a3a52 0 12px,#24324a 12px 24px)';
    return el;
  },
});

/* eslint-disable @typescript-eslint/no-explicit-any -- loose stand-ins for HA's elements */
// ?editor: the preset editor, with plain stand-ins for HA's own form elements.
if (params.has('editor')) {
  type Field = { name: string; schema?: Field[]; selector: Record<string, any> };
  const def = (tag: string, render: (el: any) => string, events?: (el: any) => void) => {
    if (customElements.get(tag)) return;
    customElements.define(
      tag,
      class extends HTMLElement {
        connectedCallback() {
          queueMicrotask(() => {
            const out = render(this);
            if (out) this.innerHTML = out;
            events?.(this);
          });
        }
      },
    );
  };
  def(
    'ha-icon-button',
    () => '',
    (el) => (el.style.cssText = 'display:inline-flex;cursor:pointer;padding:4px'),
  );
  def(
    'ha-button',
    () => '',
    (el) =>
      (el.style.cssText =
        'display:inline-flex;gap:6px;align-items:center;color:#c62828;cursor:pointer;padding:8px 0'),
  );
  def(
    'ha-expansion-panel',
    () => '',
    (el) => {
      el.style.cssText =
        'display:block;border:1px solid #ccc;border-radius:12px;padding:8px 12px;background:#fff';
    },
  );
  def('ha-form', (el) => {
    const flat = (el.schema as Field[]).flatMap((f) => f.schema ?? [f]);
    const lbl = (n: string) => el.computeLabel?.({ name: n }) ?? n;
    return `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:8px">${flat
      .map((f) => {
        const v = el.data?.[f.name] ?? '';
        const sel = f.selector.select;
        const input = sel
          ? `<select style="width:100%;padding:8px">${sel.options.map((o: any) => `<option ${o.value === v ? 'selected' : ''}>${o.label}</option>`).join('')}</select>`
          : f.selector.boolean
            ? `<input type="checkbox" ${v ? 'checked' : ''}>`
            : `<input value="${Array.isArray(v) ? '' : v}" style="width:100%;padding:8px;box-sizing:border-box">`;
        return `<label style="font-size:12px;color:#666">${lbl(f.name)}${input}</label>`;
      })
      .join('')}</div>`;
  });
  const hass = fakeHass({}, false, params.get('lang') ?? 'en');
  const res = resolveVehicle(hass, { type: 'custom:leapmotor-mate-card' });
  const ed = document.createElement('lmc-presets-editor') as any;
  ed.hass = hass;
  ed.ents = res.ok ? res.entities : undefined;
  const presets = defaultPresets(hass).filter((p) => p.id !== 'defrost');
  ed.presets = presets;
  ed._open = params.get('open') ?? 'hot_car';
  ed.addEventListener('lmc-change', (e: CustomEvent) => (ed.presets = e.detail));
  const fig = document.createElement('figure');
  fig.style.cssText =
    'width:440px;background:#fff;--primary-color:#03a9f4;--primary-text-color:#212121;--secondary-text-color:#727272;--divider-color:#e0e0e0;--secondary-background-color:#f4f5f7';
  fig.append(ed);
  main.append(fig);
}

// ?mini: the mini card, locked and unlocked, light and dark.
if (params.has('mini')) {
  for (const [lock, dark] of [
    ['locked', true],
    ['unlocked', true],
    ['locked', false],
  ] as const) {
    const fig = document.createElement('figure');
    fig.style.cssText = 'width:360px;background:' + (dark ? '#111' : '#eee');
    const card = document.createElement('leapmotor-mate-mini-card') as HTMLElement & {
      setConfig(c: object): void;
      hass: HomeAssistant;
    };
    card.setConfig({ type: 'custom:leapmotor-mate-mini-card' });
    card.hass = fakeHass({ door_lock: lock }, dark);
    fig.append(card);
    main.append(fig);
  }
}
