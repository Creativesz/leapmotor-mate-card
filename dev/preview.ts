import * as mdi from '@mdi/js';
// Visual preview: the card with a self-contained fake hass. Not part of the library build.
import '../src/leapmotor-mate-card';
import { KEYS } from '../src/core/keys';
import { DEFAULT_BLOCKS } from '../src/ui/card';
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
    callWS: async (msg: Record<string, unknown>) => history(msg.entity_ids as string[]),
  });
}

const presets: LmcConfig['presets'] = [
  {
    id: 'w',
    name: 'Winter morning',
    color: '#f59e0b',
    steps: [{ type: 'target_temp', value: 21 }],
  },
  {
    id: 'c',
    name: 'Cool down',
    color: '#38bdf8',
    steps: [{ type: 'ac_mode', mode: 'quick_cool' }],
  },
];

const variants: {
  caption: string;
  page: string;
  dark: boolean;
  config?: Partial<LmcConfig>;
  states?: Record<string, string>;
  language?: string;
}[] = [
  { caption: 'Mate (default style)', page: 'mate', dark: true },
  {
    caption: 'Mate with a car picture',
    page: 'mate',
    dark: true,
    config: { image: '/dev/car-placeholder.svg', name: 'B05' },
  },
  {
    caption: 'Mate: charging, door + trunk open, low tyre, unlocked, V2L on',
    page: 'mate',
    dark: true,
    config: { animations: true, car_color: 'galaxy-silver' },
    states: {
      charging: 'on',
      charge_power: '7.2',
      charge_time_remaining: '80',
      battery: '54',
      range: '205',
      any_door: 'on',
      door_front_left: 'on',
      trunk: 'on',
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
  if (only !== null && String(i) !== only) continue;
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
  }
  card.setConfig({
    type: 'custom:leapmotor-mate-card',
    presets,
    ...(shot ? { blocks: DEFAULT_BLOCKS.filter((b) => b !== 'location') } : {}),
    ...v.config,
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
