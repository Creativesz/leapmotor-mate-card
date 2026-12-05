import type { LmcConfig } from '../types';

export interface ModelInfo {
  id: string;
  label: string;
  kwh: number;
  usable: boolean;
  source: string;
}

const CONFIGURATOR = 'https://www.leapmotor.net/nl-nl/tools/configurator/';

/** One version: model family, the version as Leapmotor names it, and its battery. */
const m = (id: string, family: string, version: string, kwh: number, page: string): ModelInfo => ({
  id,
  label: `${family} — ${version} — ${kwh.toFixed(1)} kWh`,
  kwh,
  usable: false,
  source: CONFIGURATOR + page,
});

// Versions and batteries from Leapmotor's Dutch configurator (December 2026), plus the B10's
// earlier 56.2 kWh battery. Official figures do not say gross or net, so every one is nominal
// (usable: false) and capacityFor marks it an estimate. Ids of older releases stay valid.
export const MODELS: ModelInfo[] = [
  m('b03-40', 'B03', 'Look Pro', 39.8, 'b03'),
  m('b03-53', 'B03', 'Design ProMax', 53.0, 'b03'),
  m('b03x-40', 'B03X', 'Life Pro', 39.8, 'b03x'),
  m('b03x-53', 'B03X', 'Life ProMax', 53.0, 'b03x'),
  m('b03x-53-design', 'B03X', 'Design ProMax', 53.0, 'b03x'),
  m('b05-56', 'B05', 'Life Pro', 56.2, 'b05'),
  m('b05-67', 'B05', 'Life ProMax', 67.1, 'b05'),
  m('b05-67-design', 'B05', 'Design ProMax', 67.1, 'b05'),
  m('b10-56', 'B10', 'Pro', 56.2, 'b10'),
  m('b10-61', 'B10', 'Life Pro', 60.8, 'b10'),
  m('b10-67', 'B10', 'Design ProMax', 67.1, 'b10'),
  m('b10-reev-19', 'B10 Hybrid EV', 'Life Hybrid EV', 18.8, 'b10-hybrid'),
  m('b10-reev-19-design', 'B10 Hybrid EV', 'Design Hybrid EV', 18.8, 'b10-hybrid'),
  m('c10-70', 'C10', 'Life Pro', 69.9, 'c10'),
  m('c10-70-design', 'C10', 'Design Pro', 69.9, 'c10'),
  m('c10-82', 'C10', 'Design ProMax', 81.9, 'c10'),
  m('c10-82-awd', 'C10', 'Design ProMax AWD', 81.9, 'c10'),
  m('c10-reev-28', 'C10 Hybrid EV', 'Life Hybrid EV', 28.4, 'c10'),
  m('c10-reev-28-design', 'C10 Hybrid EV', 'Design Hybrid EV', 28.4, 'c10'),
  m('t03-37', 'T03', 'Design', 37.3, 't03'),
];

export function capacityFor(config: LmcConfig): { kwh: number; estimate: boolean } | null {
  if (config.vehicle_model === 'custom') {
    return config.capacity_kwh && config.capacity_kwh > 0
      ? { kwh: config.capacity_kwh, estimate: true }
      : null;
  }
  const m = MODELS.find((x) => x.id === config.vehicle_model);
  return m ? { kwh: m.kwh, estimate: !m.usable } : null;
}

/** Model family of a MODELS id (`b05-67-design` → `b05`, `b10-reev-19` → `b10-reev`). */
export const familyOf = (id: string) => id.replace(/-\d+(-[a-z]+)?$/, '');

/** Families in MODELS order, each with its label and its battery variants. */
export const FAMILIES = [...new Set(MODELS.map((m) => familyOf(m.id)))].map((id) => {
  const variants = MODELS.filter((m) => familyOf(m.id) === id);
  return { id, label: variants[0].label.split(' — ')[0], variants };
});
