import type { LmcConfig } from '../types';
import { familyOf } from './capacity';

/** A factory paint colour. `models` are model families: MODELS ids without the battery size. */
export interface CarColor {
  id: string;
  name: string;
  hex: string;
  models: string[];
}

const NL = 'https://www.leapmotor.net/nl-nl/modellen/';

/** Where each family's colour names come from (checked 2026-12-04). */
export const COLOR_SOURCES: Record<string, string> = {
  b03x: `${NL}b03x`,
  b05: `${NL}b05`,
  b10: `${NL}b10`,
  'b10-reev': `${NL}b10-hybrid`,
  c10: `${NL}c10`,
  // The C10 page covers the Hybrid EV (REEV) as well.
  'c10-reev': `${NL}c10`,
  t03: `${NL}t03`,
};

// Names are the official ones from the pages above. The hex values are approximations of the
// paint for drawing, picked by eye from the model photos; Leapmotor publishes no colour codes.
export const CAR_COLORS: CarColor[] = [
  {
    id: 'metallic-black',
    name: 'Metallic Black',
    hex: '#1c1d20',
    models: ['b05', 'b10', 'b10-reev', 'c10', 'c10-reev'],
  },
  {
    id: 'galaxy-silver',
    name: 'Galaxy Silver',
    hex: '#b8bcc0',
    models: ['b03x', 'b05', 'b10', 'b10-reev'],
  },
  {
    id: 'tundra-grey',
    name: 'Tundra Grey',
    hex: '#6b6f72',
    models: ['b03x', 'b10', 'b10-reev', 'c10', 'c10-reev'],
  },
  { id: 'light-white', name: 'Light White', hex: '#eceeee', models: ['b10', 'b10-reev', 't03'] },
  {
    id: 'starry-night-blue',
    name: 'Starry Night Blue',
    hex: '#1f2c48',
    models: ['b05', 'b10', 'b10-reev'],
  },
  { id: 'dawn-purple', name: 'Dawn Purple', hex: '#6c5a7c', models: ['b10', 'b10-reev'] },
  { id: 'sage-green', name: 'Sage Green', hex: '#8c9a84', models: ['b10'] },
  { id: 'abyss-blue', name: 'Abyss Blue', hex: '#1d3946', models: ['b10'] },
  { id: 'lightning-yellow', name: 'Lightning Yellow', hex: '#e6c42e', models: ['b05'] },
  { id: 'windy-grey', name: 'Windy Grey', hex: '#8b9196', models: ['b05'] },
  { id: 'acorn-brown', name: 'Acorn Brown', hex: '#7a5b44', models: ['b03x'] },
  { id: 'berry-blue', name: 'Berry Blue', hex: '#3c5888', models: ['b03x'] },
  { id: 'seaweed-green', name: 'Seaweed Green', hex: '#4e6a56', models: ['b03x'] },
  { id: 'rime-beige', name: 'Rime Beige', hex: '#d7cebe', models: ['b03x'] },
  { id: 'glazed-green', name: 'Glazed Green', hex: '#6e8e86', models: ['c10', 'c10-reev'] },
  { id: 'pearly-white', name: 'Pearly White', hex: '#f0eee8', models: ['c10', 'c10-reev'] },
  { id: 'canopy-grey', name: 'Canopy Grey', hex: '#7b837e', models: ['c10', 'c10-reev', 't03'] },
  { id: 'sunstone-orange', name: 'Sunstone Orange', hex: '#df7a3a', models: ['t03'] },
  { id: 'caribbean-blue', name: 'Caribbean Blue', hex: '#3aa2c0', models: ['t03'] },
];

/** 'b10-reev-19' → 'b10-reev'. */
export const modelFamily = familyOf;

/** The colours of the configured model, or every colour for a custom or unset model. */
export function colorsFor(vehicleModel?: string): CarColor[] {
  const family = vehicleModel && vehicleModel !== 'custom' ? modelFamily(vehicleModel) : '';
  const own = CAR_COLORS.filter((c) => c.models.includes(family));
  return own.length ? own : CAR_COLORS;
}

const HEX = /^#[0-9a-f]{6}$/i;

/** `car_color` as a hex: a colour id from the list, or a custom `#rrggbb`. */
export function carColorHex(config: Pick<LmcConfig, 'car_color'>): string | undefined {
  const c = config.car_color;
  if (!c) return undefined;
  return CAR_COLORS.find((x) => x.id === c)?.hex ?? (HEX.test(c) ? c : undefined);
}

export type Rgb = [number, number, number];
export const toHex = (rgb: Rgb) => `#${rgb.map((n) => n.toString(16).padStart(2, '0')).join('')}`;
/** Only #rrggbb: other values (css names, vars) stay in the config and the picker shows empty. */
export function toRgb(hex?: string): Rgb | undefined {
  const m = hex?.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  return m ? ([1, 2, 3].map((i) => parseInt(m[i], 16)) as Rgb) : undefined;
}
